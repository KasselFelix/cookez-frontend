import {
  fetchCatalog,
  fetchRecipeDetail,
  fetchRecipeResult,
  ApiError,
  patchUserSettings,
  putUserProfile,
  searchRecipes,
} from '../../modules/recipesApi';
import { addComment } from '../../modules/commentsApi';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';
import { expectPending } from '../helpers/pending';
import { makeResponse } from '../mocks/api';

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const err = (status, body) => ({ ok: false, status, json: async () => body });
const args = { ingredients: [], filters: {}, allergy: [] };

describe('fetchRecipeResult error handling', () => {
  // No afterEach reset needed: test/setup.js reinstalls a default global.fetch
  // before each test, and each test below assigns its own fetch mock.

  it('throws ApiError carrying .status on a 500 (no silent {result:false})', async () => {
    global.fetch = jest.fn().mockResolvedValue(err(500, { result: false, error: 'boom' }));
    await expect(fetchRecipeResult(args)).rejects.toMatchObject({
      name: 'ApiError',
      status: 500,
      message: 'boom',
    });
    expect(ApiError).toBeDefined();
  });

  it('returns the parsed body on a 200 (success convention unchanged)', async () => {
    const body = { result: true, recipes: [] };
    global.fetch = jest.fn().mockResolvedValue(ok(body));
    await expect(fetchRecipeResult(args)).resolves.toEqual(body);
  });
});

describe('fetchRecipeResult session token', () => {
  it('sends the token in the Authorization header, never in the body', async () => {
    global.fetch = jest.fn().mockResolvedValue(ok({ result: true, recipes: [] }));
    await fetchRecipeResult({ ...args, token: 'session-token' });
    const [, init] = global.fetch.mock.calls[0];
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer session-token',
    });
    expect(JSON.parse(init.body)).not.toHaveProperty('token');
  });

  it('sends no Authorization header for a guest', async () => {
    global.fetch = jest.fn().mockResolvedValue(ok({ result: true, recipes: [] }));
    await fetchRecipeResult(args);
    const [, init] = global.fetch.mock.calls[0];
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
  });
});

describe('putUserProfile', () => {
  it('PUTs the updates to /users/profile with the token in the header only', async () => {
    const body = { result: true, updated: { firstname: 'Ana' } };
    global.fetch = jest.fn().mockResolvedValue(ok(body));
    await expect(
      putUserProfile({ token: 'session-token', updates: { firstname: 'Ana' } }),
    ).resolves.toEqual(body);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/profile$/);
    expect(init.method).toBe('PUT');
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer session-token',
    });
    expect(JSON.parse(init.body)).toEqual({ firstname: 'Ana' });
  });

  it('returns the error body of a refused update as is', async () => {
    global.fetch = jest.fn().mockResolvedValue(err(400, { result: false, error: 'Invalid image' }));
    await expect(putUserProfile({ token: 't', updates: { image: 'x' } })).resolves.toEqual({
      result: false,
      error: 'Invalid image',
    });
  });
});

describe('fetchRecipeResult diets', () => {
  it('sends the diets in the body, an empty list without any', async () => {
    global.fetch = jest.fn().mockResolvedValue(ok({ result: true, recipes: [] }));
    await fetchRecipeResult({ ...args, diets: ['no_pork'] });
    await fetchRecipeResult(args);
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).diets).toEqual(['no_pork']);
    expect(JSON.parse(global.fetch.mock.calls[1][1].body).diets).toEqual([]);
  });
});

describe('fetchCatalog session token', () => {
  it('sends the token in the Authorization header', async () => {
    global.fetch = jest.fn().mockResolvedValue(ok({ result: true, recipes: [] }));
    await fetchCatalog({ token: 'session-token' });
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/recipes\/all$/);
    expect(init.headers).toEqual({ Authorization: 'Bearer session-token' });
  });

  it('sends no header for a guest', async () => {
    global.fetch = jest.fn().mockResolvedValue(ok({ result: true, recipes: [] }));
    await fetchCatalog();
    expect(global.fetch.mock.calls[0][1].headers).toEqual({});
  });
});

