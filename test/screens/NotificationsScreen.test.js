// What a touch on a notification opens, and that it marks it as read.
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import NotificationsScreen from '../../screens/NotificationsScreen';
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
