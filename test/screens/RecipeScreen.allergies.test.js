// The shopping list never offers what the user's allergies or diets exclude,
// whatever screen opened the recipe. The server marks those ingredients
// (`blockedByAllergy`) in GET /recipes/detail/:id and POST /recipes/result; the
// app shows the list only once the marks are those of the current user.
import React from 'react';
import { act, screen, waitFor } from '@testing-library/react-native';

import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
import { makeLoggedOutUserState, makeUserState } from '../factories/user';
import { filtersKey } from '../../modules/userFilters';
import { updateUserInStore } from '../../reducers/user';
import RecipeScreen from '../../screens/RecipeScreen';

const row = (name, extra) => ({
  ingredient: { _id: `i-${name}`, name, quantity: 1, defaultUnit: 'g' },
  name,
  quantity: 100,
  unit: 'g',
  ...extra,
});
const base = { _id: 'r1', name: 'Group cake', servings: 2, votes: [], steps: ['Bake'], origin: [] };
const blocked = { blockedByAllergy: true };

// `marks`: the names the server excludes for the session of the call.
const full = (marks = []) => ({
  ...base,
  comments: [],
  ingredients: [
    row('butter', { altGroup: 1 }),
    row('canola oil', { altGroup: 1, quantity: null, unit: null }),
    row('tomato'),
    row('cream'),
  ].map((r) => (marks.includes(r.name) ? { ...r, ...blocked } : r)),
});
// Shape of /recipes/all: ingredient rows hold bare ids, no mark.
const listRecipe = {
  ...full(),
  ingredients: full().ingredients.map((r) => ({ ...r, ingredient: r.ingredient._id })),
};

const allergic = makeUserState({ settings: { allergy: ['dairy'] } });
const nav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };

const renderRecipe = ({ stored, user }) =>
  renderWithProviders(
    <RecipeScreen route={{ params: { recipe: listRecipe } }} navigation={nav} />,
    {
      withNavigation: false,
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user,
        recipe: makeRecipeState([stored]),
      },
    },
  );

const response = (body) => ({
  ok: true,
  status: 200,
  json: async () => body,
  clone: () => response(body),
});
const isDetail = (url) => String(url).includes('/recipes/detail/');
const detailCalls = () => global.fetch.mock.calls.filter(([url]) => isDetail(url));

// Holds each detail request: `answers[i](recipe)` or `failures[i]()` ends it.
function holdDetails() {
  const answers = [];
  const failures = [];
  global.fetch = jest.fn((url) =>
    isDetail(url)
      ? new Promise((resolve, reject) => {
          answers.push((recipe, session = { isLogged: true }) =>
            resolve(response({ result: true, ...session, recipe })),
          );
          failures.push(() => reject(new TypeError('Network request failed')));
        })
      : Promise.resolve(response({ result: true })),
  );
  return { answers, failures };
}

const offered = () =>
  screen
    .queryAllByLabelText(/^Buy .* on Amazon$/)
    .map((e) => e.props.accessibilityLabel.replace(/^Buy (.*) on Amazon$/, '$1'));

describe('RecipeScreen, shopping list of a user with an allergy', () => {
  it('offers the safe alternative only, and nothing before the marks are known', async () => {
    const { answers } = holdDetails();
    await renderRecipe({ stored: listRecipe, user: allergic });
    await waitFor(() => expect(answers).toHaveLength(1));
    expect(detailCalls()[0][1].headers.Authorization).toBe(`Bearer ${allergic.value.token}`);
    expect(offered()).toEqual([]);

    await act(async () => answers[0](full(['butter', 'cream'])));
    // `cream` has no alternative: left out too.
    expect(offered()).toEqual(['canola oil', 'tomato']);
  });

  it('offers nothing when the detail fails', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { failures } = holdDetails();
    await renderRecipe({ stored: listRecipe, user: allergic });
    await waitFor(() => expect(failures).toHaveLength(1));
    await act(async () => failures[0]());
    expect(offered()).toEqual([]);
    error.mockRestore();
  });

  it('offers nothing when the server does not mark yet', async () => {
    const { answers } = holdDetails();
    await renderRecipe({ stored: listRecipe, user: allergic });
    await waitFor(() => expect(answers).toHaveLength(1));
    await act(async () => answers[0](full(), {}));
    expect(offered()).toEqual([]);
    expect(detailCalls()).toHaveLength(1);
  });

  it('loads again a recipe opened as a guest before signing in', async () => {
    const { answers } = holdDetails();
    await renderRecipe({ stored: full(), user: allergic });
    await waitFor(() => expect(answers).toHaveLength(1));
    expect(offered()).toEqual([]);
    await act(async () => answers[0](full(['butter', 'cream'])));
    expect(offered()).toEqual(['canola oil', 'tomato']);
  });

  it('keeps a search result marked for the same filters', async () => {
    holdDetails();
    const stored = { ...full(['butter']), _filtersKey: filtersKey(allergic.value) };
    await renderRecipe({ stored, user: allergic });
    expect(offered()).toEqual(['canola oil', 'tomato', 'cream']);
    expect(detailCalls()).toHaveLength(0);
  });

  it('offers everything to a guest, from the copy at hand', async () => {
    holdDetails();
    await renderRecipe({ stored: full(), user: makeLoggedOutUserState() });
    expect(offered()).toEqual(['butter', 'tomato', 'cream']);
    expect(detailCalls()).toHaveLength(0);
  });

  it('allergies changed then changed back while the recipe is open: keeps the right marks', async () => {
    const { answers } = holdDetails();
    const stored = { ...full(['butter', 'cream']), _filtersKey: filtersKey(allergic.value) };
    const { store } = await renderRecipe({ stored, user: allergic });
    const setAllergy = (allergy) =>
      act(async () => store.dispatch(updateUserInStore({ settings: { allergy } })));
    expect(offered()).toEqual(['canola oil', 'tomato']);

    await setAllergy(['tomato']);
    await waitFor(() => expect(answers).toHaveLength(1));
    expect(offered()).toEqual([]);

    await setAllergy(['dairy']);
    expect(offered()).toEqual(['canola oil', 'tomato']);
    // The answer for the other allergies lands late: dropped.
    await act(async () => answers[0](full(['tomato'])));
    expect(offered()).toEqual(['canola oil', 'tomato']);
  });
});
