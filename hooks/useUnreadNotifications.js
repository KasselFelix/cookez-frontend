import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector, useStore } from 'react-redux';

import { refreshUnread } from '../modules/unreadNotifications';

const useUnread = () => useSelector((state) => state.notifications.value.unread);

/**
 * The unread count of the bell of the profile, read again each time the screen
 * takes the focus: nothing tells the app that a notification has come.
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
 * then each time the app comes back to the foreground.
 *
 * @returns {number}
 */
export function useUnreadInForeground() {
  const store = useStore();
  const token = useSelector((state) => state.user.value?.token);
  useEffect(() => {
    refreshUnread(store, token);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshUnread(store, token);
    });
    return () => subscription.remove();
  }, [store, token]);
  return useUnread();
}
