// What a touch on a notification opens, and that it marks it as read.
import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import NotificationsScreen from '../../screens/NotificationsScreen';
import { clearNotifications } from '../../reducers/notifications';
import { addUserToStore } from '../../reducers/user';
import { makeUserState } from '../factories/user';
import { fakeNavigation } from '../helpers/fakeNavigation';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

const recipe = { _id: 'r1', name: 'Tarte Tatin', imageUrl: null };
const notification = (type, overrides = {}) => ({
  _id: `n-${type}`,
  type,
  read: false,
  createdAt: '2026-12-30T10:00:00.000Z',
  expiryDate: null,
  actor: { username: 'marie', image: null },
  recipe: null,
  ingredient: null,
  comment: null,
  ...overrides,
});

async function open(notif) {
  global.fetch.mockImplementation(async (_url, { method = 'GET' } = {}) =>
    makeResponse(
      method === 'GET'
        ? { result: true, notifications: [notif], unread: 1 }
        : { result: true, unread: 0 },
    ),
  );
  const navigation = fakeNavigation('stack');
  const { store } = await renderWithProviders(<NotificationsScreen navigation={navigation} />, {
    withNavigation: false,
    preloadedState: { locale: { value: { lang: 'en' } }, user: makeUserState() },
  });
  await fireEvent.press(await screen.findByTestId(`notification-${notif.type}`));
  return { navigation, store };
}

describe('NotificationsScreen', () => {
  it.each(['comment_reply', 'comment_mention', 'recipe_comment'])(
    'opens the recipe on the comment: %s',
    async (type) => {
      const { navigation } = await open(notification(type, { recipe, comment: 'c1' }));
      expect(navigation.navigate.mock.calls).toEqual([['Recipe', { recipe, commentId: 'c1' }]]);
    },
  );

  it('opens a new recipe on none of its comments', async () => {
    const { navigation } = await open(notification('new_recipe', { recipe }));
    expect(navigation.navigate.mock.calls).toEqual([['Recipe', { recipe, commentId: null }]]);
  });

  // `pop`: without it, a second set of tabs opens on top of the first.
  it('goes back to the tabs, on the inventory, for an expiry warning', async () => {
    const { navigation } = await open(
      notification('expiry_warning', { ingredient: { name: 'Milk' } }),
    );
    expect(navigation.navigate.mock.calls).toEqual([
      ['TabNavigator', { screen: 'Profile', params: { initialTab: 'inventory' } }, { pop: true }],
    ]);
  });

  it.each([
    ['a type it does not know', notification('recipe_of_the_day', { recipe })],
    ['a recipe deleted since', notification('comment_reply', { comment: 'c1' })],
  ])('opens nothing for %s, and marks it as read', async (_label, notif) => {
    const { navigation, store } = await open(notif);
    expect(navigation.navigate).not.toHaveBeenCalled();
    const [url, { method, body }] = global.fetch.mock.lastCall;
    expect([method, new URL(url).pathname]).toEqual(['PATCH', '/notifications/read']);
    expect(JSON.parse(body)).toEqual({ ids: [notif._id] });
    await waitFor(() => expect(store.getState().notifications.value.unread).toBe(0));
    expect(screen.queryByTestId('notification-unread')).toBeNull();
  });
});

// On a slow network, the user signs out and someone else signs in on the phone.
describe('NotificationsScreen, an answer for the account that has left', () => {
  const notif = notification('new_follower');
  const list = { result: true, notifications: [notif], unread: 9 };

  // Every answer to the first account that `isLate` picks comes once the next one has signed in.
  async function openWith(isLate) {
    let store;
    global.fetch.mockImplementation(async (_url, { method = 'GET', headers }) => {
      // Its own list is still on its way: it would hide what was let in.
      if (headers.Authorization === 'Bearer other') return new Promise(() => {});
      if (isLate(method)) {
        await waitFor(() => expect(store).toBeDefined());
        store.dispatch(clearNotifications());
        store.dispatch(addUserToStore({ username: 'zoe', token: 'other' }));
      }
      return makeResponse(method === 'GET' ? list : { result: true, unread: 8 });
    });
    ({ store } = await renderWithProviders(
      <NotificationsScreen navigation={fakeNavigation('stack')} />,
      {
        withNavigation: false,
        preloadedState: { locale: { value: { lang: 'en' } }, user: makeUserState() },
      },
    ));
    return store;
  }
  const expectNothing = async (store) => {
    await waitFor(() => expect(store.getState().user.value.token).toBe('other'));
    await act(async () => {});
    expect(store.getState().notifications.value).toMatchObject({ items: [], unread: 0 });
  };

  it('leaves out its list', async () => {
    await expectNothing(await openWith((method) => method === 'GET'));
  });

  it.each([
    ['once one is read', 'PATCH', () => screen.getByTestId('notification-new_follower')],
    ['once one is deleted', 'DELETE', () => screen.getByLabelText('Delete notification')],
  ])('leaves out its count %s', async (_label, late, button) => {
    const store = await openWith((method) => method === late);
    await screen.findByTestId('notification-new_follower');
    await fireEvent.press(button());
    await expectNothing(store);
  });
});
