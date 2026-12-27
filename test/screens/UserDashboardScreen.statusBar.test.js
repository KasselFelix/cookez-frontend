// The dashboard hero runs under the status bar, then scrolls away with the
// list: the clock and icons follow what is behind them, in the five themes.
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { makeRecipeState } from '../factories/recipe';
import { contrastRatio } from '../helpers/colorDistance';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { GUEST_CATALOG_KEY } from '../../modules/catalogLoad';
import { setCatalogRecipes } from '../../reducers/recipe';
import UserDashboardScreen from '../../screens/UserDashboardScreen';
import { THEMES } from '../../styles/themes';

const mockStatusBar = jest.fn(() => null);
jest.mock('expo-status-bar', () => ({
  StatusBar: (props) => mockStatusBar(props),
}));
// The harness has no SafeAreaProvider; the tab bar height is irrelevant here.
jest.mock('../../hooks/useTabBarHeight', () => ({ __esModule: true, default: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => ({ top: 40, bottom: 0, left: 0, right: 0 }),
}));

const RECIPE = {
  _id: 'r1',
  name: 'Tarte Tatin',
  votes: [],
  tags: [],
  origin: [],
  comments: [],
  ingredients: [],
  imageUrl: null,
};

// theme: [over the hero, over the list]
const EXPECTED = {
  light: ['light', 'dark'],
  dark: ['light', 'light'],
  pastelMint: ['dark', 'dark'],
  pastelPeach: ['dark', 'dark'],
  pastelLavender: ['light', 'dark'],
};

const HEADER_HEIGHT = 140;
const scrollTo = (y) =>
  fireEvent.scroll(screen.getByTestId('dashboard-scroll'), {
    nativeEvent: { contentOffset: { x: 0, y } },
  });

async function renderDashboard(themeKey) {
  await AsyncStorage.setItem('userTheme', themeKey);
  const { store } = await renderWithProviders(
    <UserDashboardScreen navigation={{ navigate: jest.fn() }} />,
    {
      preloadedState: { user: { value: {} }, recipe: makeRecipeState([RECIPE]) },
    },
  );
  await fireEvent(await screen.findByTestId('dashboard-header'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 320, height: HEADER_HEIGHT } },
  });
  return store;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockStatusBar.mockClear();
  global.fetch = jest.fn((url) =>
    Promise.resolve({
      json: () =>
        Promise.resolve(
          url.includes('/recipes/all') ? { result: true, recipes: [RECIPE] } : { result: false },
        ),
    }),
  );
});

afterEach(() => {
  delete global.fetch;
});

describe('UserDashboardScreen status bar', () => {
  it.each(Object.entries(EXPECTED))(
    'follows the hero, then the list, in the %s theme',
    async (themeKey, [overHero, overList]) => {
      await renderDashboard(themeKey);
      await waitFor(() => expect(mockStatusBar).toHaveBeenLastCalledWith({ style: overHero }));

      await scrollTo(HEADER_HEIGHT);
      expect(mockStatusBar).toHaveBeenLastCalledWith({ style: overList });

      await scrollTo(0);
      expect(mockStatusBar).toHaveBeenLastCalledWith({ style: overHero });
    },
  );

  it('switches when the hero leaves the middle of the status bar', async () => {
    await renderDashboard('light');

    // 21 px of hero left, under a clock drawn 20 px from the top.
    await scrollTo(HEADER_HEIGHT - 21);
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'light' });

    await scrollTo(HEADER_HEIGHT - 20);
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });
  });

  it('returns to the theme style while iOS bounces the hero below the clock', async () => {
    await renderDashboard('light');

    await scrollTo(-20);
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'light' });

    await scrollTo(-21);
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });

    await scrollTo(0);
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'light' });
  });

  // A diet or an allergy saved from the profile loads the catalog again: the
  // list goes away, then comes back at the top without a scroll event.
  it('starts over the hero again when the list comes back after a reload', async () => {
    const store = await renderDashboard('light');
    await scrollTo(HEADER_HEIGHT);
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });

    await act(async () => store.dispatch(setCatalogRecipes([RECIPE], 'someone else')));
    expect(screen.queryByTestId('dashboard-scroll')).toBeNull();

    await act(async () => store.dispatch(setCatalogRecipes([RECIPE], GUEST_CATALOG_KEY)));
    expect(screen.getByTestId('dashboard-scroll')).toBeTruthy();
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'light' });
  });

  it.each(Object.keys(EXPECTED))('keeps white icons for a hero dark enough: %s', (themeKey) => {
    const css = THEMES[themeKey];
    const white = contrastRatio('#ffffff', css.gradient.hero.colors[0]);

    // 3:1 is the WCAG floor for icons.
    if (css.heroStatusBarStyle === 'light') expect(white).toBeGreaterThanOrEqual(3);
    else expect(contrastRatio('#000000', css.gradient.hero.colors[0])).toBeGreaterThan(white);
  });
});
