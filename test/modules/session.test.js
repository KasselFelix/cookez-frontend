// The session token goes in the Authorization header only, and the
// auto-login reports a stored token refused on the server's 401 only.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { fetchSessionUser, recordRecipeView, restoreSession } from '../../modules/session';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { addUserToStore } from '../../reducers/user';
import { expectPending } from '../helpers/pending';
import { makeStore } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

const respond = (status, body) =>
  Promise.resolve(makeResponse(body, { status, ok: status >= 200 && status < 300 }));

beforeEach(() => {
  global.fetch = jest.fn();
});

afterEach(() => {
  delete global.fetch;
});

describe('fetchSessionUser', () => {
  it('calls GET /users/me with the token in the header, not the URL', async () => {
    global.fetch.mockReturnValue(respond(200, { result: true, user: { username: 'cook' } }));
    await fetchSessionUser('stored-token');
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me$/);
    expect(url).not.toContain('stored-token');
    expect(init.headers.Authorization).toBe('Bearer stored-token');
  });

  it('puts the stored token back on the user, since the route does not echo it', async () => {
    global.fetch.mockReturnValue(respond(200, { result: true, user: { username: 'cook' } }));
    expect(await fetchSessionUser('stored-token')).toEqual({
      status: 'ok',
      user: { username: 'cook', token: 'stored-token' },
    });
  });

  it('reports an unknown token on a 401', async () => {
    global.fetch.mockReturnValue(respond(401, { result: false, error: 'Invalid token' }));
    expect(await fetchSessionUser('stale')).toEqual({ status: 'invalid' });
  });

  it.each([
    ['a server failure', () => respond(500, { result: false, error: 'Internal server error' })],
    ['a backend without the route', () => respond(404, {})],
    [
      'a non-JSON error page',
      () => Promise.resolve({ status: 502, json: () => Promise.reject(new Error('html')) }),
    ],
    ['a network failure', () => Promise.reject(new Error('offline'))],
    [
      'a 401 page that is not the server (proxy, Vercel preview)',
      () =>
        Promise.resolve({
          status: 401,
          clone: () => ({ json: () => Promise.reject(new Error('html')) }),
          json: () => Promise.reject(new Error('html')),
        }),
    ],
  ])('keeps the token on %s', async (_label, reply) => {
    global.fetch.mockImplementation(reply);
    expect(await fetchSessionUser('stored-token')).toEqual({ status: 'error' });
  });
});

describe('restoreSession', () => {
  let refusals;

  beforeEach(async () => {
    await AsyncStorage.clear();
    refusals = [];
    setSessionExpiryHandler((refusal) => refusals.push(refusal));
  });

  it('signs the stored token back in', async () => {
    await AsyncStorage.setItem('userToken', 'stored-token');
    global.fetch.mockReturnValue(respond(200, { result: true, user: { username: 'cook' } }));
    const store = makeStore();

    await restoreSession(store);

    expect(store.getState().user.value).toEqual({ username: 'cook', token: 'stored-token' });
    expect(refusals).toEqual([]);
  });

  it('reports a refused token at startup, and leaves its removal to the sign-out', async () => {
    await AsyncStorage.setItem('userToken', 'stale');
    global.fetch.mockReturnValue(respond(401, { result: false, error: 'Invalid token' }));

    await restoreSession(makeStore());

    expect(refusals).toEqual([{ token: 'stale', atStartup: true }]);
    expect(await AsyncStorage.getItem('userToken')).toBe('stale');
  });

  it('keeps the token and reports nothing on a network failure', async () => {
    await AsyncStorage.setItem('userToken', 'stored-token');
    global.fetch.mockReturnValue(Promise.reject(new Error('offline')));
    const store = makeStore();

    await restoreSession(store);

    expect(refusals).toEqual([]);
    expect(store.getState().user.value.token).toBeNull();
    expect(await AsyncStorage.getItem('userToken')).toBe('stored-token');
  });

  it('does nothing without a stored token', async () => {
    await restoreSession(makeStore());
    expect(global.fetch).not.toHaveBeenCalled();
  });

  // The user signed in by hand while GET /users/me was in flight.
  function signInDuring(store, reply) {
    global.fetch.mockImplementation(() => {
      store.dispatch(addUserToStore({ username: 'fresh', token: 'new-token' }));
      return reply();
    });
  }

  it('reports nothing and keeps the new token when the user signed in meanwhile', async () => {
    await AsyncStorage.setItem('userToken', 'stale');
    const store = makeStore();
    signInDuring(store, () => {
      // The sign-in stored its own token.
      AsyncStorage.setItem('userToken', 'new-token');
      return respond(401, { result: false, error: 'Invalid token' });
    });

    await restoreSession(store);

    expect(refusals).toEqual([]);
    expect(store.getState().user.value.token).toBe('new-token');
    expect(await AsyncStorage.getItem('userToken')).toBe('new-token');
  });

  it('does not overwrite a sign-in made meanwhile with the older session', async () => {
    await AsyncStorage.setItem('userToken', 'stored-token');
    const store = makeStore();
    signInDuring(store, () => respond(200, { result: true, user: { username: 'cook' } }));

    await restoreSession(store);

    expect(store.getState().user.value).toEqual({ username: 'fresh', token: 'new-token' });
  });
});

describe('recordRecipeView', () => {
  it('posts the recipe id with the token in the header, never in the body', async () => {
    global.fetch.mockReturnValue(respond(200, { result: true }));
    await recordRecipeView('stored-token', 'recipe-1');
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/last-viewed$/);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer stored-token');
    expect(JSON.parse(init.body)).toEqual({ recipeId: 'recipe-1' });
  });

  it('swallows a network failure', async () => {
    global.fetch.mockReturnValue(Promise.reject(new Error('offline')));
    await expect(recordRecipeView('stored-token', 'recipe-1')).resolves.toBeUndefined();
  });

  it('reports a refused session, though the call is invisible', async () => {
    const refusals = [];
    setSessionExpiryHandler((refusal) => refusals.push(refusal));
    global.fetch.mockReturnValue(respond(401, { result: false, error: 'Invalid token' }));

    await expectPending(recordRecipeView('stale', 'recipe-1'));
    expect(refusals).toEqual([{ token: 'stale', atStartup: false }]);
  });
});
