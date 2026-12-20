// catalogLoad: one GET /recipes/all at a time for the whole app (the boot load
// and the Dashboard's), and how long a loaded catalog stays fresh.
import { CATALOG_FRESH_MS, isCatalogFresh, loadCatalog } from '../../modules/catalogLoad';
import { selectCatalogRecipes } from '../../reducers/recipe';
import { makeStore } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

const RECIPES = [
  { _id: 'r1', name: 'One', comments: [] },
  { _id: 'r2', name: 'Two', comments: [] },
];

let answers;

beforeEach(() => {
  answers = [];
  global.fetch = jest.fn(() => new Promise((resolve) => answers.push(resolve)));
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  delete global.fetch;
  console.error.mockRestore();
});

describe('loadCatalog', () => {
  it('shares the request in flight between callers', async () => {
    const store = makeStore();
    const boot = loadCatalog(store.dispatch);
    const dashboard = loadCatalog(store.dispatch);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/recipes\/all$/);
    answers[0](makeResponse({ result: true, recipes: RECIPES }));

    await expect(boot).resolves.toBe('loaded');
    await expect(dashboard).resolves.toBe('loaded');
    expect(selectCatalogRecipes(store.getState()).map((r) => r._id)).toEqual(['r1', 'r2']);
    expect(typeof store.getState().recipe.catalogLoadedAt).toBe('number');
  });

  it('sends a new request once the previous one has ended', async () => {
    const store = makeStore();
    const first = loadCatalog(store.dispatch);
    answers[0](makeResponse({ result: true, recipes: RECIPES }));
    await first;

    const second = loadCatalog(store.dispatch);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    answers[1](makeResponse({ result: true, recipes: RECIPES }));
    await expect(second).resolves.toBe('loaded');
  });

  it('answers empty on 200 { result: false } and keeps the catalog loaded', async () => {
    const store = makeStore();
    const first = loadCatalog(store.dispatch);
    answers[0](makeResponse({ result: true, recipes: RECIPES }));
    await first;

    const second = loadCatalog(store.dispatch);
    answers[1](makeResponse({ result: false }));
    await expect(second).resolves.toBe('empty');
    expect(selectCatalogRecipes(store.getState())).toHaveLength(2);
  });

  it('answers error on a failed status or a network failure, without rejecting', async () => {
    const store = makeStore();
    const refused = loadCatalog(store.dispatch);
    answers[0](makeResponse({ error: 'Too many requests' }, { status: 429, ok: false }));
    await expect(refused).resolves.toBe('error');

    global.fetch.mockImplementationOnce(() => Promise.reject(new Error('Network request failed')));
    await expect(loadCatalog(store.dispatch)).resolves.toBe('error');
    expect(store.getState().recipe.catalogLoadedAt).toBeNull();
  });
});

describe('isCatalogFresh', () => {
  it('holds for a minute after the load, and never without one', () => {
    expect(isCatalogFresh(1000, 1000 + CATALOG_FRESH_MS - 1)).toBe(true);
    expect(isCatalogFresh(1000, 1000 + CATALOG_FRESH_MS)).toBe(false);
    expect(isCatalogFresh(null)).toBe(false);
    expect(isCatalogFresh(undefined)).toBe(false);
  });
});
