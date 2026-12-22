// catalogLoad — GET /recipes/all into the Dashboard catalog, one request at a
// time for the whole app.
//
// App.js loads the catalog at boot, and the Dashboard loads it again on mount
// because the boot request can fail silently (Vercel cold start, network
// blip). Both usually start within the same second: a caller that comes while
// a request is in flight waits for it instead of sending a second one.
//
// Signed in, the server leaves out the recipes the saved allergies and diets
// exclude: the catalog belongs to one user and one set of filters, its key
// (catalogKey). A request is shared only between callers of the same key, and
// an answer is stored only while its key is still the current user's.
import { setCatalogRecipes } from '../reducers/recipe';
import { userDiets } from './diets';
import { fetchCatalog } from './recipesApi';
import { refusedAsGuest } from './sessionExpiry';

// A catalog loaded this recently is not asked again when the Dashboard mounts.
export const CATALOG_FRESH_MS = 60 * 1000;

// A request still running after this long is cancelled. Every caller joins
// the request in flight, the Dashboard's retry included: without this limit,
// one stalled request (fetch has no timeout of its own) would hold them all.
export const CATALOG_TIMEOUT_MS = 20 * 1000;

// The key of a guest catalog.
export const GUEST_CATALOG_KEY = 'anon';

/**
 * Who the catalog is for: a guest, or a user with their diets and allergies.
 * A change of any of them asks for another catalog.
 *
 * @param {object | null | undefined} user - `state.user.value`
 * @returns {string}
 */
export function catalogKey(user) {
  if (!user?.token) return GUEST_CATALOG_KEY;
  const allergies = Array.isArray(user.settings?.allergy)
    ? [...new Set(user.settings.allergy.filter((term) => typeof term === 'string'))].sort()
    : [];
  return JSON.stringify([String(user._id ?? user.username ?? ''), userDiets(user), allergies]);
}

let inFlight = null;

// The catalog of this request is still the current user's: same key, and
// same session (signed in again on the same account, the key is the same
// but the token is not).
function isCurrent(getState, key, token) {
  const user = getState().user.value;
  return catalogKey(user) === key && (user?.token ?? null) === token;
}

async function request(dispatch, getState, key, token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CATALOG_TIMEOUT_MS);
  try {
    const data = await fetchCatalog({ token, signal: controller.signal });
    // The server did not know the token (a sign-in on another device replaced
    // it) and answered as to a guest: a refused session, reported whatever
    // the user did meanwhile (the handler ignores a token no longer current).
    // Absent (a server not yet updated), the answer is stored as before.
    const refused = refusedAsGuest(token, data);
    // The user signed in or out, or changed their filters, meanwhile: this
    // catalog is no longer theirs.
    if (!isCurrent(getState, key, token)) return 'stale';
    if (refused) return 'signedOut';
    if (data?.result && Array.isArray(data.recipes)) {
      dispatch(setCatalogRecipes(data.recipes, key));
      return 'loaded';
    }
    // 200 with result false: no recipe. A catalog of the same key already
    // loaded stays; one of another key is replaced by an empty list.
    if (data?.result === false) {
      if (getState().recipe.catalogKey !== key) dispatch(setCatalogRecipes([], key));
      return 'empty';
    }
    return 'error';
  } catch (error) {
    // A failure for a key that is no longer the user's says nothing about the
    // catalog shown now: the load of the new key sets the state.
    if (!isCurrent(getState, key, token)) return 'stale';
    console.error('loadCatalog:', error?.message);
    return 'error';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Thunk: loads the catalog of the current user, or joins the request already
 * in flight for the same key and the same token. `dispatch(loadCatalog)`.
 *
 * The request is shared through this module: it never abandons on a refused
 * session (fetchCatalog), so every waiter settles.
 *
 * @param {Function} dispatch
 * @param {Function} getState
 * @returns {Promise<'loaded' | 'empty' | 'error' | 'signedOut' | 'stale'>}
 *   never rejects; 'signedOut' when the server no longer knows the token,
 *   'stale' when the user or the session changed before the answer, which is
 *   then dropped
 */
export function loadCatalog(dispatch, getState) {
  const user = getState().user.value;
  const key = catalogKey(user);
  const token = user?.token ?? null;
  if (!inFlight || inFlight.key !== key || inFlight.token !== token) {
    const entry = { key, token };
    entry.promise = request(dispatch, getState, key, token).finally(() => {
      if (inFlight === entry) inFlight = null;
    });
    inFlight = entry;
  }
  return inFlight.promise;
}

/**
 * Forgets the request in flight, at sign-out: the next caller sends its own
 * request instead of joining one sent with the previous session's token.
 */
export function forgetCatalogLoad() {
  inFlight = null;
}

/**
 * Whether a catalog loaded at `loadedAt` can be shown without asking again.
 *
 * @param {number | null | undefined} loadedAt - `state.recipe.catalogLoadedAt`
 * @param {number} [now]
 * @returns {boolean}
 */
export function isCatalogFresh(loadedAt, now = Date.now()) {
  return typeof loadedAt === 'number' && now - loadedAt < CATALOG_FRESH_MS;
}
