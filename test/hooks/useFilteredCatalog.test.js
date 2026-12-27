// useFilteredCatalog: one server request per closing of the filters panel,
// cancelled when the filters change, read back from the slice's table.
import path from 'node:path';
import React from 'react';
import { Provider } from 'react-redux';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import useFilteredCatalog from '../../hooks/useFilteredCatalog';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { updateRecipeVote } from '../../reducers/recipe';
import { updateUserInStore } from '../../reducers/user';
import { requireCompiled } from '../helpers/reactCompiler';
import { makeStore } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';

const recipe = (id, extra = {}) => ({
  _id: id,
  name: id,
  votes: [],
  tags: [],
  origin: [],
  comments: [],
  ...extra,
});

const NO_FILTER = { requiredTags: [], excludedTags: [], requiredOrigins: [], excludedOrigins: [] };
const JAPAN = { ...NO_FILTER, requiredOrigins: ['Japan'] };

const response = (body, { status = 200 } = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

// Requests in order; each one waits until the test answers it.
let requests;

beforeEach(() => {
  requests = [];
  global.fetch = jest.fn(
    (url, { signal } = {}) =>
      new Promise((resolve, reject) => {
        const request = { url, signal, answer: resolve };
        signal?.addEventListener('abort', () => {
          const error = new Error('Aborted');
          error.name = 'AbortError';
          reject(error);
        });
        requests.push(request);
      }),
  );
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  delete global.fetch;
  console.error.mockRestore();
});

const renderFiltered = async ({
  filters = NO_FILTER,
  paused = false,
  store = makeStore(),
} = {}) => {
  const wrapper = ({ children }) => <Provider store={store}>{children}</Provider>;
  const hook = await renderHook(
    (props) => useFilteredCatalog(props.filters, { paused: props.paused }),
    {
      initialProps: { filters, paused },
      wrapper,
    },
  );
  return { ...hook, store };
};

const answer = async (request, body, options) => {
  await act(async () => {
    request.answer(response(body, options));
  });
};

describe('useFilteredCatalog', () => {
  it('asks nothing without a filter', async () => {
    const { result } = await renderFiltered();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ isFiltered: false, isLoading: false, loadError: false });
  });

  it('sends each filter as repeated keys, values encoded', async () => {
    await renderFiltered({
      filters: {
        requiredTags: ['vegan', 'quick'],
        excludedTags: ['dessert'],
        requiredOrigins: ['Korea, South'],
        excludedOrigins: ['France'],
      },
    });
    expect(requests).toHaveLength(1);
    const { pathname, searchParams } = new URL(requests[0].url);
    expect(pathname).toBe('/recipes/all');
    expect(searchParams.getAll('origins')).toEqual(['Korea, South']);
    expect(searchParams.getAll('excludedOrigins')).toEqual(['France']);
    expect(searchParams.getAll('tags')).toEqual(['vegan', 'quick']);
    expect(searchParams.getAll('excludedTags')).toEqual(['dessert']);
    expect(requests[0].url).toContain('origins=Korea%2C%20South');
  });

  it('waits for the panel to close, then asks once', async () => {
    const { rerender, result } = await renderFiltered({ paused: true });
    await rerender({ filters: JAPAN, paused: true });
    await rerender({ filters: { ...JAPAN, requiredOrigins: ['Japan', 'France'] }, paused: true });
    expect(requests).toHaveLength(0);
    expect(result.current.isLoading).toBe(true);

    await rerender({ filters: { ...JAPAN, requiredOrigins: ['Japan', 'France'] }, paused: false });
    expect(requests).toHaveLength(1);
    expect(new URL(requests[0].url).searchParams.getAll('origins')).toEqual(['Japan', 'France']);

    await answer(requests[0], { result: true, recipes: [recipe('ramen')] });
    // Reopened and closed without a change: nothing more.
    await rerender({ filters: { ...JAPAN, requiredOrigins: ['Japan', 'France'] }, paused: true });
    await rerender({ filters: { ...JAPAN, requiredOrigins: ['Japan', 'France'] }, paused: false });
    expect(requests).toHaveLength(1);
    expect(result.current.recipes.map((r) => r._id)).toEqual(['ramen']);
  });

  it('stores the recipes in the table and lists them by its own ids', async () => {
    const { result, store } = await renderFiltered({ filters: JAPAN });
    await answer(requests[0], { result: true, recipes: [recipe('ramen'), recipe('udon')] });

    expect(result.current).toMatchObject({ isLoading: false, loadError: false });
    expect(result.current.recipes.map((r) => r._id)).toEqual(['ramen', 'udon']);
    expect(store.getState().recipe.value.map((r) => r._id)).toEqual(['ramen', 'udon']);
    // The catalog list of the slice is left alone.
    expect(store.getState().recipe.catalogIds).toEqual([]);
  });

  it('shows a vote made on the table', async () => {
    const { result, store } = await renderFiltered({ filters: JAPAN });
    await answer(requests[0], { result: true, recipes: [recipe('ramen')] });

    await act(() => {
      store.dispatch(updateRecipeVote({ _id: 'ramen', votes: [{ note: 5 }] }));
    });
    expect(result.current.recipes[0].votes).toEqual([{ note: 5 }]);
  });

  it('keeps the richer copy already in the table', async () => {
    const comment = { _id: 'c1', message: 'nice' };
    const store = makeStore({
      recipe: makeRecipeState([recipe('ramen', { comments: [comment] })]),
    });
    const { result } = await renderFiltered({ filters: JAPAN, store });
    await answer(requests[0], { result: true, recipes: [recipe('ramen', { comments: ['c1'] })] });
    expect(result.current.recipes[0].comments).toEqual([comment]);
  });

  it('cancels the request when the filters change, and ignores its late answer', async () => {
    const { rerender, result } = await renderFiltered({ filters: JAPAN });
    await rerender({ filters: { ...NO_FILTER, requiredOrigins: ['France'] }, paused: false });
    expect(requests).toHaveLength(2);
    expect(requests[0].signal.aborted).toBe(true);

    await answer(requests[1], { result: true, recipes: [recipe('crepe')] });
    await answer(requests[0], { result: true, recipes: [recipe('ramen')] });
    expect(result.current.recipes.map((r) => r._id)).toEqual(['crepe']);
  });

  it('ignores a body that arrives after the filters changed', async () => {
    const { rerender, result } = await renderFiltered({ filters: JAPAN });
    // The headers are in, the body is still on its way.
    let sendBody;
    await act(async () => {
      requests[0].answer({
        ok: true,
        status: 200,
        json: () =>
          new Promise((resolve) => {
            sendBody = resolve;
          }),
      });
    });
    await rerender({ filters: { ...NO_FILTER, requiredOrigins: ['France'] }, paused: false });
    await answer(requests[1], { result: true, recipes: [recipe('crepe')] });
    await act(async () => {
      sendBody({ result: true, recipes: [recipe('ramen')] });
    });
    expect(result.current.recipes.map((r) => r._id)).toEqual(['crepe']);
  });

  it('cancels the request on unmount', async () => {
    const { unmount } = await renderFiltered({ filters: JAPAN });
    await unmount();
    expect(requests[0].signal.aborted).toBe(true);
  });

  it('goes back to the catalog when the filters are cleared', async () => {
    const { rerender, result } = await renderFiltered({ filters: JAPAN });
    await answer(requests[0], { result: true, recipes: [recipe('ramen')] });
    await rerender({ filters: NO_FILTER, paused: false });
    expect(result.current).toMatchObject({ isFiltered: false, recipes: [], isLoading: false });
    expect(requests).toHaveLength(1);
  });

  it('reads a 200 with result false as an empty list', async () => {
    const { result } = await renderFiltered({ filters: JAPAN });
    await answer(requests[0], { result: false, error: 'No recipe found' });
    expect(result.current).toMatchObject({ recipes: [], isLoading: false, loadError: false });
  });

  it('shows the spinner, not an old error, when coming back to filters that failed', async () => {
    const FRANCE = { ...NO_FILTER, requiredOrigins: ['France'] };
    const { rerender, result } = await renderFiltered({ filters: JAPAN });
    await answer(requests[0], { result: true }, { status: 500 });
    expect(result.current.loadError).toBe(true);

    await rerender({ filters: FRANCE, paused: false });
    await answer(requests[1], { result: true, recipes: [recipe('crepe')] });
    await rerender({ filters: JAPAN, paused: false });
    expect(requests).toHaveLength(3);
    expect(result.current).toMatchObject({ isLoading: true, loadError: false });
  });

  it('reads a plain-text 429 as a load error, then retries', async () => {
    const { result } = await renderFiltered({ filters: JAPAN });
    await act(async () => {
      requests[0].answer({
        ok: false,
        status: 429,
        json: () => Promise.reject(new SyntaxError('Unexpected token T')),
      });
    });
    expect(result.current).toMatchObject({ recipes: [], isLoading: false, loadError: true });

    await act(() => result.current.retry());
    expect(requests).toHaveLength(2);
    expect(result.current).toMatchObject({ isLoading: true, loadError: false });
    await answer(requests[1], { result: true, recipes: [recipe('ramen')] });
    await waitFor(() => expect(result.current.recipes.map((r) => r._id)).toEqual(['ramen']));
  });
});

