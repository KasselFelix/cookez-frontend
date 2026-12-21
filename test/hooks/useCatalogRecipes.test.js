// useCatalogRecipes: the Dashboard loads the catalog on mount, unless the boot
// load stored it moments ago, and joins the boot request when it is in flight.
// Run as written and compiled by the React Compiler, as the app runs it.
import path from 'node:path';
import React from 'react';
import { Provider } from 'react-redux';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import useCatalogRecipes from '../../hooks/useCatalogRecipes';
import { loadCatalog } from '../../modules/catalogLoad';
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
    const boot = loadCatalog(store.dispatch);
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
});
