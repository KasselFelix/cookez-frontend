// signOut — the one sign-out of the app: the Settings button and a session the
// server refused both come here, so they empty exactly the same things.
//
// Everything the app keeps of the account goes: the token on the phone, the
// offline recipe cache, the catalog request in flight and every slice the
// account filled. Otherwise the next account on the phone would see the data
// of the previous one.
//
// A single sign-out runs at a time: a refused session that arrives while the
// user is signing out by hand (or several refusals at once) does nothing more.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { forgetCatalogLoad } from './catalogLoad';
import { clearCache as clearRecipeCache } from './recipeCache';
import { setComments } from '../reducers/comment';
import { clearFollow } from '../reducers/follow';
import { clearIngredients } from '../reducers/ingredient';
import { clearNotifications } from '../reducers/notifications';
import { clearPantry } from '../reducers/pantry';
import { clearPicture } from '../reducers/picture';
import { clearRecipes } from '../reducers/recipe';
import { resetFilters } from '../reducers/recipeFilters';
import { clearScan } from '../reducers/scan';
import { removeUserToStore } from '../reducers/user';

let signingOut = false;

/**
 * Signs the user out: storage first, then `exit` (navigation), then the slices.
 *
 * `exit` runs before the slices are emptied: emptied first, they would show
 * the Dashboard and the profile, still mounted under the tabs, empty for a
 * moment.
 *
 * @param {object} options
 * @param {Function} options.dispatch - Redux dispatch
 * @param {() => void} options.exit - leaves the signed-in screens (a navigation reset)
 * @param {boolean} [options.force=false] - the server refused the token: a
 *   storage failure is logged and the sign-out goes on, since the session is
 *   dead anyway (the token left on the phone is refused again at the next
 *   start). By hand, a storage failure stops before anything changed.
 * @returns {Promise<boolean>} false when another sign-out was already running
 * @throws the storage error, when not forced
 */
export async function signOut({ dispatch, exit, force = false }) {
  if (signingOut) return false;
  signingOut = true;
  try {
    await clearStorage(force);
    forgetCatalogLoad();
    exit();
    dispatch(removeUserToStore());
    dispatch(clearIngredients());
    dispatch(clearRecipes());
    dispatch(setComments([]));
    dispatch(clearPicture());
    dispatch(clearFollow());
    dispatch(clearNotifications());
    dispatch(clearPantry());
    dispatch(clearScan());
    dispatch(resetFilters());
    return true;
  } finally {
    signingOut = false;
  }
}

// The token, then the recipe cache: awaited before the dispatches, so the
// screens that unmount meanwhile cannot leave the cache write dangling.
async function clearStorage(force) {
  for (const clear of [() => AsyncStorage.removeItem('userToken'), clearRecipeCache]) {
    try {
      await clear();
    } catch (error) {
      if (!force) throw error;
      console.warn('signOut: storage not cleared:', error?.message);
    }
  }
}
