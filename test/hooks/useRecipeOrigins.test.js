// useRecipeOrigins: every origin of the database, asked when the filters panel
// first opens; the catalog's origins stand in until then, or after a failure.
import { act, renderHook } from '@testing-library/react-native';

import useRecipeOrigins from '../../hooks/useRecipeOrigins';

const response = (body) => ({ ok: true, status: 200, json: () => Promise.resolve(body) });

let calls;
let reply;

beforeEach(() => {
  calls = [];
  reply = () => Promise.resolve(response({ result: true, origins: ['France', 'Japan', 'Mexico'] }));
  global.fetch = jest.fn((url, options) => {
    calls.push({ url, signal: options?.signal });
    return reply();
  });
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  delete global.fetch;
  console.error.mockRestore();
});

const FALLBACK = ['Japan'];
const NONE = [];

const renderOrigins = (props) =>
  renderHook((p) => useRecipeOrigins(p), {
    initialProps: { active: false, fallback: FALLBACK, selected: NONE, ...props },
  });

const flush = () => act(async () => {});

describe('useRecipeOrigins', () => {
  it('shows the catalog origins and asks nothing while the panel is closed', async () => {
    const { result } = await renderOrigins();
    expect(result.current).toEqual(['Japan']);
    expect(calls).toEqual([]);
  });

  it('asks GET /recipes/origins at the first opening, then never again', async () => {
    const { result, rerender } = await renderOrigins();
    await rerender({ active: true, fallback: FALLBACK, selected: NONE });
    await flush();
    expect(calls).toHaveLength(1);
    expect(new URL(calls[0].url).pathname).toBe('/recipes/origins');
    expect(result.current).toEqual(['France', 'Japan', 'Mexico']);

    await rerender({ active: false, fallback: FALLBACK, selected: NONE });
    await rerender({ active: true, fallback: FALLBACK, selected: NONE });
    await flush();
    expect(calls).toHaveLength(1);
  });

  it('keeps the catalog origins when the request fails, and asks again at the next opening', async () => {
    reply = () =>
      Promise.resolve({
        ok: false,
        status: 429,
        json: () => Promise.reject(new SyntaxError('Unexpected token T')),
      });
    const { result, rerender } = await renderOrigins({ active: true });
    await flush();
    expect(result.current).toEqual(['Japan']);

    reply = () => Promise.resolve(response({ result: true, origins: ['Peru'] }));
    await rerender({ active: false, fallback: FALLBACK, selected: NONE });
    await rerender({ active: true, fallback: FALLBACK, selected: NONE });
    await flush();
    expect(calls).toHaveLength(2);
    expect(result.current).toEqual(['Peru']);
  });

  it('keeps an origin already chosen in the list', async () => {
    reply = () => Promise.resolve(response({ result: true, origins: ['France'] }));
    const { result } = await renderOrigins({ active: true, selected: ['Atlantis', 'France'] });
    await flush();
    expect(result.current).toEqual(['France', 'Atlantis']);
  });

  it('drops blank and non-text origins', async () => {
    reply = () =>
      Promise.resolve(response({ result: true, origins: ['France', '', ' ', null, 3] }));
    const { result } = await renderOrigins({ active: true });
    await flush();
    expect(result.current).toEqual(['France']);
  });

  it('cancels the request when the panel closes first', async () => {
    reply = () => new Promise(() => {});
    const { rerender } = await renderOrigins({ active: true });
    await rerender({ active: false, fallback: FALLBACK, selected: NONE });
    expect(calls[0].signal.aborted).toBe(true);
  });

  // On a phone, a cancelled fetch rejects with its own error, not an AbortError.
  it('logs no failure for a request it cancelled itself', async () => {
    let reject;
    reply = () => new Promise((_, no) => (reject = no));
    const { rerender } = await renderOrigins({ active: true });
    await rerender({ active: false, fallback: FALLBACK, selected: NONE });
    await act(async () => reject(new TypeError('Fetch request has been canceled')));
    expect(console.error).not.toHaveBeenCalled();
  });

  it('still logs a real failure', async () => {
    reply = () => Promise.reject(new TypeError('Network request failed'));
    await renderOrigins({ active: true });
    await flush();
    expect(console.error).toHaveBeenCalledWith('useRecipeOrigins:', 'Network request failed');
  });
});
