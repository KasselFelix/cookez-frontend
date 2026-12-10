import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import NutritionPill from '../../../components/recipe/NutritionPill';

// WCAG relative luminance and contrast ratio of two #rrggbb colors.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('NutritionPill', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it.each(THEME_KEYS)(
    'writes the kcal in the %s theme ink, readable on both ends of the gradient',
    async (themeKey) => {
      const theme = THEMES[themeKey];
      await AsyncStorage.setItem('userTheme', themeKey);
      await renderWithProviders(<NutritionPill caloriesPerServing={561.6} onPress={() => {}} />, {
        withNavigation: false,
      });

      await waitFor(() => {
        const text = StyleSheet.flatten(screen.getByText('562 kcal').props.style);
        expect(text.color).toBe(theme.pill.nutritionInk);
      });
      for (const stop of ['accent200', 'accent500']) {
        expect(contrast(theme.pill.nutritionInk, theme.palette[stop])).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it('opens the nutrition sheet on press', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<NutritionPill caloriesPerServing={300} onPress={onPress} />, {
      withNavigation: false,
    });

    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders nothing without calories', async () => {
    await renderWithProviders(<NutritionPill caloriesPerServing={null} onPress={() => {}} />, {
      withNavigation: false,
    });

    expect(screen.queryByRole('button')).toBeNull();
  });
});
