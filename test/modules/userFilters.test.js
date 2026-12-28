import { filtersKey } from '../../modules/userFilters';

const user = (extra) => ({ token: 't', ...extra });

describe('filtersKey', () => {
  it('is empty for a guest and for a user who excludes nothing', () => {
    expect(filtersKey(null)).toBe('');
    expect(filtersKey({ token: null, settings: { allergy: ['dairy'] } })).toBe('');
    expect(filtersKey(user())).toBe('');
    expect(filtersKey(user({ settings: { allergy: [] }, dietRestrictions: [] }))).toBe('');
  });

  it('changes with the allergies and the diets, not with their order', () => {
    const key = filtersKey(user({ settings: { allergy: ['nuts', 'dairy', 'nuts'] } }));
    expect(key).toBe(filtersKey(user({ settings: { allergy: ['dairy', 'nuts'] } })));
    expect(key).not.toBe(filtersKey(user({ settings: { allergy: ['dairy'] } })));
    expect(filtersKey(user({ dietRestrictions: ['no_pork'] }))).not.toBe('');
  });
});
