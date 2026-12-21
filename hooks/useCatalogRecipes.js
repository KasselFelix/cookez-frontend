// useCatalogRecipes — the Dashboard catalog (GET /recipes/all) and its
// loading state.
//
// App.js fires a boot load on mount, but it can fail silently (Vercel cold
// start, network blip). The Dashboard therefore loads the catalog again on
// mount, unless the boot load stored it moments ago: without this fallback the
// screen would lock on the spinner. Both go through modules/catalogLoad.js,
// which sends one request at a time for the whole app.
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { isCatalogFresh, loadCatalog } from '../modules/catalogLoad';
import { selectCatalogRecipes } from '../reducers/recipe';

/**
 * @returns {{
 *   recipes: object[],
 *   isLoading: boolean,
 *   loadError: boolean,
 *   reload: () => Promise<void>,
 * }}
 */
export default function useCatalogRecipes() {
  const dispatch = useDispatch();
  const recipes = useSelector(selectCatalogRecipes);
  const loadedAt = useSelector((state) => state.recipe.catalogLoadedAt);
  // Read once: a catalog stored within the last minute is shown as is.
  const [mountedFresh] = useState(() => isCatalogFresh(loadedAt));
  // Loading only matters while the catalog is cold.
  const [isLoading, setIsLoading] = useState(recipes.length === 0 && !mountedFresh);
  const [loadError, setLoadError] = useState(false);

  // Two taps on retry during a load share its request (loadCatalog).
  const reload = useCallback(async () => {
    setLoadError(false);
    setIsLoading(true);
    const outcome = await loadCatalog(dispatch);
    // 'empty': the database has no recipe; with no catalog loaded, the screen
    // shows its empty state (not loading, no error).
    setLoadError(outcome === 'error');
    setIsLoading(false);
  }, [dispatch]);

  // On mount only: the catalog may be stale, or the boot load may have failed.
  useEffect(() => {
    if (!mountedFresh) reload();
  }, [mountedFresh, reload]);

  return { recipes, isLoading, loadError, reload };
}
