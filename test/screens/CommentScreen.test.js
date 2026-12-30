// The comments tab: what I wrote, one post per recipe. Each action goes through
// the sheet of the threads, and shows here and under the recipe.
import path from 'node:path';
import React from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContext } from '@react-navigation/native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import AuthGateProvider from '../../contexts/AuthGateProvider';
import CommentSheetProvider from '../../contexts/CommentSheetProvider';
import { THEMES, THEME_KEYS } from '../../styles/themes';
import { contrastRatio } from '../helpers/colorDistance';
import { fakeNavigation } from '../helpers/fakeNavigation';
import { requireCompiled } from '../helpers/reactCompiler';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
import { makeUserState } from '../factories/user';
import { makeResponse } from '../mocks/api';

jest.mock('@gorhom/bottom-sheet', () => require('../helpers/movingBottomSheet'));

const FILE = path.resolve(__dirname, '../../screens/CommentScreen.js');
const day = (n) => `2026-12-${String(n).padStart(2, '0')}T10:00:00.000Z`;
const comment = (_id, overrides = {}) => ({
  _id,
  username: 'testuser',
  avatar: null,
  message: `message ${_id}`,
  date: day(1),
  parent: null,
  replyTo: null,
  upCount: 0,
  downCount: 0,
  ...overrides,
});
const rice = { _id: 'r1', name: 'Rice bowl', image: null, author: { username: 'chef' } };
const soup = { _id: 'r2', name: 'Soup', image: null, author: null };
const reply = comment('theirs', { username: 'marie', parent: 'c1' });
const written = [
  comment('c1', { recipe: rice, date: day(2), upCount: 7, replies: [reply] }),
  comment('c2', { recipe: soup, date: day(9), upCount: 1, replies: [] }),
  comment('c3', { recipe: rice, date: day(5), parent: 'far', parentUsername: 'ben' }),
];

afterEach(async () => {
  jest.restoreAllMocks();
  await AsyncStorage.clear();
});

// `routes`: answers by a part of the address, before the list of my comments.
async function openTab({
  comments = written,
  list = () => Promise.resolve(makeResponse({ result: true, commentsByAuthor: comments })),
  routes = {},
  user = makeUserState(),
  lang = 'en',
  stored = [],
  Screen = require('../../screens/CommentScreen').default,
} = {}) {
  global.fetch.mockImplementation((url, init = {}) => {
    const route = Object.keys(routes).find((part) => String(url).includes(part));
    if (route) return Promise.resolve(makeResponse(routes[route]));
    return init.method ? Promise.resolve(makeResponse({ result: true })) : list();
  });
  const navigation = fakeNavigation('tab');
  const { store } = await renderWithProviders(
    <AuthGateProvider>
      <CommentSheetProvider>
        <NavigationContext.Provider value={navigation}>
          <Screen navigation={navigation} />
        </NavigationContext.Provider>
      </CommentSheetProvider>
    </AuthGateProvider>,
    {
      preloadedState: {
        locale: { value: { lang } },
        user,
        recipe: makeRecipeState(stored),
      },
    },
  );
  return { navigation, store };
}
const button = (name) => screen.getByRole('button', { name });
const press = (name) => fireEvent.press(button(name));
const messages = () => screen.queryAllByText(/^message /).map((node) => node.children.join(''));
const inStore = (store, id) =>
  store.getState().comment.value.comments.find(({ _id }) => _id === id);

