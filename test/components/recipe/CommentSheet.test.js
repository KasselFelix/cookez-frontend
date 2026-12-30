// The sheet of the comments: write one, answer one, edit or delete one's own.
// Played as written and as the React Compiler builds it, which reads the state
// of the sheet before anything is shown.
import path from 'node:path';
import React, { createRef } from 'react';
import { Alert, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import CommentSheet from '../../../components/recipe/CommentSheet';
import AuthGateProvider from '../../../contexts/AuthGateProvider';
import { setRecipeDetail } from '../../../reducers/recipe';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import { makeRecipeState } from '../../factories/recipe';
import { makeLoggedOutUserState, makeUserState } from '../../factories/user';
import { fakeBackButton } from '../../helpers/backButton';
import { contrastRatio } from '../../helpers/colorDistance';
import { holdMoves } from '../../helpers/movingBottomSheet';
import { requireCompiled } from '../../helpers/reactCompiler';
import { renderWithProviders } from '../../helpers/renderWithProviders';
import { makeResponse, mockFetchError, mockFetchJson } from '../../mocks/api';

jest.mock('@gorhom/bottom-sheet', () => require('../../helpers/movingBottomSheet'));

const comment = (_id, overrides = {}) => ({
  _id,
  username: 'chef',
  avatar: null,
  date: '2026-12-01T10:00:00.000Z',
  recipe: 'r1',
  parent: null,
  replyTo: null,
  upCount: 0,
  downCount: 0,
  ...overrides,
});
const theirs = comment('c1', { message: 'Tasty' });
const mine = comment('c2', { username: 'testuser', message: 'Too salty' });
const reply = comment('c3', { username: 'marie', parent: 'c2', message: 'Use less' });
// The same for each attempt, chosen by the app (modules/commentPublisher.js).
const submissionId = expect.any(String);
const published = (message) => ({ result: true, comment: comment('c9', { message }) });
const gone = [
  { result: false, error: 'Comment not found' },
  { status: 404, ok: false },
];

const button = (name) => screen.getByRole('button', { name });
// Awaited alone, fireEvent would also wait for the answer that the button asks
// for, even one the test holds.
const press = (...names) =>
  act(async () => {
    const targets = names.map(button);
    targets.forEach((target) => fireEvent.press(target));
  });
const field = () => screen.queryByPlaceholderText('A tip, a result, a question…');
const text = () => field().props.value;
const type = (typed) => fireEvent.changeText(field(), typed);
const lastCall = () => {
  const [url, { method, body }] = global.fetch.mock.lastCall;
  return [method, new URL(url).pathname, body && JSON.parse(body)];
};
// The answer of the server, kept until the test gives it.
function holdAnswer() {
  let settle;
  global.fetch.mockImplementationOnce(
    () => new Promise((resolve, reject) => (settle = { resolve, reject })),
  );
  return {
    answer: (body, init) => act(async () => settle.resolve(makeResponse(body, init))),
    fail: () => act(async () => settle.reject(new TypeError('Network request failed'))),
  };
}

async function renderSheet(Sheet, user = makeUserState()) {
  const ref = createRef();
  const onPublished = jest.fn();
  const onGone = jest.fn();
  const { store } = await renderWithProviders(
    <AuthGateProvider>
      <Sheet ref={ref} />
    </AuthGateProvider>,
    {
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user,
        recipe: makeRecipeState([{ _id: 'r1', comments: [theirs, mine, reply] }]),
      },
    },
  );
  const open = async (view, options) => {
    const place = { recipeId: 'r1', onPublished, onGone, ...options };
    await act(async () => ref.current[view](place));
  };
  return {
    ref,
    store,
    onPublished,
    onGone,
    write: () => open('write'),
    reply: (to) => open('reply', { comment: to }),
    openMenu: (replyCount = 1) => open('openMenu', { comment: mine, replyCount }),
    messages: () => store.getState().recipe.value[0].comments.map(({ message }) => message),
  };
}

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

