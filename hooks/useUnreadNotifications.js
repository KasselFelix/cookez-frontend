// useUnreadNotifications — the unread count of the Profile bell, refreshed
// each time the screen takes the focus.
//
// The cron creates notifications while the app is open, but without a
// websocket there is no push channel: polling on focus is the cheapest way to
// keep the badge honest. limit=1 keeps the payload tiny.
import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';

import addressIp from '../modules/addressIp';
import { authHeaders } from '../modules/authHeaders';
import { guardSession } from '../modules/sessionExpiry';
import { setUnread } from '../reducers/notifications';

/**
 * @param {string|undefined} token - the signed-in user's token
 * @returns {number} the unread count stored in the notifications slice
 */
export default function useUnreadNotifications(token) {
  const dispatch = useDispatch();
  const unread = useSelector((state) => state.notifications?.value?.unread || 0);

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      let cancelled = false;
      (async () => {
        try {
          const res = await guardSession(
            token,
            fetch(`${addressIp}/notifications?limit=1`, {
              headers: authHeaders(token),
            }),
          );
          const data = await res.json();
          if (!cancelled && data?.result && typeof data.unread === 'number') {
            dispatch(setUnread(data.unread));
          }
        } catch {
          // Silent: the badge keeps its last known value.
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [token, dispatch]),
  );

  return unread;
}