describe.each([
  ['as written', () => undefined],
  ['compiled', () => requireCompiled(FILE).default],
])('CommentScreen, %s', (_how, load) => {
  it('shows a post per recipe, in the order asked for', async () => {
    await openTab({ Screen: load() });
    expect(screen.getByText('3 reviews · 8 likes received')).toBeTruthy();
    expect(messages()).toEqual(['message c2', 'message c3', 'message c1']);
    expect(button('Sort by Most Recent')).toBeSelected();

    await press('Sort by Most Liked');
    expect(button('Sort by Most Liked')).toBeSelected();
    expect(messages()).toEqual(['message c1', 'message c3', 'message c2']);
    expect(screen.getByRole('button', { name: 'Replying to @ben' })).toBeTruthy();
  });

  it('opens the recipe, or the recipe on the comment touched', async () => {
    const { navigation } = await openTab({ Screen: load() });
    await press('Soup');
    await press('message c3');
    expect(navigation.navigate.mock.calls).toEqual([
      ['Recipe', { recipe: { _id: 'r2', name: 'Soup', picture: null, author: null } }],
      [
        'Recipe',
        {
          recipe: { _id: 'r1', name: 'Rice bowl', picture: null, author: rice.author },
          commentId: 'c3',
        },
      ],
    ]);
  });

  it('opens my profile in its tab, and the one of someone else', async () => {
    const { navigation } = await openTab({ Screen: load() });
    await fireEvent.press(screen.getAllByRole('button', { name: "testuser's profile" })[0]);
    await press("chef's profile");
    await press('Replying to @ben');
    expect(navigation.navigate.mock.calls).toEqual([
      ['TabNavigator', { screen: 'Profile' }, { pop: true }],
      ['PublicProfile', { username: 'chef' }],
      ['PublicProfile', { username: 'ben' }],
    ]);
  });

  it('counts a vote without moving anything', async () => {
    const routes = {
      '/comments/upvote': {
        result: true,
        upVote: true,
        downVote: false,
        comment: comment('c3', { upCount: 90 }),
      },
    };
    await openTab({ routes, Screen: load() });
    await press('Sort by Most Liked');
    const before = messages();
    await fireEvent.press(screen.getAllByRole('button', { name: /^Like/ })[1]);
    expect(await screen.findByRole('button', { name: 'Like, 90' })).toBeSelected();
    expect(messages()).toEqual(before);
    expect(screen.getByText('3 reviews · 98 likes received')).toBeTruthy();
  });
});

describe('CommentScreen actions', () => {
  it('says that a vote failed', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await openTab({ routes: { '/comments/upvote': { result: false, error: 'Oops' } } });
    await press('Like, 7');
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Your vote could not be saved. Try again later.',
    );
  });

  it('publishes an answer, and unfolds my thread down to it', async () => {
    const measured = [];
    const scrollTo = jest.fn();
    jest
      .spyOn(FlatList.prototype, 'getScrollResponder')
      .mockReturnValue({ getInnerViewRef: () => ({}), scrollTo });
    jest.spyOn(View.prototype, 'measureLayout').mockImplementation(function measure(_page, give) {
      measured.push(this.props.testID);
      give(0, 9000, 300, 80);
    });
    const added = comment('new', { parent: 'c1', replyTo: null, recipe: 'r1', date: day(20) });
    const { store } = await openTab({
      routes: { '/comments/add': { result: true, comment: added } },
      stored: [{ _id: 'r1', name: 'Rice bowl', comments: [comment('c1'), reply] }],
    });
    await fireEvent.press(screen.getAllByTestId('comment-reply')[2]);
    await fireEvent.changeText(await screen.findByTestId('comment-field'), 'message new');
    await press('Post');

    expect(await screen.findByText('message new')).toBeTruthy();
    expect(screen.getByText('message theirs')).toBeTruthy();
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1));
    expect(measured).toContain('comment-new');
    // Under the recipe too.
    const under = store.getState().recipe.value[0].comments.map(({ _id }) => _id);
    expect(under).toEqual(expect.arrayContaining(['c1', 'theirs', 'new']));
    // My answer in my own thread is no review of its own.
    expect(screen.getByText(/^3 reviews/)).toBeTruthy();
  });

  // Written by the server, whose answer was lost: once the tab shows it, the
  // next text is another answer. It used to replace the first one.
  it('adds a second answer to one that the tab found again', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const lost = comment('lost', {
      parent: 'far',
      replyTo: 'testuser',
      message: 'Thanks',
      recipe: rice,
      parentUsername: 'ben',
      date: new Date().toISOString(),
    });
    let list = written;
    let send = () => Promise.reject(new TypeError('Network request failed'));
    const { navigation } = await openTab();
    global.fetch.mockImplementation((_url, init = {}) =>
      init.method
        ? send()
        : Promise.resolve(makeResponse({ result: true, commentsByAuthor: list })),
    );
    // Second from the top, before and after: its post moves up with the answer.
    const answerC3 = () => fireEvent.press(screen.getAllByTestId('comment-reply')[1]);
    await answerC3();
    await fireEvent.changeText(await screen.findByTestId('comment-field'), 'Thanks');
    await press('Post');
    await fireEvent.press(screen.getByTestId('comment-close'));

    list = [...written, lost];
    await act(async () => navigation.leave());
    await act(async () => navigation.comeBack());
    expect(screen.getByText('Thanks')).toBeTruthy();

    await answerC3();
    expect(screen.getByRole('header', { name: 'Reply to testuser' })).toBeTruthy();
    expect(screen.getAllByText('message c3')).toHaveLength(2);
    expect(screen.getByTestId('comment-field').props.value).toBe('');
    send = () => Promise.resolve(makeResponse({ result: false }));
    await fireEvent.changeText(screen.getByTestId('comment-field'), 'Which flour?');
    await press('Post');
    const writes = global.fetch.mock.calls.filter(([, init]) => init?.method);
    expect(writes.map(([url, { method }]) => [method, String(url).split('/').pop()])).toEqual([
      ['POST', 'add'],
      ['POST', 'add'],
    ]);
  });

  it('deletes a review, and the post that has none left', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons.find(({ style }) => style === 'destructive').onPress();
    });
    const { store } = await openTab({
      routes: { '/comments/delete/c2': { result: true, commentId: 'c2' } },
      stored: [{ _id: 'r2', name: 'Soup', comments: [comment('c2')] }],
    });
    await fireEvent.press(screen.getAllByTestId('comment-menu')[0]);
    await press('Delete');
    await waitFor(() => expect(screen.queryByText('message c2')).toBeNull());
    expect(screen.queryByText('Soup')).toBeNull();
    expect(screen.getByText('2 reviews · 7 likes received')).toBeTruthy();
    expect(store.getState().recipe.value[0].comments).toEqual([]);
  });

  it('edits a review', async () => {
    const { store } = await openTab({
      routes: {
        '/comments/update/c2': { result: true, comment: comment('c2', { message: 'Better' }) },
      },
    });
    await fireEvent.press(screen.getAllByTestId('comment-menu')[0]);
    await press('Edit');
    await fireEvent.changeText(await screen.findByTestId('comment-field'), 'Better');
    await press('Save');
    await waitFor(() => expect(inStore(store, 'c2').message).toBe('Better'));
    expect(screen.getAllByText('Better').length).toBeGreaterThan(0);
  });
});

