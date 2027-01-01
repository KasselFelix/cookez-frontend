import addressIp from './addressIp';
import { authHeaders } from './authHeaders';
import { guardSession } from './sessionExpiry';
import { withTimeout } from './withTimeout';

/**
 * GET /users/me/following: the accounts the user follows.
 *
 * @param {string} token
 * @returns {Promise<{ username: string, image: string | null }[]>} in
 *   alphabetical order; throws without them, as with a server older than this
 *   route, which answers with an HTML page
 */
export function fetchFollowing(token) {
  return withTimeout(async (signal) => {
    const res = await guardSession(
      token,
      fetch(`${addressIp}/users/me/following`, { headers: authHeaders(token), signal }),
    );
    if (!res.ok) throw new Error(`the accounts followed could not be read (${res.status})`);
    return (await res.json()).following;
  });
}
