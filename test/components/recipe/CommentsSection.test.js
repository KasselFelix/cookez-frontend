// The comments under a recipe: three threads at first, their replies folded,
// then ten more of either at each request. A vote moves no line.
import path from 'node:path';
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import CommentsSection from '../../../components/recipe/CommentsSection';
import useCommentThreads from '../../../hooks/useCommentThreads';
import { requireCompiled } from '../../helpers/reactCompiler';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const day = (n) => `2026-11-${String(n).padStart(2, '0')}T10:00:00.000Z`;
const comment = (_id, overrides = {}) => ({
  _id,
  username: 'chef',
  avatar: null,
  message: `message ${_id}`,
  date: day(1),
  parent: null,
  replyTo: null,
  upCount: 0,
  downCount: 0,
  ...overrides,
});
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i + 1));
const me = { username: 'alex', image: 'avatar_F2', token: 't' };

async function renderSection(comments, props = {}) {
  const actions = {
    onPromptCompose: jest.fn(),
    onOpenProfile: jest.fn(),
    onVote: jest.fn(),
    onRetry: jest.fn(),
  };
  const ui = (list, extra = {}) => (
    <CommentsSection comments={list} user={me} {...actions} {...props} {...extra} />
  );
  const { rerender } = await renderWithProviders(ui(comments), {
    withNavigation: false,
    preloadedState: { locale: { value: { lang: 'en' } } },
  });
  return { ...actions, update: (list, extra) => rerender(ui(list, extra)) };
}
// The messages on screen, from top to bottom.
const messages = () => screen.queryAllByText(/^message /).map((node) => node.children.join(''));
const press = (name) => fireEvent.press(screen.getByRole('button', { name }));

describe('CommentsSection', () => {
  it('shows the three best comments, then ten more at each request', async () => {
    await renderSection(many(15, (n) => comment(`c${n}`, { upCount: 50 - n })));
    expect(messages()).toEqual(['message c1', 'message c2', 'message c3']);

    await press('View more comments');
    expect(messages()).toHaveLength(13);
    await press('View more comments');
    expect(messages()).toHaveLength(15);
    expect(screen.queryByRole('button', { name: 'View more comments' })).toBeNull();
  });

  it('folds the replies, shows them ten by ten, and folds them again', async () => {
    await renderSection([
      comment('main'),
      ...many(12, (n) => comment(`r${n}`, { parent: 'main', date: day(n + 1) })),
    ]);
    expect(messages()).toEqual(['message main']);

    await press('View 12 replies');
    expect(messages()).toEqual(['message main', ...many(10, (n) => `message r${n}`)]);
    await press('View 2 more replies');
    expect(messages()).toHaveLength(13);
    expect(screen.queryByRole('button', { name: /more/ })).toBeNull();

    await press('Hide the replies');
    expect(messages()).toEqual(['message main']);
  });

  it('writes a single reply in the singular', async () => {
    await renderSection([comment('main'), comment('r1', { parent: 'main' })]);
    await press('View the reply');
    expect(messages()).toEqual(['message main', 'message r1']);
    expect(screen.getByRole('button', { name: 'Hide the reply' })).toBeTruthy();
  });

  it('unfolds one thread without the others', async () => {
    await renderSection([
      comment('a', { upCount: 2 }),
      comment('a1', { parent: 'a' }),
      comment('b', { upCount: 1 }),
      ...many(2, (n) => comment(`b${n}`, { parent: 'b' })),
    ]);
    await press('View 2 replies');
    expect(messages()).toEqual(['message a', 'message b', 'message b1', 'message b2']);
  });

  it('counts the replies, but not one whose comment is gone', async () => {
    await renderSection([
      comment('main'),
      comment('r1', { parent: 'main' }),
      comment('lost', { parent: 'deleted' }),
    ]);
    expect(screen.getByRole('header', { name: 'Comments (2)' })).toBeTruthy();
  });

  it('opens the profile and votes through what the screen gives it', async () => {
    const list = [comment('main'), comment('r1', { parent: 'main', username: 'marie' })];
    const { onOpenProfile, onVote } = await renderSection(list);
    await press('View the reply');
    await press("marie's profile");
    expect(onOpenProfile).toHaveBeenCalledWith('marie');

    await fireEvent.press(screen.getAllByRole('button', { name: 'Like, 0' })[1]);
    expect(onVote).toHaveBeenCalledWith(list[1], 'up');
  });
});

describe('CommentsSection, when the list changes', () => {
  const list = [comment('a', { upCount: 2 }), comment('b', { upCount: 1 }), comment('c')];

  it('leaves each line in place after a vote', async () => {
    const { update } = await renderSection(list);
    await update([list[0], list[1], { ...list[2], upCount: 9 }]);
    expect(messages()).toEqual(['message a', 'message b', 'message c']);
    expect(screen.getByRole('button', { name: 'Like, 9' })).toBeTruthy();
  });

  it('puts the comment just published first', async () => {
    const { update } = await renderSection(list);
    await update([...list, comment('mine')]);
    expect(messages()).toEqual(['message mine', 'message a', 'message b']);
  });

  it('keeps a thread open while its comments change', async () => {
    const thread = [comment('a'), comment('r1', { parent: 'a' })];
    const { update } = await renderSection(thread);
    await press('View the reply');
    await update([thread[0], { ...thread[1], upCount: 1 }]);
    expect(messages()).toEqual(['message a', 'message r1']);
  });
});

