// catalogLoad: one GET /recipes/all at a time for the whole app (the boot load
// and the Dashboard's), and how long a loaded catalog stays fresh.
import {
  CATALOG_FRESH_MS,
  CATALOG_TIMEOUT_MS,
  GUEST_CATALOG_KEY,
  catalogKey,
  forgetCatalogLoad,
  isCatalogFresh,
  loadCatalog,
} from '../../modules/catalogLoad';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { signOut } from '../../modules/signOut';
import { selectCatalogRecipes, setCatalogRecipes } from '../../reducers/recipe';
import { addUserToStore } from '../../reducers/user';
import { makeStore } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

const RECIPES = [
  { _id: 'r1', name: 'One', comments: [] },
  { _id: 'r2', name: 'Two', comments: [] },
];

let answers;

beforeEach(() => {
  answers = [];
  global.fetch = jest.fn(() => new Promise((resolve) => answers.push(resolve)));
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  delete global.fetch;
  console.error.mockRestore();
});

describe('loadCatalog', () => {
  it('shares the request in flight between callers', async () => {
    const store = makeStore();
    const boot = store.dispatch(loadCatalog);
    const dashboard = store.dispatch(loadCatalog);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/recipes\/all$/);
    answers[0](makeResponse({ result: true, recipes: RECIPES }));

    await expect(boot).resolves.toBe('loaded');
    await expect(dashboard).resolves.toBe('loaded');
    expect(selectCatalogRecipes(store.getState()).map((r) => r._id)).toEqual(['r1', 'r2']);
    expect(typeof store.getState().recipe.catalogLoadedAt).toBe('number');
  });

  it('sends a new request once the previous one has ended', async () => {
    const store = makeStore();
    const first = store.dispatch(loadCatalog);
    answers[0](makeResponse({ result: true, recipes: RECIPES }));
    await first;

    const second = store.dispatch(loadCatalog);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    answers[1](makeResponse({ result: true, recipes: RECIPES }));
    await expect(second).resolves.toBe('loaded');
  });

  it('answers empty on 200 { result: false } and keeps the catalog loaded', async () => {
    const store = makeStore();
    const first = store.dispatch(loadCatalog);
    answers[0](makeResponse({ result: true, recipes: RECIPES }));
    await first;

    const second = store.dispatch(loadCatalog);
    answers[1](makeResponse({ result: false }));
    await expect(second).resolves.toBe('empty');
    expect(selectCatalogRecipes(store.getState())).toHaveLength(2);
  });

  it('answers error on a failed status or a network failure, without rejecting', async () => {
    const store = makeStore();
    const refused = store.dispatch(loadCatalog);
    answers[0](makeResponse({ error: 'Too many requests' }, { status: 429, ok: false }));
    await expect(refused).resolves.toBe('error');

    global.fetch.mockImplementationOnce(() => Promise.reject(new Error('Network request failed')));
    await expect(store.dispatch(loadCatalog)).resolves.toBe('error');
    expect(store.getState().recipe.catalogLoadedAt).toBeNull();
  });

  it('sends a new request after forgetCatalogLoad (sign-out) instead of joining', async () => {
    const store = makeStore();
    const forgotten = store.dispatch(loadCatalog);
    forgetCatalogLoad();

    const next = store.dispatch(loadCatalog);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    answers[1](makeResponse({ result: true, recipes: RECIPES }));
    await expect(next).resolves.toBe('loaded');
    answers[0](makeResponse({ result: true, recipes: RECIPES }));
    await forgotten;
  });
});

