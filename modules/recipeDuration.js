// recipeDuration — whether a recipe's preparation time can be shown.
//
// An imported recipe may have no time (null) or 0 when its source left the
// field at "0": neither is a real duration, so neither shows "0 min" nor
// passes for a quick recipe.

/**
 * @param {unknown} minutes - `recipe.preparationTime`
 * @returns {boolean} true for a positive number of minutes
 */
export function hasDuration(minutes) {
  const value = typeof minutes === 'string' && minutes.trim() !== '' ? Number(minutes) : minutes;
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}
