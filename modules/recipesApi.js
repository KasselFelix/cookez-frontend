import addressIp from './addressIp';
import { authHeaders, jsonAuthHeaders } from './authHeaders';
import { answeredCommentCalls } from './commentsApi';
import { abandonCall, guardSession, refusedAsGuest } from './sessionExpiry';

// Typed error so callers can tell a reachable-but-errored server (has .status)
// apart from a true network failure (fetch reject / AbortError → .status
// undefined). ResultScreen branches on this to avoid a false "offline" screen.
export class ApiError extends Error {
  constructor(message, { status, body } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

// Centralized client for the recipe-related endpoints.
//
// Why a dedicated module instead of inlining fetch in screens?
//   ResultScreen used to assemble the payload, hit /recipes/result, and
//   parse the response inline — later work added two more endpoints
//   (origins, settings) plus a new `manualServings` field on the result
//   call. Without a centralized client we'd duplicate the payload-shaping
//   logic in every screen that needs filters.
//
// All functions return the parsed JSON body directly — callers handle
// `data.result === false` themselves, matching the existing app
// convention (pantryApi is the only module wrapping errors more
// aggressively, and only because pantry mutates locally).

// Build the /recipes/result POST body. Accepts the ingredient cards
// straight from the redux `ingredient` slice — which can come in two
// shapes depending on whether they originated from the pantry (`data.*`
// snapshot) or were added manually. The optional chains absorb both.
export async function fetchRecipeResult({ token, ingredients, filters, allergy, diets, signal }) {
  const payload = {
    ingredients: (ingredients || []).map((i) => ({
      _id: i.data?._id || i._id,
      name: i.data?.display_name || i.name,
      // Default `?? 0` (NOT `?? 100`) : si la quantité possédée est
      // inconnue, on suppose 0 plutôt que de faker 100g — sinon le
      // backend croit que l'utilisateur possède 100g de tout ingrédient
      // sans quantité explicite, gonfle artificiellement matchRatio et
      // filtre l'item de missingIngredients à tort. Le refactor de fond reste à
      // faire (séparer ref BDD vs override).
      quantity: i.data?.g_per_serving ?? i.quantity ?? 0,
      // Send the user's chosen unit; falls back to the ingredient's
      // defaultUnit, then to "g". Backend convertToBaseUnit normalizes.
      unit: i.data?.unit || i.data?.defaultUnit || 'g',
      // Forward expiry date from pantry items so the backend's anti-waste
      // bonus can flag recipes that use ingredients expiring within 48h
      // (returned as `recipe.expiringIngredients` array on /result).
      expiryDate: i.data?.expiryDate || null,
    })),
    allergy,
    // Diet keys: the server adds the saved ones, but the body carries them so
    // that a session it no longer knows still filters.
    diets: diets || [],
    // Multi-origin: backend matches when the recipe's origins are a
    // subset of this array. Empty array = no origin filter (backend
    // returns all recipes including those with no declared origin).
    origins: filters?.selectedOrigins || [],
    tagsFilter: filters?.selectedTags || [],
    manualServings: filters?.currentServings ?? undefined,
  };

  const res = await guardSession(
    token,
    fetch(`${addressIp}/recipes/result`, {
      method: 'POST',
      // Signed in: the header lets the server personalise; guest: no header.
      headers: jsonAuthHeaders(token),
      body: JSON.stringify(payload),
      signal,
    }),
  );
  // A 5xx/4xx still carries a JSON body ({result:false,...}), so fetch does NOT
  // reject — without this check a server error silently becomes {result:false}
  // and the UI mistakes it for "offline".
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(data?.error || `HTTP ${res.status}`, { status: res.status, body: data });
  }
  // Answered as to a guest: the results may hold what the user's filters
  // exclude, and ResultScreen would cache them under the user. Abandoned.
  if (refusedAsGuest(token, data)) return abandonCall();
  return data;
}

// The query string of the Dashboard filters for GET /recipes/all. Each list is a
// repeated key (`origins=Japan&origins=France`), never comma-separated: an
// origin may hold a comma ("Korea, South"). Empty without any filter.
export function catalogQuery(filters) {
  const params = [
    ['origins', filters?.requiredOrigins],
    ['excludedOrigins', filters?.excludedOrigins],
    ['tags', filters?.requiredTags],
    ['excludedTags', filters?.excludedTags],
  ].flatMap(([key, values]) =>
    (values ?? []).map((value) => `${key}=${encodeURIComponent(value)}`),
  );
  return params.length ? `?${params.join('&')}` : '';
}

// GET /recipes/all, filtered on the server before its 200-recipe cap, so a
// filter reaches the whole catalog. Signed in, the server also removes the
// recipes the user's saved allergies and diets exclude, and `isLogged` says
// whether it knew the token; a guest sends no header. Returns the parsed body
// (`result: false` when no recipe matches). A non-2xx status or a body that
// is not JSON (the WAF answers 429 in plain text) throws an ApiError.
//
// Never abandoned: catalogLoad shares this request through a module, and its
// waiters must settle. A refused session is still reported, and its 401
// throws like any other status; `isLogged: false` is left to the callers.
export async function fetchCatalog({ token, filters, signal } = {}) {
  const res = await guardSession(
    token,
    fetch(`${addressIp}/recipes/all${catalogQuery(filters)}`, {
      headers: authHeaders(token),
      signal,
    }),
    { abandon: false },
  );
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new ApiError(data?.error || `HTTP ${res.status}`, { status: res.status, body: data });
  }
  return data;
}

