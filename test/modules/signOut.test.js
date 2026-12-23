// signOut: the one sign-out of the app, shared by the Settings button and a
// session the server refused. It empties everything the account left, leaves
// the signed-in screens before emptying the slices, and runs once at a time.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getCachedResult, setCachedResult } from '../../modules/recipeCache';
import { signOut } from '../../modules/signOut';
import { makeUserState } from '../factories/user';
import { makeStore } from '../helpers/renderWithProviders';

// Every slice the sign-out empties; theme, language and app config stay.
const CLEARED = [
  'user',
  'ingredient',
  'recipe',
  'comment',
  'picture',
  'follow',
  'notifications',
  'pantry',
  'scan',
  'recipeFilters',
];

const CACHE_INPUT = { userId: 'u1', ingredientIds: ['i1'] };

function filledStore() {
  return makeStore({
    user: makeUserState(),
    ingredient: { value: [{ _id: 'i1', name: 'Egg', quantity: 2 }] },
    recipe: { value: [{ _id: 'r1', name: 'One' }], catalogIds: ['r1'], resultIds: [] },
    comment: { value: [{ _id: 'c1' }] },
    picture: { value: 'file:///photo.jpg' },
    follow: { value: { followingByUsername: { ana: true }, isLoading: false } },
    notifications: { value: { items: [{ _id: 'n1' }], unread: 1 } },
    pantry: { value: { items: [{ _id: 'p1' }], loading: false, error: null } },
    scan: {
      value: { photos: [{ id: 'a', uri: 'file:///a.jpg' }], unmatched: [], pendingSearch: null },
    },
    recipeFilters: {
      value: { selectedOrigins: ['Italy'], selectedTags: ['vegan'], currentServings: 4 },
    },
    locale: { value: { lang: 'fr' } },
  });
}

async function fillStorage() {
  await AsyncStorage.setItem('userToken', 'token-1');
  await setCachedResult(CACHE_INPUT, { result: true, recipes: [] });
}

function slicesOf(store) {
  const state = store.getState();
  return Object.fromEntries(CLEARED.map((name) => [name, state[name]]));
}

// A promise the test settles by hand.
function deferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

afterEach(() => jest.restoreAllMocks());

describe('signOut', () => {
  it('removes the token and the recipe cache and empties every slice', async () => {
    await fillStorage();
    const store = filledStore();
    const exit = jest.fn();

    await expect(signOut({ dispatch: store.dispatch, exit })).resolves.toBe(true);

    expect(await AsyncStorage.getItem('userToken')).toBeNull();
    expect(await getCachedResult(CACHE_INPUT)).toBeNull();
    expect(slicesOf(store)).toEqual(slicesOf(makeStore()));
    expect(store.getState().locale.value.lang).toBe('fr');
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('leaves the signed-in screens before emptying the slices', async () => {
    const store = filledStore();
    let tokenAtExit;
    const exit = jest.fn(() => {
      tokenAtExit = store.getState().user.value.token;
    });

    await signOut({ dispatch: store.dispatch, exit });

    expect(tokenAtExit).toBeTruthy();
    expect(store.getState().user.value.token).toBeNull();
  });

  it('by hand, stops before anything changed when the storage fails', async () => {
    await fillStorage();
    const store = filledStore();
    const before = slicesOf(store);
    const exit = jest.fn();
    jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValueOnce(new Error('disk full'));

    await expect(signOut({ dispatch: store.dispatch, exit })).rejects.toThrow('disk full');

    expect(exit).not.toHaveBeenCalled();
    expect(slicesOf(store)).toEqual(before);
    // Released by the failure: the next try runs.
    await expect(signOut({ dispatch: store.dispatch, exit })).resolves.toBe(true);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('on a refused session, goes on to the end when the storage fails', async () => {
    await fillStorage();
    const store = filledStore();
    const exit = jest.fn();
    jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValueOnce(new Error('disk full'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(signOut({ dispatch: store.dispatch, exit, force: true })).resolves.toBe(true);

    expect(exit).toHaveBeenCalledTimes(1);
    expect(slicesOf(store)).toEqual(slicesOf(makeStore()));
    // The recipe cache is still cleared after the token removal failed.
    expect(await getCachedResult(CACHE_INPUT)).toBeNull();
  });

  it('runs once when a refusal comes while the user signs out by hand', async () => {
    await fillStorage();
    const store = filledStore();
    const exit = jest.fn();
    const removal = deferred();
    const realRemove = AsyncStorage.removeItem;
    jest
      .spyOn(AsyncStorage, 'removeItem')
      .mockImplementationOnce((key) => removal.promise.then(() => realRemove(key)));

    const refusedToken = store.getState().user.value.token;
    const byHand = signOut({ dispatch: store.dispatch, exit });
    // The refused session is no longer the app's once the user signed out.
    const refused = signOut({
      dispatch: store.dispatch,
      exit,
      force: true,
      stillCurrent: () => store.getState().user.value.token === refusedToken,
    });

    removal.resolve();
    await expect(byHand).resolves.toBe(true);
    await expect(refused).resolves.toBe(false);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  // Code review: the refusal was dropped while the sign-out by hand ran; that
  // one failed, and the dead session stayed, every call abandoned.
  it('signs out a refused session after a sign-out by hand that failed', async () => {
    await fillStorage();
    const store = filledStore();
    const exit = jest.fn();
    const removal = deferred();
    jest
      .spyOn(AsyncStorage, 'removeItem')
      .mockImplementationOnce(() =>
        removal.promise.then(() => Promise.reject(new Error('disk full'))),
      );

    const refusedToken = store.getState().user.value.token;
    const byHand = signOut({ dispatch: store.dispatch, exit });
    const refused = signOut({
      dispatch: store.dispatch,
      exit,
      force: true,
      stillCurrent: () => store.getState().user.value.token === refusedToken,
    });

    removal.resolve();
    await expect(byHand).rejects.toThrow('disk full');
    await expect(refused).resolves.toBe(true);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(slicesOf(store)).toEqual(slicesOf(makeStore()));
  });

  // A refused stored token at startup, and the user signs in while the
  // storage is cleared: the new session must not be signed out.
  it('stops after the storage when the session changed meanwhile', async () => {
    await fillStorage();
    const store = filledStore();
    const before = slicesOf(store);
    const exit = jest.fn();

    await expect(
      signOut({ dispatch: store.dispatch, exit, force: true, stillCurrent: () => false }),
    ).resolves.toBe(false);

    expect(exit).not.toHaveBeenCalled();
    expect(slicesOf(store)).toEqual(before);
    // Released: the next sign-out runs.
    await expect(signOut({ dispatch: store.dispatch, exit })).resolves.toBe(true);
  });
});
