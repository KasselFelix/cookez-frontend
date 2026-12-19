import { tagChips, tagsByUse } from '../../modules/tagVocabulary';

// A tag chosen on a public profile vanished when the next page of recipes
// pushed it out of the 6 most used: the grid went back to unfiltered, with
// no chip left to tap (code review, 2026-12-19).
describe('tagChips', () => {
  const page1 = [{ tags: ['rare'] }, ...['a', 'b', 'c', 'd', 'e', 'f'].map((t) => ({ tags: [t] }))];
  const page2 = ['a', 'b', 'c', 'd', 'e', 'f'].map((t) => ({ tags: [t] }));

  it('keeps the chosen tag and its chip when a new page pushes it out of the most used', () => {
    const before = tagChips(page1, 'rare');
    expect(before.selected).toBe('rare');

    const after = tagChips([...page1, ...page2], 'rare');
    expect(after.selected).toBe('rare');
    expect(after.tags).toContain('rare');
    expect(after.tags).toHaveLength(7);
  });

  it('stops filtering when no loaded recipe carries the tag', () => {
    expect(tagChips(page2, 'rare')).toEqual({
      tags: ['a', 'b', 'c', 'd', 'e', 'f'],
      selected: null,
    });
  });

  it('adds nothing when no tag is chosen', () => {
    expect(tagChips(page1, null).tags).toHaveLength(6);
    expect(tagChips(page1, null).selected).toBeNull();
  });
});

describe('tagsByUse', () => {
  it('lists the tags of the recipes, the most used first, ties in name order', () => {
    const recipes = [
      { tags: ['vegan', 'dessert'] },
      { tags: ['dessert', 'dessert'] },
      { tags: ['quick'] },
      { tags: [] },
      {},
      null,
    ];
    expect(tagsByUse(recipes)).toEqual(['dessert', 'quick', 'vegan']);
  });

  it('keeps the most used tags up to the limit', () => {
    const recipes = [{ tags: ['a', 'b', 'c'] }, { tags: ['c'] }];
    expect(tagsByUse(recipes, 2)).toEqual(['c', 'a']);
  });

  it('is empty when no recipe has a tag', () => {
    expect(tagsByUse([{ tags: [] }, { title: 'x' }])).toEqual([]);
    expect(tagsByUse(undefined)).toEqual([]);
  });
});
