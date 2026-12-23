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

// The sign-out under way, if any.
let running = null;

/**
 * Signs the user out: storage first, then `exit` (navigation), then the slices.
 *
 * `exit` runs before the slices are emptied: emptied first, they would show
 * the Dashboard and the profile, still mounted under the tabs, empty for a
 * moment.
 *
 * One at a time. A refused session (`force`) that comes during another
 * sign-out waits for it, then signs out itself if the session is still the
 * refused one: a sign-out by hand that failed must not leave a dead session
 * whose every call is abandoned.
 *
 * @param {object} options
 * @param {Function} options.dispatch - Redux dispatch
 * @param {() => void} options.exit - leaves the signed-in screens (a navigation reset)
 * @param {boolean} [options.force=false] - the server refused the token: a
 *   storage failure is logged and the sign-out goes on, since the session is
 *   dead anyway (the token left on the phone is refused again at the next
 *   start). By hand, a storage failure stops before anything changed.
 * @param {() => boolean} [options.stillCurrent] - whether the refused session
 *   is still the app's: checked after a sign-out it waited for, and once the
 *   storage is cleared (a sign-in may land meanwhile, which must not be
 *   signed out)
 * @returns {Promise<boolean>} true when this call signed out
 * @throws the storage error, when not forced
 */
export async function signOut(options) {
  if (running) {
    if (!options.force) return false;
    await running.catch(() => {});
    return options.stillCurrent?.() ? signOut(options) : false;
  }
  running = run(options);
  try {
    return await running;
  } finally {
    running = null;
  }
}

async function run({ dispatch, exit, force = false, stillCurrent }) {
  await clearStorage(force);
  if (stillCurrent && !stillCurrent()) return false;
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
