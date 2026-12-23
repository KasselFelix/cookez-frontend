// SessionExpiryHandler — signs the user out when the server refuses their
// token, and opens Home → Login with the "session expired" message.
//
// Rendered once, under ToastProvider: at the exit it hides the toast on
// screen, which belonged to the screen being left. It renders nothing.
//
// Only a refusal of the current token counts: one that arrives after the
// sign-out, or after the user signed in again, concerns a token that is no
// longer the app's. The token is read from the store when the refusal
// arrives (`store.getState()`), never from a value captured at render.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { useStore } from 'react-redux';

import { useToast } from '../../contexts/ToastProvider';
import { navigationRef, whenNavigationReady } from '../../modules/navigationRef';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { exitToLogin } from '../../modules/sessionNavigation';
import { signOut } from '../../modules/signOut';

/**
 * Whether a refusal concerns the session the app holds now. At startup the
 * store has no user yet: the refused token is the stored one, unless the
 * user signed in meanwhile.
 */
function isCurrent(store, { token, atStartup }) {
  const current = store.getState().user.value?.token;
  return current ? current === token : atStartup;
}

export default function SessionExpiryHandler() {
  const store = useStore();
  const { hide } = useToast();

  useEffect(
    () =>
      setSessionExpiryHandler(async (refusal) => {
        if (!isCurrent(store, refusal)) return;
        try {
          await whenNavigationReady();
          // The user may have signed out or in while the navigation started.
          if (!isCurrent(store, refusal)) return;
          await signOut({
            dispatch: store.dispatch,
            exit: () => {
              exitToLogin(navigationRef);
              hide();
            },
            force: true,
            // A sign-in may land while the storage is cleared (a slow refusal
            // at startup): that newer session stays.
            stillCurrent: () => isCurrent(store, refusal),
          });
          // Its token may have been removed with the refused one: put it back.
          const current = store.getState().user.value?.token;
          if (current && current !== refusal.token) {
            await AsyncStorage.setItem('userToken', current);
          }
        } catch (error) {
          console.error('session expiry:', error?.message);
        }
      }),
    [store, hide],
  );

  return null;
}
