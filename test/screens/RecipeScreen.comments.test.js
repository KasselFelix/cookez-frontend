// The comments on the screen of a recipe: the threads show what the store
// holds, and each action goes where the screen sends it.
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import AuthGateProvider from '../../contexts/AuthGateProvider';
import RecipeScreen from '../../screens/RecipeScreen';
import { makeRecipeState } from '../factories/recipe';
import { makeLoggedOutUserState, makeUserState } from '../factories/user';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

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
async function openRecipe({ shown = recipe, user = makeUserState(), routes = {} } = {}) {
  global.fetch.mockImplementation((url) => {
    const route = Object.keys(routes).find((part) => String(url).includes(part));
    return route ? routes[route]() : Promise.resolve(makeResponse({ result: true }));
  });
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
  const { store } = await renderWithProviders(
    <AuthGateProvider>
      <RecipeScreen route={{ params: { recipe: shown } }} navigation={navigation} />
    </AuthGateProvider>,
    {
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user,
        recipe: makeRecipeState([shown]),
      },
    },
  );
  return { navigation, store };
}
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
    expect(screen.getAllByText(/^message/).map((node) => node.props.children)).toEqual([
      'message c1',
      'message c2',
    ]);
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
