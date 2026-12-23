// The expiry label of a pantry item was written in its urgency colour:
// amber fell to 1.1:1 on the lavender card (seen on the emulator,
// 2026-12-19) and red stayed under 4.5:1 in every light theme. The colour
// moved to the icon; the label is neutral700.
import React from 'react';
import { StyleSheet } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { contrastRatio } from '../../helpers/colorDistance';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import InventoryItemCard from '../../../components/inventory/InventoryItemCard';

const item = (daysUntilExpiry) => ({
  _id: 'p1',
  ingredient: { name: 'milk' },
  quantity: 1,
  unit: 'l',
  storageLocation: 'fridge',
  daysUntilExpiry,
});

async function renderCard(days, themeKey = 'pastelLavender') {
  await AsyncStorage.setItem('userTheme', themeKey);
  await renderWithProviders(
    <InventoryItemCard item={item(days)} onEdit={jest.fn()} onDelete={jest.fn()} />,
    { withNavigation: false, preloadedState: { locale: { value: { lang: 'en' } } } },
  );
}

afterEach(async () => {
  await AsyncStorage.clear();
});

describe('InventoryItemCard expiry label', () => {
  it.each([
    [1, 'Expires in 1 day', 'warningInk'],
    [0, 'Expires today', 'warningInk'],
    [-1, 'Expired', 'error'],
  ])(
    'writes "%s days" in neutral700, the urgency colour on the icon',
    async (days, label, token) => {
      await renderCard(days);
      const lavender = THEMES.pastelLavender.palette;

      await waitFor(() => {
        const style = StyleSheet.flatten(screen.getByText(label).props.style);
        expect(style.color).toBe(lavender.neutral700);
      });
      expect(StyleSheet.flatten(screen.getByText(label).props.style).fontWeight).toBe('600');
      // The urgency colour is the stroke of the icon beside the label.
      const icon = screen.getByTestId('inventory-expiry-icon').children[0];
      expect(icon.props.stroke).toBe(lavender[token]);
    },
  );

  it('has no icon for a date still far', async () => {
    await renderCard(10);
    expect(await screen.findByText('Expires in 10 days')).toBeTruthy();
    expect(screen.queryByTestId('inventory-expiry-icon')).toBeNull();
  });

  it.each(THEME_KEYS)('keeps the label at 4.5:1 or more on the card in %s', (key) => {
    const { palette } = THEMES[key];
    expect(contrastRatio(palette.surfaceCard, palette.neutral700)).toBeGreaterThanOrEqual(4.5);
  });

  // accent500 drew the "expires soon" icon until 2026-12-23, at 1.1:1 on the lavender card and
  // under 3:1 on every light card. An icon needs 3:1.
  it.each(THEME_KEYS)('keeps the urgency icons at 3:1 or more on the card in %s', (key) => {
    const { palette } = THEMES[key];
    expect(contrastRatio(palette.surfaceCard, palette.warningInk)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(palette.surfaceCard, palette.error)).toBeGreaterThanOrEqual(3);
  });
});
