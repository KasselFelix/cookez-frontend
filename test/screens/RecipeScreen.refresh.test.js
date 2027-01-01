// Pulling the recipe down loads it again: what others wrote on it since, and
// never at the price of the marks of the user's allergies.
import React from 'react';
import { act, screen } from '@testing-library/react-native';

import { filtersKey } from '../../modules/userFilters';
import RecipeScreen from '../../screens/RecipeScreen';
import { fakeNavigation } from '../helpers/fakeNavigation';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
import { makeUserState } from '../factories/user';
import { makeResponse } from '../mocks/api';

const row = (name, extra) => ({
  ingredient: { _id: `i-${name}`, name, quantity: 1, defaultUnit: 'g' },
  name,
  quantity: 100,
  unit: 'g',
  ...extra,
});
const comment = (_id) => ({
  _id,
  username: 'chef',
  message: `message ${_id}`,
  date: '2026-12-01T10:00:00.000Z',
  parent: null,
  upCount: 0,
  downCount: 0,
});
const user = makeUserState({ settings: { allergy: ['dairy'] } });
const recipe = {
  _id: 'r1',
  name: 'Group cake',
  servings: 2,
  steps: ['Bake'],
  origin: [],
  votes: [],
  comments: [comment('c1')],
  ingredients: [row('tomato'), row('cream', { blockedByAllergy: true })],
  _filtersKey: filtersKey(user.value),
};
// Without the marks: what must never replace those at hand.
const answer = {
  ...recipe,
  ingredients: [row('tomato'), row('cream')],
  comments: [comment('c1'), comment('c2')],
  votes: [{ note: 4 }],
  author: { username: 'marie', image: null },
};

const pull = () => screen.getByTestId('recipe-scroll').props.refreshControl.props;
const offered = () =>
  screen.queryAllByLabelText(/^Buy .* on Amazon$/).map((e) => e.props.accessibilityLabel);

async function setUp() {
  let settle;
  global.fetch.mockImplementation((url) =>
    String(url).includes('/recipes/detail/')
      ? new Promise((resolve, reject) => (settle = { resolve, reject }))
      : Promise.resolve(makeResponse({ result: true })),
  );
  const navigation = fakeNavigation('stack');
  await renderWithProviders(
    <RecipeScreen route={{ params: { recipe } }} navigation={navigation} />,
    {
      withNavigation: false,
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user,
        recipe: makeRecipeState([recipe]),
      },
    },
  );
  await act(async () => {
    pull().onRefresh();
  });
  return {
    navigation,
    answers: (body) => act(async () => settle.resolve(makeResponse({ isLogged: true, ...body }))),
    fails: () => act(async () => settle.reject(new TypeError('Network request failed'))),
  };
}

describe('RecipeScreen, pulled down', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('shows what was written since, and who created the recipe', async () => {
    const { answers } = await setUp();
    expect(pull().refreshing).toBe(true);
    expect(screen.queryByText('Cookez catalog')).toBeNull();

    await answers({ result: true, recipe: answer });
    expect(pull().refreshing).toBe(false);
    expect(screen.getByRole('header', { name: 'Comments (2)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: "marie's profile" })).toBeTruthy();
    expect(screen.getByText('1 vote')).toBeTruthy();
  });

  it('never offers to buy what I exclude', async () => {
    const { answers } = await setUp();
    expect(offered()).toEqual(['Buy tomato on Amazon']);
    await answers({ result: true, recipe: answer });
    expect(offered()).toEqual(['Buy tomato on Amazon']);
  });

  it('keeps the recipe and says so when it fails', async () => {
    const { fails } = await setUp();
    await fails();
    expect(pull().refreshing).toBe(false);
    expect(screen.getByTestId('toast')).toHaveTextContent(/could not be refreshed/);
    expect(screen.getByText('message c1')).toBeTruthy();
  });

  it('says nothing over the screen opened since', async () => {
    const { navigation, fails } = await setUp();
    await act(async () => navigation.leave());
    await fails();
    expect(screen.queryByTestId('toast')).toBeNull();
  });
});
