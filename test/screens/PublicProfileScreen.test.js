// The texts of a public profile go through i18n: the identity subtitle
// (cuisine specialty or "home cook", the region when there is one, a
// generic label when the profile has neither) and the load errors, which
// never show the back's raw `error`.
import React from 'react';
import { screen } from '@testing-library/react-native';

import PublicProfileScreen from '../../screens/PublicProfileScreen';
import { makeResponse } from '../mocks/api';
import { renderWithProviders } from '../helpers/renderWithProviders';

// `profile` is the answer of GET /users/public/:username; by default a 200
// with `user`.
function renderProfile(user, lang, profile = makeResponse({ result: true, user })) {
  global.fetch.mockImplementation((url) =>
    Promise.resolve(
      String(url).includes('/users/public/')
        ? profile
        : makeResponse({ result: true, recipes: [], hasMore: false }),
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
    await renderProfile({ username: 'alex', location: { region: 'Bretagne' } }, lang);
    expect(await screen.findByText(subtitle)).toBeTruthy();
  });

  it.each([
    ['fr', 'Chef Cookez'],
    ['en', 'Cookez chef'],
  ])('translates the generic label in %s', async (lang, subtitle) => {
    await renderProfile({ username: 'alex' }, lang);
    expect(await screen.findByText(subtitle)).toBeTruthy();
  });

  it.each([
    [404, { result: false, error: 'User not found' }, "Ce profil n'existe pas."],
    [500, { result: false, error: 'Internal server error' }, 'Une erreur est survenue'],
  ])('translates a %i instead of showing the raw error', async (status, body, message) => {
    await renderProfile({ username: 'ghost' }, 'fr', makeResponse(body, { status, ok: false }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText(body.error)).toBeNull();
  });

  it('keeps the specialty as the user wrote it', async () => {
    await renderProfile({ username: 'alex', cuisineSpecialty: 'Italienne' }, 'fr');
    expect(await screen.findByText('Italienne')).toBeTruthy();
  });
});

// Four badges written in the app (Top chef, 50 recipes…) used to show on
// every public profile. The row now shows the badges the server says the
// user holds.
describe('PublicProfileScreen, badges', () => {
  const NUMBER_ONE = { key: 'first_recipe', label: 'Numéro 1', unlocked: true };

  it.each([
    ['fr', 'Numéro 1'],
    ['en', 'Number One'],
  ])('shows an unlocked badge under its title in %s', async (lang, title) => {
    await renderProfile({ username: 'alex', badges: [NUMBER_ONE] }, lang);
    expect(await screen.findByLabelText(title)).toBeTruthy();
    expect(screen.queryByText('Top chef')).toBeNull();
  });

  it.each([
    ['a locked badge', [{ ...NUMBER_ONE, unlocked: false }]],
    ['no badges field (a back before this change)', undefined],
    [
      'a placeholder badge the app does not know',
      [{ key: 'pastry_expert', label: 'Expert pâtisserie', unlocked: true }],
    ],
  ])('hides the row for %s', async (_label, badges) => {
    await renderProfile({ username: 'alex', badges }, 'fr');
    await screen.findByText('Chef Cookez');
    expect(screen.queryByTestId('public-profile-badges')).toBeNull();
    expect(screen.queryByText('Expert pâtisserie')).toBeNull();
  });
});
