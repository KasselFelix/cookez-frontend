// The comments on the screen of a recipe: the threads show what the store
// holds, and each action goes where the screen sends it.
import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import AuthGateProvider from '../../contexts/AuthGateProvider';
import CommentSheetProvider from '../../contexts/CommentSheetProvider';
import { setRecipeDetail } from '../../reducers/recipe';
import RecipeScreen from '../../screens/RecipeScreen';
import { makeRecipeState } from '../factories/recipe';
import { makeLoggedOutUserState, makeUserState } from '../factories/user';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

jest.mock('@gorhom/bottom-sheet', () => require('../helpers/movingBottomSheet'));

const comment = (_id, overrides = {}) => ({
  _id,
  username: 'chef',
  avatar: null,
  message: `message ${_id}`,
  date: '2026-12-01T10:00:00.000Z',
  recipe: 'r1',
  parent: null,
  replyTo: null,
  upCount: 0,
  downCount: 0,
  ...overrides,
});
const recipe = {
  _id: 'r1',
  name: 'Rice bowl',
  servings: 2,
  votes: [],
  steps: ['Cook the rice'],
  origin: [],
  ingredients: [
    {
      ingredient: { _id: 'i1', name: 'rice', quantity: 1, defaultUnit: 'g' },
      name: 'rice',
      quantity: 200,
      unit: 'g',
    },
  ],
  comments: [
    comment('c1', { upCount: 2 }),
    comment('c2', { username: 'testuser' }),
    comment('r1', { parent: 'c1', username: 'marie' }),
  ],
};

// `routes`: answers by a part of the address; anything else answers `{ result: true }`.
// `stored`: the recipes the store holds when it opens.
async function openRecipe({
  shown = recipe,
  stored = [shown],
  user = makeUserState(),
  routes = {},
} = {}) {
  global.fetch.mockImplementation((url) => {
    const route = Object.keys(routes).find((part) => String(url).includes(part));
    return route ? routes[route]() : Promise.resolve(makeResponse({ result: true }));
  });
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
  const { store } = await renderWithProviders(
    <AuthGateProvider>
      <CommentSheetProvider>
        <RecipeScreen route={{ params: { recipe: shown } }} navigation={navigation} />
      </CommentSheetProvider>
    </AuthGateProvider>,
    {
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user,
        recipe: makeRecipeState(stored),
      },
    },
  );
  return { navigation, store };
}
const FIELD = 'A tip, a result, a question…';
const press = (name) => fireEvent.press(screen.getByRole('button', { name }));
const calls = (route) => global.fetch.mock.calls.filter(([url]) => String(url).includes(route));

