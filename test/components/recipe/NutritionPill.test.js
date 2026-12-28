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

  it.each(THEME_KEYS)('is drawn in the accent colours of the %s theme', async (themeKey) => {
    const { accent200, accent500 } = THEMES[themeKey].palette;
    await AsyncStorage.setItem('userTheme', themeKey);
    await renderWithProviders(<NutritionPill caloriesPerServing={300} onPress={() => {}} />, {
      withNavigation: false,
    });

    await waitFor(() => {
      const surface = screen.getByTestId('nutrition-pill-surface');
      const { backgroundImage } = StyleSheet.flatten(surface.props.style);
      expect(backgroundImage).toContain(`${accent200}, ${accent500}`);
    });
    // React Native draws nothing for a colour it cannot read, and reports nothing.
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/NaN|undefined/);
  });

  // Eight translucent radial-gradient backgrounds crash the Android emulator when it draws without
  // a graphics card, as on a CI runner. The opaque one of the surface is fine.
  it('draws its orbs without a radial-gradient background', async () => {
    await renderWithProviders(<NutritionPill caloriesPerServing={300} onPress={() => {}} />, {
      withNavigation: false,
    });

    const drawing = JSON.stringify(screen.toJSON());
    expect(drawing.match(/RNSVGRadialGradient/g)).toHaveLength(8);
    expect(drawing.match(/radial-gradient/g)).toHaveLength(1);
  });

  it('covers the whole pill with its drawing, and is touched over 48 dp', async () => {
    await renderWithProviders(<NutritionPill caloriesPerServing={300} onPress={() => {}} />, {
      withNavigation: false,
    });

    const halo = screen.getByTestId('nutrition-pill-surface').parent;
    expect(StyleSheet.flatten(halo.props.style)).toMatchObject({
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    });
    const pill = screen.getByRole('button');
    const { height } = StyleSheet.flatten(pill.props.style);
    expect(height + 2 * pill.props.hitSlop).toBeGreaterThanOrEqual(48);
  });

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