describe('useFilteredCatalog, signed in', () => {
  const USER = { _id: 'u1', token: 'tok-1', dietRestrictions: [], settings: { allergy: [] } };
  const signedIn = () => makeStore({ user: { value: USER } });

  it('sends the token', async () => {
    await renderFiltered({ filters: JAPAN, store: signedIn() });
    expect(global.fetch.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer tok-1' });
  });

  it('sends no header for a guest', async () => {
    await renderFiltered({ filters: JAPAN });
    expect(global.fetch.mock.calls[0][1].headers).toEqual({});
  });

  it('asks again when a diet changes', async () => {
    const store = signedIn();
    const { result } = await renderFiltered({ filters: JAPAN, store });
    await answer(requests[0], { result: true, isLogged: true, recipes: [recipe('ramen')] });
    expect(result.current.recipes.map((r) => r._id)).toEqual(['ramen']);

    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: ['no_pork'] })));
    expect(requests).toHaveLength(2);
    expect(result.current).toMatchObject({ recipes: [], isLoading: true });
    await answer(requests[1], { result: true, isLogged: true, recipes: [recipe('udon')] });
    expect(result.current.recipes.map((r) => r._id)).toEqual(['udon']);
  });

  it('shows the answer of a server that sends no isLogged, as before', async () => {
    const { result } = await renderFiltered({ filters: JAPAN, store: signedIn() });
    await answer(requests[0], { result: true, recipes: [recipe('ramen')] });
    expect(result.current.recipes.map((r) => r._id)).toEqual(['ramen']);
  });
});

