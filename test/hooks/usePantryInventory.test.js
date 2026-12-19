// The inventory actions of the Profile screen: the pantry loaded per token,
// and the add and edit of the bottom sheet, with their failures.
import React from 'react';
import { Provider } from 'react-redux';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import usePantryInventory from '../../hooks/usePantryInventory';
import { makeResponse } from '../mocks/api';
import { makeStore } from '../helpers/renderWithProviders';

const TOKEN = 'a'.repeat(32);
const TOMATO = {
  _id: 'p1',
  ingredient: { name: 'Tomato' },
  quantity: 2,
  storageLocation: 'fridge',
};

let hook;

async function renderInventory(respond) {
  global.fetch.mockImplementation((url, init = {}) => {
    if (!init.method) return makeResponse({ result: true, items: [TOMATO] });
    return respond(url, init);
  });
  const onError = jest.fn();
  const store = makeStore();
  const wrapper = ({ children }) => <Provider store={store}>{children}</Provider>;
  const { result } = await renderHook(() => usePantryInventory({ token: TOKEN, onError }), {
    wrapper,
  });
  // Read the latest render's value in each test step.
  hook = new Proxy({}, { get: (_, key) => result.current[key] });
  await waitFor(() => expect(store.getState().pantry.value.items).toHaveLength(1));
  return { onError, store };
}

const items = (store) => store.getState().pantry.value.items;

describe('usePantryInventory', () => {
  it('loads the pantry with the token', async () => {
    await renderInventory();
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.invalid/inventory');
    expect(init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('adds the item the server returns', async () => {
    const rice = { _id: 'p2', ingredient: { name: 'Rice' }, quantity: 1 };
    const { store, onError } = await renderInventory(() =>
      makeResponse({ result: true, item: rice }),
    );

    await act(() => hook.submit({ ingredient: 'rice-id', quantity: 1 }));

    // The newest item comes first.
    expect(items(store).map((it) => it._id)).toEqual(['p2', 'p1']);
    expect(onError).not.toHaveBeenCalled();
    const [url, init] = global.fetch.mock.calls.at(-1);
    expect(url).toBe('https://api.invalid/inventory');
    expect(init.method).toBe('POST');
  });

  it('reports a refused add with the server error', async () => {
    const { store, onError } = await renderInventory(() =>
      makeResponse({ result: false, error: 'Unknown ingredient' }, { status: 400, ok: false }),
    );

    await act(() => hook.submit({ ingredient: 'nope', quantity: 1 }));

    expect(items(store)).toHaveLength(1);
    expect(onError).toHaveBeenCalledWith(
      'profile.inventory.errors.add_failed',
      'Unknown ingredient',
    );
  });

  it('edits the item being edited, then forgets it', async () => {
    const { store, onError } = await renderInventory(() =>
      makeResponse({ result: true, item: { ...TOMATO, quantity: 5 } }),
    );

    await act(async () => hook.openEdit(TOMATO));
    expect(hook.editing).toBe(TOMATO);
    await act(() => hook.submit({ quantity: 5 }));

    expect(items(store)[0].quantity).toBe(5);
    expect(hook.editing).toBeNull();
    expect(onError).not.toHaveBeenCalled();
    const [url, init] = global.fetch.mock.calls.at(-1);
    expect(url).toBe('https://api.invalid/inventory/p1');
    expect(init.method).toBe('PATCH');
  });

  it('reports a refused edit and keeps the item', async () => {
    const { store, onError } = await renderInventory(() =>
      makeResponse({ result: false, error: 'Server down' }, { status: 500, ok: false }),
    );

    await act(async () => hook.openEdit(TOMATO));
    await act(() => hook.submit({ quantity: 5 }));

    expect(items(store)[0].quantity).toBe(2);
    expect(onError).toHaveBeenCalledWith('profile.inventory.errors.update_failed', 'Server down');
  });
});
