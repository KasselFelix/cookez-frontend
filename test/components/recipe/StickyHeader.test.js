// The header fades in over the recipe photo and takes the place behind the
// clock. Its blur and the status bar stayed light whatever the theme: in dark, a
// grey band under a dark clock.
import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, screen, waitFor } from '@testing-library/react-native';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import StickyHeader from '../../../components/recipe/StickyHeader';

const mockStatusBar = jest.fn(() => null);
jest.mock('expo-status-bar', () => ({
  StatusBar: (props) => mockStatusBar(props),
}));
// The library's mock never runs a reaction: scrollTo() runs this one.
let mockReaction;
jest.mock('react-native-reanimated', () => ({
  ...require('react-native-reanimated/mock'),
  useAnimatedReaction: (prepare, react) => {
    mockReaction = { prepare, react };
  },
}));

// theme: icons over the header. Over the photo, they are dark in every theme.
const OVER_HEADER = {
  light: 'dark',
  dark: 'light',
  pastelMint: 'dark',
  pastelPeach: 'dark',
  pastelLavender: 'dark',
};

async function renderHeader(themeKey) {
  await AsyncStorage.setItem('userTheme', themeKey);
  const scrollY = { value: 0 };
  await renderWithProviders(
    <StickyHeader scrollY={scrollY} title="Tarte Tatin" onBack={jest.fn()} />,
    { withNavigation: false },
  );
  const blurTint = () => screen.getByTestId('sticky-header-blur').children[0].props.tint;
  await waitFor(() => expect(blurTint()).toBe(themeKey === 'dark' ? 'dark' : 'light'));

  const scrollTo = (y) =>
    act(() => {
      const before = mockReaction.prepare();
      scrollY.value = y;
      mockReaction.react(mockReaction.prepare(), before);
    });
  return scrollTo;
}

describe('StickyHeader', () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
  });

  it.each(THEME_KEYS)(
    'keeps the clock readable over the photo, then over the header in %s',
    async (themeKey) => {
      const scrollTo = await renderHeader(themeKey);
      expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });

      // The header fades in from 120 to 240: the photo still shows at first.
      await scrollTo(150);
      expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });

      await scrollTo(200);
      expect(mockStatusBar).toHaveBeenLastCalledWith({ style: OVER_HEADER[themeKey] });

      // Back to the top, where iOS bounces past the edge.
      await scrollTo(-60);
      expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });
    },
  );

  // Android has no blur here: a see-through fill let the text of the page show.
  it.each(THEME_KEYS)('hides the page scrolling under it on Android in %s', async (themeKey) => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderHeader(themeKey);

    const { backgroundColor } = StyleSheet.flatten(
      screen.getByTestId('sticky-header-blur').props.style,
    );
    expect(backgroundColor).toBe(THEMES[themeKey].surface.raised);
    expect(backgroundColor).toMatch(/^#[0-9a-f]{6}$/); // no alpha
  });
});
