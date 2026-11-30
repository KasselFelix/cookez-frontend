// Refusals of PUT /users/profile, by the API's English `error`
// (cookez-backend docs/api-contracts.md), mapped to their i18n keys. The app
// never shows the raw `error`: any refusal missing here gets saveFailed.
export const PROFILE_ERROR_KEYS = {
  'Email is not valid': 'settings.modals.errors.emailInvalid',
  'Email already exists': 'settings.modals.errors.emailTaken',
  'Age out of range': 'settings.modals.errors.ageOutOfRange',
  'Invalid location': 'settings.modals.errors.locationInvalid',
  'Invalid allergy list': 'settings.modals.errors.allergyListInvalid',
  // 401 of requireAuth: a sign-in on another device replaced the token.
  'Invalid token': 'settings.modals.errors.sessionExpired',
  Unauthorized: 'settings.modals.errors.sessionExpired',
};

const SAVE_FAILED = 'settings.modals.errors.saveFailed';

const lookup = (table, error) =>
  typeof error === 'string' && Object.prototype.hasOwnProperty.call(table, error)
    ? table[error]
    : undefined;

/**
 * i18n key of a PUT /users/profile refusal.
 * @param {unknown} error The response's `error`.
 * @param {Record<string, string>} [overrides] Keys that replace the shared ones
 *   for one caller, e.g. a refusal whose shared text names a field it never sends.
 * @returns {string}
 */
export function profileErrorKey(error, overrides = {}) {
  return lookup(overrides, error) || lookup(PROFILE_ERROR_KEYS, error) || SAVE_FAILED;
}
