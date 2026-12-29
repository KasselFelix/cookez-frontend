// The Android back button closes the open sheet of a recipe before it leaves
// the recipe: the nutrition sheet, then the comment composer.
import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import AuthGateProvider from '../../contexts/AuthGateProvider';
import CommentSheetProvider from '../../contexts/CommentSheetProvider';
import RecipeScreen from '../../screens/RecipeScreen';
import { makeRecipeState } from '../factories/recipe';
import { makeUserState } from '../factories/user';
import { fakeBackButton } from '../helpers/backButton';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { mockFetchJsonAlways } from '../mocks/api';

jest.mock('@gorhom/bottom-sheet', () => require('../helpers/movingBottomSheet'));

const recipe = {
  _id: 'r1',
  name: 'Rice bowl',
  servings: 2,
  votes: [],
  steps: ['Cook the rice'],
  origin: [],
  comments: [],
  ingredients: [
    {
      ingredient: { _id: 'i1', name: 'rice', quantity: 1, defaultUnit: 'g' },
      name: 'rice',
      quantity: 200,
      unit: 'g',
    },
  ],
  nutritionPerServing: { calories: 130 },
};

const nav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };

afterEach(() => jest.restoreAllMocks());

it.each([
  ['nutrition sheet', 'Open nutrition details', () => screen.queryByText('Per serving')],
  ['comment sheet', 'Add a comment', () => screen.queryByLabelText('Your comment')],
])('closes the %s, then leaves the recipe', async (_name, opener, content) => {
  mockFetchJsonAlways({ result: true });
  const press = fakeBackButton();
  const app = (shown) => (
    <AuthGateProvider>
      <CommentSheetProvider>{shown}</CommentSheetProvider>
    </AuthGateProvider>
  );
  const { rerender } = await renderWithProviders(app(null), {
    preloadedState: {
      locale: { value: { lang: 'en' } },
      user: makeUserState(),
      recipe: makeRecipeState([recipe]),
    },
  });
  // The navigator listens before its screens do, and after the sheet drawn around it.
  const leave = jest.fn(() => true);
  BackHandler.addEventListener('hardwareBackPress', leave);
  await rerender(app(<RecipeScreen route={{ params: { recipe } }} navigation={nav} />));
  expect(content()).toBeNull();

  // The comment sheet opens from the action row and from the floating button.
  const [button] = await screen.findAllByLabelText(opener);
  await fireEvent.press(button);
  expect(content()).not.toBeNull();

  let taken;
  await act(async () => {
    taken = press();
  });
  expect(taken).toBe(true);
  expect(content()).toBeNull();
  expect(leave).not.toHaveBeenCalled();
  press();
  expect(leave).toHaveBeenCalledTimes(1);
});
