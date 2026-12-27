// useCatalogRecipes: the Dashboard loads the catalog on mount, unless the boot
// load stored it moments ago, and joins the boot request when it is in flight.
// Run as written and compiled by the React Compiler, as the app runs it.
import path from 'node:path';
import React from 'react';
import { Provider } from 'react-redux';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import useCatalogRecipes from '../../hooks/useCatalogRecipes';
import { catalogKey, loadCatalog } from '../../modules/catalogLoad';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { signOut } from '../../modules/signOut';
import { addUserToStore, updateUserInStore } from '../../reducers/user';
import { requireCompiled } from '../helpers/reactCompiler';
import { makeStore } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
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

const HOOK = path.resolve(__dirname, '../../hooks/useCatalogRecipes.js');

describe.each([
  ['as written', () => useCatalogRecipes],
  ['compiled', () => requireCompiled(HOOK).default],
])('useCatalogRecipes, %s', (_label, loadHook) => {
  const renderCatalog = (store) => {
    const useHook = loadHook();
    return renderHook(() => useHook(), {
      wrapper: ({ children }) => <Provider store={store}>{children}</Provider>,
    });
  };

  it('shows a catalog loaded moments ago without asking again', async () => {
    const store = makeStore({
      recipe: { ...makeRecipeState(RECIPES), catalogLoadedAt: Date.now() },
    });
    const { result } = await renderCatalog(store);

    expect(global.fetch).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.recipes.map((r) => r._id)).toEqual(['r1', 'r2']);
  });

  it('asks again for a catalog loaded over a minute ago', async () => {
    const store = makeStore({
      recipe: { ...makeRecipeState(RECIPES), catalogLoadedAt: Date.now() - 61 * 1000 },
    });
    await renderCatalog(store);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    await act(async () => answers[0](makeResponse({ result: true, recipes: RECIPES })));
  });

  it('joins the boot request in flight instead of sending a second one', async () => {
    const store = makeStore();
    const boot = store.dispatch(loadCatalog);
    const { result } = await renderCatalog(store);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      answers[0](makeResponse({ result: true, recipes: RECIPES }));
      await boot;
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.loadError).toBe(false);
    expect(result.current.recipes).toHaveLength(2);
  });

  const USER = { _id: 'u1', token: 'tok-1', dietRestrictions: [], settings: { allergy: [] } };

  it('loads again when the key changes: a diet saved', async () => {
    const store = makeStore({
      user: { value: USER },
      recipe: {
        ...makeRecipeState(RECIPES, { catalogKey: catalogKey(USER) }),
        catalogLoadedAt: Date.now(),
      },
    });
    const { result } = await renderCatalog(store);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(result.current.recipes).toHaveLength(2);

    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: ['no_pork'] })));
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer tok-1' });
    // The old catalog is not shown under the new diet.
    expect(result.current.recipes).toEqual([]);
    expect(result.current.isLoading).toBe(true);

    await act(async () =>
      answers[0](makeResponse({ result: true, isLogged: true, recipes: [RECIPES[1]] })),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.recipes.map((r) => r._id)).toEqual(['r2']);
  });

  it('stops loading when the key comes back to a fresh catalog before the answer', async () => {
    const store = makeStore({
      user: { value: USER },
      recipe: {
        ...makeRecipeState(RECIPES, { catalogKey: catalogKey(USER) }),
        catalogLoadedAt: Date.now(),
      },
    });
    const { result } = await renderCatalog(store);
    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: ['no_pork'] })));
    expect(result.current.isLoading).toBe(true);
    // The diet is removed before the server answers: the stored catalog is
    // this key's again, and fresh, so nothing new is asked.
    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: [] })));
    expect(global.fetch).toHaveBeenCalledTimes(1);
    await act(async () =>
      answers[0](makeResponse({ result: true, isLogged: true, recipes: [RECIPES[1]] })),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.loadError).toBe(false);
    expect(result.current.recipes).toHaveLength(2);
  });

  it('asks nothing on a new render with the same key and a fresh catalog', async () => {
    const store = makeStore({
      user: { value: USER },
      recipe: {
        ...makeRecipeState(RECIPES, { catalogKey: catalogKey(USER) }),
        catalogLoadedAt: Date.now(),
      },
    });
    const { rerender } = await renderCatalog(store);
    await rerender();
    // A new user object with the same filters keeps the same key.
    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: [] })));
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('never shows a catalog of another key, and loads the right one', async () => {
    const store = makeStore({
      user: { value: USER },
      recipe: { ...makeRecipeState(RECIPES), catalogLoadedAt: Date.now() },
    });
    const { result } = await renderCatalog(store);
    expect(result.current.recipes).toEqual([]);
    expect(result.current.isLoading).toBe(true);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    await act(async () =>
      answers[0](makeResponse({ result: true, isLogged: true, recipes: RECIPES })),
    );
    await waitFor(() => expect(result.current.recipes).toHaveLength(2));
  });

  it('reports a failed load, and a retry sends a new request', async () => {
    const store = makeStore();
    const { result } = await renderCatalog(store);
    await act(async () => answers[0](makeResponse({}, { status: 500, ok: false })));
    await waitFor(() => expect(result.current.loadError).toBe(true));

    await act(async () => {
      const retry = result.current.reload();
      answers[1](makeResponse({ result: true, recipes: RECIPES }));
      await retry;
    });
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result.current.loadError).toBe(false);
    expect(result.current.recipes).toHaveLength(2);
  });

  it('reports a refused session and changes nothing while it signs out', async () => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    const store = makeStore({ user: { value: USER } });
    const { result } = await renderCatalog(store);
    await act(async () =>
      answers[0](makeResponse({ result: true, isLogged: false, recipes: RECIPES })),
    );

    expect(onRefused).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false });
    expect(result.current).toMatchObject({ recipes: [], isLoading: true, loadError: false });
  });

  // Key A → B → A before B answers: the screen stays on A, without a spinner,
  // and B's refused answer changes nothing.
  it('stays on the fresh catalog when the key comes back and the left one is refused', async () => {
    setSessionExpiryHandler(() => {});
    const store = makeStore({
      user: { value: USER },
      recipe: {
        ...makeRecipeState(RECIPES, { catalogKey: catalogKey(USER) }),
        catalogLoadedAt: Date.now(),
      },
    });
    const { result } = await renderCatalog(store);
    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: ['no_pork'] })));
    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: [] })));

    await act(async () =>
      answers[0](makeResponse({ result: true, isLogged: false, recipes: [RECIPES[1]] })),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({ loadError: false });
    expect(result.current.recipes).toHaveLength(2);
  });

  // A request left by a change of key fails: no error over the new key.
  it('shows no failure of a key left meanwhile over the new one', async () => {
    const store = makeStore({ user: { value: USER } });
    const { result } = await renderCatalog(store);
    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: ['no_pork'] })));
    expect(global.fetch).toHaveBeenCalledTimes(2);

    await act(async () => answers[0](makeResponse({}, { status: 500, ok: false })));
    expect(result.current).toMatchObject({ isLoading: true, loadError: false });
    await act(async () =>
      answers[1](makeResponse({ result: true, isLogged: true, recipes: [RECIPES[1]] })),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.loadError).toBe(false);
    expect(result.current.recipes.map((r) => r._id)).toEqual(['r2']);
  });

  // The sign-out of a refused session, then a sign-in on the same account
  // (same key, new token): the new Dashboard sends its own request and ends
  // loaded, whatever the old request answers.
  it('loads the catalog of the next session after a refused one', async () => {
    setSessionExpiryHandler(() => {});
    const store = makeStore({ user: { value: USER } });
    const first = await renderCatalog(store);
    await act(async () => {
      await signOut({ dispatch: store.dispatch, exit: () => {}, force: true });
    });
    await first.unmount();
    store.dispatch(addUserToStore({ ...USER, token: 'tok-2' }));

    const { result } = await renderCatalog(store);
    const next = global.fetch.mock.calls.length - 1;
    expect(global.fetch.mock.calls[next][1].headers).toEqual({ Authorization: 'Bearer tok-2' });
    await act(async () =>
      answers[next](makeResponse({ result: true, isLogged: true, recipes: RECIPES })),
    );
    await act(async () =>
      answers[0](makeResponse({ result: true, isLogged: false, recipes: [RECIPES[0]] })),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.loadError).toBe(false);
    expect(result.current.recipes).toHaveLength(2);
    // The guest load of the signed-out moment, answered so no timer is left.
    await act(async () => answers.forEach((answer) => answer(makeResponse({ result: false }))));
  });
});
