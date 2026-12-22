// useCatalogRecipes — the Dashboard catalog (GET /recipes/all) and its
// loading state.
//
// App.js fires a boot load on mount, but it can fail silently (Vercel cold
// start, network blip). The Dashboard therefore loads the catalog again on
// mount, unless the boot load stored it moments ago: without this fallback the
// screen would lock on the spinner. Both go through modules/catalogLoad.js,
// which sends one request at a time for the whole app.
//
// The catalog belongs to a user and their filters (catalogKey): a catalog
// stored for another key is never shown, and a change of key (sign-in,
// sign-out, a diet or an allergy saved) loads the catalog again.
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';

import { catalogKey, isCatalogFresh, loadCatalog } from '../modules/catalogLoad';
import { selectCatalogRecipes } from '../reducers/recipe';

const NONE = [];

/**
 * @returns {{
 *   recipes: object[],
 *   isLoading: boolean,
 *   loadError: boolean,
 *   sessionExpired: boolean,
 *   reload: () => Promise<void>,
 * }}
 */
export default function useCatalogRecipes() {
  const dispatch = useDispatch();
  const store = useStore();
  const key = useSelector((state) => catalogKey(state.user.value));
  const storedKey = useSelector((state) => state.recipe.catalogKey);
  const catalog = useSelector(selectCatalogRecipes);
  const isCurrent = storedKey === key;
  const [isLoading, setIsLoading] = useState(() => {
    const { catalogLoadedAt } = store.getState().recipe;
    return !(isCurrent && (catalog.length > 0 || isCatalogFresh(catalogLoadedAt)));
  });
  const [loadError, setLoadError] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Two taps on retry during a load share its request (loadCatalog).
  const reload = useCallback(async () => {
    setLoadError(false);
    setSessionExpired(false);
    setIsLoading(true);
    const outcome = await dispatch(loadCatalog);
    // An answer for a user who changed meanwhile: the load of the new key,
    // started when it changed, sets the state. None starts when the key came
    // back to that of a fresh catalog: that one is shown, not a spinner.
    if (outcome === 'stale') {
      const { recipe, user } = store.getState();
      if (recipe.catalogKey === catalogKey(user.value)) {
        setLoadError(false);
        setIsLoading(false);
      }
      return;
    }
    // 'empty': no recipe; with no catalog loaded, the screen shows its empty
    // state (not loading, no error). 'signedOut': an error the user fixes by
    // signing in again, said as such.
    setLoadError(outcome === 'error' || outcome === 'signedOut');
    setSessionExpired(outcome === 'signedOut');
    setIsLoading(false);
  }, [dispatch, store]);

  // On mount, and on each new key: the catalog may be stale, belong to
  // someone else, or the boot load may have failed. A catalog of this key
  // stored within the last minute is shown as is.
  useEffect(() => {
    const { recipe } = store.getState();
    if (recipe.catalogKey === key && isCatalogFresh(recipe.catalogLoadedAt)) return;
    reload();
  }, [key, reload, store]);

  return {
    recipes: isCurrent ? catalog : NONE,
    // A catalog of another key is on its way: loading, unless it failed.
    isLoading: isLoading || (!isCurrent && !loadError),
    loadError,
    // The load failed because the server no longer knows the session.
    sessionExpired: loadError && sessionExpired,
    reload,
  };
}
