// ProfileScreen as the user sees it: top bar, tabs, badges and the pantry
// inventory. These tests pin the screen's behaviour so it can be split into
// components and hooks without any visible change.
import React from 'react';
import { Share } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import ProfileScreen from '../../screens/ProfileScreen';
import { makeUserState } from '../factories/user';
import { makeResponse } from '../mocks/api';
import { renderWithProviders } from '../helpers/renderWithProviders';

const TOKEN = 'a'.repeat(32);

const item = (id, name, extra = {}) => ({
  _id: id,
  ingredient: { name, quantity: 100 },
  quantity: 50,
  storageLocation: 'fridge',
  daysUntilExpiry: 10,
  ...extra,
});

const PANTRY = [
  item('p1', 'Tomato'),
  item('p2', 'Rice', { storageLocation: 'pantry', quantity: 10 }),
  item('p3', 'Milk', { daysUntilExpiry: -1 }),
  item('p4', 'Butter', { daysUntilExpiry: 1 }),
];

// The back in production still lists placeholder badges next to the one it
// computes, under French labels.
const SERVER_BADGES = [
  { key: 'first_recipe', label: 'Premier dépôt', unlocked: true },
  { key: 'pastry_expert', label: 'Expert pâtisserie', unlocked: false },
];

function answers({ unread = 0, badges = SERVER_BADGES, pantry = PANTRY, deleteOk = true } = {}) {
  return (url, init = {}) => {
    const u = String(url);
    if (u.includes('/notifications')) return makeResponse({ result: true, unread });
    if (u.includes('/badges')) {
      if (badges === null) return Promise.reject(new Error('offline'));
      return makeResponse({ result: true, badges });
    }
    if (u.includes('/inventory/') && init.method === 'DELETE') {
      return deleteOk
        ? makeResponse({ result: true })
        : makeResponse({ result: false, error: 'Server down' }, { status: 500, ok: false });
    }
    return makeResponse({ result: true, items: pantry });
  };
}

const makeNavigation = () => ({ navigate: jest.fn(), setParams: jest.fn() });

async function renderProfile({ route, user = {}, ...opts } = {}) {
  global.fetch.mockImplementation(answers(opts));
  const navigation = makeNavigation();
  const utils = await renderWithProviders(<ProfileScreen navigation={navigation} route={route} />, {
    preloadedState: {
      user: makeUserState({ username: 'chef', token: TOKEN, ...user }),
      locale: { value: { lang: 'en' } },
    },
  });
  return { navigation, ...utils };
}

