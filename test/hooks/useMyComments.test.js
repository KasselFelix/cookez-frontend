// What I wrote, for the comments tab: loaded at each visit, the last request
// wins, and a failure is said without taking a list off the screen. Run as
// written, then compiled by the React Compiler, as the app runs it.
import path from 'node:path';
import React from 'react';
import { NavigationContext } from '@react-navigation/native';
import { act, screen } from '@testing-library/react-native';

import { addCommentToRecipe } from '../../reducers/recipe';
import { clearMyComments, setMyComments } from '../../reducers/comment';
import { addUserToStore } from '../../reducers/user';
import { fakeNavigation } from '../helpers/fakeNavigation';
import { requireCompiled } from '../helpers/reactCompiler';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeUserState } from '../factories/user';
import { makeResponse } from '../mocks/api';

const wrote = (...ids) => ids.map((_id) => ({ _id, username: 'alex', message: _id, upCount: 0 }));
const TOAST = 'Your reviews could not be refreshed. Try again later.';

// The requests, in order, each one answered by the test.
let asked;
beforeEach(() => {
  asked = [];
  global.fetch.mockImplementation(
    (url) =>
      new Promise((resolve, reject) => {
        asked.push({
          url: String(url),
          give: (...ids) =>
            act(async () =>
              resolve(makeResponse({ result: true, commentsByAuthor: wrote(...ids) })),
            ),
          refuse: () => act(async () => resolve(makeResponse({ result: false }, { status: 500 }))),
          cut: () => act(async () => reject(new TypeError('Network request failed'))),
        });
      }),
  );
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe.each([
  ['as written', () => require('../../hooks/useMyComments').default],
  [
    'compiled',
    () => requireCompiled(path.resolve(__dirname, '../../hooks/useMyComments.js')).default,
  ],
])('useMyComments, %s', (_how, load) => {
  async function setUp(username = 'alex') {
    const useMyComments = load();
    const navigation = fakeNavigation('tab');
    const hook = {};
    function Probe() {
      Object.assign(hook, useMyComments());
      return null;
    }
    const { store } = await renderWithProviders(
      <NavigationContext.Provider value={navigation}>
        <Probe />
      </NavigationContext.Provider>,
      {
        withNavigation: false,
        preloadedState: { locale: { value: { lang: 'en' } }, user: makeUserState({ username }) },
      },
    );
    const switchTo = (name) =>
      act(async () => store.dispatch(addUserToStore(makeUserState({ username: name }).value)));
    return { hook, navigation, store, switchTo };
  }
  const ids = (hook) => hook.comments?.map(({ _id }) => _id);

  it('asks for them with the name encoded', async () => {
    const { hook } = await setUp('a/b é');
    expect(asked[0].url).toMatch(/\/comments\/a%2Fb%20%C3%A9$/);
    expect(hook.comments).toBeNull();
    await asked[0].give('c1');
    expect(ids(hook)).toEqual(['c1']);
  });

  it('asks for nothing for a guest, who wrote none', async () => {
    const { hook } = await setUp(null);
    expect(asked).toHaveLength(0);
    expect(hook).toMatchObject({ comments: [], hasFailed: false });
  });

  it('loads again without a sign when the tab is come back to', async () => {
    const { hook, navigation } = await setUp();
    await asked[0].give('c1');
    await act(async () => navigation.leave());
    await act(async () => navigation.comeBack());
    expect(asked).toHaveLength(2);
    expect(hook).toMatchObject({ isRefreshing: false, hasFailed: false });
    expect(ids(hook)).toEqual(['c1']);
    await asked[1].give('c1', 'c2');
    expect(ids(hook)).toEqual(['c1', 'c2']);
  });

  it.each(['refuse', 'cut'])('offers to try again when the first load fails (%s)', async (fail) => {
    const { hook } = await setUp();
    await asked[0][fail]();
    expect(hook.hasFailed).toBe(true);
    expect(screen.queryByTestId('toast')).toBeNull();

    await act(async () => void hook.retry());
    expect(hook).toMatchObject({ hasFailed: false, comments: null });
    await asked[1].give('c1');
    expect(hook.hasFailed).toBe(false);
    expect(ids(hook)).toEqual(['c1']);
  });

  it('keeps the list and says so when a later load fails', async () => {
    const { hook } = await setUp();
    await asked[0].give('c1');
    await act(async () => void hook.refresh());
    expect(hook.isRefreshing).toBe(true);
    await asked[1].cut();
    expect(hook).toMatchObject({ isRefreshing: false, hasFailed: false });
    expect(ids(hook)).toEqual(['c1']);
    expect(screen.getByTestId('toast')).toHaveTextContent(TOAST);
  });

  it('says nothing over the screen opened since', async () => {
    const { hook, navigation } = await setUp();
    await asked[0].give('c1');
    await act(async () => void hook.refresh());
    await act(async () => navigation.leave());
    await asked[1].cut();
    expect(hook.isRefreshing).toBe(false);
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('keeps the last answer asked for, whatever comes after it', async () => {
    const { hook } = await setUp();
    await act(async () => void hook.refresh());
    await asked[1].give('new');
    await asked[0].give('old');
    expect(ids(hook)).toEqual(['new']);
    expect(hook.isRefreshing).toBe(false);
  });

  it('says nothing of a failure out of date', async () => {
    const { hook } = await setUp();
    await act(async () => void hook.refresh());
    await asked[0].cut();
    expect(hook.hasFailed).toBe(false);
    await asked[1].give('c1');
    expect(ids(hook)).toEqual(['c1']);
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('gives each account its own, back to the first one included', async () => {
    const { hook, switchTo } = await setUp('alex');
    await asked[0].give('a1');
    await switchTo('ben');
    expect(hook.comments).toBeNull();
    await switchTo('alex');
    await asked[1].give('b1');
    expect(ids(hook)).toEqual(['a1']);
    await asked[2].give('a1', 'a2');
    expect(ids(hook)).toEqual(['a1', 'a2']);
  });

  it('gives nothing back once signed out', async () => {
    const { store, switchTo } = await setUp();
    await switchTo(null);
    await act(async () => store.dispatch(clearMyComments()));
    await asked[0].give('c1');
    expect(store.getState().comment.value).toBeNull();
  });

  it('follows what is written meanwhile', async () => {
    const { hook, store } = await setUp();
    await act(async () =>
      store.dispatch(
        setMyComments({
          username: 'alex',
          comments: [{ _id: 'c1', username: 'alex', parent: null, recipe: { _id: 'r1' } }],
        }),
      ),
    );
    const comment = { _id: 'c2', username: 'alex', parent: null };
    await act(async () => store.dispatch(addCommentToRecipe({ recipeId: 'r1', comment })));
    expect(ids(hook)).toEqual(['c1', 'c2']);
  });
});
