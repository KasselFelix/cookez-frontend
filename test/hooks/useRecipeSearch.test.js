// useRecipeSearch: the session goes with the search, a change of diet asks
// again for the query on screen, an answer to an older query never shows, and
// a session the server no longer knows signs out without touching the list.
import React from 'react';
import { Provider } from 'react-redux';
import { act, renderHook } from '@testing-library/react-native';

import useRecipeSearch from '../../hooks/useRecipeSearch';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { updateUserInStore } from '../../reducers/user';
import { makeStore } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

const USER = { _id: 'u1', token: 'tok-1', dietRestrictions: [], settings: { allergy: [] } };
const RECIPES = [{ _id: 'r1', name: 'Brownie' }];
const TATIN = [{ _id: 'r2', name: 'Tarte Tatin' }];

let body;

beforeEach(() => {
  jest.useFakeTimers();
  body = { result: true, isLogged: true, recipes: RECIPES };
  global.fetch = jest.fn(() => Promise.resolve(makeResponse(body)));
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

// Each search waits for the test to answer it, even once aborted: an answer
// already on its way when the query changed.
function heldSearches() {
  const held = [];
  global.fetch = jest.fn(
    (url) => new Promise((resolve, reject) => held.push({ url, resolve, reject })),
  );
  return held;
}

describe('useRecipeSearch', () => {
  it('sends the token of a signed-in user', async () => {
    const { result } = await renderSearch(makeStore({ user: { value: USER } }));
    await settle();
    expect(global.fetch.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer tok-1' });
    expect(result.current.searchResults).toEqual(RECIPES);
  });

  it('sends no header for a guest, and shows the guest answer', async () => {
    body = { result: true, isLogged: false, recipes: RECIPES };
    const { result } = await renderSearch(makeStore());
    await settle();
    expect(global.fetch.mock.calls[0][1].headers).toEqual({});
    expect(result.current.searchResults).toEqual(RECIPES);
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

  it('reports a refused session and leaves the results as they were', async () => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    const { result, rerender } = await renderSearch(makeStore({ user: { value: USER } }));
    await settle();
    expect(result.current.searchResults).toEqual(RECIPES);

    body = { result: true, isLogged: false, recipes: TATIN };
    await rerender({ query: 'tatin' });
    await settle();

    expect(onRefused).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false });
    expect(result.current.searchResults).toEqual(RECIPES);
  });

  it('shows the results of a server that sends no isLogged, as before', async () => {
    body = { result: true, recipes: RECIPES };
    const { result } = await renderSearch(makeStore({ user: { value: USER } }));
    await settle();
    expect(result.current.searchResults).toEqual(RECIPES);
  });

  it('keeps the query back on screen when the answer of the one left comes late', async () => {
    const held = heldSearches();
    const { result, rerender } = await renderSearch(makeStore({ user: { value: USER } }));
    await settle();
    // brownie → tatin → brownie, before tatin answers.
    await rerender({ query: 'tatin' });
    await settle();
    await rerender({ query: 'brownie' });
    await settle();
    expect(held.map(({ url }) => url.match(/q=(\w+)/)[1])).toEqual(['brownie', 'tatin', 'brownie']);

    await act(async () => held[2].resolve(makeResponse({ result: true, recipes: RECIPES })));
    await act(async () => held[1].resolve(makeResponse({ result: true, recipes: TATIN })));

    expect(result.current.searchResults).toEqual(RECIPES);
  });

  it('shows no failure of a query left meanwhile over the new one', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const held = heldSearches();
    const { result, rerender } = await renderSearch(makeStore({ user: { value: USER } }), 'tatin');
    await settle();
    await rerender({ query: 'brownie' });
    await settle();

    await act(async () => held[1].resolve(makeResponse({ result: true, recipes: RECIPES })));
    await act(async () => held[0].reject(new TypeError('Network request failed')));

    expect(result.current.searchResults).toEqual(RECIPES);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
