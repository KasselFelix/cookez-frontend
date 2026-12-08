// A missing photo showed a surface close to the card's own (a ΔE of 5 to 8
// in four themes of five): on the Dashboard, and on iOS where cards have no
// visible shadow, the empty image slot could not be told from the card.
// The first fix, a saturated frame, was judged too strong (2026-12-08).
import React from 'react';
import { processColor } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { renderWithProviders } from '../helpers/renderWithProviders';
import { deltaE } from '../helpers/colorDistance';
import { THEMES, THEME_KEYS } from '../../styles/themes';
import RecipeImagePlaceholder from '../../components/recipe/RecipeImagePlaceholder';

describe('RecipeImagePlaceholder', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it.each(THEME_KEYS)('uses the %s theme frame, with an accessible label', async (themeKey) => {
    await AsyncStorage.setItem('userTheme', themeKey);
    await renderWithProviders(<RecipeImagePlaceholder />, { withNavigation: false });

    await waitFor(() => {
      // The native gradient receives its colours already processed.
      expect(screen.getByTestId('recipe-image-placeholder').props.colors).toEqual(
        THEMES[themeKey].card.placeholderGradient.map((c) => processColor(c)),
      );
    });
    expect(screen.getByLabelText('No photo for this recipe yet')).toBeTruthy();
  });

  // A saturated frame (ΔE 14 to 46 from the card) was then judged too strong:
  // the slot only deepens a little toward one corner. It started from the tag
  // tone, which in the pastel themes is also the screen colour (`surface`):
  // on the Dashboard, whose recently viewed cards are all image, the slot
  // melted into the screen in mint and peach (2026-12-08).
  it.each(THEME_KEYS)('stands apart from the card and the screen behind it, in %s', (themeKey) => {
    const theme = THEMES[themeKey];
    const [from, to] = theme.card.placeholderGradient;
    const behind = [theme.card.bg, theme.palette.surface, theme.palette.background];
    for (const color of behind) {
      expect(deltaE(from, color)).toBeGreaterThanOrEqual(4.5);
      expect(deltaE(to, color)).toBeGreaterThanOrEqual(10);
    }
    expect(deltaE(to, from)).toBeLessThanOrEqual(12);
  });
});
