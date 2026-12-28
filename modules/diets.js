// diets — the diets a user can save (`dietRestrictions`), shared by the
// profile, the settings and the recipe searches that filter on them.
//
// The server knows the same six keys and ignores any other value.

export const DIET_OPTIONS = [
  'gluten_free',
  'dairy_free',
  'no_pork',
  'no_meat',
  'no_nuts',
  'no_red_fruits',
];

/**
 * Resolve the user's current restrictions array, supporting both
 * the new `dietRestrictions[]` array and the legacy single string.
 *
 * @param {object | null | undefined} user
 * @returns {string[]} as stored, unknown values included
 */
export function readDietRestrictions(user) {
  if (Array.isArray(user?.dietRestrictions) && user.dietRestrictions.length > 0) {
    return [...user.dietRestrictions];
  }
  const legacy = user?.settings?.diet;
  if (typeof legacy === 'string' && legacy.trim().length > 0) {
    return [legacy.trim()];
  }
  return [];
}

/**
 * The known diets of a user, once each and sorted: what the searches send and
 * compare. Like the server, the legacy `settings.diet` adds to
 * `dietRestrictions`, which may hold only values it ignores.
 *
 * @param {object | null | undefined} user
 * @returns {string[]}
 */
export function userDiets(user) {
  return [
    ...new Set(
      [...readDietRestrictions(user), user?.settings?.diet].filter((diet) =>
        DIET_OPTIONS.includes(diet),
      ),
    ),
  ].sort();
}

/**
 * The user's diets as one string: a dependency of an effect that must run
 * again when they change, never when a new array holds the same diets.
 *
 * @param {object | null | undefined} user
 * @returns {string}
 */
export function dietsKey(user) {
  return userDiets(user).join(',');
}
