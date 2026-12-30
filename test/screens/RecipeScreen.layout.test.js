// The order of the parts of the recipe screen, from top to bottom.
import React from 'react';
import { screen } from '@testing-library/react-native';

import RecipeScreen from '../../screens/RecipeScreen';
import { makeRecipeState } from '../factories/recipe';
import { makeUserState } from '../factories/user';
import { fakeNavigation } from '../helpers/fakeNavigation';
import { renderWithProviders } from '../helpers/renderWithProviders';

const recipe = {
  _id: 'r1',
  name: 'Rice bowl',
  description: 'Good after sport',
  origin: ['Italy'],
  author: { username: 'marie', image: null },
  videoUrl: 'https://vid.tasty.co/output/1/mp4_640x640/1',
  servings: 2,
  votes: [],
  steps: [],
  comments: [],
  ingredients: [{ ingredient: { _id: 'i1', name: 'rice' }, name: 'rice', quantity: 1, unit: 'g' }],
};

const open = (shown) =>
  renderWithProviders(
    <RecipeScreen route={{ params: { recipe: shown } }} navigation={fakeNavigation('stack')} />,
    {
      withNavigation: false,
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user: makeUserState(),
        recipe: makeRecipeState([shown]),
      },
    },
  );
// Where the first text that matches comes on the screen.
const order = (...texts) => {
  const all = screen.getAllByText(/./).map((node) => [node.props.children].flat().join(''));
  return texts.map((text) => all.findIndex((shown) => shown.includes(text)));
};
const sorted = (places) => [...places].sort((a, b) => a - b);

describe('RecipeScreen, from top to bottom', () => {
  it('names the creator on the line of the origin, above the title', async () => {
    await open(recipe);
    const places = order('Italy', 'marie', 'Rice bowl');
    expect(places).not.toContain(-1);
    expect(places).toEqual(sorted(places));
  });

  it('offers the video after the description, before the ingredients', async () => {
    await open(recipe);
    const places = order('Good after sport', 'Watch video', 'Ingredients');
    expect(places).not.toContain(-1);
    expect(places).toEqual(sorted(places));
  });

  it('offers it without a description too', async () => {
    await open({ ...recipe, description: null });
    const places = order('Watch video', 'Ingredients');
    expect(places).not.toContain(-1);
    expect(places).toEqual(sorted(places));
  });
});
