import { PROFILE_ERROR_KEYS, profileErrorKey } from '../../modules/profileErrors';
import en from '../../i18n/translations/en.json';
import fr from '../../i18n/translations/fr.json';

const resolve = (dict, key) => key.split('.').reduce((node, part) => node?.[part], dict);

describe('profileErrorKey', () => {
  it('maps each known refusal to its key', () => {
    expect(profileErrorKey('Email already exists')).toBe('profileErrors.emailTaken');
    expect(profileErrorKey('Age out of range')).toBe('profileErrors.ageOutOfRange');
  });

  // A refused session signs out before any caller reads its 401; an account
  // deleted during the request (200 \User not found\) is a failed save.
  it.each(['Invalid token', 'Unauthorized', 'User not found'])(
    'gives saveFailed for %p',
    (error) => {
      expect(profileErrorKey(error)).toBe('profileErrors.saveFailed');
    },
  );

  it('accepts null overrides', () => {
    expect(profileErrorKey('Email already exists', null)).toBe('profileErrors.emailTaken');
  });

  it.each([undefined, null, '', 'Internal server error', 'constructor', '__proto__', 42])(
    'falls back to saveFailed for %p',
    (error) => {
      expect(profileErrorKey(error)).toBe('profileErrors.saveFailed');
    },
  );

  it('lets a caller override one refusal and keeps the shared ones', () => {
    const overrides = { 'Invalid location': 'settings.location.errorMessage' };
    expect(profileErrorKey('Invalid location', overrides)).toBe('settings.location.errorMessage');
    expect(profileErrorKey('Email already exists', overrides)).toBe('profileErrors.emailTaken');
    expect(profileErrorKey('toString', overrides)).toBe('profileErrors.saveFailed');
  });

  it('points only to keys translated in both languages', () => {
    const keys = [...Object.values(PROFILE_ERROR_KEYS), 'profileErrors.saveFailed'];
    for (const key of keys) {
      expect(typeof resolve(fr, key)).toBe('string');
      expect(typeof resolve(en, key)).toBe('string');
    }
  });
});
