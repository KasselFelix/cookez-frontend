import addressIp from './addressIp';
import { authHeaders } from './authHeaders';
import { guardSession } from './sessionExpiry';
import { setUnread } from '../reducers/notifications';

/**
 * Reads how many notifications the user has not read, for the bell of the
 * profile and the dot of its tab. Silent when it fails: the last count stays.
 *
 * @param {{ dispatch: Function, getState: Function }} store
 * @param {string | undefined} token none for a guest: nothing is asked
 * @returns {Promise<void>}
 */
export async function refreshUnread(store, token) {
  if (!token) return;
  const changesNow = () => store.getState().notifications.value.unreadChanges;
  const before = changesNow();
  try {
    // One notification comes with the count: the least the route gives.
    const res = await guardSession(
      token,
      fetch(`${addressIp}/notifications?limit=1`, { headers: authHeaders(token) }),
    );
    const { unread } = await res.json();
    if (typeof unread !== 'number') return;
    // Signed out since, or some were read meanwhile (the server may have counted
    // before it saved that): this count is out of date.
    if (store.getState().user.value?.token !== token || changesNow() !== before) return;
    store.dispatch(setUnread(unread));
  } catch {
    // The next focus, or the next return to the app, asks again.
  }
}
