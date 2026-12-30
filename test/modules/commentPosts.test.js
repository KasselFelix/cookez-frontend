// The posts of the comments tab: one per recipe, my reviews under it.
import { likesOf, postsOf } from '../../modules/commentPosts';

const rice = { _id: 'rice', name: 'Rice bowl' };
const soup = { _id: 'soup', name: 'Soup' };
const day = (n) => `2026-12-${String(n).padStart(2, '0')}T10:00:00.000Z`;
const comment = (_id, on, date, ups = 0, overrides = {}) => ({
  _id,
  recipe: on,
  date: day(date),
  parent: null,
  upCount: ups,
  loadedUps: ups,
  ...overrides,
});
const shape = (posts) =>
  posts.map((post) => [post.recipe._id, ...post.threads.map(({ comment: { _id } }) => _id)]);

const list = [
  comment('rice-old', rice, 1, 9),
  comment('soup-mid', soup, 5, 2),
  comment('rice-new', rice, 9, 0),
];

describe('postsOf', () => {
  it('gives one post per recipe, the latest review first', () => {
    expect(shape(postsOf(list, 'recent'))).toEqual([
      ['rice', 'rice-new', 'rice-old'],
      ['soup', 'soup-mid'],
    ]);
  });

  it('gives the most liked first, the latest of two equals', () => {
    const more = [...list, comment('soup-new', soup, 8, 9)];
    expect(shape(postsOf(more, 'liked'))).toEqual([
      ['soup', 'soup-new', 'soup-mid'],
      ['rice', 'rice-old', 'rice-new'],
    ]);
  });

  it('moves nothing after a vote', () => {
    const voted = list.map((c) => (c._id === 'rice-new' ? { ...c, upCount: 50 } : c));
    expect(shape(postsOf(voted, 'liked'))).toEqual(shape(postsOf(list, 'liked')));
  });

  it('keeps my answers in my own threads there, and those elsewhere as reviews', () => {
    const mine = comment('mine', rice, 10, 0, { parent: 'rice-old' });
    const away = comment('away', rice, 3, 0, { parent: 'far', parentUsername: 'ben' });
    const main = { ...list[0], replies: [mine] };
    const posts = postsOf([main, mine, away], 'recent');
    expect(shape(posts)).toEqual([['rice', 'away', 'rice-old']]);
    expect(posts[0].threads.map(({ replies }) => replies)).toEqual([[], [mine]]);
  });

  it('leaves out what is left of a deleted recipe', () => {
    const orphans = [comment('gone', null, 2, 5), comment('older', undefined, 2, 5)];
    expect(postsOf(orphans, 'recent')).toEqual([]);
    expect(likesOf([...orphans, ...list])).toBe(11);
  });

  it('takes the comments of a server older than the replies', () => {
    const old = { _id: 'c1', recipe: rice, date: day(1), up: ['u1', 'u2'], down: [], loadedUps: 2 };
    expect(postsOf([old], 'liked')).toEqual([
      { recipe: rice, threads: [{ comment: old, replies: [] }] },
    ]);
    expect(likesOf([old])).toBe(2);
  });
});

it('counts the likes of my answers in my own threads too', () => {
  const mine = comment('mine', rice, 10, 3, { parent: 'rice-old' });
  expect(likesOf([...list, mine])).toBe(14);
});
