// usePantryInventory — the Profile inventory tab: the pantry loaded once per
// token into its slice, the search and storage filters, the summary counts,
// and the add / edit / delete actions of the bottom sheet.
//
// The state lives in the screen rather than in the tab because the sheet is
// mounted at the screen root, so it survives tab swaps.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { filterPantryItems, summarizePantry } from '../modules/pantryInventory';
import { addPantryItem, getPantry, removePantryItem, updatePantryItem } from '../modules/pantryApi';
import {
  addItem,
  removeItem,
  setError,
  setLoading,
  setPantry,
  updateItem,
} from '../reducers/pantry';
import useT from '../i18n/useT';

const STORAGE_KEYS = ['fridge', 'freezer', 'pantry', 'spices', 'other'];

/**
 * @param {{ token: string|undefined, onError: (titleKey: string, error?: string) => void }} options
 *   `onError` shows a failed add, update or delete, with the server's error if any
 */
export default function usePantryInventory({ token, onError }) {
  const t = useT();
  const dispatch = useDispatch();
  const items = useSelector((s) => s.pantry.value.items);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [storageFilter, setStorageFilter] = useState(null);
  const [editing, setEditing] = useState(null);
  const sheetRef = useRef(null);

  // Runs once per token. The slice keeps its own loading flag so other
  // screens (Result, Recipe) can react to the boot state.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      dispatch(setLoading(true));
      const { ok, data, error } = await getPantry(token);
      if (cancelled) return;
      if (ok) dispatch(setPantry(data?.items ?? []));
      else dispatch(setError(error));
      dispatch(setLoading(false));
    })();
    return () => {
      cancelled = true;
    };
  }, [token, dispatch]);

  // Debounced by 250 ms so the filter does not rerun on every keystroke;
  // trimmed and lower-cased once here rather than for each item.
  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim().toLowerCase()), 250);
    return () => clearTimeout(id);
  }, [search]);

  const filteredItems = useMemo(
    () => filterPantryItems(items, { search: debouncedSearch, storage: storageFilter }),
    [items, debouncedSearch, storageFilter],
  );

  const summary = useMemo(() => summarizePantry(items), [items]);

  const categories = useMemo(
    () => STORAGE_KEYS.map((key) => ({ key, label: t(`profile.inventory.filters.${key}`) })),
    [t],
  );

  const openAdd = () => {
    setEditing(null);
    sheetRef.current?.expand();
  };

  const openEdit = (item) => {
    setEditing(item);
    sheetRef.current?.expand();
  };

  // Optimistic remove for a zero-latency feel, rolled back on failure so the
  // UI never lies about the server state: the previous record is captured
  // before the dispatch to re-insert it identically.
  const deleteItem = async (id) => {
    const previous = items.find((p) => p._id === id);
    dispatch(removeItem(id));
    const { ok, error } = await removePantryItem(token, id);
    if (!ok) {
      if (previous) dispatch(addItem(previous));
      onError('profile.inventory.errors.delete_failed', error);
    }
  };

  const submit = async (payload) => {
    sheetRef.current?.close();
    if (editing) {
      const { _id } = editing;
      const { ok, data, error } = await updatePantryItem(token, _id, payload);
      if (ok && data?.item) dispatch(updateItem({ _id, patch: data.item }));
      else onError('profile.inventory.errors.update_failed', error);
    } else {
      const { ok, data, error } = await addPantryItem(token, payload);
      if (ok && data?.item) dispatch(addItem(data.item));
      else onError('profile.inventory.errors.add_failed', error);
    }
    setEditing(null);
  };

  return {
    filteredItems,
    summary,
    categories,
    search,
    setSearch,
    storageFilter,
    setStorageFilter,
    editing,
    sheetRef,
    openAdd,
    openEdit,
    deleteItem,
    submit,
  };
}
