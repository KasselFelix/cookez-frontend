// userFilters — what the user saved that excludes ingredients: allergies and
// diets. The server applies them for a known session, so anything loaded with
// them (the catalog, the marks of a recipe) is only right while they stay the
// same.
import { userDiets } from './diets';

/**
 * The saved allergies, once each and sorted.
 *
 * @param {object | null | undefined} user - `state.user.value`
 * @returns {string[]}
 */
export function savedAllergies(user) {
  return Array.isArray(user?.settings?.allergy)
    ? [...new Set(user.settings.allergy.filter((term) => typeof term === 'string'))].sort()
    : [];
}

/**
 * The allergies and diets the server excludes ingredients for, as one string:
 * empty for a guest, and for a user who saved none.
 *
 * @param {object | null | undefined} user - `state.user.value`
 * @returns {string}
 */
export function filtersKey(user) {
  if (!user?.token) return '';
  const diets = userDiets(user);
  const allergies = savedAllergies(user);
  return diets.length || allergies.length ? JSON.stringify([diets, allergies]) : '';
}
