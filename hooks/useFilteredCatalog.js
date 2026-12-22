// useFilteredCatalog — the Dashboard catalog filtered on the server.
//
// The catalog the app boots with holds only the 200 most recent recipes: a
// filter applied to it in the app misses every older recipe of an origin or a
// tag. With a filter, GET /recipes/all is asked again with that filter.
//
// One request per closing of the filters panel, not one per chip tapped: the
// WAF answers 429 beyond 120 requests per IP in 10 minutes. The recipes go
// into the slice's table (votes and comments have one source); this hook keeps
// its own ids, so a filtered list never replaces the catalog.
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { catalogKey } from '../modules/catalogLoad';
import { fetchCatalog } from '../modules/recipesApi';
import { selectRecipesByIds, storeRecipes } from '../reducers/recipe';

const NONE = [];

const idsOf = (recipes) => [
  ...new Set(recipes.filter((recipe) => recipe?._id).map((recipe) => String(recipe._id))),
];

/**
 * @param {{
 *   requiredTags: string[],
 *   excludedTags: string[],
 *   requiredOrigins: string[],
 *   excludedOrigins: string[],
 * }} filters
 * @param {{ paused?: boolean }} options - `paused` while the filters panel is open
 * @returns {{
 *   isFiltered: boolean,
 *   recipes: object[],
 *   isLoading: boolean,
 *   loadError: boolean,
 *   sessionExpired: boolean,
 *   retry: () => void,
 * }}
 */
export default function useFilteredCatalog(filters, { paused = false } = {}) {
  const dispatch = useDispatch();
  const { requiredTags, excludedTags, requiredOrigins, excludedOrigins } = filters;
  const isFiltered =
    requiredTags.length + excludedTags.length + requiredOrigins.length + excludedOrigins.length > 0;
  // Signed in, the server also leaves out what the saved allergies and diets
  // exclude: the user and their filters are part of the key (catalogKey).
  const userKey = useSelector((state) => catalogKey(state.user.value));
  const token = useSelector((state) => state.user.value?.token ?? null);
  // The filters as one value: new arrays with the same entries ask nothing.
  const key = isFiltered
    ? JSON.stringify([userKey, requiredOrigins, excludedOrigins, requiredTags, excludedTags])
    : null;

  // The last answer, with the filters it answers.
  const [loaded, setLoaded] = useState({ key: null, ids: NONE });
  const [failedKey, setFailedKey] = useState(null);
  // The filters whose request failed because the server no longer knows the
  // session: the error then says to sign in again.
  const [expiredKey, setExpiredKey] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (key === null || paused || loaded.key === key) return undefined;
    const [, origins, notOrigins, tags, notTags] = JSON.parse(key);
    const controller = new AbortController();
    const load = async () => {
      try {
        const data = await fetchCatalog({
          token,
          filters: {
            requiredOrigins: origins,
            excludedOrigins: notOrigins,
            requiredTags: tags,
            excludedTags: notTags,
          },
          signal: controller.signal,
        });
        // An answer to filters changed since, or to an unmounted screen.
        if (controller.signal.aborted) return;
        if (token && data.isLogged === false) {
          // The server did not know the token and answered as to a guest:
          // not this user's list. Absent (a server not yet updated), shown.
          setFailedKey(key);
          setExpiredKey(key);
        } else if (data.result === false) {
          // 200 with result false: no recipe matches these filters.
          setLoaded({ key, ids: NONE });
        } else if (Array.isArray(data.recipes)) {
          dispatch(storeRecipes(data.recipes));
          setLoaded({ key, ids: idsOf(data.recipes) });
        } else {
          setFailedKey(key);
        }
      } catch (error) {
        if (controller.signal.aborted || error?.name === 'AbortError') return;
        console.error('useFilteredCatalog:', error?.message);
        setFailedKey(key);
      }
    };
    load();
    return () => {
      controller.abort();
      // A failure belongs to the request that failed: the next request for
      // the same filters (after other filters, or a reopened panel) shows the
      // spinner, not the old error.
      setFailedKey(null);
      setExpiredKey(null);
    };
  }, [dispatch, key, token, paused, loaded.key, attempt]);

  const recipes = useSelector((state) => selectRecipesByIds(state, loaded.ids));
  const isCurrent = isFiltered && loaded.key === key;

  const retry = useCallback(() => {
    setFailedKey(null);
    setExpiredKey(null);
    setAttempt((n) => n + 1);
  }, []);

  const loadError = isFiltered && !isCurrent && failedKey === key;
  return {
    isFiltered,
    recipes: isCurrent ? recipes : NONE,
    isLoading: isFiltered && !isCurrent && failedKey !== key,
    loadError,
    sessionExpired: loadError && expiredKey === key,
    retry,
  };
}