// GET /recipes/origins — returns the list of cuisines for the filter
// picker. Public endpoint (no token). `signal` lets the caller cancel
// when the screen unmounts before the response lands.
export async function fetchOrigins({ signal } = {}) {
  const res = await fetch(`${addressIp}/recipes/origins`, { signal });
  return res.json();
}

// PATCH /users/settings — partial update. The backend accepts any
// subset of the user-settings keys, so callers pass only what they
// changed (e.g. `{ allergy: [...] }` or `{ pantryReminders: false }`).
export async function patchUserSettings({ token, partial }) {
  const res = await guardSession(
    token,
    fetch(`${addressIp}/users/settings`, {
      method: 'PATCH',
      headers: jsonAuthHeaders(token),
      body: JSON.stringify(partial),
    }),
  );
  return res.json();
}

// PUT /users/profile — partial update of the profile fields and of
// `settings`. Returns `{ result, updated, unrecognizedAllergies? }`, or
// `{ result: false, error }`; callers dispatch `updated` as-is.
export async function putUserProfile({ token, updates }) {
  const res = await guardSession(
    token,
    fetch(`${addressIp}/users/profile`, {
      method: 'PUT',
      headers: jsonAuthHeaders(token),
      body: JSON.stringify(updates),
    }),
  );
  return res.json();
}

// GET /recipes/search, the Dashboard's search by name over the whole catalog.
// Signed in, the server leaves out what the saved allergies and diets
// exclude; a token it no longer knows is answered as to a guest, which is a
// refused session: the call is abandoned. Returns the parsed body.
export async function searchRecipes({ token, query, signal }) {
  const res = await guardSession(
    token,
    fetch(`${addressIp}/recipes/search?q=${encodeURIComponent(query)}&limit=50`, {
      headers: authHeaders(token),
      signal,
    }),
  );
  const data = await res.json();
  if (refusedAsGuest(token, data)) return abandonCall();
  return data;
}

// GET /recipes/detail/:id, one recipe with everything RecipeScreen reads.
// Signed in, the server marks the ingredients the saved allergies and diets
// exclude (`blockedByAllergy`). A token it no longer knows is answered as to a
// guest, without marks: a refused session, the call is abandoned.
//
// Returns `{ recipe, isMarked }`, or null when the API refuses the recipe.
// `isMarked` is false when a token was sent and the server does not confirm it
// (a server that does not mark yet): the missing marks then prove nothing.
//
// Asks again when a comment was written here while the answer was on its way:
// read before it, that answer would take the new comment off the screen, or
// bring a deleted one back.
export async function fetchRecipeDetail({ token, recipeId, signal }) {
  const written = answeredCommentCalls();
  const res = await guardSession(
    token,
    fetch(`${addressIp}/recipes/detail/${encodeURIComponent(recipeId)}`, {
      headers: authHeaders(token),
      signal,
    }),
  );
  const data = await res.json();
  if (refusedAsGuest(token, data)) return abandonCall();
  if (!data?.result || !data.recipe?._id) return null;
  if (answeredCommentCalls() !== written) return fetchRecipeDetail({ token, recipeId, signal });
  return { recipe: data.recipe, isMarked: !token || data.isLogged === true };
}
