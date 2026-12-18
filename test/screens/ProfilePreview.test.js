// The user previews their own profile as others see it (PublicProfileScreen)
// from the Profile top bar and from Settings, next to Personal info. In the
// preview, "Edit profile" leads back to Settings without stacking a second one.
import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import ProfileScreen from '../../screens/ProfileScreen';
import PublicProfileScreen from '../../screens/PublicProfileScreen';
import SettingsScreen from '../../screens/SettingsScreen';
import { makeUserState } from '../factories/user';
import { makeResponse } from '../mocks/api';
import { renderWithProviders } from '../helpers/renderWithProviders';

// The Reanimated test mock has no LinearTransition, and these rows are unrelated.
jest.mock('../../components/profile/ExpandableSettingsRow', () => () => null);

const TOKEN = 'a'.repeat(32);

const answer = (url) => {
  if (String(url).includes('/users/public/')) return { result: true, user: { username: 'chef' } };
  if (String(url).includes('/notifications')) return { result: true, unread: 0 };
  if (String(url).includes('/badges')) return { result: true, badges: [] };
  return { result: true, items: [], recipes: [], hasMore: false };
};

const makeNavigation = () => ({
  navigate: jest.fn(),
  popTo: jest.fn(),
  goBack: jest.fn(),
  reset: jest.fn(),
  setParams: jest.fn(),
});

async function renderScreen(element, lang) {
  await renderWithProviders(element, {
    preloadedState: {
      user: makeUserState({ username: 'chef', token: TOKEN }),
      locale: { value: { lang } },
    },
  });
}

beforeEach(() => {
  global.fetch.mockImplementation((url) => Promise.resolve(makeResponse(answer(url))));
});

describe('own profile preview', () => {
  it.each([
    ['fr', 'Voir mon profil public'],
    ['en', 'View my public profile'],
  ])('opens from the Profile top bar in %s', async (lang, label) => {
    const navigation = makeNavigation();
    await renderScreen(<ProfileScreen navigation={navigation} />, lang);

    await fireEvent.press(await screen.findByLabelText(label));

    expect(navigation.navigate).toHaveBeenCalledWith('PublicProfile', { username: 'chef' });
  });

  it.each([
    ['fr', 'Voir mon profil public'],
    ['en', 'View my public profile'],
  ])('opens from Settings in %s', async (lang, label) => {
    const navigation = makeNavigation();
    await renderScreen(<SettingsScreen navigation={navigation} />, lang);

    await fireEvent.press(screen.getByText(label));

    expect(navigation.navigate).toHaveBeenCalledWith('PublicProfile', { username: 'chef' });
  });

  it('goes back to Settings from the preview instead of stacking another one', async () => {
    const navigation = makeNavigation();
    await renderScreen(
      <PublicProfileScreen navigation={navigation} route={{ params: { username: 'chef' } }} />,
      'en',
    );

    await fireEvent.press(await screen.findByLabelText('Edit profile'));

    expect(navigation.popTo).toHaveBeenCalledWith('Settings');
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});
