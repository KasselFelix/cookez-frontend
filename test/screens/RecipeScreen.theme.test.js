// RecipeScreen and its parts read the static light tokens (styles/Global):
// in the mint and peach themes the sheet under a recipe image stayed cream
// (#f2ede7), and the dark theme showed a light screen. They follow the chosen
// theme now, and the parts that took tokens no theme overrides (meta pills,
// origin, empty comments card) stay readable in every theme.
import React from 'react';
import { StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { renderWithProviders } from '../helpers/renderWithProviders';
import { contrastRatio, deltaE } from '../helpers/colorDistance';
import { makeRecipeState } from '../factories/recipe';
import { mockFetchJsonAlways } from '../mocks/api';
import { THEMES, THEME_KEYS } from '../../styles/themes';
import RecipeScreen from '../../screens/RecipeScreen';

const recipe = {
  _id: 'r1',
  name: 'Rice bowl',
  servings: 2,
  votes: [],
  steps: ['Cook the rice'],
  origin: ['France'],
  preparationTime: 60,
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

// Background colours of the title's host ancestors, nearest first.
function backgroundsAbove(node) {
  const colors = [];
  for (let n = node.parent; n; n = n.parent) {
    const bg = StyleSheet.flatten(n.props?.style)?.backgroundColor;
    if (bg) colors.push(bg);
  }
  return colors;
}

async function renderInTheme(themeKey) {
  await AsyncStorage.setItem('userTheme', themeKey);
  mockFetchJsonAlways({ result: true, recipe });
  await renderWithProviders(<RecipeScreen route={{ params: { recipe } }} navigation={nav} />, {
    withNavigation: false,
    preloadedState: {
      locale: { value: { lang: 'en' } },
      recipe: makeRecipeState([recipe]),
    },
  });
  await screen.findByText('130 kcal');
}

// Contrast of a text against the nearest background behind it.
function contrastOnBackground(node) {
  return contrastRatio(StyleSheet.flatten(node.props.style).color, backgroundsAbove(node)[0]);
}

describe('RecipeScreen theme', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it.each(THEME_KEYS)(
    'keeps the meta pills, origin and empty comments readable in %s',
    async (themeKey) => {
      await renderInTheme(themeKey);

      expect(contrastOnBackground(screen.getByText('60 min'))).toBeGreaterThanOrEqual(4.5);
      expect(contrastOnBackground(screen.getByText(/France/))).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastOnBackground(screen.getByText('Be the first to comment')),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );

  // The comments card stands apart from the step card and from the screen,
  // except in dark, where a distinct card hurt the sheet's clarity.
  it.each(['light', 'pastelMint', 'pastelPeach', 'pastelLavender'])(
    'sets the comments card apart from the steps and the screen in %s',
    async (themeKey) => {
      await renderInTheme(themeKey);
      const comments = backgroundsAbove(screen.getByText('Be the first to comment'))[0];
      const steps = backgroundsAbove(screen.getByText(/Cook the rice/))[0];
      expect(comments).toBe(THEMES[themeKey].surface.comment);
      expect(deltaE(comments, steps)).toBeGreaterThanOrEqual(4.5);
      expect(deltaE(comments, THEMES[themeKey].palette.background)).toBeGreaterThanOrEqual(4.5);
    },
  );

  // The comments read in primary900 in light and pastel, and in the usual
  // off-white in dark, where primary900 is a dark teal.
  it.each(THEME_KEYS)(
    'writes the empty comments title in the comment ink in %s',
    async (themeKey) => {
      await renderInTheme(themeKey);
      const title = screen.getByText('Be the first to comment');
      const ink = StyleSheet.flatten(title.props.style).color;
      expect(ink).toBe(
        themeKey === 'dark' ? THEMES.dark.palette.neutral900 : THEMES[themeKey].palette.primary900,
      );
      expect(contrastOnBackground(title)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(['pastelMint', 'pastelPeach', 'dark'])(
    'lays the recipe sheet on the %s background',
    async (themeKey) => {
      await renderInTheme(themeKey);
      const theme = THEMES[themeKey];
      // The sticky header repeats the name: take the sheet's title.
      const title = screen
        .getAllByText('Rice bowl')
        .find((n) => StyleSheet.flatten(n.props.style).fontSize === theme.typography.h1Size);
      expect(backgroundsAbove(title)[0]).toBe(theme.palette.background);
      expect(StyleSheet.flatten(title.props.style).color).toBe(theme.palette.neutral900);
    },
  );
});
