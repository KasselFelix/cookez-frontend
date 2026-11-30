import { PROFILE_ERROR_KEYS, profileErrorKey } from '../../modules/profileErrors';
import en from '../../i18n/translations/en.json';
import fr from '../../i18n/translations/fr.json';

const resolve = (dict, key) => key.split('.').reduce((node, part) => node?.[part], dict);

describe('profileErrorKey', () => {
  it('maps each known refusal to its key', () => {
    expect(profileErrorKey('Email already exists')).toBe('profileErrors.emailTaken');
    expect(profileErrorKey('Invalid token')).toBe('profileErrors.sessionExpired');
    // Account deleted after requireAuth: no retry can succeed.
    expect(profileErrorKey('User not found')).toBe('profileErrors.sessionExpired');
  });

  it('accepts null overrides', () => {
    expect(profileErrorKey('Invalid token', null)).toBe('profileErrors.sessionExpired');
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
    expect(profileErrorKey('Unauthorized', overrides)).toBe('profileErrors.sessionExpired');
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
