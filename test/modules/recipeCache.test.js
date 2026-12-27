import { makeCacheKey } from '../../modules/recipeCache';

const input = { userId: 'u1', ingredientIds: ['b', 'a'], origins: [], tags: [], servings: 2 };

describe('recipeCache.makeCacheKey', () => {
  it('changes with the allergies: a cached result must not outlive a new allergy', () => {
    expect(makeCacheKey({ ...input, allergy: ['soy'] })).not.toBe(
      makeCacheKey({ ...input, allergy: [] }),
    );
  });

  it('ignores the order of the allergies', () => {
    expect(makeCacheKey({ ...input, allergy: ['soy', 'nuts'] })).toBe(
      makeCacheKey({ ...input, allergy: ['nuts', 'soy'] }),
    );
  });

  it('treats a missing list as an empty one', () => {
    expect(makeCacheKey(input)).toBe(makeCacheKey({ ...input, allergy: [] }));
  });
});

describe('recipeCache.makeCacheKey diets', () => {
  it('changes with the diets, in any order, a missing list being empty', () => {
    expect(makeCacheKey({ ...input, diets: ['no_pork'] })).not.toBe(makeCacheKey(input));
    expect(makeCacheKey({ ...input, diets: ['no_pork', 'no_meat'] })).toBe(
      makeCacheKey({ ...input, diets: ['no_meat', 'no_pork'] }),
    );
    expect(makeCacheKey(input)).toBe(makeCacheKey({ ...input, diets: [] }));
  });
});
