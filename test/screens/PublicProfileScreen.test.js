// The texts of a public profile go through i18n: the identity subtitle
// (cuisine specialty or "home cook", the region when there is one, a
// generic label when the profile has neither) and the load errors, which
// never show the back's raw `error`.
import React from 'react';
import { screen } from '@testing-library/react-native';

import PublicProfileScreen from '../../screens/PublicProfileScreen';
import { makeResponse } from '../mocks/api';
import { renderWithProviders } from '../helpers/renderWithProviders';

function renderProfile(user, lang) {
  global.fetch.mockImplementation((url) =>
    Promise.resolve(
      makeResponse(
        String(url).includes('/users/public/')
          ? { result: true, user }
          : { result: true, recipes: [], hasMore: false },
      ),
    ),
  );
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  return renderWithProviders(
    <PublicProfileScreen navigation={navigation} route={{ params: { username: user.username } }} />,
    { preloadedState: { locale: { value: { lang } } } },
  );
}

describe('PublicProfileScreen, translated texts', () => {
  it.each([
    ['fr', 'Cuisine maison · Bretagne'],
    ['en', 'Home cook · Bretagne'],
  ])('translates the missing specialty in %s', async (lang, subtitle) => {
    renderProfile({ username: 'alex', location: { region: 'Bretagne' } }, lang);
    expect(await screen.findByText(subtitle)).toBeTruthy();
  });

  it.each([
    ['fr', 'Chef Cookez'],
    ['en', 'Cookez chef'],
  ])('translates the generic label in %s', async (lang, subtitle) => {
    renderProfile({ username: 'alex' }, lang);
    expect(await screen.findByText(subtitle)).toBeTruthy();
  });

  it.each([
    [404, { result: false, error: 'User not found' }, "Ce profil n'existe pas."],
    [500, { result: false, error: 'Internal server error' }, 'Une erreur est survenue'],
  ])('translates a %i instead of showing the raw error', async (status, body, message) => {
    global.fetch.mockImplementation((url) =>
      Promise.resolve(
        String(url).includes('/users/public/')
          ? makeResponse(body, { status, ok: false })
          : makeResponse({ result: true, recipes: [], hasMore: false }),
      ),
    );
    const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
    renderWithProviders(
      <PublicProfileScreen navigation={navigation} route={{ params: { username: 'ghost' } }} />,
      { preloadedState: { locale: { value: { lang: 'fr' } } } },
    );
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText(body.error)).toBeNull();
  });

  it('keeps the specialty as the user wrote it', async () => {
    renderProfile({ username: 'alex', cuisineSpecialty: 'Italienne' }, 'fr');
    expect(await screen.findByText('Italienne')).toBeTruthy();
  });
});
