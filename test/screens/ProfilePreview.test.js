// The user previews their own profile as others see it (PublicProfileScreen)
// from the Profile top bar and from Settings, next to Personal info. The
// preview is the same screen others see, Follow button included, which only
// explains the preview: no follow request for one's own profile.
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

  it.each([
    ['fr', 'Suivre', 'Aperçu : votre profil tel que les autres le voient.'],
    ['en', 'Follow', 'Preview: your profile as others see it.'],
  ])(
    'shows the Follow button others see, which only explains the preview, in %s',
    async (lang, follow, notice) => {
      const navigation = makeNavigation();
      await renderScreen(
        <PublicProfileScreen navigation={navigation} route={{ params: { username: 'chef' } }} />,
        lang,
      );
      const callsBefore = global.fetch.mock.calls.length;

      await fireEvent.press(await screen.findByRole('button', { name: follow }));

      expect(await screen.findByText(notice)).toBeTruthy();
      expect(global.fetch.mock.calls.slice(callsBefore).map(([url]) => url)).toEqual([]);
      expect(navigation.navigate).not.toHaveBeenCalled();
    },
  );
});
