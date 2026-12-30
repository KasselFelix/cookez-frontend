// recipeDetail — makes RecipeScreen complete whatever screen opened it.
//
// /recipes/result ships recipes with populated ingredient rows, per-serving
// nutrition and populated comments. /recipes/all, /recipes/search, the
// profile tiles and CommentScreen do not: their ingredient rows hold bare
// ids, so the kcal pill, unit conversion and shopping list are missing, and
// a recipe absent from the Redux slice shows no comments. RecipeScreen then
// loads GET /recipes/detail/:id (fetchRecipeDetail, modules/recipesApi.js) and
// merges it into the slice.
//
// Both routes also mark the ingredients the user's allergies and diets exclude.
// The screen stores the key of those filters with the recipe (`_filtersKey`,
// modules/userFilters.js) and loads it again when they changed.

const isObject = (value) => typeof value === 'object' && value !== null;

/**
 * True when the recipe already carries what RecipeScreen reads: comments as
 * objects and every ingredient row with its populated canonical ingredient.
 *
 * @param {object} recipe
 * @returns {boolean}
 */
export function isRecipeComplete(recipe) {
  if (!recipe?._id) return false;
  if (!Array.isArray(recipe.comments) || !recipe.comments.every(isObject)) return false;
  if (!Array.isArray(recipe.ingredients)) return false;
  return recipe.ingredients.every((row) => isObject(row?.ingredient));
}

/**
 * True when the rows of the recipe are marked (`blockedByAllergy`) for these
 * allergies and diets. The marks are the server's: a recipe loaded as a guest,
 * or before the user changed their allergies, carries those of another key.
 * Without any filter there is nothing to mark.
 *
 * @param {object} recipe
 * @param {string} key - `filtersKey(user)`
 * @returns {boolean}
 */
export function isMarkedFor(recipe, key) {
  return (recipe?._filtersKey ?? '') === key;
}

/**
 * @param {object} recipe
 * @param {string} commentId
 * @returns {boolean} true when the recipe holds this comment, not only its id
 */
export function hasComment(recipe, commentId) {
  return Boolean(recipe?.comments?.some((c) => c?._id != null && String(c._id) === commentId));
}

const SOCIAL_KEYS = ['author', 'comments', 'votes'];

/**
 * What a complete recipe takes when it is loaded again: its creator and what
 * others wrote on it. Never its ingredients: those at hand carry the marks of
 * the user's allergies. A key that the server does not send (one older than
 * `author`) is left out, so that it erases nothing.
 *
 * @param {object} recipe - from GET /recipes/detail/:id
 * @returns {object} `_id` and the keys of SOCIAL_KEYS it has
 */
export function socialPart(recipe) {
  const sent = SOCIAL_KEYS.filter((key) => recipe[key] !== undefined);
  return { _id: recipe._id, ...Object.fromEntries(sent.map((key) => [key, recipe[key]])) };
}
