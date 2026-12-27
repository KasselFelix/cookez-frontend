// Refusals of PUT /users/profile, by the API's English `error`
// (cookez-backend docs/api-contracts.md), mapped to their i18n keys. The app
// never shows the raw `error`: any refusal missing here gets saveFailed.
export const PROFILE_ERROR_KEYS = {
  'Email is not valid': 'profileErrors.emailInvalid',
  'Email already exists': 'profileErrors.emailTaken',
  'Age out of range': 'profileErrors.ageOutOfRange',
  'Invalid location': 'profileErrors.locationInvalid',
  'Invalid allergy list': 'profileErrors.allergyListInvalid',
  // No entry for the 401 of requireAuth ("Invalid token", "Unauthorized"): a
  // refused session signs out before any caller reads it (guardSession).
  // "User not found" (the account deleted during the request, a 200) is not
  // a refused session: it gets saveFailed.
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
