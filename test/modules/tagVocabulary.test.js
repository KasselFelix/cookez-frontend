import { tagsByUse } from '../../modules/tagVocabulary';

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
