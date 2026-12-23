// The "use these ingredients soon" banner of RecipeScreen drew its border and icon in accent500,
// at 1.2 to 1.5:1 on its cream background, and in the dark theme kept that light cream behind
// light text (1.1:1). Both are warningInk on a per-theme warningBg now.
import React from 'react';
import { StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { contrastRatio } from '../../helpers/colorDistance';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import ExpiryAlert from '../../../components/recipe/ExpiryAlert';

afterEach(async () => {
  await AsyncStorage.clear();
});

describe('ExpiryAlert colours', () => {
  it.each(['pastelLavender', 'dark'])(
    'draws its border and icon in warningInk in %s',
    async (key) => {
      await AsyncStorage.setItem('userTheme', key);
      await renderWithProviders(<ExpiryAlert ingredients={[{ name: 'milk' }]} />, {
        withNavigation: false,
        preloadedState: { locale: { value: { lang: 'en' } } },
      });
      const { palette } = THEMES[key];

      // Waits for the stored theme, then reads the banner.
      const title = await screen.findByText('Use these ingredients soon');
      expect(StyleSheet.flatten(title.props.style).color).toBe(palette.neutral900);
      // title → body → banner
      const bannerView = title.parent.parent;
      const banner = StyleSheet.flatten(bannerView.props.style);
      expect(banner.backgroundColor).toBe(palette.warningBg);
      expect(banner.borderLeftColor).toBe(palette.warningInk);
      const icon = bannerView.children[0];
      expect(StyleSheet.flatten(icon.props.style).color).toBe(palette.warningInk);
    },
  );

  it.each(THEME_KEYS)('reads at 4.5:1 (text) and 3:1 (icon) on its background in %s', (key) => {
    const { palette } = THEMES[key];
    expect(contrastRatio(palette.warningBg, palette.neutral900)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.warningBg, palette.neutral700)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.warningBg, palette.warningInk)).toBeGreaterThanOrEqual(3);
  });
});
