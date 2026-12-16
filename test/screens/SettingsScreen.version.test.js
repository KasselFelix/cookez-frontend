// The About row shows the app version from app.json (through expo-constants),
// the same number in every language, instead of a hard-coded translation.
import React from 'react';
import { screen } from '@testing-library/react-native';

import SettingsScreen from '../../screens/SettingsScreen';
import { makeUserState } from '../factories/user';
import { renderWithProviders } from '../helpers/renderWithProviders';

const appJsonVersion = require('../../app.json').expo.version;

let mockExpoConfig;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockExpoConfig;
    },
  },
}));

// The Reanimated test mock has no LinearTransition, and these rows are unrelated.
jest.mock('../../components/profile/ExpandableSettingsRow', () => () => null);

const navigation = { navigate: jest.fn(), goBack: jest.fn(), reset: jest.fn() };

async function renderIn(lang) {
  await renderWithProviders(<SettingsScreen navigation={navigation} />, {
    preloadedState: { user: makeUserState(), locale: { value: { lang } } },
  });
}

describe('SettingsScreen, app version', () => {
  beforeEach(() => {
    mockExpoConfig = { version: appJsonVersion };
  });

  it.each(['fr', 'en'])('shows the app.json version in %s', async (lang) => {
    await renderIn(lang);
    expect(screen.getByText(`v${appJsonVersion}`)).toBeTruthy();
  });

  it('follows the version of the running build or update', async () => {
    mockExpoConfig = { version: '2.3.1' };
    await renderIn('fr');
    expect(screen.getByText('v2.3.1')).toBeTruthy();
  });

  it('shows no number when the config has none', async () => {
    mockExpoConfig = undefined;
    await renderIn('fr');
    expect(screen.getByText('Version')).toBeTruthy();
    expect(screen.queryByText(/^v/)).toBeNull();
  });
});
