// Single source of truth for the diet/cuisine tag set offered by the
// filter UI and accepted by the backend's /recipes/result endpoint.
//
// Why centralize?
//   - The same vocabulary is referenced by the filter picker, the recap
//     screen badges, and (soon) the user-settings dietary preferences.
//     A single array prevents drift between those surfaces.
//   - i18n labels live next to the codes: keys follow
//     `recipe.tags.<code>` so missing translations fall back gracefully
//     to a humanised version of the slug.

export const TAG_VOCABULARY = [
  // Dietary
  'vegetarian',
  'vegan',
  'gluten_free',
  'dairy_free',
  'nut_free',
  // Nutrition
  'high_protein',
  'low_calorie',
  // Time-of-day / course
  'quick',
  'breakfast',
  'dessert',
  'appetizer',
  'main_course',
  'savory',
];

// Translate a tag code to its localized label. Always returns a string;
// missing translations fall back to a Title-Cased version of the slug
// (e.g. `gluten_free` → `gluten free`) so the UI never shows a raw key.
export function getTagLabel(t, tag) {
  return t(`recipe.tags.${tag}`, { defaultValue: tag.replace(/_/g, ' ') });
}

/**
 * The tags of a list of recipes, the most used first (ties in name order),
 * for chips that filter that list: a tag no recipe carries never shows.
 * @param {{ tags?: string[] }[]} recipes
 * @param {number} [max=6] - the most chips a row shows
 * @returns {string[]} tag codes
 */
export function tagsByUse(recipes, max = 6) {
  const counts = new Map();
  for (const recipe of recipes || []) {
    // A tag listed twice on one recipe counts once.
    for (const tag of new Set(Array.isArray(recipe?.tags) ? recipe.tags : [])) {
      if (typeof tag === 'string' && tag) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort(([a, na], [b, nb]) => nb - na || a.localeCompare(b))
    .slice(0, max)
    .map(([tag]) => tag);
}

/**
 * The chips of a recipe list and the tag that filters it. The active tag
 * keeps its chip even when it falls out of the most used (a new page of
 * recipes can push it out): the filter never turns itself off with no chip
 * left to tap. It stops filtering only when no loaded recipe carries it.
 * @param {{ tags?: string[] }[]} recipes
 * @param {string|null} activeTag - the tag the user chose
 * @param {number} [max=6]
 * @returns {{ tags: string[], selected: string|null }}
 */
export function tagChips(recipes, activeTag, max = 6) {
  const top = tagsByUse(recipes, max);
  const carried =
    !!activeTag &&
    (recipes || []).some((r) => Array.isArray(r?.tags) && r.tags.includes(activeTag));
  const selected = carried ? activeTag : null;
  const tags = selected && !top.includes(selected) ? [...top, selected] : top;
  return { tags, selected };
}
