// The "expiring soon" dot of the pantry summary sits on the screen background. In accent500 it
// read at 1.1:1 in lavender (2026-12-19); it is warningInk now, at 3:1 or more in every theme.
import React from 'react';
import { StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { contrastRatio } from '../../helpers/colorDistance';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import InventorySummaryRow from '../../../components/inventory/InventorySummaryRow';

afterEach(async () => {
  await AsyncStorage.clear();
});

// The dot is the coloured View just before its segment's text.
function dotBeside(textElement) {
  const segment = textElement;
  const dot = segment.parent.children.find((child) => child !== segment);
  return StyleSheet.flatten(dot.props.style).backgroundColor;
}

describe('InventorySummaryRow dots', () => {
  it('draws the expiring-soon dot in warningInk and the expired one in error', async () => {
    await AsyncStorage.setItem('userTheme', 'pastelLavender');
    await renderWithProviders(
      <InventorySummaryRow summary={{ total: 5, expiringSoon: 2, expired: 1 }} />,
      { withNavigation: false, preloadedState: { locale: { value: { lang: 'en' } } } },
    );
    const lavender = THEMES.pastelLavender.palette;

    expect(dotBeside(await screen.findByText(/2 expiring soon/i))).toBe(lavender.warningInk);
    expect(dotBeside(screen.getByText(/1 expired/i))).toBe(lavender.error);
  });

  it.each(THEME_KEYS)('keeps the warning dot at 3:1 or more on the background in %s', (key) => {
    const { palette } = THEMES[key];
    expect(contrastRatio(palette.background, palette.warningInk)).toBeGreaterThanOrEqual(3);
  });
});