// The React Compiler skips this hook ("value blocks within a try/catch"), so
// the app runs it as written, which the tests above and below cover. Compiled
// one day, this fails: run the refused-session cases on requireCompiled too.
it('is run as written by the app: the React Compiler skips it', () => {
  const HOOK = path.resolve(__dirname, '../../hooks/useFilteredCatalog.js');
  expect(() => requireCompiled(HOOK)).toThrow('React Compiler did not compile');
});

// A session the server no longer knows signs out: the hook reports it and
// changes nothing meanwhile.
describe.each([['as written', () => useFilteredCatalog]])(
  'useFilteredCatalog, refused session, %s',
  (_label, loadHook) => {
    const USER = { _id: 'u1', token: 'tok-1', dietRestrictions: [], settings: { allergy: [] } };
    const FRANCE = { ...NO_FILTER, requiredOrigins: ['France'] };
    let onRefused;

    beforeEach(() => {
      onRefused = jest.fn();
      setSessionExpiryHandler(onRefused);
    });

    const render = (filters) => {
      const useHook = loadHook();
      const store = makeStore({ user: { value: USER } });
      return renderHook((props) => useHook(props.filters, { paused: false }), {
        initialProps: { filters },
        wrapper: ({ children }) => <Provider store={store}>{children}</Provider>,
      });
    };

    // The headers are in, the body is still on its way: it can come after the
    // filters changed, once the request is aborted.
    const answerHeaders = async (request) => {
      let sendBody;
      let failBody;
      await act(async () => {
        request.answer({
          ok: true,
          status: 200,
          json: () =>
            new Promise((resolve, reject) => {
              sendBody = resolve;
              failBody = reject;
            }),
        });
      });
      return {
        send: (body) => act(async () => sendBody(body)),
        fail: (error) => act(async () => failBody(error)),
      };
    };

    it('reports the refusal and changes nothing', async () => {
      const { result } = await render(JAPAN);
      await answer(requests[0], { result: true, isLogged: false, recipes: [recipe('ramen')] });

      expect(onRefused).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false });
      expect(result.current).toMatchObject({ recipes: [], isLoading: true, loadError: false });
    });

    // Filters A → B → A before B answers: the list of A shows, without a
    // spinner, and B's refused answer changes nothing on screen.
    it('stays on the filters back on screen when the left ones are refused late', async () => {
      const { result, rerender } = await render(JAPAN);
      await answer(requests[0], { result: true, isLogged: true, recipes: [recipe('ramen')] });
      await rerender({ filters: FRANCE });
      const france = await answerHeaders(requests[1]);
      await rerender({ filters: JAPAN });
      expect(result.current).toMatchObject({ isLoading: false, loadError: false });

      await france.send({ result: true, isLogged: false, recipes: [recipe('crepe')] });

      expect(onRefused).toHaveBeenCalledTimes(1);
      expect(requests).toHaveLength(2);
      expect(result.current).toMatchObject({ isLoading: false, loadError: false });
      expect(result.current.recipes.map((r) => r._id)).toEqual(['ramen']);
    });

    // A request left by a change of filters fails: no error over the new ones.
    it('shows no failure of filters left meanwhile over the new ones', async () => {
      const { result, rerender } = await render(JAPAN);
      const japan = await answerHeaders(requests[0]);
      await rerender({ filters: FRANCE });
      await answer(requests[1], { result: true, isLogged: true, recipes: [recipe('crepe')] });

      await japan.fail(new SyntaxError('Unexpected end of JSON input'));

      expect(result.current).toMatchObject({ isLoading: false, loadError: false });
      expect(result.current.recipes.map((r) => r._id)).toEqual(['crepe']);
      expect(onRefused).not.toHaveBeenCalled();
    });
  },
);
