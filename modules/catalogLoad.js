// catalogLoad — GET /recipes/all into the Dashboard catalog, one request at a
// time for the whole app.
//
// App.js loads the catalog at boot, and the Dashboard loads it again on mount
// because the boot request can fail silently (Vercel cold start, network
// blip). Both usually start within the same second: a caller that comes while
// a request is in flight waits for it instead of sending a second one.
import { setCatalogRecipes } from '../reducers/recipe';
import { fetchCatalog } from './recipesApi';

// A catalog loaded this recently is not asked again when the Dashboard mounts.
export const CATALOG_FRESH_MS = 60 * 1000;

// A request still running after this long is cancelled. Every caller joins
// the request in flight, the Dashboard's retry included: without this limit,
// one stalled request (fetch has no timeout of its own) would hold them all.
export const CATALOG_TIMEOUT_MS = 20 * 1000;

let inFlight = null;

async function request(dispatch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CATALOG_TIMEOUT_MS);
  try {
    const data = await fetchCatalog({ signal: controller.signal });
    if (data?.result && Array.isArray(data.recipes)) {
      dispatch(setCatalogRecipes(data.recipes));
      return 'loaded';
    }
    // 200 with result false: the database has no recipe. Nothing is
    // dispatched, so a catalog already loaded stays.
    if (data?.result === false) return 'empty';
    return 'error';
  } catch (error) {
    console.error('loadCatalog:', error?.message);
    return 'error';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Loads the catalog, or joins the request already in flight.
 *
 * @param {Function} dispatch - the store's dispatch
 * @returns {Promise<'loaded' | 'empty' | 'error'>} never rejects
 */
export function loadCatalog(dispatch) {
  if (!inFlight) {
    inFlight = request(dispatch).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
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
