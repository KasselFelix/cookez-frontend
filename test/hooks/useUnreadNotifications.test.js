// useUnreadNotifications: the bell count, asked on focus with the token in the
// header. Invisible to the user, a refused session still signs out.
import React from 'react';
import { Provider } from 'react-redux';
import { renderHook, waitFor } from '@testing-library/react-native';

import useUnreadNotifications from '../../hooks/useUnreadNotifications';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { makeStore } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

// Focus = mount here: the hook runs outside a navigator.
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useFocusEffect: (effect) => useEffect(effect, [effect]),
  };
});

const renderCount = (store) =>
  renderHook(() => useUnreadNotifications('tok-1'), {
    wrapper: ({ children }) => <Provider store={store}>{children}</Provider>,
  });

describe('useUnreadNotifications', () => {
  it('stores the unread count asked with the token in the header', async () => {
    global.fetch = jest.fn().mockResolvedValue(makeResponse({ result: true, unread: 3 }));
    const { result } = await renderCount(makeStore());

    await waitFor(() => expect(result.current).toBe(3));
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/notifications\?limit=1$/);
    expect(init.headers).toEqual({ Authorization: 'Bearer tok-1' });
  });

  it('reports a refused session and keeps the count', async () => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        makeResponse({ result: false, error: 'Invalid token' }, { status: 401, ok: false }),
      );
    const { result } = await renderCount(
      makeStore({ notifications: { value: { items: [], unread: 2 } } }),
    );

    await waitFor(() =>
      expect(onRefused).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false }),
    );
    expect(result.current).toBe(2);
  });
});
