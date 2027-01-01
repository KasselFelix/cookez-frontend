// The texts of a public profile go through i18n: the identity subtitle
// (cuisine specialty or "home cook", the region when there is one, a
// generic label when the profile has neither) and the load errors, which
// never show the back's raw `error`.
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import PublicProfileScreen from '../../screens/PublicProfileScreen';
import { clearFollow } from '../../reducers/follow';
import { addUserToStore } from '../../reducers/user';
import { makeUserState } from '../factories/user';
import { makeResponse } from '../mocks/api';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { contrastRatio } from '../helpers/colorDistance';
import { THEMES, THEME_KEYS } from '../../styles/themes';

// `profile` is the answer of GET /users/public/:username; by default a 200
// with `user`. `recipes` is the answer of GET /users/recipes/:username.
function renderProfile(user, lang, profile = makeResponse({ result: true, user }), recipes = []) {
  global.fetch.mockImplementation((url) =>
    Promise.resolve(
      String(url).includes('/users/public/')
        ? profile
        : makeResponse({ result: true, recipes, hasMore: false }),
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

// The chips were a fixed "Pasta", "Quick", "Veggie", "+ tag" in English,
// and filtered nothing. They now come from the tags of the profile's recipes.
describe('PublicProfileScreen, tag chips', () => {
  const RECIPES = [
    {
      _id: 'r1',
      title: 'Tarte',
      image: 'https://img.invalid/tarte.jpg',
      tags: ['dessert', 'vegan'],
    },
    { _id: 'r2', title: 'Flan', image: 'https://img.invalid/flan.jpg', tags: ['dessert'] },
    { _id: 'r3', title: 'Soupe', image: 'https://img.invalid/soupe.jpg', tags: [] },
  ];
  const renderWithRecipes = (recipes = RECIPES) =>
    renderProfile({ username: 'alex' }, 'fr', undefined, recipes);

  it('shows the tags of the recipes, translated, the most used first', async () => {
    await renderWithRecipes();
    await screen.findByLabelText('Tarte');

    const chips = screen.getAllByRole('button', { name: /^(Dessert|Végan)$/ });
    expect(chips.map((c) => c.props.accessibilityLabel)).toEqual(['Dessert', 'Végan']);
    for (const fixed of ['Pasta', 'Quick', 'Veggie', '+ tag']) {
      expect(screen.queryByText(fixed)).toBeNull();
    }
  });

  it('filters the recipes by the chosen tag, and shows them all again on a second tap', async () => {
    await renderWithRecipes();
    await screen.findByLabelText('Tarte');

    await fireEvent.press(screen.getByRole('button', { name: 'Végan' }));
    expect(screen.getByRole('button', { name: 'Végan' }).props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByText('Végan ×')).toBeTruthy();
    expect(screen.getByLabelText('Tarte')).toBeTruthy();
    expect(screen.queryByLabelText('Flan')).toBeNull();
    expect(screen.queryByLabelText('Soupe')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Végan' }));
    expect(screen.getByLabelText('Flan')).toBeTruthy();
    expect(screen.getByLabelText('Soupe')).toBeTruthy();
  });

  // The tiles have no title: the picture's label is all a screen reader says. Without a photo,
  // it said "no photo yet" for every recipe.
  it('names a recipe without a photo by its title', async () => {
    await renderWithRecipes([{ _id: 'r4', title: 'Gratin', image: null, tags: [] }]);

    const tile = await screen.findByLabelText('Gratin');
    expect(tile.props.testID).toBe('recipe-image-placeholder');
  });

  it('shows no chip row when no recipe has a tag', async () => {
    await renderWithRecipes([
      { _id: 'r3', title: 'Soupe', image: 'https://img.invalid/soupe.jpg' },
    ]);
    await screen.findByLabelText('Soupe');

    expect(screen.queryByTestId('public-profile-tags')).toBeNull();
  });
});

// The ink buttons (Follow, filters, retry) wrote `white` on neutral900: on
// the dark theme's light ink, "Follow" vanished (seen on the emulator,
// 2026-12-19). Their label takes the card colour.
describe('PublicProfileScreen, ink buttons', () => {
  afterEach(async () => {
    await AsyncStorage.clear();
  });

  it('writes "Follow" in the card colour of the dark theme', async () => {
    await AsyncStorage.setItem('userTheme', 'dark');
    await renderProfile({ username: 'alex' }, 'en');

    const dark = THEMES.dark;
    await waitFor(() => {
      const label = StyleSheet.flatten(screen.getByText('Follow').props.style);
      expect(label.color).toBe(dark.palette.surfaceCard);
    });
  });

  it.each(THEME_KEYS)('keeps the label readable on the ink in %s', (key) => {
    const { palette } = THEMES[key];
    expect(contrastRatio(palette.surfaceCard, palette.neutral900)).toBeGreaterThanOrEqual(4.5);
  });
});

// Nothing limits the characters of a username, and the comments open the
// profile of anyone: unencoded, "léa?#1" asked for the profile of "léa".
describe('PublicProfileScreen, a username with special characters', () => {
  it('asks for that very account, to show it and to follow it', async () => {
    const username = 'léa?#1/x';
    global.fetch.mockImplementation((url) =>
      Promise.resolve(
        makeResponse(
          String(url).includes('/users/public/')
            ? { result: true, user: { username } }
            : { result: true, recipes: [], hasMore: false },
        ),
      ),
    );
    const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
    await renderWithProviders(
      <PublicProfileScreen navigation={navigation} route={{ params: { username } }} />,
      { preloadedState: { locale: { value: { lang: 'en' } }, user: makeUserState() } },
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'Follow' }));

    const paths = global.fetch.mock.calls.map(([url]) => new URL(url));
    const encoded = '/l%C3%A9a%3F%231%2Fx';
    for (const route of ['/users/public', '/users/recipes', '/users/follow']) {
      const [call] = paths.filter(({ pathname }) => pathname.startsWith(route));
      expect(call.pathname).toBe(`${route}${encoded}`);
      expect(call.hash).toBe('');
    }
  });
});

// After a restart, the profile of an account already followed offered to follow
// it again, and nothing to stop.
const openAna = () =>
  renderWithProviders(
    <PublicProfileScreen
      navigation={{ navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() }}
      route={{ params: { username: 'ana' } }}
    />,
    { preloadedState: { locale: { value: { lang: 'en' } }, user: makeUserState() } },
  );

describe('PublicProfileScreen, an account already followed', () => {
  it('says so, and lets go of it', async () => {
    const answers = {
      '/users/public/ana': { result: true, user: { username: 'ana' } },
      '/users/me/following': { result: true, following: [{ username: 'ana', image: null }] },
      '/users/unfollow/ana': { result: true, following: false },
    };
    global.fetch.mockImplementation(async (url) =>
      makeResponse(answers[new URL(url).pathname] ?? { result: true, recipes: [], hasMore: false }),
    );
    await openAna();
    const button = await screen.findByRole('button', { name: 'Following', selected: true });
    await fireEvent.press(button);
    expect(new URL(global.fetch.mock.lastCall[0]).pathname).toBe('/users/unfollow/ana');
    expect(await screen.findByRole('button', { name: 'Follow', selected: false })).toBeTruthy();
  });

  it('says so, with the recipes, once the network is back', async () => {
    global.fetch.mockRejectedValue(new TypeError('Network request failed'));
    await openAna();
    const retry = await screen.findByRole('button', { name: 'Retry' });
    const answers = {
      '/users/public/ana': { result: true, user: { username: 'ana' } },
      '/users/me/following': { result: true, following: [{ username: 'ana', image: null }] },
      '/users/recipes/ana': { result: true, recipes: [{ _id: 'r1', title: 'Tart' }] },
    };
    global.fetch.mockImplementation(async (url) => makeResponse(answers[new URL(url).pathname]));
    await fireEvent.press(retry);
    expect(await screen.findByRole('button', { name: 'Following', selected: true })).toBeTruthy();
    expect(await screen.findByLabelText('Tart')).toBeTruthy();
  });
});

// On a slow network, the user signs out and someone else signs in on the phone.
describe('PublicProfileScreen, a follow answered after the account has left', () => {
  it.each([
    ['done', async () => makeResponse({ result: true, following: true })],
    ['failed', () => Promise.reject(new TypeError('Network request failed'))],
  ])('says nothing to the next account: %s', async (_label, answer) => {
    let store;
    global.fetch.mockImplementation(async (url) => {
      const { pathname } = new URL(url);
      if (pathname === '/users/follow/ana') {
        store.dispatch(clearFollow());
        store.dispatch(addUserToStore({ username: 'zoe', token: 'other' }));
        return answer();
      }
      if (pathname === '/users/public/ana') {
        return makeResponse({ result: true, user: { username: 'ana' } });
      }
      return makeResponse({ result: true, recipes: [], following: [], hasMore: false });
    });
    ({ store } = await openAna());
    await fireEvent.press(await screen.findByRole('button', { name: 'Follow' }));
    expect(store.getState().user.value.token).toBe('other');
    const { followingByUsername, pendingByUsername } = store.getState().follow.value;
    expect([followingByUsername, pendingByUsername]).toEqual([{}, {}]);
    expect(screen.queryByText(/network/i)).toBeNull();
  });
});
