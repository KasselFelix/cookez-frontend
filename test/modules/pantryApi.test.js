// pantryApi: every inventory call sends the token, so a session the server
// refused is reported and the call abandoned; any other failure still comes
// back as `{ ok: false }`.
import {
  addPantryItem,
  getPantry,
  removePantryItem,
  searchIngredients,
  updatePantryItem,
} from '../../modules/pantryApi';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { expectPending } from '../helpers/pending';
import { makeResponse } from '../mocks/api';

const CALLS = [
  ['getPantry', () => getPantry('t')],
  ['addPantryItem', () => addPantryItem('t', { ingredientId: 'i1', quantity: 1, unit: 'g' })],
  ['updatePantryItem', () => updatePantryItem('t', 'p1', { quantity: 2 })],
  ['removePantryItem', () => removePantryItem('t', 'p1')],
  ['searchIngredients', () => searchIngredients('t', 'tom')],
];

describe('pantryApi, refused session', () => {
  it.each(CALLS)('%s abandons the call and reports the refusal', async (_name, call) => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        makeResponse({ result: false, error: 'Invalid token' }, { status: 401, ok: false }),
      );

    await expectPending(call());
    expect(onRefused).toHaveBeenCalledWith({ token: 't', atStartup: false });
  });

  it.each(CALLS)('%s still reports a 401 page that is not the server', async (_name, call) => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        makeResponse('<html>Authentication Required</html>', { status: 401, ok: false }),
      );

    await expect(call()).resolves.toMatchObject({ ok: false });
    expect(onRefused).not.toHaveBeenCalled();
  });
});
