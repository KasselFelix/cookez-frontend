import { useEffect } from 'react';
import { useSelector, useStore } from 'react-redux';

import { fetchFollowing } from '../modules/followingApi';
import { setFollowing } from '../reducers/follow';

/**
 * Reads from the server the accounts the user follows, unless this session has
 * them already. Silent when it fails: what is known stays.
 *
 * @param {{ dispatch: Function, getState: Function }} store
 * @param {string | undefined} token none for a guest: nothing is asked
 * @returns {Promise<void>}
 */
export async function loadFollowing(store, token) {
  if (!token || store.getState().follow.value.isKnown) return;
  try {
    const accounts = await fetchFollowing(token);
    // Not for the next account, signed in meanwhile.
    if (store.getState().user.value?.token !== token) return;
    store.dispatch(setFollowing(accounts.map((account) => account.username)));
  } catch {
    // The next screen that asks, or Retry, tries again.
  }
}

/**
 * Whether the user follows an account. The accounts they follow are read from
 * the server once per session, when a screen first asks. Until then, and if it
 * fails, only what they did since the app started is known; the next screen
 * that asks tries again.
 *
 * @param {string | undefined} username
 * @returns {boolean}
 */
export default function useIsFollowing(username) {
  const store = useStore();
  const token = useSelector((state) => state.user.value?.token);
  const isKnown = useSelector((state) => state.follow.value.isKnown);

  useEffect(() => {
    if (!isKnown) loadFollowing(store, token);
  }, [token, isKnown, store]);

  return useSelector((state) => {
    const { followingByUsername, pendingByUsername } = state.follow.value;
    // `true` and not only truthy: an account may be called "constructor".
    const pending = Object.hasOwn(pendingByUsername, username);
    return (pending ? pendingByUsername : followingByUsername)[username] === true;
  });
}
