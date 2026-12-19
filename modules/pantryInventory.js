// Pantry inventory helpers for the Profile inventory tab: the filter on name
// and storage, and the counts of the summary line.

/**
 * @param {object[]} items - pantry items, `ingredient.name` populated
 * @param {{ search: string, storage: string|null }} filters - `search` already
 *   trimmed and lower-cased; `storage` a storage location, or null for all
 * @returns {object[]} the items that match both filters
 */
export function filterPantryItems(items, { search, storage }) {
  return items.filter((it) => {
    if (storage && it.storageLocation !== storage) return false;
    if (search && !it.ingredient?.name?.toLowerCase().includes(search)) return false;
    return true;
  });
}

/**
 * Expiring soon: within two days; expired: before today. No low-stock count:
 * it compared the quantity with the ingredient's reference quantity, which
 * almost no ingredient has, so it stayed at 0.
 * @param {object[]} items - pantry items, `daysUntilExpiry` computed by the back
 * @returns {{ total: number, expiringSoon: number, expired: number }}
 */
export function summarizePantry(items) {
  let expiringSoon = 0;
  let expired = 0;
  for (const it of items) {
    const d = it.daysUntilExpiry;
    if (typeof d === 'number') {
      if (d < 0) expired += 1;
      else if (d <= 2) expiringSoon += 1;
    }
  }
  return { total: items.length, expiringSoon, expired };
}
