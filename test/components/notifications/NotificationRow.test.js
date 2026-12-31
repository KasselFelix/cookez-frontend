// One notification: what it says, the photo of who caused it, the recipe.
import React from 'react';
import { StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import NotificationRow from '../../../components/notifications/NotificationRow';
import { availableImages } from '../../../modules/avatars';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import { contrastRatio } from '../../helpers/colorDistance';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const hidden = { includeHiddenElements: true };
const PHOTO_URL = 'https://images.example/tart.jpg';

// As GET /notifications sends it.
const notification = (type, overrides = {}) => ({
  _id: 'n1',
  type,
  read: false,
  createdAt: '2026-12-30T10:00:00.000Z',
  expiryDate: null,
  actor: { username: 'marie', image: 'avatar_F2' },
  recipe: { _id: 'r1', name: 'Tarte Tatin', imageUrl: PHOTO_URL },
  ingredient: null,
  comment: null,
  ...overrides,
});
const renderRow = (notif, lang = 'en') =>
  renderWithProviders(<NotificationRow notif={notif} onPress={jest.fn()} />, {
    withNavigation: false,
    preloadedState: { locale: { value: { lang } } },
  });
const photos = () =>
  screen
    .getByRole('button')
    .queryAll((node) => node.type === 'Image')
    .map((node) => node.props.source);
const preset = (name) => availableImages.find(({ nameFile }) => nameFile === name).path;

describe('NotificationRow', () => {
  it.each([
    ['comment_reply', 'en', '@marie replied to your comment on Tarte Tatin'],
    ['comment_reply', 'fr', '@marie a répondu à votre commentaire sur Tarte Tatin'],
    ['comment_mention', 'en', '@marie mentioned you in a comment on Tarte Tatin'],
    ['comment_mention', 'fr', '@marie vous mentionne dans un commentaire sur Tarte Tatin'],
    ['recipe_comment', 'en', '@marie commented on your recipe Tarte Tatin'],
    ['recipe_comment', 'fr', '@marie a commenté votre recette Tarte Tatin'],
    ['new_recipe', 'en', '@marie posted a new recipe: Tarte Tatin'],
    ['new_follower', 'en', '@marie started following you'],
  ])('says what happened: %s, in %s', async (type, lang, text) => {
    await renderRow(notification(type), lang);
    expect(screen.getByText(text)).toBeTruthy();
    expect(photos()).toEqual([preset('avatar_F2')]);
    expect(screen.getByTestId('notification-recipe').props.source).toEqual([{ uri: PHOTO_URL }]);
  });

  it('shows the initial of an account that never chose a photo', async () => {
    const actor = { username: 'marie', image: 'default_M' };
    await renderRow(notification('new_follower', { actor, recipe: null }));
    expect(photos()).toEqual([]);
    expect(screen.getByText('M', hidden)).toBeTruthy();
  });

  // A recipe published without a photo has the address of one that does not exist.
  it('shows the chef hat for a recipe without a photo, or whose photo is missing', async () => {
    const { rerender } = await renderRow(notification('comment_reply'));
    await fireEvent(screen.getByTestId('notification-recipe'), 'error', { nativeEvent: {} });
    expect(screen.getByTestId('recipe-image-placeholder')).toBeTruthy();

    const recipe = { _id: 'r2', name: 'Soup', imageUrl: null };
    const notif = notification('comment_reply', { recipe });
    await rerender(<NotificationRow key="r2" notif={notif} onPress={jest.fn()} />);
    expect(screen.getByTestId('recipe-image-placeholder')).toBeTruthy();
    expect(screen.queryByTestId('notification-recipe')).toBeNull();
  });

  it('leaves no room for a recipe when there is none', async () => {
    await renderRow(notification('new_follower', { recipe: null }));
    expect(screen.queryByTestId('recipe-image-placeholder')).toBeNull();
  });

  it('names neither an account nor a recipe deleted since', async () => {
    await renderRow(notification('new_recipe', { actor: null, recipe: null }));
    expect(screen.getByText('A deleted account posted a new recipe: deleted recipe')).toBeTruthy();
  });

  // The installed app took any type it did not know for a new follower.
  it.each(['recipe_of_the_day', 'constructor'])(
    'stays neutral on an unknown type: %s',
    async (type) => {
      await renderRow(notification(type));
      expect(screen.getByText('You have a new notification')).toBeTruthy();
      expect(screen.queryByText(/marie/)).toBeNull();
      expect(screen.queryByTestId('notification-recipe')).toBeNull();
      expect(photos()).toEqual([]);
    },
  );

  it.each([
    ['its photo', PHOTO_URL, [{ uri: PHOTO_URL }]],
    ['no photo', null, []],
  ])('tells an ingredient about to expire, with %s', async (_label, photoUrl, expected) => {
    const expiryDate = new Date(Date.now() + 1.5 * 24 * 3600 * 1000).toISOString();
    const ingredient = { _id: 'i1', name: 'milk', photoUrl };
    const about = { actor: null, recipe: null, ingredient, expiryDate };
    await renderRow(notification('expiry_warning', about));
    expect(screen.getByText('Your milk expires in 2 days.')).toBeTruthy();
    expect(photos()).toEqual(expected);
  });

  it('tells a read one from an unread one, to a screen reader too', async () => {
    const { rerender } = await renderRow(notification('new_follower'));
    expect(
      screen.getByRole('button', { name: '@marie started following you Unread' }),
    ).toBeTruthy();
    expect(screen.getByTestId('notification-unread')).toBeTruthy();
    const read = notification('new_follower', { read: true });
    await rerender(<NotificationRow notif={read} onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: '@marie started following you' })).toBeTruthy();
    expect(screen.queryByTestId('notification-unread')).toBeNull();
  });

  describe('colours', () => {
    afterEach(() => AsyncStorage.clear());

    it.each(THEME_KEYS)('can be read in the %s theme', async (themeKey) => {
      await AsyncStorage.setItem('userTheme', themeKey);
      const { palette } = THEMES[themeKey];
      await renderRow(notification('new_follower'));
      const color = () =>
        StyleSheet.flatten(screen.getByText('@marie started following you').props.style).color;
      await waitFor(() => expect(color()).toBe(palette.neutral900));
      for (const background of [palette.surface, palette.surfaceCard]) {
        expect(contrastRatio(color(), background)).toBeGreaterThanOrEqual(4.5);
      }
      const dot = StyleSheet.flatten(screen.getByTestId('notification-unread').props.style);
      expect(contrastRatio(dot.backgroundColor, palette.surface)).toBeGreaterThanOrEqual(3);
    });
  });
});
