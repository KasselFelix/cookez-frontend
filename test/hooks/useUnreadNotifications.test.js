// The unread count: asked on focus by the bell of the profile, and by the tab
// bar once signed in, each time the app comes back to the foreground, every
// minute while it stays there, and when the tab changes.
import React from 'react';
import { AppState } from 'react-native';
import { Provider } from 'react-redux';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useUnreadInForeground, useUnreadNotifications } from '../../hooks/useUnreadNotifications';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { markAllRead, setUnread } from '../../reducers/notifications';
import { addUserToStore, removeUserToStore } from '../../reducers/user';
import { makeUserState } from '../factories/user';
import { makeStore } from '../helpers/renderWithProviders';
import { makeResponse, mockFetchError } from '../mocks/api';

// Focus = mount here: the hook runs outside a navigator.
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useFocusEffect: (effect) => useEffect(effect, [effect]),
  };
});

const storeWith = (unread = 0, items = []) =>
  makeStore({
    user: makeUserState({ token: 'tok-1' }),
    notifications: { value: { items, unread, unreadChanges: 0 } },
  });
const render = (hook, store, options) =>
  renderHook(hook, {
    ...options,
    wrapper: ({ children }) => <Provider store={store}>{children}</Provider>,
  });
const count = (unread) => makeResponse({ result: true, unread });
// Keeps the answer until the test gives it.
const holdAnswer = () => {
  let settle;
  global.fetch.mockImplementationOnce(() => new Promise((resolve) => (settle = resolve)));
  return (unread) => act(async () => settle(count(unread)));
};

describe.each([
  ['useUnreadNotifications', () => useUnreadNotifications('tok-1')],
  ['useUnreadInForeground', () => useUnreadInForeground('Home')],
])('%s', (_name, hook) => {
  it('stores the unread count asked with the token in the header', async () => {
    global.fetch.mockResolvedValue(count(3));
    const { result } = await render(hook, storeWith());
    await waitFor(() => expect(result.current).toBe(3));
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/notifications\?limit=1$/);
    expect(init.headers).toEqual({ Authorization: 'Bearer tok-1' });
  });

  it('reports a refused session and keeps the count', async () => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    global.fetch.mockResolvedValue(
      makeResponse({ result: false, error: 'Invalid token' }, { status: 401, ok: false }),
    );
    const { result } = await render(hook, storeWith(2));
    await waitFor(() =>
      expect(onRefused).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false }),
    );
    expect(result.current).toBe(2);
  });

  it.each([
    ['without network', () => mockFetchError()],
    [
      'when the server fails',
      () => global.fetch.mockResolvedValue(makeResponse({ result: false })),
    ],
  ])('keeps the count %s', async (_label, fail) => {
    fail();
    const { result } = await render(hook, storeWith(2));
    await act(async () => {});
    expect(result.current).toBe(2);
  });

  it('does not bring back those read while the answer was on its way', async () => {
    const answer = holdAnswer();
    const store = storeWith(2);
    const { result } = await render(hook, store);
    await act(async () => store.dispatch(markAllRead()));
    await answer(2);
    expect(result.current).toBe(0);
  });

  // Counted by the server just before it saved them as read, answered just after.
  it('does not bring back those the server was saving as read when asked', async () => {
    const store = storeWith(2);
    store.dispatch(markAllRead());
    const answer = holdAnswer();
    const { result } = await render(hook, store);
    await act(async () => store.dispatch(setUnread(0)));
    await answer(2);
    expect(result.current).toBe(0);
  });

  it('leaves the count of a session out of the next one', async () => {
    const answer = holdAnswer();
    const store = storeWith();
    const { result } = await render(hook, store);
    global.fetch.mockResolvedValue(count(0));
    await act(async () => store.dispatch(addUserToStore({ username: 'zoe', token: 'other' })));
    await answer(5);
    expect(result.current).toBe(0);
  });
});

