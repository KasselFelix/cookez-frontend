// The diet pill of the profile reads `dietRestrictions[]`
// (written by DietMultiSelect), falls back to the legacy `settings.diet`
// string, and goes through i18n.
import React from 'react';
import { StyleSheet } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { contrastRatio } from '../../helpers/colorDistance';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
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

// The block read the static light tokens (styles/Global) for its layout and
// type. Every theme value comes from useTheme() now, and the camera badge is a
// dark disc with a light icon in the dark theme too, by choice.
describe('ProfileIdentityBlock theme', () => {
  afterEach(async () => {
    await AsyncStorage.clear();
  });

  it('takes the name colour from the dark theme, and keeps the camera badge dark', async () => {
    await AsyncStorage.setItem('userTheme', 'dark');
    const dark = THEMES.dark;
    await renderWithProviders(
      <ProfileIdentityBlock user={{ username: 'chef' }} editable onAvatarPress={() => {}} />,
      { withNavigation: false, preloadedState: en },
    );

    await waitFor(() => {
      const name = StyleSheet.flatten(screen.getByRole('header').props.style);
      expect(name.color).toBe(dark.palette.neutral900);
    });
    const name = StyleSheet.flatten(screen.getByRole('header').props.style);
    expect(name.fontFamily).toBe(dark.typography.fontHeading);
    expect(name.fontSize).toBe(dark.typography.h4Size);

    const disc = screen.getByTestId('profile-avatar-badge');
    const badge = StyleSheet.flatten(disc.props.style);
    expect(badge.backgroundColor).toBe(THEMES.light.palette.neutral900);
    expect(badge.borderColor).toBe(dark.palette.white);
    expect(disc.children[0].props.stroke).toBe(dark.palette.white);
  });

  // A white camera on a light disc was invisible (seen on the emulator,
  // 2026-12-19): the two change together.
  it.each(THEME_KEYS)('keeps the camera icon visible on its disc in %s', (key) => {
    const { surface } = THEMES[key];
    expect(contrastRatio(surface.photoBadgeInk, surface.photoBadge)).toBeGreaterThanOrEqual(4.5);
  });
});

// Every sign-up sends default_M, a grey face: the profile shows the initial of
// the username instead, as the comments do.
describe('ProfileIdentityBlock avatar', () => {
  const hidden = { includeHiddenElements: true };
  const photo = () =>
    screen.getByTestId('profile-avatar', hidden).queryAll((node) => node.type === 'Image')[0];

  it.each([
    ['my profile', { editable: true, onAvatarPress: () => {} }],
    ['a public profile', { centered: true }],
  ])('shows the initial of the username on %s without a photo', async (_label, props) => {
    const user = { username: 'marie', firstname: 'Zoé', lastname: 'Durand', image: 'default_M' };
    await renderWithProviders(<ProfileIdentityBlock user={user} {...props} />, {
      withNavigation: false,
      preloadedState: en,
    });
    expect(screen.getByText('M', hidden)).toBeTruthy();
    expect(photo()).toBeUndefined();
  });

  it('shows the photo that was chosen', async () => {
    await renderBlock({ username: 'marie', image: 'https://x.test/marie.jpg' });
    expect(photo().props.source).toEqual({ uri: 'https://x.test/marie.jpg' });
    expect(screen.queryByText('M', hidden)).toBeNull();
  });
});