describe('RecipeScreen comments', () => {
  it('groups the comments of the store and counts the replies', async () => {
    await openRecipe();
    expect(screen.getByRole('header', { name: 'Comments (3)' })).toBeTruthy();
    expect(screen.queryByText('message r1')).toBeNull();
    await press('View the reply');
    expect(screen.getByText('message r1')).toBeTruthy();
  });

  it("opens someone's public profile, and mine in its tab", async () => {
    const { navigation } = await openRecipe();
    await press("chef's profile");
    expect(navigation.navigate).toHaveBeenLastCalledWith('PublicProfile', { username: 'chef' });

    await press("testuser's profile");
    expect(navigation.navigate).toHaveBeenLastCalledWith(
      'TabNavigator',
      { screen: 'Profile' },
      { pop: true },
    );
  });

  it('counts my vote without moving the comment', async () => {
    const voted = { result: true, upVote: true, downVote: false };
    await openRecipe({
      routes: {
        '/comments/upvote': () =>
          Promise.resolve(makeResponse({ ...voted, comment: { upCount: 9, downCount: 0 } })),
      },
    });
    const [, second] = screen.getAllByRole('button', { name: /^Like/ });
    await fireEvent.press(second);

    expect(await screen.findByRole('button', { name: 'Like, 9' })).toBeSelected();
    expect(JSON.parse(calls('/comments/upvote')[0][1].body)).toEqual({ _id: 'c2' });
    expect(screen.getAllByText(/^message/).map((node) => node.children.join(''))).toEqual([
      'message c1',
      'message c2',
    ]);
  });

  it('unfolds the thread down to the answer just published', async () => {
    const mine = comment('r2', { parent: 'c1', username: 'testuser', message: 'Thanks' });
    await openRecipe({
      routes: {
        '/comments/add': () => Promise.resolve(makeResponse({ result: true, comment: mine })),
      },
    });
    await press('Reply to chef');
    await fireEvent.changeText(screen.getByPlaceholderText(FIELD), 'Thanks');
    await press('Post');

    expect(await screen.findByText('Thanks')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Comments (4)' })).toBeTruthy();
    expect(JSON.parse(calls('/comments/add')[0][1].body)).toMatchObject({ replyTo: 'c1' });
  });

  describe('goes to the comment just published', () => {
    // Every line of the page stands far below what is on screen.
    const LINES = { 'comment-r2': 5000, 'comment-c9': 3000 };
    let scrollTo;
    beforeEach(() => {
      scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
      jest.spyOn(ScrollView.prototype, 'getInnerViewRef').mockReturnValue({});
      jest.spyOn(View.prototype, 'measureLayout').mockImplementation(function measure(_page, give) {
        give(0, LINES[this.props.testID], 300, 80);
      });
    });
    afterEach(() => jest.restoreAllMocks());

    const publish = async (opener, given) => {
      await openRecipe({
        routes: {
          '/comments/add': () => Promise.resolve(makeResponse({ result: true, comment: given })),
        },
      });
      await fireEvent.press(screen.getAllByRole('button', { name: opener })[0]);
      await fireEvent.changeText(screen.getByPlaceholderText(FIELD), given.message);
      await press('Post');
      await waitFor(() => expect(scrollTo).toHaveBeenCalled());
      return scrollTo.mock.calls;
    };

    it('from the top of the recipe', async () => {
      const mine = comment('c9', { username: 'testuser', message: 'Mine' });
      const [[{ y }]] = await publish('Add a comment', mine);
      expect(y).toBeGreaterThan(2000);
      expect(y).toBeLessThan(3000);
    });

    it('in its thread, and once: it can be folded and unfolded', async () => {
      const mine = comment('r2', { parent: 'c1', username: 'testuser', message: 'Thanks' });
      const calls = await publish('Reply to chef', mine);
      expect(calls[0][0].y).toBeGreaterThan(4000);
      await press('Hide the replies');
      await press('View 2 replies');
      expect(screen.getByText('Thanks')).toBeTruthy();
      await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(calls).toHaveLength(1);
    });
  });

  // The detail replaces the comments only: its ingredients could come without
  // the marks of my allergies.
  it('takes the comments again when the one answered is gone', async () => {
    const left = recipe.comments.filter(({ _id }) => _id === 'c2');
    const other = recipe.ingredients.map((row) => ({ ...row, quantity: 1 }));
    const { store } = await openRecipe({
      routes: {
        '/comments/add': () =>
          Promise.resolve(
            makeResponse({ result: false, error: 'Comment not found' }, { status: 404, ok: false }),
          ),
        '/recipes/detail/': () =>
          Promise.resolve(
            makeResponse({
              result: true,
              recipe: { ...recipe, ingredients: other, comments: left },
            }),
          ),
      },
    });
    const { ingredients } = store.getState().recipe.value[0];
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await press('Reply to chef');
    await fireEvent.changeText(screen.getByPlaceholderText(FIELD), 'Thanks');
    await press('Post');

    expect(await screen.findByRole('header', { name: 'Comments (1)' })).toBeTruthy();
    expect(screen.getByText(/your reply can no longer be posted/)).toBeTruthy();
    expect(store.getState().recipe.value[0].ingredients).toBe(ingredients);
  });

  describe('that could not be loaded', () => {
    const bare = { ...recipe, comments: ['c1', 'c2', 'r1'] };
    const FAILED = 'Could not load the comments.';
    const down = () => Promise.reject(new TypeError('Network request failed'));
    const answers = (body) => () => Promise.resolve(makeResponse({ result: true, ...body }));
    const loads = (comments) => answers({ recipe: { ...recipe, comments } });
    // From the bar under the title; the "+" button has the same name.
    const writeMine = async () => {
      await fireEvent.press(screen.getAllByRole('button', { name: 'Add a comment' })[0]);
      await fireEvent.changeText(screen.getByPlaceholderText(FIELD), 'Mine');
    };
    const mine = comment('c9', { username: 'testuser', message: 'Mine' });

    beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
    afterEach(() => console.error.mockRestore());

    it('are asked for again, when I retry', async () => {
      const routes = { '/recipes/detail/': down };
      await openRecipe({ shown: bare, routes });
      expect(await screen.findByText(FAILED)).toBeTruthy();

      routes['/recipes/detail/'] = loads(recipe.comments);
      await press('Retry');
      expect(await screen.findByRole('header', { name: 'Comments (3)' })).toBeTruthy();
      expect(calls('/recipes/detail/')).toHaveLength(2);
      expect(screen.queryByText(FAILED)).toBeNull();
    });

    // Sorted with the others, mine comes after them: past the first three.
    it.each([
      ['the app knows', [bare]],
      ['the app does not know', []],
    ])('come with the one I publish, on a recipe %s', async (_label, stored) => {
      const routes = { '/recipes/detail/': down, '/comments/add': answers({ comment: mine }) };
      const { store } = await openRecipe({ shown: bare, stored, routes });
      await screen.findByText(FAILED);

      const better = [1, 2, 3, 4, 5].map((n) => comment(`b${n}`, { upCount: n }));
      routes['/recipes/detail/'] = loads([...better, mine]);
      await writeMine();
      await press('Post');
      expect(await screen.findByRole('header', { name: 'Comments (6)' })).toBeTruthy();
      expect(screen.getByText('Mine')).toBeTruthy();
      expect(screen.queryByText(FAILED)).toBeNull();
      expect(store.getState().recipe.value[0]).toMatchObject({ name: 'Rice bowl' });
    });

    // The recipe came while my comment was on its way: nothing is left to load.
    it('come before the answer to the one I publish', async () => {
      let settle;
      const routes = { '/recipes/detail/': down };
      const { store } = await openRecipe({ shown: bare, routes });
      await screen.findByText(FAILED);
      routes['/comments/add'] = () => new Promise((resolve) => (settle = resolve));
      await writeMine();
      await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: 'Post' }));
      });
      await act(async () => store.dispatch(setRecipeDetail(recipe)));
      await act(async () => settle(makeResponse({ result: true, comment: mine })));
      expect(screen.getByRole('header', { name: 'Comments (4)' })).toBeTruthy();

      // The next answer still unfolds its thread.
      const answer = comment('r2', { parent: 'c1', username: 'testuser', message: 'Thanks' });
      routes['/comments/add'] = answers({ comment: answer });
      await press('Reply to chef');
      await fireEvent.changeText(screen.getByPlaceholderText(FIELD), 'Thanks');
      await press('Post');
      expect(await screen.findByText('Thanks')).toBeTruthy();
      expect(calls('/recipes/detail/')).toHaveLength(1);
    });
  });

  it('deletes my comment after a confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await openRecipe();
    await press('Options for your comment');
    await press('Delete');
    const [, , [, confirm]] = alert.mock.lastCall;
    await act(async () => confirm.onPress());

    expect(calls('/comments/delete/c2')).toHaveLength(1);
    expect(screen.getByRole('header', { name: 'Comments (2)' })).toBeTruthy();
    expect(screen.queryByText('message c2')).toBeNull();
  });

  it('invites a guest to sign up instead of voting', async () => {
    await openRecipe({ user: makeLoggedOutUserState() });
    await press('Like, 2');
    expect(await screen.findByText(/sign up to upvote/)).toBeTruthy();
    expect(calls('/comments/')).toHaveLength(0);
  });

  // From a profile, a recipe comes with the ids of its comments.
  it('waits for the comments before saying there are none', async () => {
    let answer;
    const detail = new Promise((resolve) => {
      answer = () => resolve(makeResponse({ result: true, recipe, isLogged: true }));
    });
    await openRecipe({
      shown: { ...recipe, comments: ['c1', 'c2', 'r1'] },
      routes: { '/recipes/detail/': () => detail },
    });
    expect(screen.getByRole('header', { name: 'Comments' })).toBeTruthy();
    expect(screen.queryByText('Be the first to comment')).toBeNull();

    answer();
    await waitFor(() => expect(screen.getByText('message c1')).toBeTruthy());
  });
});
