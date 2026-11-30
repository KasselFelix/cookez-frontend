import { PROFILE_ERROR_KEYS, profileErrorKey } from '../../modules/profileErrors';
import en from '../../i18n/translations/en.json';
import fr from '../../i18n/translations/fr.json';

const resolve = (dict, key) => key.split('.').reduce((node, part) => node?.[part], dict);

describe('profileErrorKey', () => {
  it('maps each known refusal to its key', () => {
    expect(profileErrorKey('Email already exists')).toBe('settings.modals.errors.emailTaken');
    expect(profileErrorKey('Invalid token')).toBe('settings.modals.errors.sessionExpired');
  });

  it.each([undefined, null, '', 'Internal server error', 'constructor', '__proto__', 42])(
    'falls back to saveFailed for %p',
    (error) => {
      expect(profileErrorKey(error)).toBe('settings.modals.errors.saveFailed');
    },
  );

  it('lets a caller override one refusal and keeps the shared ones', () => {
    const overrides = { 'Invalid location': 'settings.location.errorMessage' };
    expect(profileErrorKey('Invalid location', overrides)).toBe('settings.location.errorMessage');
    expect(profileErrorKey('Unauthorized', overrides)).toBe(
      'settings.modals.errors.sessionExpired',
    );
    expect(profileErrorKey('toString', overrides)).toBe('settings.modals.errors.saveFailed');
  });

  it('points only to keys translated in both languages', () => {
    const keys = [...Object.values(PROFILE_ERROR_KEYS), 'settings.modals.errors.saveFailed'];
    for (const key of keys) {
      expect(typeof resolve(fr, key)).toBe('string');
      expect(typeof resolve(en, key)).toBe('string');
    }
  });
});
