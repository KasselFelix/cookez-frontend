// useRecipeSearch: the session goes with the search, a change of diet asks
// again for the query on screen, and an answer for a token the server did not
// know never shows.
import React from 'react';
import { Provider } from 'react-redux';
import { act, renderHook } from '@testing-library/react-native';

import useRecipeSearch from '../../hooks/useRecipeSearch';
import { updateUserInStore } from '../../reducers/user';
import { makeStore } from '../helpers/renderWithProviders';

const USER = { _id: 'u1', token: 'tok-1', dietRestrictions: [], settings: { allergy: [] } };
const RECIPES = [{ _id: 'r1', name: 'Brownie' }];

const json = (body) => Promise.resolve({ json: () => Promise.resolve(body) });

let body;

beforeEach(() => {
  jest.useFakeTimers();
  body = { result: true, isLogged: true, recipes: RECIPES };
  global.fetch = jest.fn(() => json(body));
});

afterEach(() => {
  jest.useRealTimers();
  delete global.fetch;
});

const renderSearch = async (store, query = 'brownie') =>
  renderHook((props) => useRecipeSearch(props.query), {
    initialProps: { query },
    wrapper: ({ children }) => <Provider store={store}>{children}</Provider>,
  });

// Past the debounce, and the answer read.
const settle = () =>
  act(async () => {
    jest.advanceTimersByTime(300);
  });

describe('useRecipeSearch', () => {
  it('sends the token of a signed-in user', async () => {
    const { result } = await renderSearch(makeStore({ user: { value: USER } }));
    await settle();
    expect(global.fetch.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer tok-1' });
    expect(result.current.searchResults).toEqual(RECIPES);
  });

  it('sends no header for a guest', async () => {
    body = { result: true, isLogged: false, recipes: RECIPES };
    const { result } = await renderSearch(makeStore());
    await settle();
    expect(global.fetch.mock.calls[0][1].headers).toEqual({});
    expect(result.current.searchResults).toEqual(RECIPES);
    expect(result.current.sessionExpired).toBe(false);
  });

  it('asks again for the query on screen when a diet changes, not on a new render', async () => {
    const store = makeStore({ user: { value: USER } });
    const { rerender } = await renderSearch(store);
    await settle();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    await rerender({ query: 'brownie' });
    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: [] })));
    await settle();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: ['no_nuts'] })));
    await settle();
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('shows nothing when the server did not know the token', async () => {
    body = { result: true, isLogged: false, recipes: RECIPES };
    const { result } = await renderSearch(makeStore({ user: { value: USER } }));
    await settle();
    expect(result.current.searchResults).toEqual([]);
    expect(result.current.sessionExpired).toBe(true);
  });

  it('shows the results of a server that sends no isLogged, as before', async () => {
    body = { result: true, recipes: RECIPES };
    const { result } = await renderSearch(makeStore({ user: { value: USER } }));
    await settle();
    expect(result.current.searchResults).toEqual(RECIPES);
  });
});
