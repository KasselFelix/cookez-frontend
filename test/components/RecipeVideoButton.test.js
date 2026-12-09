// Render tests for the RecipeVideoButton affordance.
//
// When a recipe carries a `videoUrl`, the detail screen renders a "Watch video"
// button that opens the URL with the OS browser (Linking.openURL — the same
// project pattern as AmazonAffiliateButton). When videoUrl is null/empty the
// component renders nothing.

import React from 'react';
import { Linking, StyleSheet } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { renderWithProviders } from '../helpers/renderWithProviders';
import { contrastRatio } from '../helpers/colorDistance';
import { THEMES, THEME_KEYS } from '../../styles/themes';
import RecipeVideoButton from '../../components/recipe/RecipeVideoButton';

describe('RecipeVideoButton', () => {
  beforeEach(() => {
    jest.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve());
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
  });

  it('renders a button when a videoUrl is present', async () => {
    await renderWithProviders(<RecipeVideoButton videoUrl="https://youtu.be/abc" />, {
      withNavigation: false,
    });
    expect(screen.getByRole('link')).toBeTruthy();
  });

  it('renders nothing when videoUrl is null', async () => {
    await renderWithProviders(<RecipeVideoButton videoUrl={null} />, { withNavigation: false });
    // The harness also draws an empty toast host: assert on the button.
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('renders nothing when videoUrl is empty/whitespace', async () => {
    await renderWithProviders(<RecipeVideoButton videoUrl="   " />, { withNavigation: false });
    // The harness also draws an empty toast host: assert on the button.
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('opens the URL via Linking on press', async () => {
    await renderWithProviders(<RecipeVideoButton videoUrl="https://youtu.be/abc" />, {
      withNavigation: false,
    });
    await fireEvent.press(screen.getByRole('link'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://youtu.be/abc');
  });

  it('exposes an accessibility label', async () => {
    await renderWithProviders(<RecipeVideoButton videoUrl="https://youtu.be/abc" />, {
      withNavigation: false,
    });
    const node = screen.getByRole('link');
    expect(node.props.accessibilityLabel).toBeTruthy();
  });

  // White on primary600 read at 1.7:1 in mint and 2.1:1 in peach.
  it.each(THEME_KEYS)('keeps its label readable on the button in %s', async (themeKey) => {
    await AsyncStorage.setItem('userTheme', themeKey);
    await renderWithProviders(<RecipeVideoButton videoUrl="https://youtu.be/abc" />, {
      withNavigation: false,
    });
    // The stored theme loads after the first render.
    await waitFor(() => {
      const button = StyleSheet.flatten(screen.getByRole('link').props.style);
      expect(button.backgroundColor).toBe(THEMES[themeKey].flow.actionBg);
    });
    const button = StyleSheet.flatten(screen.getByRole('link').props.style);
    const label = StyleSheet.flatten(screen.getByText(/Watch/).props.style);
    expect(contrastRatio(label.color, button.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  // The action colours also draw the comment button, the composer's send
  // button and the comment avatar: text at 4.5:1, icons at 3:1.
  it.each(THEME_KEYS)('has action colours that read on their background in %s', (themeKey) => {
    const { actionBg, actionText, actionIcon } = THEMES[themeKey].flow;
    expect(contrastRatio(actionText, actionBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(actionIcon, actionBg)).toBeGreaterThanOrEqual(3);
  });
});