describe('useUnreadInForeground, over time', () => {
  let changeTo;
  let listeners;
  beforeEach(() => {
    listeners = new Set();
    changeTo = (state) => act(async () => listeners.forEach((listener) => listener(state)));
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('asks again when the app comes back, not when it leaves', async () => {
    global.fetch.mockResolvedValue(count(0));
    const { result } = await render(() => useUnreadInForeground('Home'), storeWith());
    await changeTo('inactive');
    await changeTo('background');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    global.fetch.mockResolvedValue(count(4));
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
    await changeTo('active');
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result.current).toBe(4);
  });

  it('asks nothing once signed out', async () => {
    global.fetch.mockResolvedValue(count(0));
    const store = storeWith();
    await render(() => useUnreadInForeground('Home'), store);
    await act(async () => store.dispatch(removeUserToStore()));
    expect(listeners.size).toBe(0);
    await changeTo('active');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  describe('every minute, and at each tab', () => {
    const pass = (ms) => act(async () => jest.advanceTimersByTime(ms));
    const renderOn = (tab, store) =>
      render(({ shown }) => useUnreadInForeground(shown), store, { initialProps: { shown: tab } });
    beforeEach(() => {
      jest.useFakeTimers();
      global.fetch.mockResolvedValue(count(0));
    });
    afterEach(() => jest.useRealTimers());

    it('shows what came while the app stayed open', async () => {
      const { result } = await renderOn('Home', storeWith());
      global.fetch.mockResolvedValue(count(1));
      await pass(59 * 1000);
      expect(result.current).toBe(0);
      await pass(1000);
      expect(result.current).toBe(1);
      await pass(60 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(3);
    });

    it('stops while the app is away, and counts the minute from its return', async () => {
      await renderOn('Home', storeWith());
      await pass(50 * 1000);
      await changeTo('background');
      await pass(10 * 60 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      await changeTo('active');
      expect(global.fetch).toHaveBeenCalledTimes(2);
      await pass(59 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(2);
      await pass(1000);
      expect(global.fetch).toHaveBeenCalledTimes(3);
    });

    it('stops once signed out, and once unmounted', async () => {
      const store = storeWith();
      const first = await renderOn('Home', store);
      await act(async () => store.dispatch(removeUserToStore()));
      await pass(5 * 60 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      await first.unmount();
      const second = await renderOn('Home', storeWith());
      await second.unmount();
      await pass(5 * 60 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('asks at a change of tab, half a minute apart at least', async () => {
      const { rerender } = await renderOn('Home', storeWith());
      await rerender({ shown: 'Comment' });
      expect(global.fetch).toHaveBeenCalledTimes(1);
      await pass(30 * 1000);
      await rerender({ shown: 'Home' });
      expect(global.fetch).toHaveBeenCalledTimes(2);
      await rerender({ shown: 'Comment' });
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('leaves the profile ask by itself', async () => {
      const { rerender } = await renderOn('Home', storeWith());
      await pass(30 * 1000);
      await rerender({ shown: 'Profile' });
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('asks once for two tab bars, a minute after the last request of either', async () => {
      const store = storeWith();
      await renderOn('Home', store);
      await pass(20 * 1000);
      await renderOn('Home', store);
      await pass(39 * 1000);
      const before = global.fetch.mock.calls.length;
      await pass(5 * 60 * 1000);
      expect(global.fetch.mock.calls.length - before).toBe(5);
      const atReturn = global.fetch.mock.calls.length;
      await pass(5 * 1000);
      await changeTo('background');
      await changeTo('active');
      expect(global.fetch).toHaveBeenCalledTimes(atReturn + 1);
    });

    it('holds back ten minutes once the server has had too many requests', async () => {
      global.fetch.mockResolvedValue(makeResponse({}, { status: 429, ok: false }));
      const { rerender } = await renderOn('Home', storeWith());
      global.fetch.mockResolvedValue(count(2));
      await rerender({ shown: 'Comment' });
      await changeTo('active');
      await pass(9 * 60 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      await pass(60 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('holds back too when the profile opens, or another account signs in', async () => {
      global.fetch.mockResolvedValue(makeResponse({}, { status: 429, ok: false }));
      const store = storeWith();
      await renderOn('Home', store);
      global.fetch.mockResolvedValue(count(2));
      await pass(60 * 1000);
      await render(() => useUnreadNotifications('tok-1'), store);
      await act(async () => store.dispatch(addUserToStore({ username: 'zoe', token: 'other' })));
      await pass(8 * 60 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('ends the pause when the clock of the phone is set back', async () => {
      global.fetch.mockResolvedValue(makeResponse({}, { status: 429, ok: false }));
      await renderOn('Home', storeWith());
      jest.setSystemTime(Date.now() - 24 * 60 * 60 * 1000);
      await pass(60 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('goes on after the clock of the phone is set back', async () => {
      await renderOn('Home', storeWith());
      jest.setSystemTime(Date.now() - 24 * 60 * 60 * 1000);
      await pass(60 * 1000);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('asks for the next account at once', async () => {
      const store = storeWith();
      await renderOn('Home', store);
      await act(async () => store.dispatch(addUserToStore({ username: 'zoe', token: 'other' })));
      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(global.fetch.mock.calls[1][1].headers).toEqual({ Authorization: 'Bearer other' });
    });
  });
});
