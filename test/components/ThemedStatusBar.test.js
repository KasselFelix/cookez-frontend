import React from 'react';
import { waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { renderWithProviders } from '../helpers/renderWithProviders';
import ThemedStatusBar from '../../components/ThemedStatusBar';

const mockStatusBar = jest.fn(() => null);
jest.mock('expo-status-bar', () => ({
  StatusBar: (props) => mockStatusBar(props),
}));

const EXPECTED = {
  light: 'dark',
  dark: 'light',
  pastelMint: 'dark',
  pastelPeach: 'dark',
  pastelLavender: 'dark',
};

describe('ThemedStatusBar', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockStatusBar.mockClear();
  });

  it.each(Object.entries(EXPECTED))(
    'draws %s-theme status bar icons in the %s style',
    async (themeKey, style) => {
      await AsyncStorage.setItem('userTheme', themeKey);
      await renderWithProviders(<ThemedStatusBar />, { withNavigation: false });

      await waitFor(() => {
        expect(mockStatusBar).toHaveBeenLastCalledWith({ style });
      });
    },
  );
});
