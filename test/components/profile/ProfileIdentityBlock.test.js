// The diet pill of the profile reads `dietRestrictions[]`
// (written by DietMultiSelect), falls back to the legacy `settings.diet`
// string, and goes through i18n.
import React from 'react';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import ProfileIdentityBlock from '../../../components/profile/ProfileIdentityBlock';

const fr = { locale: { value: { lang: 'fr' } } };
const en = { locale: { value: { lang: 'en' } } };

function renderBlock(user, preloadedState = fr) {
  return renderWithProviders(<ProfileIdentityBlock user={user} />, {
    withNavigation: false,
    preloadedState,
  });
}

const withCounts = (household, allergies) => ({
  username: 'chef',
  settings: { householdComposition: household, allergy: allergies },
});

describe('ProfileIdentityBlock subtitle and allergy pill', () => {
  it.each([
    [0, [], 'Cuisine maison · 0 personne', 'Aucune allergie'],
    [1, ['gluten'], 'Cuisine maison · 1 personne', '1 allergie'],
    [3, ['gluten', 'milk'], 'Cuisine maison · 3 personnes', '2 allergies'],
  ])('translates %i person(s) and the allergy count in French', async (n, list, sub, pill) => {
    await renderBlock(withCounts(n, list));
    expect(await screen.findByText(sub)).toBeTruthy();
    expect(screen.getByText(pill)).toBeTruthy();
  });

  it.each([
    [0, [], 'Home cook · 0 people', 'No allergies'],
    [1, ['gluten'], 'Home cook · 1 person', '1 allergy'],
    [3, ['gluten', 'milk'], 'Home cook · 3 people', '2 allergies'],
  ])('translates %i person(s) and the allergy count in English', async (n, list, sub, pill) => {
    await renderBlock(withCounts(n, list), en);
    expect(await screen.findByText(sub)).toBeTruthy();
    expect(screen.getByText(pill)).toBeTruthy();
  });

  it('labels the avatar button in the app language', async () => {
    await renderWithProviders(
      <ProfileIdentityBlock user={withCounts(1, [])} editable onAvatarPress={jest.fn()} />,
      { withNavigation: false, preloadedState: fr },
    );
    expect(await screen.findByLabelText("Changer d'avatar")).toBeTruthy();
  });

  it('keeps the cuisine specialty before the household', async () => {
    await renderBlock({ ...withCounts(2, []), cuisineSpecialty: 'Italienne' });
    expect(await screen.findByText('Italienne · 2 personnes')).toBeTruthy();
  });
});

describe('ProfileIdentityBlock diet pill', () => {
  it('shows the restriction saved by DietMultiSelect', async () => {
    await renderBlock({ username: 'chef', dietRestrictions: ['gluten_free'], settings: {} });
    expect(await screen.findByText('Sans gluten')).toBeTruthy();
  });

  it('shows the first restriction and how many more', async () => {
    await renderBlock({
      username: 'chef',
      dietRestrictions: ['no_pork', 'no_nuts', 'dairy_free'],
      settings: { diet: '' },
    });
    expect(await screen.findByText('Sans porc +2')).toBeTruthy();
  });

  it('falls back to the legacy settings.diet string', async () => {
    await renderBlock({ username: 'chef', dietRestrictions: [], settings: { diet: 'no_meat' } });
    expect(await screen.findByText('Sans viande')).toBeTruthy();
  });

  it('shows a translated empty state without any restriction', async () => {
    await renderBlock({ username: 'chef', settings: {} });
    expect(await screen.findByText('Aucun régime')).toBeTruthy();
  });
});