describe('catalog of a user', () => {
  const USER = {
    _id: 'u1',
    token: 'tok-1',
    dietRestrictions: ['no_pork', 'gluten_free'],
    settings: { allergy: ['nuts', 'eggs'] },
  };
  const signedIn = (user = USER) => makeStore({ user: { value: user } });

  it('keys a guest as anon, and a user by id, sorted diets and allergies', () => {
    expect(catalogKey(null)).toBe(GUEST_CATALOG_KEY);
    expect(catalogKey({ _id: 'u1' })).toBe(GUEST_CATALOG_KEY);
    expect(catalogKey(USER)).toBe(
      JSON.stringify(['u1', ['gluten_free', 'no_pork'], ['eggs', 'nuts']]),
    );
    expect(catalogKey({ ...USER, dietRestrictions: ['gluten_free', 'no_pork'] })).toBe(
      catalogKey(USER),
    );
    expect(catalogKey({ ...USER, dietRestrictions: [] })).not.toBe(catalogKey(USER));
  });

  it('sends the token, and stores the catalog under the user key', async () => {
    const store = signedIn();
    const load = store.dispatch(loadCatalog);
    expect(global.fetch.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer tok-1' });
    answers[0](makeResponse({ result: true, isLogged: true, recipes: RECIPES }));
    await expect(load).resolves.toBe('loaded');
    expect(store.getState().recipe.catalogKey).toBe(catalogKey(USER));
  });

  it('sends no header for a guest', async () => {
    const store = makeStore();
    const load = store.dispatch(loadCatalog);
    expect(global.fetch.mock.calls[0][1].headers).toEqual({});
    answers[0](makeResponse({ result: true, isLogged: false, recipes: RECIPES }));
    await expect(load).resolves.toBe('loaded');
    expect(store.getState().recipe.catalogKey).toBe(GUEST_CATALOG_KEY);
  });

  it('does not share a request between two keys', async () => {
    const store = makeStore();
    const guest = store.dispatch(loadCatalog);
    store.dispatch(addUserToStore(USER));
    const user = store.dispatch(loadCatalog);
    expect(global.fetch).toHaveBeenCalledTimes(2);

    answers[1](makeResponse({ result: true, isLogged: true, recipes: RECIPES }));
    await expect(user).resolves.toBe('loaded');
    // The guest answer comes after the sign-in: it is no longer the user's.
    answers[0](makeResponse({ result: true, isLogged: false, recipes: [RECIPES[0]] }));
    await expect(guest).resolves.toBe('stale');
    expect(store.getState().recipe.catalogKey).toBe(catalogKey(USER));
    expect(selectCatalogRecipes(store.getState())).toHaveLength(2);
  });

  it('answers stale, not error, when a request fails after the key changed', async () => {
    const store = makeStore();
    const guest = store.dispatch(loadCatalog);
    store.dispatch(addUserToStore(USER));
    answers[0](Promise.reject(new Error('Network request failed')));
    await expect(guest).resolves.toBe('stale');
  });

  it('stores nothing when the server did not know the token', async () => {
    const store = signedIn();
    const load = store.dispatch(loadCatalog);
    answers[0](makeResponse({ result: true, isLogged: false, recipes: RECIPES }));
    await expect(load).resolves.toBe('signedOut');
    expect(store.getState().recipe.catalogKey).toBeNull();
    expect(selectCatalogRecipes(store.getState())).toHaveLength(0);
  });

  it('reports the refused session, even when the user changed meanwhile', async () => {
    const refusals = [];
    setSessionExpiryHandler((refusal) => refusals.push(refusal));
    const store = signedIn();
    const load = store.dispatch(loadCatalog);
    store.dispatch(addUserToStore({ ...USER, dietRestrictions: [] }));

    answers[0](makeResponse({ result: true, isLogged: false, recipes: RECIPES }));

    await expect(load).resolves.toBe('stale');
    expect(refusals).toEqual([{ token: 'tok-1', atStartup: false }]);
  });

  it('does not share a request between two sessions of the same account', async () => {
    const store = signedIn();
    const first = store.dispatch(loadCatalog);
    // Signed in again on the same account: same key, another token.
    store.dispatch(addUserToStore({ ...USER, token: 'tok-2' }));
    const second = store.dispatch(loadCatalog);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch.mock.calls[1][1].headers).toEqual({ Authorization: 'Bearer tok-2' });

    answers[1](makeResponse({ result: true, isLogged: true, recipes: RECIPES }));
    await expect(second).resolves.toBe('loaded');
    // The answer to the old token is no longer the session's.
    answers[0](makeResponse({ result: true, isLogged: true, recipes: [RECIPES[0]] }));
    await expect(first).resolves.toBe('stale');
    expect(selectCatalogRecipes(store.getState())).toHaveLength(2);
  });

  it('lets the next session load its own catalog after a refusal (sign-out, then sign-in)', async () => {
    const store = signedIn();
    // T1 in flight when another call's refusal signs the user out.
    const t1 = store.dispatch(loadCatalog);
    await signOut({ dispatch: store.dispatch, exit: () => {}, force: true });
    store.dispatch(addUserToStore({ ...USER, token: 'tok-2' }));

    // The Dashboard of T2 sends its own request and ends loaded.
    const t2 = store.dispatch(loadCatalog);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    answers[1](makeResponse({ result: true, isLogged: true, recipes: RECIPES }));
    await expect(t2).resolves.toBe('loaded');

    // T1 answers as to a guest at last: dropped, T2's catalog stays.
    answers[0](makeResponse({ result: true, isLogged: false, recipes: [RECIPES[0]] }));
    await expect(t1).resolves.toBe('stale');
    expect(store.getState().recipe.catalogKey).toBe(catalogKey(USER));
    expect(selectCatalogRecipes(store.getState())).toHaveLength(2);
  });

  it('stores the answer of a server that sends no isLogged, as before', async () => {
    const store = signedIn();
    const load = store.dispatch(loadCatalog);
    answers[0](makeResponse({ result: true, recipes: RECIPES }));
    await expect(load).resolves.toBe('loaded');
    expect(store.getState().recipe.catalogKey).toBe(catalogKey(USER));
  });

  it('replaces a catalog of another key with an empty list, never one of the same key', async () => {
    const store = signedIn();
    store.dispatch(setCatalogRecipes(RECIPES, GUEST_CATALOG_KEY));
    const first = store.dispatch(loadCatalog);
    answers[0](makeResponse({ result: false, isLogged: true }));
    await expect(first).resolves.toBe('empty');
    expect(store.getState().recipe.catalogKey).toBe(catalogKey(USER));
    expect(selectCatalogRecipes(store.getState())).toHaveLength(0);

    store.dispatch(setCatalogRecipes(RECIPES, catalogKey(USER)));
    const second = store.dispatch(loadCatalog);
    answers[1](makeResponse({ result: false, isLogged: true }));
    await expect(second).resolves.toBe('empty');
    expect(selectCatalogRecipes(store.getState())).toHaveLength(2);
  });
});

