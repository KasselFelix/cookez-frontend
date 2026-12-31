import { useEffect } from 'react';
import { useSelector, useStore } from 'react-redux';

import { fetchFollowing } from '../modules/followingApi';
import { setFollowing } from '../reducers/follow';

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
    if (!token || isKnown) return;
    fetchFollowing(token)
      .then((accounts) => {
        // Not for the next account, signed in meanwhile.
        if (store.getState().user.value?.token !== token) return;
        store.dispatch(setFollowing(accounts.map((account) => account.username)));
      })
      .catch(() => {});
  }, [token, isKnown, store]);

  return useSelector((state) => {
    const { followingByUsername, pendingByUsername } = state.follow.value;
    // `true` and not only truthy: an account may be called "constructor".
    const pending = Object.hasOwn(pendingByUsername, username);
    return (pending ? pendingByUsername : followingByUsername)[username] === true;
  });
}
