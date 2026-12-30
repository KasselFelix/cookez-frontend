// A recipe loaded again takes from the answer only what it may: never the
// ingredients of a complete one, whose marks are the user's allergies, never
// what an action of the user made out of date meanwhile. The React Compiler skips
// this hook: the app runs it as written.
import React from 'react';
import { Text } from 'react-native';
import { useSelector } from 'react-redux';
import { act } from '@testing-library/react-native';

import useRecipeDetail from '../../hooks/useRecipeDetail';
import { filtersKey } from '../../modules/userFilters';
import { REQUEST_TIMEOUT_MS } from '../../modules/withTimeout';
import { clearRecipes, deleteComment, updateRecipeVote } from '../../reducers/recipe';
import { removeUserToStore, updateUserInStore } from '../../reducers/user';
import { makeRecipeState } from '../factories/recipe';
import { makeUserState } from '../factories/user';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

const row = (name, extra) => ({
  ingredient: { _id: `i-${name}`, name },
  name,
  quantity: 100,
  unit: 'g',
  ...extra,
});
const comment = (_id) => ({ _id, username: 'chef', message: _id, date: '2026-12-01' });
const allergic = makeUserState({ settings: { allergy: ['dairy'] } });
const complete = {
  _id: 'r1',
  name: 'Group cake',
  ingredients: [row('cream', { blockedByAllergy: true })],
  comments: [comment('c1')],
  votes: [{ note: 3 }],
  matchRatio: 0.8,
  _filtersKey: filtersKey(allergic.value),
};
const incomplete = { ...complete, ingredients: [{ ...row('cream'), ingredient: 'i-cream' }] };
delete incomplete._filtersKey;
const answer = {
  _id: 'r1',
  name: 'Group cake, renamed',
  ingredients: [row('butter')],
  comments: [comment('c1'), comment('c2')],
  votes: [{ note: 3 }, { note: 5 }],
  author: { username: 'marie', image: null },
};

describe('useRecipeDetail', () => {
  let answers;
  beforeEach(() => {
    answers = [];
    global.fetch.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          answers.push({
            give: (recipe, body) =>
              act(async () =>
                resolve(makeResponse({ result: true, isLogged: true, recipe, ...body })),
              ),
            fail: () => act(async () => reject(new TypeError('Network request failed'))),
          });
        }),
    );
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const setUp = async (recipe, { stored = [recipe], user = allergic, commentId } = {}) => {
    const hook = {};
    function Probe() {
      const shown = useSelector((state) => state.recipe.value[0]) ?? recipe;
      Object.assign(hook, useRecipeDetail(shown, commentId));
      return <Text>probe</Text>;
    }
    const { store } = await renderWithProviders(<Probe />, {
      preloadedState: { user, recipe: makeRecipeState(stored) },
    });
    // The recipe refreshed, its answer still on the way.
    const refresh = async () => {
      let isRefreshed;
      const asked = answers.length;
      await act(async () => {
        hook.refresh().then((value) => (isRefreshed = value));
      });
      expect(answers).toHaveLength(asked + 1);
      return { ...answers[asked], isRefreshed: () => isRefreshed };
    };
    return { hook, store, refresh, recipe: () => store.getState().recipe.value[0] };
  };

  it('takes from a complete recipe its creator, comments and votes only', async () => {
    const { refresh, recipe } = await setUp(complete);
    const call = await refresh();
    await call.give(answer);
    const { author, comments, votes } = answer;
    expect(recipe()).toEqual({ ...complete, author, comments, votes });
    expect(call.isRefreshed()).toBe(true);
  });

  // A server older than `author`.
  it('keeps the creator that the answer does not name', async () => {
    const { author, ...older } = answer;
    const { refresh, recipe } = await setUp({ ...complete, author });
    await (await refresh()).give(older);
    expect(recipe()).toMatchObject({ author, comments: older.comments });
  });

  it('takes an incomplete recipe whole, once its first load failed', async () => {
    const { hook, refresh, recipe } = await setUp(incomplete);
    expect(hook.isLoading).toBe(true);
    await answers[0].fail();
    expect(hook.isLoading).toBe(false);

    await (await refresh()).give(answer);
    expect(recipe()).toMatchObject(answer);
    expect(hook.isMarked).toBe(true);
  });

  it('keeps the note given while the answer was on its way', async () => {
    const { store, refresh, recipe } = await setUp(complete);
    const call = await refresh();
    const votes = [{ note: 3 }, { note: 1 }];
    await act(async () => store.dispatch(updateRecipeVote({ _id: 'r1', votes })));
    await call.give(answer);
    expect(recipe()).toMatchObject({ votes, comments: answer.comments });
  });

  it('gives no marks of other allergies to a recipe', async () => {
    const { store, hook, refresh, recipe } = await setUp(complete);
    const call = await refresh();
    const settings = { allergy: ['tomato'] };
    await act(async () => store.dispatch(updateUserInStore({ settings })));
    // The load for the new allergies lands first.
    await answers[1].give({ ...answer, ingredients: [row('tomato', { blockedByAllergy: true })] });
    await call.give(answer);
    expect(recipe().ingredients[0]).toMatchObject({ name: 'tomato', blockedByAllergy: true });
    expect(hook.isMarked).toBe(true);
  });

  // A part of it alone would leave a recipe without a name.
  it('stores a recipe whole when the slice no longer has it', async () => {
    const { store, refresh, recipe } = await setUp(complete);
    const call = await refresh();
    await act(async () => store.dispatch(clearRecipes()));
    await call.give(answer);
    expect(recipe()).toMatchObject(answer);
  });

  it('leaves nothing of the allergies of an account signed out since', async () => {
    const { store, refresh, recipe } = await setUp(complete);
    const call = await refresh();
    await act(async () => {
      store.dispatch(removeUserToStore());
      store.dispatch(clearRecipes());
    });
    await call.give(answer);
    expect(recipe()).toBeUndefined();
  });

  // The screen goes to no comment while the recipe is loading.
  it('waits for nothing once the comment it was opened on is deleted', async () => {
    const { hook, store } = await setUp(complete, { commentId: 'c1' });
    await act(async () => store.dispatch(deleteComment({ commentId: 'c1' })));
    expect(hook.isLoading).toBe(false);
    expect(answers).toHaveLength(0);
  });

  it.each([
    ['is refused', (call) => call.give(null, { result: false })],
    ['fails', (call) => call.fail()],
  ])('changes nothing, and says so, when it %s', async (_label, end) => {
    const { refresh, recipe } = await setUp(complete);
    const call = await refresh();
    await end(call);
    expect(call.isRefreshed()).toBe(false);
    expect(recipe()).toBe(complete);
  });

  it('gives up on an answer that does not come', async () => {
    const { refresh } = await setUp(complete);
    jest.useFakeTimers();
    global.fetch.mockImplementation(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          answers.push({});
          signal.addEventListener('abort', () => reject(new TypeError('canceled')));
        }),
    );
    const call = await refresh();
    await act(async () => jest.advanceTimersByTime(REQUEST_TIMEOUT_MS));
    expect(call.isRefreshed()).toBe(false);
  });
});