describe('loadCatalog timeout', () => {
  // fetch has no timeout of its own: a stalled boot request (Vercel cold
  // start) would otherwise hold the Dashboard and its retry, which join it.
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('cancels a stalled request, then lets the retry send a new one', async () => {
    global.fetch = jest.fn(
      (url, { signal }) =>
        new Promise((resolve, reject) => {
          answers.push(resolve);
          signal.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );
    const store = makeStore();
    const boot = store.dispatch(loadCatalog);

    jest.advanceTimersByTime(CATALOG_TIMEOUT_MS);
    await expect(boot).resolves.toBe('error');

    const retry = store.dispatch(loadCatalog);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    answers[1](makeResponse({ result: true, recipes: RECIPES }));
    await expect(retry).resolves.toBe('loaded');
  });

  it('keeps a request that answers in time', async () => {
    const store = makeStore();
    const boot = store.dispatch(loadCatalog);
    jest.advanceTimersByTime(CATALOG_TIMEOUT_MS - 1);
    answers[0](makeResponse({ result: true, recipes: RECIPES }));
    await expect(boot).resolves.toBe('loaded');
    jest.advanceTimersByTime(1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('isCatalogFresh', () => {
  it('holds for a minute after the load, and never without one', () => {
    expect(isCatalogFresh(1000, 1000 + CATALOG_FRESH_MS - 1)).toBe(true);
    expect(isCatalogFresh(1000, 1000 + CATALOG_FRESH_MS)).toBe(false);
    expect(isCatalogFresh(null)).toBe(false);
    expect(isCatalogFresh(undefined)).toBe(false);
  });
});
