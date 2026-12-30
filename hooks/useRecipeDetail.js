import { useEffect, useState } from 'react';
import { useSelector, useStore } from 'react-redux';

import { fetchRecipeDetail } from '../modules/recipesApi';
import { hasComment, isMarkedFor, isRecipeComplete, socialPart } from '../modules/recipeDetail';
import { filtersKey } from '../modules/userFilters';
import { withTimeout } from '../modules/withTimeout';
import { setRecipeDetail } from '../reducers/recipe';

const logFailure = (error) => {
  console.error('fetchRecipeDetail failed:', error?.message);
  return false;
};

/**
 * Keeps the recipe on screen complete, from GET /recipes/detail/:id.
 *
 * Opened from the Dashboard, a profile or the comments tab, a recipe lacks its
 * populated ingredients (kcal pill, units, shopping list) or its comments: it
 * is loaded once and merged into the slice. A recipe from ResultScreen is
 * already complete and keeps its search-only fields. It is loaded again when
 * its ingredients were marked for other allergies or diets than the user's:
 * opened as a guest before signing in, or before they changed them.
 *
 * Opened on a comment that it does not have yet, a complete recipe is loaded
 * again too, once.
 *
 * @param {object} recipe the one on screen, from the slice if it is there
 * @param {string | null} [commentId] the comment it is opened on
 * @returns {{
 *   isMarked: boolean,
 *   isLoading: boolean,
 *   loadAgain: () => void,
 *   refresh: () => Promise<boolean>,
 * }} `isMarked`: its ingredients carry the marks of the user's allergies and
 *   diets; `loadAgain`: after a load that failed; `refresh`: what others wrote
 *   on it since, or all of it while it is incomplete, false when it fails
 */
export default function useRecipeDetail(recipe, commentId = null) {
  const store = useStore();
  const token = useSelector((state) => state.user.value?.token);
  const key = useSelector((state) => filtersKey(state.user.value));
  const recipeId = recipe?._id;
  const isMarked = isMarkedFor(recipe, key);
  // At the opening only: deleted later, that comment is not to be asked for.
  const [lacksComment] = useState(() => commentId !== null && !hasComment(recipe, commentId));
  const needsDetail =
    Boolean(recipeId) && (lacksComment || !(isRecipeComplete(recipe) && isMarked));

  const storedRecipe = () => store.getState().recipe.value.find(({ _id }) => _id === recipeId);

  const load = async (signal) => {
    const votesBefore = storedRecipe()?.votes;
    const detail = await fetchRecipeDetail({ token, recipeId, signal });
    if (!detail || signal.aborted) return false;

    const stored = storedRecipe();
    // Rated while the answer was on its way: that answer would undo it.
    const isRated = stored && stored.votes !== votesBefore;
    const { votes, ...rest } = detail.recipe;
    const loaded = isRated ? rest : detail.recipe;

    const keyNow = filtersKey(store.getState().user.value);
    if (isRecipeComplete(stored) && isMarkedFor(stored, keyNow)) {
      store.dispatch(setRecipeDetail(socialPart(loaded)));
    } else if (keyNow === key) {
      // Loaded for other allergies, or for an account signed out since, it goes
      // nowhere: the recipe is loaded again for the new ones.
      //
      // Without the server's word on the marks, no key: the recipe shows, the
      // shopping list stays hidden for a user who excludes something.
      const _filtersKey = detail.isMarked ? key : undefined;
      store.dispatch(setRecipeDetail({ ...loaded, _filtersKey }));
    }
    return true;
  };

  // One more each time it is asked for again, after a load that failed.
  const [attempt, setAttempt] = useState(0);
  const request = `${recipeId} ${key} ${attempt}`;
  const [ended, setEnded] = useState(null);
  const isLoading = needsDetail && ended !== request;
  useEffect(() => {
    if (!needsDetail) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    load(signal)
      // React Native rejects an aborted request with its own error ("Fetch
      // request has been canceled"), not always an AbortError.
      .catch((error) => !signal.aborted && logFailure(error))
      .finally(() => {
        if (!signal.aborted) setEnded(request);
      });
    return () => controller.abort();
    // Once per opened recipe and set of filters: a failed load is not retried
    // in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const loadAgain = () => setAttempt((count) => count + 1);
  const refresh = () => withTimeout(load).catch(logFailure);

  return { isMarked, isLoading, loadAgain, refresh };
}