describe.each([
  ['as written', () => CommentSheet],
  [
    'compiled',
    () =>
      requireCompiled(path.resolve(__dirname, '../../../components/recipe/CommentSheet.js'))
        .default,
  ],
])('CommentSheet, %s', (_label, load) => {
  const render = (user) => renderSheet(load(), user);

  it('publishes a comment, then closes', async () => {
    mockFetchJson(published('Great dish'));
    const { write, messages, onPublished } = await render();
    await write();
    expect(screen.getByRole('header', { name: 'Your comment' })).toBeTruthy();
    await type('  Great dish ');
    await press('Post');

    const sent = { message: 'Great dish', recipe: 'r1', submissionId };
    expect(lastCall()).toEqual(['POST', '/comments/add', sent]);
    expect(messages()).toEqual(['Tasty', 'Too salty', 'Use less', 'Great dish']);
    expect(onPublished).toHaveBeenCalledWith(expect.objectContaining({ _id: 'c9' }));
    expect(field()).toBeNull();

    // Nothing is left of it for the next one.
    await write();
    expect(text()).toBe('');
  });

  it('answers a comment, quoted above the field', async () => {
    mockFetchJson(published('Thanks'));
    const sheet = await render();
    await sheet.reply(theirs);
    expect(screen.getByRole('header', { name: 'Reply to chef' })).toBeTruthy();
    expect(screen.getByText('Tasty')).toBeTruthy();
    await type('Thanks');
    await press('Post');

    const sent = { message: 'Thanks', recipe: 'r1', replyTo: 'c1', submissionId };
    expect(lastCall()).toEqual(['POST', '/comments/add', sent]);
    expect(sheet.onPublished).toHaveBeenCalledTimes(1);
  });

  it('edits my comment, with the text the server kept', async () => {
    const kept = { message: 'Less salt.', mentions: ['marie'] };
    mockFetchJson({ result: true, comment: comment('c2', kept) });
    const { openMenu, messages, onPublished, store } = await render();
    await openMenu();
    await press('Edit');
    expect(text()).toBe('Too salty');
    expect(button('Save')).toBeDisabled();
    await type('Less salt');
    await press('Save');

    expect(lastCall()).toEqual(['PUT', '/comments/update/c2', { message: 'Less salt' }]);
    expect(messages()).toEqual(['Tasty', 'Less salt.', 'Use less']);
    expect(store.getState().recipe.value[0].comments[1].mentions).toEqual(['marie']);
    expect(onPublished).not.toHaveBeenCalled();
    expect(field()).toBeNull();
  });

  it('sends one comment for two quick taps', async () => {
    const { answer } = holdAnswer();
    const { write } = await render();
    await write();
    await type('Great dish');
    // The second one before the button has time to turn off.
    await press('Post', 'Post');
    expect(button('Post')).toBeBusy();
    await answer(published('Great dish'));
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  // The comments of the recipe as the server gives them, read before a new attempt.
  const holds = (...comments) => ({ result: true, recipe: { _id: 'r1', comments } });

  it('keeps the text when the network fails, then sends it', async () => {
    mockFetchError();
    const { write, messages } = await render();
    await write();
    await type('Great dish');
    await press('Post');
    const reason = 'Network error: your comment was not sent. Your text is kept.';
    expect(screen.getByText(reason)).toBeTruthy();
    expect(text()).toBe('Great dish');

    mockFetchJson(holds(theirs, mine, reply));
    mockFetchJson(published('Great dish'));
    await press('Post');
    expect(messages()).toContain('Great dish');
    expect(field()).toBeNull();
  });

  // The server had it: only its answer was lost.
  const kept = (message) => comment('c9', { username: 'testuser', message });

  it('publishes once a comment whose answer was lost', async () => {
    mockFetchError();
    const { write, messages, onPublished } = await render();
    await write();
    await type('Great dish');
    await press('Post');

    mockFetchJson(holds(theirs, mine, reply, kept('Great dish')));
    await press('Post');
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(lastCall()[1]).toBe('/recipes/detail/r1');
    expect(messages()).toEqual(['Tasty', 'Too salty', 'Use less', 'Great dish']);
    expect(onPublished).toHaveBeenCalledWith(kept('Great dish'));
    expect(field()).toBeNull();
  });

  it('remembers it once closed, and with another text', async () => {
    mockFetchError();
    const { write, messages } = await render();
    await write();
    await type('Great');
    await press('Post');
    await press('Close');

    await write();
    await type('Great dish');
    mockFetchJson(holds(theirs, mine, reply, kept('Great')));
    mockFetchJson({ result: true, comment: kept('Great dish') });
    await press('Post');
    expect(lastCall()).toEqual(['PUT', '/comments/update/c9', { message: 'Great dish' }]);
    expect(messages()).toEqual(['Tasty', 'Too salty', 'Use less', 'Great dish']);
  });

  // Read again meanwhile, the list shows the comment whose answer was lost.
  const loseThenReload = async () => {
    mockFetchError();
    const rendered = await render();
    await rendered.write();
    await type('Great');
    await press('Post');
    const reload = () =>
      act(async () =>
        rendered.store.dispatch(
          setRecipeDetail({ _id: 'r1', comments: [theirs, mine, reply, kept('Great')] }),
        ),
      );
    return { ...rendered, reload };
  };

  it('shows the new text of a comment the list had already', async () => {
    const { messages, reload } = await loseThenReload();
    await reload();
    await type('Great dish');
    mockFetchJson(holds(theirs, mine, reply, kept('Great')));
    mockFetchJson({ result: true, comment: kept('Great dish') });
    await press('Post');
    expect(messages()).toEqual(['Tasty', 'Too salty', 'Use less', 'Great dish']);
  });

  it('starts again once the list shows it', async () => {
    const { write, reload } = await loseThenReload();
    await press('Close');
    await reload();
    await write();
    expect(text()).toBe('');
    await type('Another idea');
    mockFetchJson(published('Another idea'));
    await press('Post');
    expect(lastCall()[1]).toBe('/comments/add');
  });

  it('keeps a text typed since, for another comment', async () => {
    const { write, reload } = await loseThenReload();
    await type('Another idea');
    await press('Close');
    await reload();
    await write();
    expect(text()).toBe('Another idea');
    mockFetchJson(published('Another idea'));
    await press('Post');
    expect(lastCall()[1]).toBe('/comments/add');
  });

  it('does not take an older comment of mine for it', async () => {
    mockFetchError();
    const { write, messages } = await render();
    await write();
    await type('Too salty');
    await press('Post');

    mockFetchJson(holds(theirs, mine, reply));
    mockFetchJson(published('Too salty'));
    await press('Post');
    expect(lastCall()[1]).toBe('/comments/add');
    expect(messages()).toEqual(['Tasty', 'Too salty', 'Use less', 'Too salty']);
  });

  it.each([
    ['User banned', 403, 'Your account can no longer post comments.'],
    ['Internal server error', 500, 'Your comment could not be posted. Try again later.'],
  ])('says why the server refuses: %s', async (error, status, reason) => {
    mockFetchJson({ result: false, error }, { status, ok: false });
    const { write, messages, onGone } = await render();
    await write();
    await type('Great dish');
    await press('Post');
    expect(screen.getByText(`${reason} Your text is kept.`)).toBeTruthy();
    expect(messages()).toHaveLength(3);
    expect(onGone).not.toHaveBeenCalled();
  });

  it.each([
    ['answered', (sheet) => sheet.reply(theirs), 'Post', /your reply can no longer be posted/],
    [
      'edited',
      (sheet) => sheet.openMenu().then(() => press('Edit')),
      'Save',
      /Your comment was already deleted/,
    ],
  ])('asks for the list again when the comment %s is gone', async (_name, open, send, reason) => {
    mockFetchJson(...gone);
    const sheet = await render();
    await open(sheet);
    await type('Less salt');
    await press(send);
    expect(screen.getByText(reason)).toBeTruthy();
    expect(text()).toBe('Less salt');
    expect(sheet.onGone).toHaveBeenCalledTimes(1);
  });

  describe.each([
    ['its cross', () => press('Close')],
    ['the back button', (back) => act(async () => back())],
  ])('closed by %s before the answer', (_name, close) => {
    it('still adds the comment', async () => {
      const back = fakeBackButton();
      const { answer } = holdAnswer();
      const { write, messages, onPublished } = await render();
      await write();
      await type('Great dish');
      await press('Post');
      await close(back);
      expect(field()).toBeNull();

      await answer(published('Great dish'));
      expect(messages()).toContain('Great dish');
      expect(onPublished).toHaveBeenCalledTimes(1);
      await write();
      expect(text()).toBe('');
    });

    it('says a refusal in a toast, and gives the text back', async () => {
      const back = fakeBackButton();
      const { answer } = holdAnswer();
      const { write } = await render();
      await write();
      await type('Great dish');
      await press('Post');
      await close(back);

      await answer({ result: false, error: 'Internal server error' }, { status: 500, ok: false });
      expect(screen.getByTestId('toast')).toHaveTextContent(
        'Your comment could not be posted. Try again later.',
      );
      await write();
      expect(text()).toBe('Great dish');
      expect(screen.getByText(/Your text is kept/)).toBeTruthy();
      expect(button('Post')).toBeEnabled();
    });
  });

  // Under the finger that closes it, nobody reads what the sheet says.
  it('says a refusal in a toast from the moment it starts to close', async () => {
    const { answer } = holdAnswer();
    const { write } = await render();
    await write();
    await type('Great dish');
    await press('Post');
    const arrive = holdMoves();
    await press('Close');
    const onItsWay = field();
    await answer({ result: false, error: 'Internal server error' }, { status: 500, ok: false });
    await act(async () => arrive());

    expect(onItsWay).not.toBeNull();
    expect(field()).toBeNull();
    expect(screen.getByTestId('toast')).toHaveTextContent(/could not be posted/);
  });

  it('shows the comment on its way when it opens again', async () => {
    const { fail } = holdAnswer();
    const { write } = await render();
    await write();
    await type('Great dish');
    await press('Post');
    await press('Close');
    await write();
    expect(text()).toBe('Great dish');
    expect(button('Post')).toBeBusy();

    await fail();
    expect(screen.getByText(/your comment was not sent/)).toBeTruthy();
    expect(screen.queryByTestId('toast')).toBeNull();
    expect(button('Post')).toBeEnabled();
  });

  // The library then tells that it closes, and never that it stays open.
  describe('opened again while it closes', () => {
    async function sendCloseAndReopen() {
      const held = holdAnswer();
      const { ref, write } = await render();
      await write();
      await type('Great dish');
      await press('Post');
      const cross = button('Close');
      await act(async () => {
        fireEvent.press(cross);
        ref.current.write({ recipeId: 'r1' });
      });
      expect(button('Post')).toBeBusy();
      return held;
    }

    it('closes on a success', async () => {
      const { answer } = await sendCloseAndReopen();
      await answer(published('Great dish'));
      expect(field()).toBeNull();
    });

    it('gives the button back on a failure', async () => {
      const { fail } = await sendCloseAndReopen();
      await fail();
      expect(screen.getAllByText(/your comment was not sent/)).not.toHaveLength(0);
      expect(button('Post')).toBeEnabled();
    });
  });

  it.each([
    ['success', ({ answer }) => answer(published('Thanks')), false],
    ['failure', ({ fail }) => fail(), true],
  ])('leaves alone the answer being typed on a late %s', async (_name, settle, isSaid) => {
    const held = holdAnswer();
    const sheet = await render();
    await sheet.reply(theirs);
    await type('Thanks');
    await press('Post');
    await press('Close');
    await sheet.reply(reply);
    await type('How much?');

    await settle(held);
    expect(text()).toBe('How much?');
    expect(button('Post')).toBeEnabled();
    expect(screen.queryByText(/Your text is kept/)).toBeNull();
    expect(Boolean(screen.queryByTestId('toast'))).toBe(isSaid);
  });

  it('gives back a text left aside, each to its comment', async () => {
    const sheet = await render();
    await sheet.reply(theirs);
    await type('Thanks');
    await press('Close');
    await sheet.reply(reply);
    expect(text()).toBe('');
    await press('Close');
    await sheet.reply(theirs);
    expect(text()).toBe('Thanks');
  });

  it('forgets an edit left aside, unless it was refused', async () => {
    const { openMenu } = await render();
    const edit = () => openMenu().then(() => press('Edit'));
    await edit();
    await type('Less salt');
    await press('Close');
    await edit();
    expect(text()).toBe('Too salty');

    mockFetchError();
    await type('Less salt');
    await press('Save');
    await type('Much less salt');
    await press('Close');
    await edit();
    expect(text()).toBe('Much less salt');
  });

  it('invites a guest to sign up', async () => {
    const { write } = await render(makeLoggedOutUserState());
    await write();
    expect(await screen.findByText('Create an account to continue')).toBeTruthy();
    expect(field()).toBeNull();
  });

  describe('deletion', () => {
    // Opens the menu, asks to delete, and returns what the confirmation says.
    async function askToDelete({ openMenu }, replyCount) {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      await openMenu(replyCount);
      await press('Delete');
      const [title, message, buttons] = alert.mock.lastCall;
      return { title, message, buttons, confirm: () => act(async () => buttons[1].onPress()) };
    }

    it.each([
      [0, 'This cannot be undone.'],
      [1, 'Its reply will be deleted too. This cannot be undone.'],
      [12, 'Its 12 replies will be deleted too. This cannot be undone.'],
    ])('asks first, and counts what goes with it: %i', async (replyCount, warning) => {
      const asked = await askToDelete(await render(), replyCount);
      expect(asked.title).toBe('Delete this comment?');
      expect(asked.message).toBe(warning);
      expect(asked.buttons.map(({ text: label, style }) => [label, style])).toEqual([
        ['Cancel', 'cancel'],
        ['Delete', 'destructive'],
      ]);
      expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it.each([
      ['it is deleted', [{ result: true, commentId: 'c2' }]],
      ['it was deleted already', gone],
    ])('takes the thread off the screen when %s', async (_name, response) => {
      mockFetchJson(...response);
      const sheet = await render();
      const { confirm } = await askToDelete(sheet);
      await confirm();
      expect(lastCall()).toEqual(['DELETE', '/comments/delete/c2', undefined]);
      expect(sheet.messages()).toEqual(['Tasty']);
      expect(screen.queryByTestId('toast')).toBeNull();
    });

    it.each([
      ['the network fails', () => mockFetchError(), /Network error/],
      [
        'the server refuses',
        () => mockFetchJson({ result: false, error: 'User unauthorized' }, { status: 403 }),
        /could not be deleted/,
      ],
    ])('keeps the thread when %s', async (_name, respond, reason) => {
      respond();
      const sheet = await render();
      const { confirm } = await askToDelete(sheet);
      await confirm();
      expect(screen.getByTestId('toast')).toHaveTextContent(reason);
      expect(sheet.messages()).toHaveLength(3);
    });
  });
});

describe('CommentSheet colours', () => {
  afterEach(() => AsyncStorage.clear());

  it.each(THEME_KEYS)('can be read and seen in the %s theme', async (themeKey) => {
    await AsyncStorage.setItem('userTheme', themeKey);
    const { write } = await renderSheet(CommentSheet);
    await write();
    const { input, palette } = THEMES[themeKey];
    const sheet = palette.surfaceCard;
    const styleOf = (node) => StyleSheet.flatten(node.props.style);
    await waitFor(() => expect(styleOf(field()).backgroundColor).toBe(input.bg));
    // Without a background of its own, its content lets a tap beside a button
    // through to the backdrop on Android, and the sheet closes.
    expect(styleOf(screen.getByTestId('comment-sheet')).backgroundColor).toBe(sheet);

    const { placeholderTextColor } = field().props;
    expect(contrastRatio(placeholderTextColor, input.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(styleOf(field()).color, input.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(styleOf(screen.getByText('0 / 500')).color, sheet)).toBeGreaterThanOrEqual(
      4.5,
    );

    await fireEvent(field(), 'focus');
    const { borderColor } = styleOf(field());
    expect(borderColor).toBe(input.borderColorFocus);
    expect(contrastRatio(borderColor, input.bg)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(borderColor, sheet)).toBeGreaterThanOrEqual(3);

    // Its main button, once there is something to send.
    await type('Great dish');
    const { backgroundColor } = styleOf(button('Post'));
    expect(contrastRatio(backgroundColor, sheet)).toBeGreaterThanOrEqual(3);
    expect(
      contrastRatio(styleOf(screen.getByText('Post')).color, backgroundColor),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
