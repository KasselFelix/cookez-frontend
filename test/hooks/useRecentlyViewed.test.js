// useRecentlyViewed: the Dashboard's "recently viewed", asked on focus with
// the token in the header. Invisible to the user, a refused session still
// signs out.
import { renderHook, waitFor } from '@testing-library/react-native';

import useRecentlyViewed from '../../hooks/useRecentlyViewed';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { makeResponse } from '../mocks/api';

// Focus = mount here: the hook runs outside a navigator.
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useFocusEffect: (effect) => useEffect(effect, [effect]),
  };
});

const RECIPES = [{ _id: 'r1', name: 'Brownie' }];

describe('useRecentlyViewed', () => {
  it('lists the recipes asked with the token in the header', async () => {
    global.fetch = jest.fn().mockResolvedValue(makeResponse({ result: true, recipes: RECIPES }));
    const { result } = await renderHook(() => useRecentlyViewed('tok-1'));

    await waitFor(() => expect(result.current).toEqual(RECIPES));
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/last-viewed$/);
    expect(init.headers).toEqual({ Authorization: 'Bearer tok-1' });
  });

  it('reports a refused session', async () => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        makeResponse({ result: false, error: 'Invalid token' }, { status: 401, ok: false }),
      );
    const { result } = await renderHook(() => useRecentlyViewed('tok-1'));

    await waitFor(() =>
      expect(onRefused).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false }),
    );
    expect(result.current).toEqual([]);
  });
});
