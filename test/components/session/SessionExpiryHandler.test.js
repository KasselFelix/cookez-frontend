// SessionExpiryHandler: the first refusal of the current token signs out and
// opens Home → Login with the message; a refusal of another token, a second
// refusal and a refusal that comes before the navigation is ready do not
// break that.
import React, { useEffect } from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, screen, waitFor } from '@testing-library/react-native';

import SessionExpiryHandler from '../../../components/session/SessionExpiryHandler';
import { useToast } from '../../../contexts/ToastProvider';
import { reportRefusedToken } from '../../../modules/sessionExpiry';
import { addUserToStore } from '../../../reducers/user';
import { makeLoggedOutUserState, makeUserState } from '../../factories/user';
import { renderWithProviders } from '../../helpers/renderWithProviders';

// The root navigation, ready or not as the test says.
const mockNav = { ready: true, waiting: [], reset: jest.fn() };
jest.mock('../../../modules/navigationRef', () => ({
  navigationRef: { reset: (...args) => mockNav.reset(...args) },
  whenNavigationReady: () =>
    mockNav.ready ? Promise.resolve() : new Promise((resolve) => mockNav.waiting.push(resolve)),
}));

const TO_LOGIN = {
  index: 1,
  routes: [{ name: 'Home' }, { name: 'Login', params: { sessionExpired: true } }],
};

const { setImmediate: realSetImmediate } = jest.requireActual('timers');
async function flush() {
  await act(async () => {
    for (let turn = 0; turn < 5; turn += 1) {
      await new Promise((resolve) => realSetImmediate(resolve));
    }
  });
}

// The toast a screen showed just before the refusal.
function ToastOnMount() {
  const { show } = useToast();
  useEffect(() => {
    show({ type: 'error', message: 'Screen error' });
  }, [show]);
  return null;
}

function renderHandler(user = makeUserState({ token: 'tok-1' }), extra = null) {
  return renderWithProviders(
    <>
      <SessionExpiryHandler />
      {extra}
      <Text>mounted</Text>
    </>,
    { preloadedState: { user, locale: { value: { lang: 'en' } } }, withNavigation: false },
  );
}

beforeEach(async () => {
  mockNav.ready = true;
  mockNav.waiting = [];
  mockNav.reset.mockReset();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('userToken', 'tok-1');
});

describe('SessionExpiryHandler', () => {
  it('signs out once for two refusals and opens Home → Login', async () => {
    const { store } = await renderHandler();

    reportRefusedToken('tok-1');
    reportRefusedToken('tok-1');

    await waitFor(() => expect(mockNav.reset).toHaveBeenCalled());
    await flush();
    expect(mockNav.reset).toHaveBeenCalledTimes(1);
    expect(mockNav.reset).toHaveBeenCalledWith(TO_LOGIN);
    expect(store.getState().user.value.token).toBeNull();
    expect(await AsyncStorage.getItem('userToken')).toBeNull();
  });

  it('ignores a refusal of an older token', async () => {
    const { store } = await renderHandler(makeUserState({ token: 'tok-2' }));

    reportRefusedToken('tok-1');
    await flush();

    expect(mockNav.reset).not.toHaveBeenCalled();
    expect(store.getState().user.value.token).toBe('tok-2');
  });

  it('ignores a refusal that comes after the sign-out', async () => {
    await renderHandler(makeLoggedOutUserState());

    reportRefusedToken('tok-1');
    await flush();

    expect(mockNav.reset).not.toHaveBeenCalled();
  });

  it('handles a refusal reported before it mounted', async () => {
    reportRefusedToken('tok-1');
    const { store } = await renderHandler();

    await waitFor(() => expect(mockNav.reset).toHaveBeenCalledWith(TO_LOGIN));
    expect(store.getState().user.value.token).toBeNull();
  });

  it('waits for the navigation to be ready', async () => {
    mockNav.ready = false;
    const { store } = await renderHandler();

    reportRefusedToken('tok-1');
    await flush();
    expect(mockNav.reset).not.toHaveBeenCalled();
    expect(store.getState().user.value.token).toBe('tok-1');

    mockNav.waiting.forEach((resolve) => resolve());
    await waitFor(() => expect(mockNav.reset).toHaveBeenCalledWith(TO_LOGIN));
    expect(store.getState().user.value.token).toBeNull();
  });

  it('at startup, signs out the stored token while no user is in the store', async () => {
    await renderHandler(makeLoggedOutUserState());

    reportRefusedToken('tok-1', { atStartup: true });

    await waitFor(() => expect(mockNav.reset).toHaveBeenCalledWith(TO_LOGIN));
    expect(await AsyncStorage.getItem('userToken')).toBeNull();
  });

  it('at startup, ignores the refusal once the user signed in by hand', async () => {
    await AsyncStorage.setItem('userToken', 'tok-2');
    const { store } = await renderHandler(makeUserState({ token: 'tok-2' }));

    reportRefusedToken('tok-1', { atStartup: true });
    await flush();

    expect(mockNav.reset).not.toHaveBeenCalled();
    expect(store.getState().user.value.token).toBe('tok-2');
    expect(await AsyncStorage.getItem('userToken')).toBe('tok-2');
  });

  // A slow refusal at startup: the user signs in while the refused token is
  // being removed. The new session stays, stored and in the store.
  it('at startup, keeps a session signed in while the storage is cleared', async () => {
    const { store } = await renderHandler(makeLoggedOutUserState());
    let releaseRemoval;
    const realRemove = AsyncStorage.removeItem;
    jest.spyOn(AsyncStorage, 'removeItem').mockImplementationOnce(
      (key) =>
        new Promise((resolve) => {
          releaseRemoval = () => resolve(realRemove(key));
        }),
    );

    reportRefusedToken('tok-1', { atStartup: true });
    await waitFor(() => expect(releaseRemoval).toBeDefined());
    // SignIn: the token is stored, then the user enters the store.
    await AsyncStorage.setItem('userToken', 'tok-2');
    await act(async () => {
      store.dispatch(addUserToStore(makeUserState({ token: 'tok-2' }).value));
    });
    releaseRemoval();
    await flush();

    expect(mockNav.reset).not.toHaveBeenCalled();
    expect(store.getState().user.value.token).toBe('tok-2');
    expect(await AsyncStorage.getItem('userToken')).toBe('tok-2');
    jest.restoreAllMocks();
  });

  it('hides the toast the screen left showed', async () => {
    await renderHandler(undefined, <ToastOnMount />);
    expect(await screen.findByText('Screen error')).toBeTruthy();

    reportRefusedToken('tok-1');

    await waitFor(() => expect(screen.queryByText('Screen error')).toBeNull());
    expect(mockNav.reset).toHaveBeenCalledWith(TO_LOGIN);
  });
});