describe('ProfileScreen, top bar', () => {
  it('shows the username and the unread count from /notifications', async () => {
    await renderProfile({ unread: 3 });

    expect(screen.getByText('@chef')).toBeTruthy();
    expect(await screen.findByText('3')).toBeTruthy();
    const call = global.fetch.mock.calls.find(([url]) => url.includes('/notifications'));
    expect(call[0]).toBe('https://api.invalid/notifications?limit=1');
    expect(call[1].headers.Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('caps the unread count at 9+', async () => {
    await renderProfile({ unread: 12 });
    expect(await screen.findByText('9+')).toBeTruthy();
  });

  it('opens Notifications and Settings', async () => {
    const { navigation } = await renderProfile();

    await fireEvent.press(screen.getByLabelText('Notifications'));
    await fireEvent.press(screen.getByLabelText('Settings'));

    expect(navigation.navigate).toHaveBeenCalledWith('Notifications');
    expect(navigation.navigate).toHaveBeenCalledWith('Settings');
  });

  it('shares the install link and the username', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await renderProfile();

    await fireEvent.press(screen.getByLabelText('Share profile'));

    expect(share).toHaveBeenCalledTimes(1);
    expect(share.mock.calls[0][0].message).toContain('chef');
    share.mockRestore();
  });
});

describe('ProfileScreen, recipe tabs', () => {
  it('lists the user recipes, then the favorites', async () => {
    await renderProfile({
      user: {
        recipes: [{ _id: 'r1', name: 'Ratatouille', preparationTime: 40, votes: [] }],
        favorites: [{ _id: 'f1', name: 'Crepes', votes: [{ note: 4 }, { note: 5 }] }],
      },
    });

    expect(screen.getByText('Ratatouille')).toBeTruthy();
    expect(screen.getByText('40 min')).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'Favorites, 1' }));

    expect(screen.getByText('Crepes')).toBeTruthy();
    expect(screen.getByText('4.5')).toBeTruthy();
    expect(screen.queryByText('Ratatouille')).toBeNull();
  });

  it('opens a recipe from its tile', async () => {
    const recipe = { _id: 'r1', name: 'Ratatouille', preparationTime: 40, votes: [] };
    const { navigation } = await renderProfile({ user: { recipes: [recipe] } });

    await fireEvent.press(screen.getByText('Ratatouille'));

    expect(navigation.navigate).toHaveBeenCalledWith(
      'Recipe',
      expect.objectContaining({ recipe: expect.objectContaining({ _id: 'r1' }) }),
    );
  });

  it('says when there is no recipe and no favorite', async () => {
    await renderProfile({ user: { recipes: [], favorites: [] } });

    expect(screen.getByText('No recipes yet.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Favorites, 0' }));
    expect(screen.getByText('No favorites yet.')).toBeTruthy();
  });

  // The stats block (recipes, favorites, a cooked count fixed at 0, badges)
  // took a band of the screen: the two real counts moved to their tab labels.
  it('counts the recipes and the favorites on their tabs, with no stats block', async () => {
    await renderProfile({
      user: {
        recipes: [
          { _id: 'r1', name: 'Ratatouille', votes: [] },
          { _id: 'r2', name: 'Pistou', votes: [] },
        ],
        favorites: [{ _id: 'f1', name: 'Crepes', votes: [] }],
      },
    });

    expect(screen.getByRole('tab', { name: 'Recipes, 2' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Favorites, 1' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Inventory' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Badges' })).toBeTruthy();
    expect(screen.queryByText('Cooked')).toBeNull();
    expect(screen.queryByRole('summary')).toBeNull();
  });
});

describe('ProfileScreen, badges tab', () => {
  it('shows the badges the app knows, under their translated title', async () => {
    await renderProfile();
    await fireEvent.press(screen.getByRole('tab', { name: 'Badges' }));

    expect(await screen.findByLabelText('Number One')).toBeTruthy();
    expect(screen.getByText('Number One')).toBeTruthy();
    // Neither the server's French label nor its placeholder badges.
    expect(screen.queryByLabelText('Premier dépôt')).toBeNull();
    expect(screen.queryByText(/pâtisserie/)).toBeNull();
  });

  it('says a badge is locked to a screen reader', async () => {
    await renderProfile({ badges: [{ key: 'first_recipe', label: 'Numéro 1', unlocked: false }] });
    await fireEvent.press(screen.getByRole('tab', { name: 'Badges' }));

    expect(await screen.findByLabelText('Number One, locked')).toBeTruthy();
  });

  it('falls back to the known badges, locked, when the server cannot be reached', async () => {
    await renderProfile({ badges: null });
    await fireEvent.press(screen.getByRole('tab', { name: 'Badges' }));

    expect(screen.getByLabelText('Number One, locked')).toBeTruthy();
  });

  it('names a recipe without a title', async () => {
    await renderProfile({ user: { recipes: [{ _id: 'r1', votes: [] }] } });

    expect(screen.getByText('Untitled recipe')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Untitled recipe' })).toBeTruthy();
  });
});

describe('ProfileScreen, inventory tab', () => {
  it('opens on the inventory when a notification asks for it', async () => {
    const { navigation } = await renderProfile({ route: { params: { initialTab: 'inventory' } } });

    expect(await screen.findByText('Tomato')).toBeTruthy();
    expect(navigation.setParams).toHaveBeenCalledWith({ initialTab: undefined });
  });

  it('ignores an unknown tab in the params', async () => {
    const { navigation } = await renderProfile({ route: { params: { initialTab: 'nope' } } });

    expect(screen.getByRole('tab', { name: /^Recipes/ }).props.accessibilityState).toEqual({
      selected: true,
    });
    expect(navigation.setParams).not.toHaveBeenCalled();
  });

  it('loads the pantry and sums it up', async () => {
    const { store } = await renderProfile();
    await fireEvent.press(screen.getByRole('tab', { name: 'Inventory' }));

    expect(await screen.findByText('Tomato')).toBeTruthy();
    expect(store.getState().pantry.value.items).toHaveLength(4);
    // 4 items, 1 expiring soon (Butter), 1 expired (Milk), on one line: the
    // low-stock count is gone (almost no ingredient has a reference quantity).
    expect(screen.getByRole('summary')).toHaveAccessibleName('4 items, 1 expiring soon, 1 expired');
    expect(screen.queryByText(/low stock/i)).toBeNull();
    // One day, not "1 days".
    expect(screen.getByText('Expires in 1 day')).toBeTruthy();
    expect(screen.getAllByText('Expires in 10 days')).toHaveLength(2);
  });

  it('leaves the counts at 0 out of the summary', async () => {
    await renderProfile({ pantry: [item('p1', 'Tomato')] });
    await fireEvent.press(screen.getByRole('tab', { name: 'Inventory' }));
    await screen.findByText('Tomato');

    expect(screen.getByRole('summary')).toHaveAccessibleName('1 item');
    expect(screen.queryByText(/expir(ing|ed)/i)).toBeNull();
  });

  it('filters the pantry by name and by storage', async () => {
    await renderProfile();
    await fireEvent.press(screen.getByRole('tab', { name: 'Inventory' }));
    await screen.findByText('Tomato');

    await fireEvent.changeText(screen.getByLabelText('Search inventory items'), '  RI ');
    await waitFor(() => expect(screen.queryByText('Tomato')).toBeNull());
    expect(screen.getByText('Rice')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Search inventory items'), '');
    await screen.findByText('Tomato');
    // The add sheet, mounted at the screen root, has its own storage chips.
    const pantryChip = () => screen.getAllByRole('button', { name: 'Pantry' })[0];
    await fireEvent.press(pantryChip());
    expect(screen.queryByText('Tomato')).toBeNull();
    expect(screen.getByText('Rice')).toBeTruthy();

    // Pressing the active chip again shows every item.
    await fireEvent.press(pantryChip());
    expect(screen.getByText('Tomato')).toBeTruthy();
  });

  it('shows the empty state of an empty pantry', async () => {
    await renderProfile({ pantry: [] });
    await fireEvent.press(screen.getByRole('tab', { name: 'Inventory' }));

    expect(await screen.findByText('Your pantry is empty')).toBeTruthy();
  });

  it('removes an item at once and puts it back when the server refuses', async () => {
    const { store } = await renderProfile({ deleteOk: false });
    await fireEvent.press(screen.getByRole('tab', { name: 'Inventory' }));
    await screen.findByText('Tomato');

    await fireEvent.press(screen.getByLabelText('Delete Tomato'));

    expect(await screen.findByText('Could not delete this item.')).toBeTruthy();
    const names = store.getState().pantry.value.items.map((it) => it.ingredient.name);
    expect(names).toContain('Tomato');
    const del = global.fetch.mock.calls.find(([, init]) => init?.method === 'DELETE');
    expect(del[0]).toBe('https://api.invalid/inventory/p1');
  });

  it('removes an item for good when the server accepts', async () => {
    const { store } = await renderProfile();
    await fireEvent.press(screen.getByRole('tab', { name: 'Inventory' }));
    await screen.findByText('Tomato');

    await fireEvent.press(screen.getByLabelText('Delete Tomato'));

    await waitFor(() => expect(screen.queryByText('Tomato')).toBeNull());
    expect(store.getState().pantry.value.items).toHaveLength(3);
  });
});
