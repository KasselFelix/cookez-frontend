import { filterPantryItems, summarizePantry } from '../../modules/pantryInventory';

const item = (name, extra = {}) => ({
  _id: name,
  ingredient: { name, quantity: 100 },
  quantity: 50,
  storageLocation: 'fridge',
  ...extra,
});

describe('filterPantryItems', () => {
  const items = [item('Tomato'), item('Rice', { storageLocation: 'pantry' }), item('Brown rice')];

  it('keeps every item without a filter', () => {
    expect(filterPantryItems(items, { search: '', storage: null })).toHaveLength(3);
  });

  it('matches a lower-cased search anywhere in the name', () => {
    const names = filterPantryItems(items, { search: 'rice', storage: null }).map((i) => i._id);
    expect(names).toEqual(['Rice', 'Brown rice']);
  });

  it('combines the search with the storage', () => {
    const names = filterPantryItems(items, { search: 'rice', storage: 'fridge' }).map((i) => i._id);
    expect(names).toEqual(['Brown rice']);
  });

  it('drops an item without an ingredient name when searching', () => {
    const broken = { _id: 'x', ingredient: null, storageLocation: 'fridge' };
    expect(filterPantryItems([broken], { search: 'a', storage: null })).toEqual([]);
    expect(filterPantryItems([broken], { search: '', storage: null })).toEqual([broken]);
  });
});

describe('summarizePantry', () => {
  it('counts expired, expiring within two days and low stock items', () => {
    const summary = summarizePantry([
      item('a', { daysUntilExpiry: -1 }),
      item('b', { daysUntilExpiry: 0 }),
      item('c', { daysUntilExpiry: 2 }),
      item('d', { daysUntilExpiry: 3 }),
      item('e', { quantity: 20 }),
      item('f', { quantity: 21 }),
      item('g', { quantity: 0 }),
      item('h', { ingredient: { name: 'h' }, quantity: 1 }),
    ]);
    expect(summary).toEqual({ total: 8, expired: 1, expiringSoon: 2, lowStock: 1 });
  });

  it('is all zeros for an empty pantry', () => {
    expect(summarizePantry([])).toEqual({ total: 0, expired: 0, expiringSoon: 0, lowStock: 0 });
  });
});
