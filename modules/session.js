import AsyncStorage from '@react-native-async-storage/async-storage';

import addressIp from './addressIp';
import { authHeaders, jsonAuthHeaders } from './authHeaders';
import { guardSession, isSessionRefusal, reportRefusedToken } from './sessionExpiry';
import { addUserToStore } from '../reducers/user';

/**
 * Fetches the user of a stored token through GET /users/me, token in the
 * Authorization header only.
 *
 * @param {string} token Session token kept on the phone.
 * @returns {Promise<{ status: 'ok', user: object } | { status: 'invalid' } | { status: 'error' }>}
 *   `ok`: the user, with the token put back (the route does not echo it);
 *   `invalid`: the server refused the token (a 401 with its error body);
 *   `error`: network or server failure, or a 401 that is not the server's
 *   (an HTML page): keep the token for the next launch.
 */
export async function fetchSessionUser(token) {
  try {
    const response = await fetch(`${addressIp}/users/me`, {
      headers: authHeaders(token),
    });
    if (await isSessionRefusal(response)) return { status: 'invalid' };
    const data = await response.json();
    if (data.result && data.user) return { status: 'ok', user: { ...data.user, token } };
    return { status: 'error' };
  } catch {
    return { status: 'error' };
  }
}

/**
 * At startup: signs the stored token back in, or reports it refused so the
 * user lands on the login screen with the "session expired" message (the
 * sign-out then removes it from the phone). A network or server failure
 * keeps it for the next launch.
 *
 * A user already in the store when the answer comes signed in by hand
 * meanwhile: their session wins, and nothing is done (their new token stays).
 *
 * @param {{ dispatch: Function, getState: Function }} store
 * @returns {Promise<void>}
 */
export async function restoreSession({ dispatch, getState }) {
  const token = await AsyncStorage.getItem('userToken');
  if (!token) return;
  const session = await fetchSessionUser(token);
  if (getState().user.value?.token) return;
  if (session.status === 'ok') dispatch(addUserToStore(session.user));
  else if (session.status === 'invalid') reportRefusedToken(token, { atStartup: true });
}

/**
 * Records a viewed recipe through POST /users/me/last-viewed. Best effort: a
 * failure never reaches the screen.
 *
 * @param {string} token Session token, sent in the Authorization header only.
 * @param {string} recipeId Viewed recipe.
 * @returns {Promise<void>}
 */
export async function recordRecipeView(token, recipeId) {
  try {
    // Invisible to the user, yet a refused session still signs out.
    await guardSession(
      token,
      fetch(`${addressIp}/users/me/last-viewed`, {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ recipeId }),
      }),
    );
  } catch {
    // Silent: the recently viewed list is a convenience.
  }
}
