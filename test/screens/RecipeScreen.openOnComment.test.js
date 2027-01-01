// A recipe opened on one of its comments, from the comments tab: the screen
// goes to that comment, loads it when the app does not have it yet, and opens
// as usual when it is gone.
import React from 'react';
import { ScrollView, View } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import RecipeScreen from '../../screens/RecipeScreen';
import { fakeNavigation } from '../helpers/fakeNavigation';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
import { makeUserState } from '../factories/user';
import { makeResponse } from '../mocks/api';

const comment = (_id, overrides) => ({
  _id,
  username: 'chef',
  message: `message ${_id}`,
  date: '2026-12-01T10:00:00.000Z',
  parent: null,
  upCount: 0,
  downCount: 0,
  ...overrides,
});
// By score, c7 is the seventh, and r13 the last of its thirteen replies.
const comments = [
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => comment(`c${n}`, { upCount: 20 - n })),
  ...Array.from({ length: 13 }, (_, i) =>
    comment(`r${i + 1}`, { parent: 'c7', date: new Date(2026, 11, 2, 0, i).toISOString() }),
  ),
];
const recipe = {
  _id: 'recipe1',
  name: 'Rice bowl',
  servings: 2,
  votes: [],
  steps: [],
  origin: [],
  ingredients: [{ ingredient: { _id: 'i1', name: 'rice' }, name: 'rice', quantity: 1, unit: 'g' }],
  comments,
};

let scrollTo;
let measured;
let settle;
beforeEach(() => {
  measured = [];
  scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
  jest.spyOn(ScrollView.prototype, 'getInnerViewRef').mockReturnValue({});
  jest.spyOn(View.prototype, 'measureLayout').mockImplementation(function measure(_page, give) {
    measured.push(this.props.testID);
    give(0, 9000, 300, 80);
  });
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const details = () =>
  global.fetch.mock.calls.filter(([url]) => String(url).includes('/recipes/detail/'));
const frames = () => act(async () => new Promise((resolve) => setTimeout(resolve, 50)));

async function open(commentId, stored) {
  global.fetch.mockImplementation((url) =>
    String(url).includes('/recipes/detail/')
      ? new Promise((resolve, reject) => (settle = { resolve, reject }))
      : Promise.resolve(makeResponse({ result: true })),
  );
  const { store } = await renderWithProviders(
    <RecipeScreen
      route={{ params: { recipe: { _id: 'recipe1', name: 'Rice bowl' }, commentId } }}
      navigation={fakeNavigation('stack')}
    />,
    {
      withNavigation: false,
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user: makeUserState(),
        recipe: makeRecipeState([stored]),
      },
    },
  );
  await frames();
  return store;
}
const answer = async (body) => {
  await act(async () => settle.resolve(makeResponse({ isLogged: true, ...body })));
  await frames();
};

describe('RecipeScreen, opened on a comment', () => {
  it('unfolds the list up to it and goes there, once', async () => {
    await open('r13', recipe);
    expect(measured).toEqual(['comment-r13']);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(details()).toHaveLength(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Hide the replies' }));
    expect(screen.queryByText('message r13')).toBeNull();
    await frames();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('loads what others wrote since when it does not have it', async () => {
    const store = await open('r13', { ...recipe, comments: comments.slice(0, 8) });
    expect(details()).toHaveLength(1);
    expect(screen.getByText('message c1')).toBeTruthy();
    expect(scrollTo).not.toHaveBeenCalled();

    const other = [{ ...recipe.ingredients[0], quantity: 5 }];
    await answer({ result: true, recipe: { ...recipe, ingredients: other } });
    expect(measured).toEqual(['comment-r13']);
    // Marked for my allergies: never replaced by these.
    expect(store.getState().recipe.value[0].ingredients).toBe(recipe.ingredients);
  });

  it('waits for a recipe that is not there yet, loaded once', async () => {
    await open('c7', { _id: 'recipe1', name: 'Rice bowl', comments: ['c7'] });
    await answer({ result: true, recipe });
    expect(details()).toHaveLength(1);
    expect(measured).toEqual(['comment-c7']);
  });

  it('opens as usual on a comment deleted since', async () => {
    await open('gone', recipe);
    await answer({ result: true, recipe });
    expect(details()).toHaveLength(1);
    expect(screen.getByText('message c1')).toBeTruthy();
    expect(screen.queryByText('message c4')).toBeNull();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('goes there after a new try when the first load failed', async () => {
    await open('c7', { _id: 'recipe1', name: 'Rice bowl' });
    await act(async () => settle.reject(new TypeError('Network request failed')));
    expect(scrollTo).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    await answer({ result: true, recipe });
    expect(measured).toEqual(['comment-c7']);
  });
});
