// A stat label stays on one line and may shrink to fit its cell, so a long
// translated label ("CUISINÉS" on a 320 dp screen) is not cut by an ellipsis.
// What it looks like is checked on the emulator; this pins the props.
import React from 'react';
import { StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { THEMES } from '../../../styles/themes';
import MonoStat from '../../../components/profile/MonoStat';

describe('MonoStat label', () => {
  it('shrinks to fit on one line instead of ending in an ellipsis', async () => {
    await renderWithProviders(<MonoStat value={0} label="Cuisinés" />, { withNavigation: false });
    const label = screen.getByText('Cuisinés');
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
    expect(label.props.minimumFontScale).toBe(0.8);
  });

  // The cell used the system monospace font (Menlo, Android's monospace),
  // foreign to the theme fonts on the profile and the inventory.
  it('uses the theme fonts, with tabular figures for the value', async () => {
    await renderWithProviders(<MonoStat value={12} label="Recettes" />, { withNavigation: false });
    const value = StyleSheet.flatten(screen.getByText('12').props.style);
    const label = StyleSheet.flatten(screen.getByText('Recettes').props.style);
    expect(value.fontFamily).toBe(THEMES.light.typography.fontDisplay);
    expect(value.fontVariant).toEqual(['tabular-nums']);
    expect(label.fontFamily).toBe(THEMES.light.typography.fontUI);
  });
});
