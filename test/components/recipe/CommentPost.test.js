// A recipe as a post of the comments tab, my reviews under it. Run as written,
// then compiled by the React Compiler: it reads what a function depends on
// while rendering, and a recipe of the catalog, without a creator, crashed.
import path from 'node:path';
import React from 'react';
import { StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { THEMES, THEME_KEYS } from '../../../styles/themes';
import { contrastRatio } from '../../helpers/colorDistance';
import { requireCompiled } from '../../helpers/reactCompiler';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const FILE = path.resolve(__dirname, '../../../components/recipe/CommentPost.js');
const PHOTO = 'https://res.cloudinary.com/demo/rice.jpg';
const hidden = { includeHiddenElements: true };
const me = { username: 'alex', image: 'avatar_F2', token: 't' };
const chef = { username: 'chef', image: 'avatar_M3' };
const comment = (_id, overrides) => ({
  _id,
  username: 'alex',
  message: `message ${_id}`,
  date: '2026-12-01T10:00:00.000Z',
  parent: null,
  upCount: 0,
  downCount: 0,
  ...overrides,
});
const threads = [
  { comment: comment('c1'), replies: [comment('r1', { username: 'ben', parent: 'c1' })] },
  { comment: comment('c2', { parent: 'far', parentUsername: 'marie' }), replies: [] },
];
const button = (name) => screen.getByRole('button', { name });

describe.each([
  ['as written', () => require('../../../components/recipe/CommentPost').default],
  ['compiled', () => requireCompiled(FILE).default],
])('CommentPost, %s', (_how, load) => {
  async function renderPost(recipe = {}, props = {}) {
    const CommentPost = load();
    const names = ['OpenRecipe', 'OpenProfile', 'OpenComment', 'Vote', 'Reply', 'OpenMenu'];
    const actions = Object.fromEntries(
      [...names, 'ShowReplies', 'HideReplies'].map((name) => [`on${name}`, jest.fn()]),
    );
    const shown = { _id: 'r1', name: 'Rice bowl', image: PHOTO, author: chef, ...recipe };
    await renderWithProviders(
      <CommentPost
        post={{ recipe: shown, threads }}
        user={me}
        repliesShown={{}}
        {...actions}
        {...props}
      />,
      { withNavigation: false, preloadedState: { locale: { value: { lang: 'en' } } } },
    );
    return actions;
  }

  it('opens the recipe, and the profile of who created it', async () => {
    const { onOpenRecipe, onOpenProfile } = await renderPost();
    await fireEvent.press(button('Rice bowl'));
    expect(onOpenRecipe).toHaveBeenCalledTimes(1);
    await fireEvent.press(button("chef's profile"));
    await fireEvent.press(screen.getByTestId('comment-post-photo-r1', hidden));
    expect(onOpenProfile.mock.calls).toEqual([['chef'], ['chef']]);
  });

  it('names the catalog for a recipe of nobody, without a link', async () => {
    await renderPost({ author: null });
    expect(screen.getByText('Cookez catalog')).toBeTruthy();
    expect(screen.getByTestId('author-catalog', hidden)).toBeTruthy();
    expect(screen.queryByRole('button', { name: "chef's profile" })).toBeNull();
  });

  it('names nobody while the server does not tell', async () => {
    await renderPost({ author: undefined });
    expect(button('Rice bowl')).toBeTruthy();
    expect(screen.queryByText('Cookez catalog')).toBeNull();
    expect(screen.queryByTestId('author-catalog', hidden)).toBeNull();
  });

  it('shows the photo of the recipe, or none at all', async () => {
    await renderPost();
    const images = () =>
      button('Rice bowl').queryAll((node) => JSON.stringify(node.props).includes('rice.jpg'));
    expect(images().length).toBeGreaterThan(0);
  });

  it('takes no room for a photo that the recipe does not have', async () => {
    await renderPost({ image: null });
    expect(button('Rice bowl').children).toHaveLength(1);
  });

  it('shows the start of the description in place of a missing photo', async () => {
    const description = `Warm rice,\n\n  ${'very '.repeat(80)}good.`;
    await renderPost({ image: null, description });
    const shown = screen.getByText(/^Warm rice, very very .* very…$/);
    expect(shown.props.children.length).toBeLessThanOrEqual(111);
    expect(button(`Rice bowl. ${shown.props.children}`)).toBeTruthy();
  });

  it('keeps the description out of a post with a photo', async () => {
    await renderPost({ description: 'Warm rice' });
    expect(button('Rice bowl')).toBeTruthy();
    expect(screen.queryByText('Warm rice')).toBeNull();
  });

  it.each([[null], ['  \n ']])('takes no room for the description %j', async (description) => {
    await renderPost({ image: null, description });
    expect(button('Rice bowl').children).toHaveLength(1);
  });

  it('hands each action with its comment', async () => {
    const actions = await renderPost();
    await fireEvent.press(screen.getByText('message c2'));
    expect(actions.onOpenComment).toHaveBeenCalledWith(threads[1].comment);
    await fireEvent.press(button('View the reply'));
    expect(actions.onShowReplies).toHaveBeenCalledWith('c1');
    await fireEvent.press(screen.getAllByTestId('comment-menu')[0]);
    // How many replies would go with it.
    expect(actions.onOpenMenu).toHaveBeenCalledWith(threads[0].comment, 1);
  });

  it('unfolds the thread asked for only', async () => {
    const { onHideReplies } = await renderPost({}, { repliesShown: { c1: 10 } });
    expect(screen.getByText('message r1')).toBeTruthy();
    await fireEvent.press(button('Hide the reply'));
    expect(onHideReplies).toHaveBeenCalledWith('c1');
  });

  it('gives the recipe 48 of height', async () => {
    await renderPost({ image: null });
    expect(StyleSheet.flatten(button('Rice bowl').props.style).minHeight).toBe(48);
  });
});

describe('CommentPost colours', () => {
  afterEach(() => AsyncStorage.clear());

  it.each(THEME_KEYS)('stays readable on the background of the %s theme', async (themeKey) => {
    await AsyncStorage.setItem('userTheme', themeKey);
    const CommentPost = require('../../../components/recipe/CommentPost').default;
    const shown = { _id: 'r1', name: 'Rice bowl', description: 'Warm rice' };
    const post = (author) => ({ recipe: { ...shown, author }, threads });
    await renderWithProviders(
      <>
        <CommentPost post={post(chef)} user={me} repliesShown={{}} onOpenProfile={jest.fn()} />
        <CommentPost post={post(null)} user={me} repliesShown={{}} onOpenProfile={jest.fn()} />
      </>,
      { withNavigation: false, preloadedState: { locale: { value: { lang: 'en' } } } },
    );
    const { palette } = THEMES[themeKey];
    const colorOf = (text) => StyleSheet.flatten(screen.getAllByText(text)[0].props.style).color;
    await waitFor(() => expect(colorOf('Rice bowl')).toBe(palette.neutral900));
    // The comments are drawn on this background too, not on the one of a recipe.
    const texts = ['Rice bowl', 'Warm rice', 'chef', 'Cookez catalog', 'message c1', '@marie'];
    for (const text of texts) {
      expect(contrastRatio(colorOf(text), palette.surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
