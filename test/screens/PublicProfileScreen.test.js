// The identity subtitle of a public profile goes through i18n: cuisine
// specialty or "home cook", the region when there is one, and a generic
// label when the profile has neither.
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

describe('PublicProfileScreen, identity subtitle', () => {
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

  it('keeps the specialty as the user wrote it', async () => {
    renderProfile({ username: 'alex', cuisineSpecialty: 'Italienne' }, 'fr');
    expect(await screen.findByText('Italienne')).toBeTruthy();
  });
});