describe('CommentsSection, a line between two comments', () => {
  // What the zone shows from top to bottom, lines included.
  const LINE = '---';
  const outline = () => {
    const seen = [];
    const visit = (node) => {
      if (typeof node === 'string') return;
      const id = node.props?.testID;
      if (id === 'comment-separator') seen.push(LINE);
      else if (id?.startsWith('comment-') && node.props.style) seen.push(id);
      node.children?.forEach(visit);
    };
    visit(screen.getByTestId('comments-section'));
    return seen.filter((id) => id === LINE || /^comment-[mr]\d+$/.test(id));
  };
  const list = [
    comment('m1', { upCount: 3 }),
    comment('r1', { parent: 'm1', date: day(1) }),
    comment('r2', { parent: 'm1', date: day(2) }),
    comment('m2', { upCount: 2 }),
    comment('m3', { upCount: 1 }),
  ];

  it('stands after a comment and its replies, not after each reply', async () => {
    await renderSection(list);
    expect(outline()).toEqual(['comment-m1', LINE, 'comment-m2', LINE, 'comment-m3']);
    await press('View 2 replies');
    expect(outline()).toEqual([
      'comment-m1',
      'comment-r1',
      'comment-r2',
      LINE,
      'comment-m2',
      LINE,
      'comment-m3',
    ]);
  });

  it('goes from one edge of the zone to the other', async () => {
    await renderSection(list);
    const zone = StyleSheet.flatten(screen.getByTestId('comments-section').props.style);
    const [line] = screen.getAllByTestId('comment-separator');
    expect(zone.paddingHorizontal).toBeGreaterThan(0);
    expect(StyleSheet.flatten(line.props.style).marginHorizontal).toBe(-zone.paddingHorizontal);
  });

  it('ends the list only when something follows it', async () => {
    const { update } = await renderSection([...list, comment('m4')]);
    expect(outline().at(-1)).toBe(LINE);
    await press('View more comments');
    expect(outline().at(-1)).toBe('comment-m4');

    // One just published, above the message that says the others are missing.
    await update([comment('m5'), 'm1', 'm2']);
    expect(outline()).toEqual(['comment-m5', LINE]);
    await update(['m1', 'm2']);
    expect(outline()).toEqual([]);
  });
});

describe('CommentsSection, a comment to show', () => {
  const list = [
    ...many(5, (n) => comment(`c${n}`, { upCount: 10 - n })),
    ...many(12, (n) => comment(`r${n}`, { parent: 'c5', date: day(n + 1) })),
  ];

  it('unfolds down to it once it is there, and lets it be folded again', async () => {
    const { update } = await renderSection(list.slice(0, -1), { revealId: 'r12' });
    expect(messages()).toHaveLength(3);

    await update(list, { revealId: 'r12' });
    expect(messages().slice(3, 5)).toEqual(['message c4', 'message c5']);
    expect(messages().slice(5)).toEqual(many(12, (n) => `message r${n}`));

    await press('Hide the replies');
    expect(messages()).toHaveLength(5);
    await update([...list], { revealId: 'r12' });
    expect(messages()).toHaveLength(5);
  });

  it.each([
    ['a comment', 'c5'],
    ['a reply', 'r12'],
  ])('gives the line of %s, once', async (_label, revealId) => {
    const onReveal = jest.fn();
    const { update } = await renderSection(list, { revealId, onReveal });
    expect(onReveal).toHaveBeenCalledTimes(1);
    expect(onReveal.mock.calls[0][0].props.testID).toBe(`comment-${revealId}`);

    const another = jest.fn();
    await update(list, { revealId, onReveal: another });
    expect(another).not.toHaveBeenCalled();
  });

  it('gives the line of a comment already there', async () => {
    const onReveal = jest.fn();
    const { update } = await renderSection(list, { onReveal });
    expect(onReveal).not.toHaveBeenCalled();
    await update(list, { revealId: 'c1', onReveal });
    expect(onReveal.mock.calls[0][0].props.testID).toBe('comment-c1');
  });

  it('folds nothing of what is open', async () => {
    const { update } = await renderSection(list);
    await press('View more comments');
    await press('View 12 replies');
    await press('View 2 more replies');
    const open = messages();
    await update(list, { revealId: 'c1' });
    expect(messages()).toEqual(open);
  });
});

