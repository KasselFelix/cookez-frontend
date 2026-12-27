// A Settings row takes every colour and font size from the active theme
// (useTheme), never from styles/Global, which only knows the light theme.
import React from 'react';
import { StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithProviders } from '../../helpers/renderWithProviders';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import SettingsRow from '../../../components/profile/SettingsRow';

const styleOf = (node) => StyleSheet.flatten(node.props.style);

describe('SettingsRow', () => {
  afterEach(async () => {
    await AsyncStorage.clear();
  });

  it.each(THEME_KEYS)('follows the %s theme', async (themeKey) => {
    await AsyncStorage.setItem('userTheme', themeKey);
    const theme = THEMES[themeKey];
    await renderWithProviders(
      <SettingsRow label="Langue" value="Français" onPress={() => {}} testID="row" />,
      { withNavigation: false },
    );

    await waitFor(() =>
      expect(styleOf(screen.getByText('Langue')).color).toBe(theme.palette.neutral900),
    );
    const row = styleOf(screen.getByTestId('row'));
    expect(row.backgroundColor).toBe(theme.palette.surfaceCard);
    expect(row.borderBottomColor).toBe(theme.palette.neutral200);
    expect(styleOf(screen.getByText('Langue')).fontSize).toBe(theme.typography.bodySmSize);
    expect(styleOf(screen.getByText('Français'))).toMatchObject({
      color: theme.palette.neutral500,
      fontSize: theme.typography.captionSize,
      fontFamily: theme.typography.fontUI,
    });
  });

  it('writes a danger row in the error colour and runs its action', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<SettingsRow label="Se déconnecter" onPress={onPress} danger />, {
      withNavigation: false,
    });

    const label = screen.getByText('Se déconnecter');
    expect(styleOf(label).color).toBe(THEMES.light.palette.error);
    await fireEvent.press(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
