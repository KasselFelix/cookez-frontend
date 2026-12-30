// One comment of a thread: who speaks, the message, then the votes and
// "Reply". The counts and the user's own vote come from either backend shape
// (counts and user.commentVotes, or the old voter lists).
import React from 'react';
import { StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import CommentCard from '../../../components/recipe/CommentCard';
import { availableImages } from '../../../modules/avatars';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import { contrastRatio } from '../../helpers/colorDistance';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const hidden = { includeHiddenElements: true };
const HOUR = 3600 * 1000;
const MENU = 'Options for your comment';

const comment = {
  _id: 'c1',
  username: 'chef',
  avatar: 'avatar_M3',
  message: 'Tasty',
  date: new Date(Date.now() - 5 * HOUR).toISOString(),
  parent: null,
  replyTo: null,
  upCount: 3,
  downCount: 0,
};
const me = { username: 'alex', image: 'avatar_F2', token: 't' };

async function renderCard(props = {}, lang = 'en') {
  const actions = { onOpenProfile: jest.fn(), onVote: jest.fn(), onReply: jest.fn() };
  await renderWithProviders(<CommentCard comment={comment} user={me} {...actions} {...props} />, {
    withNavigation: false,
    preloadedState: { locale: { value: { lang } } },
  });
  return actions;
}
const button = (name) => screen.getByRole('button', { name });
const photo = (id = 'c1') => screen.getByTestId(`comment-photo-${id}`, hidden);
const photoSource = () => photo().queryAll((node) => node.type === 'Image')[0]?.props.source;

describe('CommentCard', () => {
  it.each([
    ['en', '5 hours ago', 'Reply'],
    ['fr', 'il y a 5 heures', 'Répondre'],
  ])('shows who speaks, when, the message and the counts, in %s', async (lang, date, reply) => {
    await renderCard({}, lang);
    for (const text of ['chef', date, 'Tasty', '3', '0', reply]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    // The score pill is gone.
    expect(screen.queryByText('+3')).toBeNull();
  });

  it('opens the profile of the author from the name and from the photo', async () => {
    const { onOpenProfile } = await renderCard();
    await fireEvent.press(button("chef's profile"));
    await fireEvent.press(photo());
    expect(onOpenProfile.mock.calls).toEqual([['chef'], ['chef']]);
  });

  it('names whom a reply answers, and opens either profile', async () => {
    const reply = { ...comment, parent: 'c0', replyTo: 'marie' };
    const { onOpenProfile } = await renderCard({ comment: reply, isReply: true });
    expect(screen.getByLabelText('replying to')).toBeTruthy();
    await fireEvent.press(button("marie's profile"));
    await fireEvent.press(button("chef's profile"));
    expect(onOpenProfile.mock.calls).toEqual([['marie'], ['chef']]);
  });

  it('shows no arrow on a reply to the main comment', async () => {
    await renderCard({ comment: { ...comment, parent: 'c0' }, isReply: true });
    expect(screen.queryByLabelText('replying to')).toBeNull();
  });

  it.each([
    ['the comment answered in the thread', { replyTo: 'marie', parentUsername: 'ben' }, 'marie'],
    ['the thread', { replyTo: null, parentUsername: 'ben' }, 'ben'],
  ])('says whom it answers when out of its thread: %s', async (_label, names, answered) => {
    const { onOpenProfile } = await renderCard({ comment: { ...comment, parent: 'c0', ...names } });
    expect(screen.queryByLabelText('replying to')).toBeNull();
    await fireEvent.press(button(`Replying to @${answered}`));
    expect(onOpenProfile).toHaveBeenCalledWith(answered);
  });

  it('opens where it is asked to, beside its buttons', async () => {
    const onPress = jest.fn();
    const { onVote, onReply } = await renderCard({ onPress });
    await fireEvent.press(button('Like, 3'));
    await fireEvent.press(button('Reply to chef'));
    expect(onPress).not.toHaveBeenCalled();
    expect([onVote, onReply].map((action) => action.mock.calls.length)).toEqual([1, 1]);

    await fireEvent.press(button('Tasty'));
    await fireEvent.press(screen.getByTestId('comment-c1'));
    expect(onPress).toHaveBeenCalledTimes(2);
    // As one element, it would hide its buttons from a screen reader.
    expect(screen.getByTestId('comment-c1').props.accessible).toBe(false);
  });

  it('links each account the server found in the message to its profile', async () => {
    const message = 'Ask @Marie. Or @nobody';
    const onPress = jest.fn();
    const { onOpenProfile } = await renderCard({
      comment: { ...comment, message, mentions: ['marie'] },
      onPress,
    });
    expect(button(message)).toBeTruthy();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('link', { name: '@Marie' }));
    expect(onOpenProfile).toHaveBeenCalledWith('marie');
    expect(onPress).not.toHaveBeenCalled();
  });

  it('is not a button where nothing opens', async () => {
    await renderCard();
    expect(screen.queryByRole('button', { name: 'Tasty' })).toBeNull();
  });

  it('hands the comment and the direction of a vote', async () => {
    const { onVote } = await renderCard();
    await fireEvent.press(button('Like, 3'));
    await fireEvent.press(button('Dislike, 0'));
    expect(onVote.mock.calls).toEqual([
      [comment, 'up'],
      [comment, 'down'],
    ]);
  });

  it('hands the comment to answer', async () => {
    const { onReply } = await renderCard();
    await fireEvent.press(button('Reply to chef'));
    expect(onReply).toHaveBeenCalledWith(comment);
  });

  it.each([
    // It would take the answer as a new comment.
    ['a server older than the replies', { comment: { ...comment, parent: undefined } }],
    ['a screen that cannot answer', { onReply: undefined }],
  ])('offers no reply for %s', async (_label, props) => {
    await renderCard(props);
    expect(screen.queryByRole('button', { name: 'Reply to chef' })).toBeNull();
    expect(button('Like, 3')).toBeTruthy();
  });

  it('opens the menu of my own comment', async () => {
    const onOpenMenu = jest.fn();
    const mine = { ...comment, username: 'alex' };
    await renderCard({ comment: mine, onOpenMenu });
    await fireEvent.press(button(MENU));
    expect(onOpenMenu).toHaveBeenCalledWith(mine);
  });

  it.each([
    ["someone else's comment", { onOpenMenu: jest.fn() }],
    [
      'a guest, even on a comment without its author',
      { comment: { ...comment, username: undefined }, user: {}, onOpenMenu: jest.fn() },
    ],
    ['a screen that has none', { comment: { ...comment, username: 'alex' } }],
  ])('offers no menu for %s', async (_label, props) => {
    await renderCard(props);
    expect(screen.getByText('Tasty')).toBeTruthy();
    expect(screen.queryByRole('button', { name: MENU })).toBeNull();
  });
});

describe('CommentCard photo', () => {
  const preset = (name) => availableImages.find(({ nameFile }) => nameFile === name).path;

  it('shows the photo of the author, or the initial without one', async () => {
    await renderCard();
    expect(photoSource()).toEqual(preset('avatar_M3'));
  });

  it.each([
    ['never chosen', 'default_M'],
    ['deleted account', null],
    ['server that sends no photo', undefined],
  ])('shows the initial: %s', async (_label, avatar) => {
    await renderCard({ comment: { ...comment, avatar } });
    expect(photoSource()).toBeUndefined();
    expect(screen.getByText('C', hidden)).toBeTruthy();
  });

  // The list was loaded before I changed my photo.
  it('shows my photo as on my profile', async () => {
    await renderCard({ comment: { ...comment, username: 'alex', avatar: 'avatar_M4' } });
    expect(photoSource()).toEqual(preset('avatar_F2'));
  });
});

describe('CommentCard votes, both backend shapes', () => {
  const { upCount, downCount, ...base } = comment;

  it('new shape: counts from the comment, vote from user.commentVotes', async () => {
    await renderCard({
      comment: { ...base, upCount: 3, downCount: 1 },
      user: { ...me, commentVotes: { c1: 'up' } },
    });
    expect(button('Like, 3')).toBeSelected();
    expect(button('Dislike, 1')).not.toBeSelected();
  });

  it('old shape: counts and vote from the voter lists', async () => {
    const old = {
      up: ['u1'],
      down: ['u2', 'u3'],
      usersAlreadyUpVoted: ['other'],
      usersAlreadyDownVoted: ['alex', 'other2'],
    };
    await renderCard({ comment: { ...base, ...old } });
    expect(button('Like, 1')).not.toBeSelected();
    expect(button('Dislike, 2')).toBeSelected();
  });

  it.each([
    ['null in user.commentVotes wins over the old lists', { c1: null }, false],
    ['a missing key falls back on the old lists', { other: 'down' }, true],
  ])('%s', async (_label, commentVotes, selected) => {
    await renderCard({
      comment: { ...base, up: ['u1'], down: [], usersAlreadyUpVoted: ['alex'] },
      user: { ...me, commentVotes },
    });
    expect(button('Like, 1').props.accessibilityState.selected).toBe(selected);
  });
});

describe('CommentCard targets and colours', () => {
  afterEach(() => AsyncStorage.clear());

  it.each([false, true])('gives the menu 48 by 48, on a reply too (%s)', async (isReply) => {
    const mine = { ...comment, username: 'alex' };
    await renderCard({ comment: mine, isReply, onOpenMenu: jest.fn() });
    const { width, height, right } = StyleSheet.flatten(button(MENU).props.style);
    // Half of what is left around its icon of 20: the dots end with the message.
    expect({ width, height, right }).toEqual({ width: 48, height: 48, right: -14 });
  });

  it('gives the actions 48 by 48, and the photo no more than its own place', async () => {
    await renderCard();
    for (const name of ['Like, 3', 'Dislike, 0', 'Reply to chef']) {
      expect(StyleSheet.flatten(button(name).props.style)).toMatchObject({
        minWidth: 48,
        minHeight: 48,
      });
    }
    // Stretched to the height of the comment, the photo took every tap on the
    // margin under it.
    const row = StyleSheet.flatten(screen.getByTestId('comment-c1').props.style);
    expect(row.alignItems).toBe('flex-start');
  });

  it.each(THEME_KEYS)('stays readable on the comments of the %s theme', async (themeKey) => {
    await AsyncStorage.setItem('userTheme', themeKey);
    await renderCard({
      comment: { ...comment, message: 'Tasty @marie', mentions: ['marie'] },
      user: { ...me, commentVotes: { c1: 'up' } },
    });
    const { surface } = THEMES[themeKey];
    const colorOf = (text) => StyleSheet.flatten(screen.getByText(text).props.style).color;
    await waitFor(() => expect(colorOf('Tasty @marie')).toBe(surface.commentInk));

    // '3' is my vote, '0' is not.
    for (const text of ['chef', '5 hours ago', 'Tasty @marie', '@marie', '3', '0', 'Reply']) {
      expect(contrastRatio(colorOf(text), surface.comment)).toBeGreaterThanOrEqual(4.5);
    }
    expect(colorOf('3')).toBe(surface.commentLink);
    expect(colorOf('@marie')).toBe(surface.commentLink);
    expect(colorOf('0')).not.toBe(colorOf('3'));
  });

  it.each(THEME_KEYS)('shows the menu on the comments of the %s theme', async (themeKey) => {
    await AsyncStorage.setItem('userTheme', themeKey);
    const mine = { ...comment, username: 'alex' };
    await renderCard({ comment: mine, onOpenMenu: jest.fn() });
    const { palette, surface } = THEMES[themeKey];
    const dots = () => button(MENU).children[0].props.stroke;
    await waitFor(() => expect(dots()).toBe(palette.neutral700));
    expect(contrastRatio(dots(), surface.comment)).toBeGreaterThanOrEqual(3);
  });
});
