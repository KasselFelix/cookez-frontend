import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector, useStore } from 'react-redux';

import { refreshUnread, refreshUnreadIfOlder } from '../modules/unreadNotifications';

// Nothing tells the app that a notification has come: it asks. A firewall counts
// the requests of each internet connection (120 in 10 minutes), shared by every
// phone behind it, hence the pace.
const ASK_EVERY_MS = 60 * 1000;
const TAB_GAP_MS = 10 * 1000;

const useUnread = () => useSelector((state) => state.notifications.value.unread);

/**
 * The unread count of the bell of the profile, read again each time the screen
 * takes the focus.
 *
 * @param {string | undefined} token the signed-in user's token
 * @returns {number}
 */
export function useUnreadNotifications(token) {
  const store = useStore();
  useFocusEffect(
    useCallback(() => {
      refreshUnread(store, token);
    }, [store, token]),
  );
  return useUnread();
}

/**
 * The same count for the tab bar, which is always there: read once signed in,
 * each time the app comes back to the foreground, every minute while it stays
 * there, and when the tab changes.
 *
 * @param {string} tab the name of the tab shown
 * @returns {number}
 */
export function useUnreadInForeground(tab) {
  const store = useStore();
  const token = useSelector((state) => state.user.value?.token);
  useEffect(() => {
    if (!token) return undefined;
    let timer;
    const start = () => {
      clearInterval(timer);
      refreshUnread(store, token);
      timer = setInterval(() => refreshUnread(store, token), ASK_EVERY_MS);
    };
    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
      else clearInterval(timer);
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [store, token]);
  useEffect(() => {
    // The profile asks by itself when it takes the focus (useUnreadNotifications).
    if (token && tab !== 'Profile') refreshUnreadIfOlder(store, token, TAB_GAP_MS);
  }, [store, token, tab]);
  return useUnread();
}