it('says how many replies would go with a comment of mine', async () => {
  const onOpenMenu = jest.fn();
  const mine = comment('main', { username: 'alex' });
  const answer = comment('r1', { username: 'alex', parent: 'main' });
  await renderSection([mine, answer, comment('r2', { parent: 'main', date: day(3) })], {
    onOpenMenu,
  });
  await press('View 2 replies');
  for (const menu of screen.getAllByRole('button', { name: 'Options for your comment' })) {
    await fireEvent.press(menu);
  }
  expect(onOpenMenu.mock.calls).toEqual([
    [mine, 2],
    [answer, 0],
  ]);
});

describe('CommentsSection without comments', () => {
  it('offers to be the first, next to my photo', async () => {
    const { onPromptCompose } = await renderSection([]);
    expect(screen.getByRole('header', { name: 'Comments' })).toBeTruthy();
    await press('Be the first to comment');
    expect(onPromptCompose).toHaveBeenCalledTimes(1);
  });

  it('offers it to a guest too, who has no photo to show', async () => {
    await renderSection([], { user: { username: null, token: null } });
    expect(screen.getByRole('button', { name: 'Be the first to comment' })).toBeTruthy();
    expect(screen.queryByText('?', { includeHiddenElements: true })).toBeNull();
  });

  // Opened from a profile, a recipe holds the ids of its comments only, or
  // nothing: saying that nobody commented would be wrong.
  it.each([
    ['bare ids', ['c1', 'c2']],
    ['nothing', undefined],
  ])('waits for the recipe that holds %s, then offers to retry', async (_label, comments) => {
    const { update, onRetry } = await renderSection(comments, { isLoading: true });
    expect(screen.queryByText('Be the first to comment')).toBeNull();
    expect(screen.queryByText('Could not load the comments.')).toBeNull();

    await update(comments, { isLoading: false });
    expect(screen.getByText('Could not load the comments.')).toBeTruthy();
    await press('Retry');
    expect(onRetry).toHaveBeenCalledTimes(1);

    await update([comment('a')], { isLoading: false });
    expect(messages()).toEqual(['message a']);
    expect(screen.queryByText('Could not load the comments.')).toBeNull();
  });

  it('shows the comment just published among others that could not be loaded', async () => {
    await renderSection(['c1', 'c2', comment('mine')]);
    expect(messages()).toEqual(['message mine']);
    expect(screen.getByText('Could not load the comments.')).toBeTruthy();
    // How many there are is not known.
    expect(screen.getByRole('header', { name: 'Comments' })).toBeTruthy();
  });
});

it('gives the buttons of the threads 48 in height', async () => {
  const minHeight = (name) =>
    StyleSheet.flatten(screen.getByRole('button', { name }).props.style).minHeight;
  const { update } = await renderSection([
    ...many(4, (n) => comment(`c${n}`)),
    comment('r1', { parent: 'c1' }),
    comment('r2', { parent: 'c1' }),
  ]);
  expect(minHeight('View 2 replies')).toBe(48);
  expect(minHeight('View more comments')).toBe(48);

  await update(['c1']);
  expect(minHeight('Retry')).toBe(48);
});

// Metro compiles the hook with the React Compiler, Jest does not.
describe.each([
  ['as written', () => useCommentThreads],
  [
    'compiled',
    () => requireCompiled(path.resolve(__dirname, '../../../hooks/useCommentThreads.js')).default,
  ],
])('useCommentThreads, %s', (_label, load) => {
  it('follows the list and what was unfolded', async () => {
    const useThreads = load();
    let view;
    function Probe({ comments, revealId }) {
      view = useThreads(comments, revealId);
      return <Text>probe</Text>;
    }
    const shown = () => view.threads.map((thread) => thread.comment._id);
    const list = many(5, (n) => comment(`c${n}`, { upCount: 10 - n }));
    const { rerender } = await renderWithProviders(<Probe comments={list} />, {
      withNavigation: false,
    });
    expect(shown()).toEqual(['c1', 'c2', 'c3']);

    await rerender(<Probe comments={[list[0], { ...list[1], upCount: 99 }, ...list.slice(2)]} />);
    expect(shown()).toEqual(['c1', 'c2', 'c3']);

    await act(() => view.showMore());
    expect(shown()).toHaveLength(5);
    expect(view.hasMore).toBe(false);

    await act(() => view.showReplies('c1'));
    await act(() => view.showReplies('c1'));
    expect(view.repliesShown).toEqual({ c1: 20 });
    await act(() => view.hideReplies('c1'));
    expect(view.repliesShown).toEqual({ c1: 0 });

    const mine = comment('r1', { parent: 'c4' });
    await rerender(<Probe comments={list} revealId="r1" />);
    expect(view.repliesShown).toEqual({ c1: 0 });
    await rerender(<Probe comments={[...list, mine]} revealId="r1" />);
    expect(view.repliesShown).toEqual({ c1: 0, c4: 10 });
    await act(() => view.hideReplies('c4'));
    expect(view.repliesShown).toEqual({ c1: 0, c4: 0 });
  });
});
