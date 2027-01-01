// The accounts proposed while a mention is typed. Writing, answering and
// editing are played with the whole sheet (CommentSheet.test.js).
import path from 'node:path';
import React from 'react';
import { StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import CommentComposer from '../../../components/recipe/CommentComposer';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import { makeUserState } from '../../factories/user';
import { contrastRatio } from '../../helpers/colorDistance';
import { requireCompiled } from '../../helpers/reactCompiler';
import { renderWithProviders } from '../../helpers/renderWithProviders';
import { makeResponse, mockFetchError, mockFetchJson } from '../../mocks/api';

const following = ['chef', 'marc', 'marie', 'paul'].map((username) => ({ username, image: null }));
const target = { _id: 'c1', username: 'ben', avatar: null, message: 'Tasty' };

const field = () => screen.getByTestId('comment-field');
const moveTo = (cursor) =>
  fireEvent(field(), 'selectionChange', {
    nativeEvent: { selection: { start: cursor, end: cursor } },
  });
// As a phone does: the text, then where the cursor is. `|` is the cursor.
const type = async (marked) => {
  const cursor = marked.includes('|') ? marked.indexOf('|') : marked.length;
  await fireEvent.changeText(field(), marked.replace('|', ''));
  await moveTo(cursor);
};
const proposed = () =>
  screen.queryAllByRole('button', { name: /^Mention / }).map((row) => row.props.accessibilityLabel);
const pick = (username) =>
  fireEvent.press(screen.getByRole('button', { name: `Mention ${username}` }));
const title = () => screen.queryByRole('header');

const compiled = path.resolve(__dirname, '../../../components/recipe/CommentComposer.js');

describe.each([
  ['as written', () => CommentComposer],
  ['compiled', () => requireCompiled(compiled).default],
])('CommentComposer mentions, %s', (_label, load) => {
  async function renderComposer(props = {}) {
    const Composer = load();
    const onChange = jest.fn();
    const all = { view: 'write', initialText: '', onChange, onSend: jest.fn(), onClose: jest.fn() };
    const { rerender } = await renderWithProviders(<Composer {...all} {...props} />, {
      withNavigation: false,
      preloadedState: { locale: { value: { lang: 'en' } }, user: makeUserState() },
    });
    return { onChange, change: (next) => rerender(<Composer {...all} {...props} {...next} />) };
  }

  it('proposes the accounts followed, in place of the title and the quote', async () => {
    mockFetchJson({ result: true, following });
    await renderComposer({ view: 'reply', comment: target });
    await type('Thanks ');
    expect(global.fetch).not.toHaveBeenCalled();
    expect(screen.getByText('Tasty')).toBeTruthy();

    await type('Thanks @');
    expect(global.fetch.mock.lastCall[0]).toMatch(/\/users\/me\/following$/);
    expect(proposed()).toEqual(['Mention chef', 'Mention marc', 'Mention marie', 'Mention paul']);
    expect(title()).toBeNull();
    expect(screen.queryByText('Tasty')).toBeNull();

    await type('Thanks @MA');
    expect(proposed()).toEqual(['Mention marc', 'Mention marie']);
    await type('Thanks @max');
    expect(proposed()).toEqual([]);
    expect(title()).toBeTruthy();
    expect(screen.getByText('Tasty')).toBeTruthy();

    await type('Thanks @max and ');
    await type('Thanks @max and @p');
    expect(proposed()).toEqual(['Mention paul']);
    // Loaded once for all that is typed.
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('puts the account chosen in the text, and the cursor after it', async () => {
    mockFetchJson({ result: true, following });
    const { onChange } = await renderComposer();
    await type('Ask @ma| about the salt');
    await pick('marie');
    expect(field().props.value).toBe('Ask @marie about the salt');
    expect(field().props.selection).toEqual({ start: 11, end: 11 });
    expect(onChange).toHaveBeenLastCalledWith('Ask @marie about the salt');
    expect(title()).toBeTruthy();

    // Free again as soon as the phone has put it there.
    await moveTo(11);
    expect(field().props.selection).toBeUndefined();
  });

  it('waits for something to be typed before it proposes', async () => {
    mockFetchJson({ result: true, following });
    await renderComposer({ initialText: 'Ask @ma' });
    await moveTo(7);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(title()).toBeTruthy();
    await type('Ask @mar');
    expect(proposed()).toEqual(['Mention marc', 'Mention marie']);
  });

  it('proposes no account that would make the text too long', async () => {
    mockFetchJson({ result: true, following });
    await renderComposer();
    // `@marc ` fits in 500, `@marie ` does not.
    await type(`${'a'.repeat(493)} @ma`);
    expect(proposed()).toEqual(['Mention marc']);
  });

  it.each([
    ['no network', () => mockFetchError()],
    [
      'a server older than the mentions',
      () =>
        global.fetch.mockResolvedValueOnce({
          ...makeResponse('<html>', { status: 404, ok: false }),
          json: () => Promise.reject(new SyntaxError('Unexpected token <')),
        }),
    ],
  ])('keeps its title with %s, and asks again at the next @', async (_name, fail) => {
    fail();
    await renderComposer();
    await type('Ask @ma');
    expect(proposed()).toEqual([]);
    expect(title()).toBeTruthy();

    mockFetchJson({ result: true, following });
    await type('Ask @max ');
    await type('Ask @max @p');
    expect(proposed()).toEqual(['Mention paul']);
  });

  it('proposes nothing once the comment is on its way', async () => {
    mockFetchJson({ result: true, following });
    const { change } = await renderComposer();
    await type('Ask @mar');
    expect(proposed()).toHaveLength(2);
    await change({ isSending: true });
    expect(proposed()).toEqual([]);
    await type('Ask @marc');
    expect(field().props.value).toBe('Ask @mar');
  });

  it('does not wait for the accounts to let the text go', async () => {
    let answer;
    global.fetch.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await renderComposer();
    await type('Ask @ma');
    await type('Ask @ma now');
    await act(async () => answer(makeResponse({ result: true, following })));
    expect(proposed()).toEqual([]);
    expect(screen.getByRole('button', { name: 'Post' })).toBeEnabled();
  });
});

describe('MentionSuggestions', () => {
  afterEach(() => AsyncStorage.clear());

  it.each(THEME_KEYS)('can be read and touched in the %s theme', async (themeKey) => {
    await AsyncStorage.setItem('userTheme', themeKey);
    mockFetchJson({ result: true, following });
    await renderWithProviders(
      <CommentComposer
        view="write"
        initialText=""
        onChange={jest.fn()}
        onSend={jest.fn()}
        onClose={jest.fn()}
      />,
      { preloadedState: { locale: { value: { lang: 'en' } }, user: makeUserState() } },
    );
    await type('@');
    const { palette } = THEMES[themeKey];
    const nameColor = () => StyleSheet.flatten(screen.getByText('marie').props.style).color;
    await waitFor(() => expect(nameColor()).toBe(palette.neutral900));
    expect(contrastRatio(nameColor(), palette.surfaceCard)).toBeGreaterThanOrEqual(4.5);
    const row = screen.getByRole('button', { name: 'Mention marie' });
    expect(StyleSheet.flatten(row.props.style).minHeight).toBe(48);
  });
});
