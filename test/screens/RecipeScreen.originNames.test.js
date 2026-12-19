// RecipeScreen shows a recipe's origins in the reader's language, countries
// and regions alike; it showed the stored English value ("Italy").
import React from 'react';
import * as Localization from 'expo-localization';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
import { mockFetchJsonAlways } from '../mocks/api';
import RecipeScreen from '../../screens/RecipeScreen';

const recipe = {
  _id: 'r1',
  name: 'Rice bowl',
  servings: 2,
  votes: [],
  steps: ['Cook the rice'],
  origin: ['Italy', 'Mediterranean'],
  comments: [],
  ingredients: [
    {
      ingredient: { _id: 'i1', name: 'rice', quantity: 1, defaultUnit: 'g' },
      name: 'rice',
      quantity: 200,
      unit: 'g',
    },
  ],
};

const nav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };

async function renderRecipe(lang) {
  mockFetchJsonAlways({ result: true, recipe });
  await renderWithProviders(<RecipeScreen route={{ params: { recipe } }} navigation={nav} />, {
    withNavigation: false,
    preloadedState: {
      locale: { value: { lang } },
      recipe: makeRecipeState([recipe]),
    },
  });
}

afterEach(() => jest.restoreAllMocks());

describe('RecipeScreen origin names', () => {
  it('shows them in English', async () => {
    await renderRecipe('en');
    expect(await screen.findByText('🇮🇹 Italy · 🌍 Mediterranean')).toBeTruthy();
  });

  it('shows them in French', async () => {
    await renderRecipe('fr');
    expect(await screen.findByText('🇮🇹 Italie · 🌍 Méditerranée')).toBeTruthy();
  });

  it('follows a French phone in system mode', async () => {
    jest
      .spyOn(Localization, 'getLocales')
      .mockReturnValue([{ languageCode: 'fr', languageTag: 'fr-FR' }]);
    await renderRecipe('system');
    expect(await screen.findByText('🇮🇹 Italie · 🌍 Méditerranée')).toBeTruthy();
  });
});
