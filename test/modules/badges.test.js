import { KNOWN_BADGE_KEYS, knownBadges } from '../../modules/badges';
import fr from '../../i18n/translations/fr.json';
import en from '../../i18n/translations/en.json';

describe('knownBadges', () => {
  it('keeps the badges the app knows, in the server order', () => {
    const badges = [
      { key: 'pastry_expert', unlocked: false },
      { key: 'first_recipe', unlocked: true },
      null,
    ];
    expect(knownBadges(badges)).toEqual([{ key: 'first_recipe', unlocked: true }]);
  });

  it('is empty without a list', () => {
    expect(knownBadges(undefined)).toEqual([]);
    expect(knownBadges({})).toEqual([]);
  });

  it('has a title for each known badge in both languages', () => {
    for (const key of KNOWN_BADGE_KEYS) {
      expect(typeof fr.profile.badges[key]).toBe('string');
      expect(typeof en.profile.badges[key]).toBe('string');
    }
  });
});
