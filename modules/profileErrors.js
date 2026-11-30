// Refusals of PUT /users/profile, by the API's English `error`
// (cookez-backend docs/api-contracts.md), mapped to their i18n keys. The app
// never shows the raw `error`: any refusal missing here gets saveFailed.
export const PROFILE_ERROR_KEYS = {
  'Email is not valid': 'profileErrors.emailInvalid',
  'Email already exists': 'profileErrors.emailTaken',
  'Age out of range': 'profileErrors.ageOutOfRange',
  'Invalid location': 'profileErrors.locationInvalid',
  'Invalid allergy list': 'profileErrors.allergyListInvalid',
  // 401 of requireAuth: a sign-in on another device replaced the token.
  'Invalid token': 'profileErrors.sessionExpired',
  Unauthorized: 'profileErrors.sessionExpired',
  // The account was deleted after requireAuth: a retry can never succeed.
  'User not found': 'profileErrors.sessionExpired',
};

const SAVE_FAILED = 'profileErrors.saveFailed';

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
export function profileErrorKey(error, overrides) {
  return lookup(overrides ?? {}, error) || lookup(PROFILE_ERROR_KEYS, error) || SAVE_FAILED;
}
