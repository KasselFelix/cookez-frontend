// The threads shown under a recipe, worked out from the flat list the store
// keeps: replies sit among the comments and name their thread by `parent`.
import { linesToShow, threadsOf } from '../../modules/commentThreads';

const day = (n) => `2026-12-${String(n).padStart(2, '0')}T10:00:00.000Z`;
const comment = (_id, overrides = {}) => ({
  _id,
  parent: null,
  date: day(1),
  upCount: 0,
  downCount: 0,
  ...overrides,
});
const reply = (_id, parent, overrides) => comment(_id, { parent, ...overrides });

const order = ({ threads }) => threads.map((thread) => thread.comment._id);
const repliesOf = ({ threads }, id) =>
  threads.find((thread) => thread.comment._id === id).replies.map((r) => r._id);
// The list as the slice rewrites it: the touched comment is a new object, the
// others are the same ones.
const withVotes = (list, id, votes) =>
  list.map((item) => (item._id === id ? { ...item, ...votes } : item));
// The list as the server sends it again: new objects only.
const reloaded = (list) => JSON.parse(JSON.stringify(list));

describe('threadsOf', () => {
  it('groups the replies under their comment, from the oldest to the latest', () => {
    const result = threadsOf([
      reply('r3', 'a', { date: day(9) }),
      comment('a'),
      reply('r1', 'a', { date: day(2) }),
      comment('b'),
      reply('r2', 'a', { date: day(5) }),
    ]);
    expect(repliesOf(result, 'a')).toEqual(['r1', 'r2', 'r3']);
    expect(repliesOf(result, 'b')).toEqual([]);
    expect(result.count).toBe(5);
  });

  it('leaves out a reply whose comment is gone, in the count too', () => {
    const result = threadsOf([comment('a'), reply('lost', 'deleted'), reply('r1', 'a')]);
    expect(order(result)).toEqual(['a']);
    expect(repliesOf(result, 'a')).toEqual(['r1']);
    expect(result.count).toBe(2);
  });

  it('takes every comment as a main one from a server without replies', () => {
    const { parent, ...old } = comment('a');
    const result = threadsOf([old, { ...old, _id: 'b' }]);
    expect(order(result).sort()).toEqual(['a', 'b']);
    expect(result.count).toBe(2);
  });

  it.each([
    ['no list', undefined],
    ['ids that are not loaded yet', ['a', 'b']],
  ])('shows nothing for %s', (_label, list) => {
    expect(threadsOf(list)).toMatchObject({ threads: [], count: 0 });
  });

  it('sorts by score, then from the latest to the oldest', () => {
    const result = threadsOf([
      comment('disliked', { downCount: 3, date: day(20) }),
      comment('older', { upCount: 1, date: day(2) }),
      comment('best', { upCount: 5, downCount: 1, date: day(1) }),
      comment('newer', { upCount: 2, downCount: 1, date: day(8) }),
    ]);
    expect(order(result)).toEqual(['best', 'newer', 'older', 'disliked']);
  });

  it('reads the score of the old shape, from the voter lists', () => {
    const result = threadsOf([
      { _id: 'a', date: day(5), up: [], down: [] },
      { _id: 'b', date: day(1), up: ['u1'], down: [] },
    ]);
    expect(order(result)).toEqual(['b', 'a']);
  });
});

describe('threadsOf, after a change of the list shown', () => {
  const list = [
    comment('a', { upCount: 3 }),
    comment('b', { upCount: 2 }),
    reply('b1', 'b'),
    comment('c', { upCount: 1 }),
  ];
  const shown = threadsOf(list);

  it('gives back the same threads for the same list', () => {
    expect(threadsOf(list, shown)).toBe(shown);
  });

  it('moves no line on a vote, even with several votes in a row', () => {
    const first = withVotes(list, 'c', { upCount: 9 });
    const afterFirst = threadsOf(first, shown);
    expect(order(afterFirst)).toEqual(['a', 'b', 'c']);
    expect(afterFirst.threads[2].comment.upCount).toBe(9);

    const second = withVotes(first, 'a', { upCount: 0, downCount: 4 });
    expect(order(threadsOf(second, afterFirst))).toEqual(['a', 'b', 'c']);
  });

  it('puts a comment just published first, the latest above the others', () => {
    const mine = [...list, comment('mine', { date: day(20) })];
    const afterFirst = threadsOf(mine, shown);
    expect(order(afterFirst)).toEqual(['mine', 'a', 'b', 'c']);

    const again = [...mine, comment('again', { date: day(21) })];
    expect(order(threadsOf(again, afterFirst))).toEqual(['again', 'mine', 'a', 'b', 'c']);
  });

  it('moves no line when a reply is published or a comment deleted', () => {
    const voted = withVotes(list, 'c', { upCount: 9 });
    const replied = [...voted, reply('c1', 'c', { date: day(20) })];
    const afterReply = threadsOf(replied, shown);
    expect(order(afterReply)).toEqual(['a', 'b', 'c']);
    expect(repliesOf(afterReply, 'c')).toEqual(['c1']);

    const deleted = replied.filter((item) => item._id !== 'a');
    expect(order(threadsOf(deleted, afterReply))).toEqual(['b', 'c']);
  });

  it('sorts again when the list is loaded again', () => {
    const published = [...withVotes(list, 'c', { upCount: 9 }), comment('mine', { date: day(20) })];
    const before = threadsOf(published, shown);
    expect(order(before)).toEqual(['mine', 'a', 'b', 'c']);

    expect(order(threadsOf(reloaded(published), before))).toEqual(['c', 'a', 'b', 'mine']);
  });
});

describe('linesToShow', () => {
  const list = Array.from({ length: 15 }, (_, i) => comment(`c${i + 1}`, { upCount: 50 - i }));
  const replies = Array.from({ length: 13 }, (_, i) =>
    reply(`r${i + 1}`, 'c7', { date: day(i + 2) }),
  );
  const { threads } = threadsOf([...list, ...replies]);

  it.each([
    ['c1', { threads: 3, threadId: 'c1', replies: 0 }],
    ['c3', { threads: 3, threadId: 'c3', replies: 0 }],
    ['c4', { threads: 13, threadId: 'c4', replies: 0 }],
    ['c13', { threads: 13, threadId: 'c13', replies: 0 }],
    ['c14', { threads: 23, threadId: 'c14', replies: 0 }],
    ['r1', { threads: 13, threadId: 'c7', replies: 10 }],
    ['r10', { threads: 13, threadId: 'c7', replies: 10 }],
    ['r13', { threads: 13, threadId: 'c7', replies: 20 }],
  ])('counts what to unfold down to %s', (id, expected) => {
    expect(linesToShow(threads, id)).toEqual(expected);
  });

  it('answers null for a comment that is not there', () => {
    expect(linesToShow(threads, 'deleted')).toBeNull();
    expect(linesToShow([], 'c1')).toBeNull();
  });
});