describe('CommentScreen without a list', () => {
  it('invites to cook when I wrote nothing', async () => {
    const { navigation } = await openTab({ comments: [] });
    expect(screen.getByText('No reviews yet')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Your reviews' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sort by Most Liked' })).toBeNull();
    await press('Explore recipes');
    expect(navigation.navigate).toHaveBeenCalledWith('UserDashboard');
  });

  it('shows the shape of the posts while they load', async () => {
    let answer;
    await openTab({ list: () => new Promise((resolve) => (answer = resolve)) });
    expect(screen.getByRole('progressbar', { name: 'Loading your reviews' })).toBeTruthy();
    expect(screen.queryByText('No reviews yet')).toBeNull();
    await act(async () => answer(makeResponse({ result: true, commentsByAuthor: written })));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(messages()).toHaveLength(3);
  });

  it('offers to try again when they could not be loaded', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    let isDown = true;
    await openTab({
      list: () =>
        isDown
          ? Promise.reject(new TypeError('Network request failed'))
          : Promise.resolve(makeResponse({ result: true, commentsByAuthor: written })),
    });
    expect(screen.getByText('Could not load your reviews.')).toBeTruthy();
    isDown = false;
    await press('Retry');
    expect(messages()).toHaveLength(3);
  });

  it.each([
    [0, "1 avis · 0 j'aime reçu"],
    [1, "1 avis · 1 j'aime reçu"],
    [2, "1 avis · 2 j'aime reçus"],
  ])('counts %i likes in French', async (upCount, text) => {
    const one = comment('c1', { recipe: rice, upCount, replies: [] });
    await openTab({ comments: [one], lang: 'fr' });
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('takes a server older than the replies: no answer offered', async () => {
    const { parent, replyTo, avatar, ...old } = comment('c1', {
      recipe: { _id: 'r1', name: 'Rice bowl' },
    });
    await openTab({ comments: [old] });
    expect(messages()).toEqual(['message c1']);
    expect(screen.queryByTestId('comment-reply')).toBeNull();
    expect(screen.queryByText('Cookez catalog')).toBeNull();
  });
});

it.each(THEME_KEYS)('CommentScreen follows the %s theme', async (themeKey) => {
  await AsyncStorage.setItem('userTheme', themeKey);
  await openTab();
  const { palette, flow } = THEMES[themeKey];
  const styleOf = (node) => StyleSheet.flatten(node.props.style);
  const colorOf = (text) => styleOf(screen.getByText(text)).color;
  await waitFor(() =>
    expect(styleOf(screen.getByTestId('comment-screen')).backgroundColor).toBe(palette.surface),
  );
  for (const text of ['Your reviews', '3 reviews · 8 likes received', 'Most Liked']) {
    expect(contrastRatio(colorOf(text), palette.surface)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrastRatio(colorOf('Most Recent'), flow.actionBg)).toBeGreaterThanOrEqual(4.5);
  expect(styleOf(button('Sort by Most Liked')).minHeight).toBe(48);
});
