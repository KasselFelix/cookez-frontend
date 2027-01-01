import { DIET_OPTIONS, dietsKey, readDietRestrictions, userDiets } from '../../modules/diets';

describe('diets', () => {
  it('lists the six diets the server knows', () => {
    expect(DIET_OPTIONS).toEqual([
      'gluten_free',
      'dairy_free',
      'no_pork',
      'no_meat',
      'no_nuts',
      'no_red_fruits',
    ]);
  });

  it('reads dietRestrictions, then the legacy settings.diet', () => {
    expect(readDietRestrictions({ dietRestrictions: ['no_meat'] })).toEqual(['no_meat']);
    expect(readDietRestrictions({ dietRestrictions: [], settings: { diet: ' no_pork ' } })).toEqual(
      ['no_pork'],
    );
    expect(readDietRestrictions(null)).toEqual([]);
  });

  it('keeps the known diets, once each and sorted', () => {
    const user = { dietRestrictions: ['no_pork', 'vegan', 'gluten_free', 'no_pork'] };
    expect(userDiets(user)).toEqual(['gluten_free', 'no_pork']);
    expect(dietsKey(user)).toBe('gluten_free,no_pork');
    expect(dietsKey(null)).toBe('');
    // As the server does: an unknown restriction does not hide the legacy diet.
    expect(
      userDiets({ dietRestrictions: ['vegetarian'], settings: { diet: 'gluten_free' } }),
    ).toEqual(['gluten_free']);
  });
});
