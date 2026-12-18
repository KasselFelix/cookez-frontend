// Pantry inventory helpers for the Profile inventory tab: the filter on name
// and storage, and the counts of the summary cards.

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
 * Low stock: the remaining quantity is at or below 20% of the ingredient's
 * reference quantity, which lives on the Ingredient document, not on the
 * pantry item. Expiring soon: within two days; expired: before today.
 * @param {object[]} items - pantry items, `daysUntilExpiry` computed by the back
 * @returns {{ total: number, expiringSoon: number, expired: number, lowStock: number }}
 */
export function summarizePantry(items) {
  let expiringSoon = 0;
  let expired = 0;
  let lowStock = 0;
  for (const it of items) {
    const d = it.daysUntilExpiry;
    if (typeof d === 'number') {
      if (d < 0) expired += 1;
      else if (d <= 2) expiringSoon += 1;
    }
    const refQty = it.ingredient?.quantity;
    if (refQty && it.quantity > 0 && it.quantity <= refQty * 0.2) lowStock += 1;
  }
  return { total: items.length, expiringSoon, expired, lowStock };
}
