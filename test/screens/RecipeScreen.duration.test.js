// RecipeScreen shows the preparation time only when the recipe has one: an
// imported recipe at 0 min (a source field left at "0") shows no "0 min".
import React from 'react';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
import RecipeScreen from '../../screens/RecipeScreen';

// Complete as /recipes/result sends it, so the screen loads nothing more.
const recipe = (preparationTime) => ({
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
  preparationTime,
});

const nav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };

async function renderRecipe(preparationTime) {
  const shown = recipe(preparationTime);
  await renderWithProviders(
    <RecipeScreen route={{ params: { recipe: shown } }} navigation={nav} />,
    {
      withNavigation: false,
      preloadedState: { locale: { value: { lang: 'en' } }, recipe: makeRecipeState([shown]) },
    },
  );
  await screen.findByText('130 kcal');
}

describe('RecipeScreen, preparation time', () => {
  it('shows a known time', async () => {
    await renderRecipe(25);
    expect(screen.getByText('25 min')).toBeTruthy();
  });

  it.each([
    ['at 0 min', 0],
    ['without a time', null],
  ])('shows no time for a recipe %s', async (_label, minutes) => {
    await renderRecipe(minutes);
    expect(screen.queryByText(/\d+ min/)).toBeNull();
  });
});