// A session the server refused: reported, then abandoned, so the screen shows
// no error of its own (modules/sessionExpiry.js).
describe('refused session', () => {
  let onRefused;
  const REFUSED = { result: false, error: 'Invalid token' };

  beforeEach(() => {
    onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
  });

  const reported = () => expect(onRefused).toHaveBeenCalledWith({ token: 't', atStartup: false });

  it('abandons a refused profile save or settings patch', async () => {
    global.fetch = jest.fn().mockResolvedValue(makeResponse(REFUSED, { status: 401, ok: false }));
    await expectPending(putUserProfile({ token: 't', updates: { bio: '' } }));
    reported();
    await expectPending(patchUserSettings({ token: 't', partial: { pantryReminders: false } }));
    expect(onRefused).toHaveBeenCalledTimes(2);
  });

  it('abandons a recipe search answered as to a guest, which ResultScreen would cache', async () => {
    global.fetch = jest.fn().mockResolvedValue(makeResponse({ result: true, isLogged: false }));
    await expectPending(fetchRecipeResult({ ...args, token: 't' }));
    reported();
  });

  it('returns the guest answer of a call that sent no token', async () => {
    const body = { result: true, isLogged: false, recipes: [] };
    global.fetch = jest.fn().mockResolvedValue(makeResponse(body));
    await expect(fetchRecipeResult(args)).resolves.toEqual(body);
    await expect(searchRecipes({ query: 'tatin' })).resolves.toEqual(body);
    expect(onRefused).not.toHaveBeenCalled();
  });

  it('never abandons the catalog: a refused 401 throws, after the report', async () => {
    global.fetch = jest.fn().mockResolvedValue(makeResponse(REFUSED, { status: 401, ok: false }));
    await expect(fetchCatalog({ token: 't' })).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
    });
    reported();
  });

  it('leaves the isLogged of the catalog to its callers', async () => {
    const body = { result: true, isLogged: false, recipes: [] };
    global.fetch = jest.fn().mockResolvedValue(makeResponse(body));
    await expect(fetchCatalog({ token: 't' })).resolves.toEqual(body);
    expect(onRefused).not.toHaveBeenCalled();
  });
});

describe('searchRecipes', () => {
  it('searches by name with the token in the header only', async () => {
    const body = { result: true, isLogged: true, recipes: [] };
    global.fetch = jest.fn().mockResolvedValue(makeResponse(body));
    await expect(searchRecipes({ token: 'session-token', query: 'tarte tatin' })).resolves.toEqual(
      body,
    );
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/recipes\/search\?q=tarte%20tatin&limit=50$/);
    expect(init.headers).toEqual({ Authorization: 'Bearer session-token' });
  });

  it('abandons a search answered as to a guest when a token was sent', async () => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    global.fetch = jest.fn().mockResolvedValue(makeResponse({ result: true, isLogged: false }));
    await expectPending(searchRecipes({ token: 't', query: 'tatin' }));
    expect(onRefused).toHaveBeenCalledWith({ token: 't', atStartup: false });
  });
});

describe('fetchRecipeDetail', () => {
  const recipe = { _id: 'r1', name: 'Rice bowl' };

  it('sends the token in the header only: the server marks what the user excludes', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(makeResponse({ result: true, isLogged: true, recipe }));
    await expect(fetchRecipeDetail({ token: 'session-token', recipeId: 'r1' })).resolves.toEqual({
      recipe,
      isMarked: true,
    });
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/recipes\/detail\/r1$/);
    expect(init.headers).toEqual({ Authorization: 'Bearer session-token' });
  });

  it('sends no header for a guest, and takes a guest answer', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(makeResponse({ result: true, isLogged: false, recipe }));
    await expect(fetchRecipeDetail({ recipeId: 'r1' })).resolves.toEqual({
      recipe,
      isMarked: true,
    });
    expect(global.fetch.mock.calls[0][1].headers).toEqual({});
  });

  it('does not vouch for the marks of a server that does not say isLogged', async () => {
    global.fetch = jest.fn().mockResolvedValue(makeResponse({ result: true, recipe }));
    await expect(fetchRecipeDetail({ token: 't', recipeId: 'r1' })).resolves.toEqual({
      recipe,
      isMarked: false,
    });
  });

  it('abandons an answer as to a guest when a token was sent: it has no marks', async () => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    global.fetch = jest
      .fn()
      .mockResolvedValue(makeResponse({ result: true, isLogged: false, recipe }));
    await expectPending(fetchRecipeDetail({ token: 't', recipeId: 'r1' }));
    expect(onRefused).toHaveBeenCalledWith({ token: 't', atStartup: false });
  });

  // Read before the comment was written, the first answer would take it off the
  // screen.
  it('asks again when a comment was written here while the answer was on its way', async () => {
    const answerWith = (body) => makeResponse({ result: true, isLogged: true, ...body });
    const written = { _id: 'c1', message: 'Tasty' };
    let sendDetail;
    global.fetch = jest
      .fn()
      .mockReturnValueOnce(new Promise((resolve) => (sendDetail = resolve)))
      .mockResolvedValueOnce(answerWith({ comment: written }))
      .mockResolvedValueOnce(answerWith({ recipe: { ...recipe, comments: [written] } }));

    const detail = fetchRecipeDetail({ token: 't', recipeId: 'r1' });
    await addComment({ token: 't', recipeId: 'r1', message: 'Tasty' });
    sendDetail(answerWith({ recipe: { ...recipe, comments: [] } }));
    await expect(detail).resolves.toEqual({
      recipe: { ...recipe, comments: [written] },
      isMarked: true,
    });
    const urls = global.fetch.mock.calls.map(([url]) => new URL(url).pathname);
    expect(urls).toEqual(['/recipes/detail/r1', '/comments/add', '/recipes/detail/r1']);
  });

  it('returns null when the API refuses the recipe', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(makeResponse({ result: false, error: 'Recipe not found' }));
    await expect(fetchRecipeDetail({ recipeId: 'gone' })).resolves.toBeNull();
  });
});
