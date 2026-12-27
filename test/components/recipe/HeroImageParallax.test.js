import React from 'react';
import { StyleSheet, processColor } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import css from '../../../styles/Global';
import HeroImageParallax from '../../../components/recipe/HeroImageParallax';

const scrollY = { value: 0 };

describe('HeroImageParallax status bar scrim', () => {
  beforeEach(() => {
    useSafeAreaInsets.mockReturnValue({ top: 40, bottom: 0, left: 0, right: 0 });
  });

  it.each([
    ['a photo', { uri: 'https://example.com/tarte.jpg' }],
    ['the placeholder', undefined],
  ])('veils the status bar area over %s', async (_label, source) => {
    await render(<HeroImageParallax scrollY={scrollY} source={source} />);

    const scrim = screen.getByTestId('hero-status-bar-scrim');
    const style = StyleSheet.flatten(scrim.props.style);
    expect(style.top).toBe(0);
    expect(style.height).toBe(40 + css.spacing.lg);
    // expo-linear-gradient hands native colors (processColor) to its view.
    expect(scrim.props.colors).toEqual(css.gradient.statusBarScrim.colors.map(processColor));
  });
});
