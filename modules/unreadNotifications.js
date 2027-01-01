import addressIp from './addressIp';
import { authHeaders } from './authHeaders';
import { guardSession } from './sessionExpiry';
import { setUnread } from '../reducers/notifications';

// The server counts the requests of a connection over ten minutes. Refused for
// having sent too many, nothing asks for the count until that time has passed,
// whoever is signed in.
const PAUSE_MS = 10 * 60 * 1000;
const pausedUntil = new WeakMap();

function isPaused(store) {
  const left = (pausedUntil.get(store) ?? 0) - Date.now();
  // More than a whole pause left: the clock of the phone was set back.
  return left > 0 && left <= PAUSE_MS;
}

// When each store last asked, and for which session.
const lastAsked = new WeakMap();

/**
 * Reads how many notifications the user has not read, for the bell of the
 * profile and the dot of its tab. Silent when it fails: the last count stays.
 *
 * @param {{ dispatch: Function, getState: Function }} store
 * @param {string | undefined} token none for a guest: nothing is asked
 * @returns {Promise<void>}
 */
export async function refreshUnread(store, token) {
  if (!token || isPaused(store)) return;
  const changesNow = () => store.getState().notifications.value.unreadChanges;
  const before = changesNow();
  lastAsked.set(store, { token, at: Date.now() });
  try {
    // One notification comes with the count: the least the route gives.
    const res = await guardSession(
      token,
      fetch(`${addressIp}/notifications?limit=1`, { headers: authHeaders(token) }),
    );
    if (res.status === 429) pausedUntil.set(store, Date.now() + PAUSE_MS);
    const { unread } = await res.json();
    if (typeof unread !== 'number') return;
    // Signed out since, or some were read meanwhile (the server may have counted
    // before it saved that): this count is out of date.
    if (store.getState().user.value?.token !== token || changesNow() !== before) return;
    store.dispatch(setUnread(unread));
  } catch {
    // The next minute, the next tab or the next return to the app asks again.
  }
}

/**
 * How long ago this session asked, in milliseconds: Infinity when it never did, 0
 * while the server wants no more requests.
 *
 * @param {object} store
 * @param {string | undefined} token
 * @returns {number}
 */
export function unreadAge(store, token) {
  if (isPaused(store)) return 0;
  const last = lastAsked.get(store);
  const age = last?.token === token ? Date.now() - last.at : Infinity;
  // Asked in the future: the clock of the phone was set back.
  return age < 0 ? Infinity : age;
}

/**
 * The same as refreshUnread, unless this session asked less than `minAge`
 * milliseconds ago.
 *
 * @param {{ dispatch: Function, getState: Function }} store
 * @param {string | undefined} token
 * @param {number} minAge
 * @returns {Promise<void>}
 */
export async function refreshUnreadIfOlder(store, token, minAge) {
  if (unreadAge(store, token) >= minAge) await refreshUnread(store, token);
}
