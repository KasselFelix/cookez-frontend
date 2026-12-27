// The Dashboard's tag and origin filters ask the server, which reaches past
// the 200 recipes of the loaded catalog. The list reads the slice's table, so a
// vote made from a recipe of the filtered list shows on the way back.
import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
import { updateRecipeVote } from '../../reducers/recipe';
import UserDashboardScreen from '../../screens/UserDashboardScreen';

// The harness has no SafeAreaProvider; the tab bar height is irrelevant here.
// Hoisted above the imports by babel-jest.
jest.mock('../../hooks/useTabBarHeight', () => ({ __esModule: true, default: () => 0 }));

const recipe = (id, name, extra = {}) => ({
  _id: id,
  name,
  votes: [],
  tags: [],
  origin: [],
  comments: [],
  ingredients: [],
  imageUrl: null,
  ...extra,
});

const RAMEN = recipe('r1', 'Ramen', { origin: ['Japan'] });
const CREPE = recipe('r2', 'Crepe', { origin: ['France'] });
// Older than the 200 recipes of the catalog: only the server knows it.
const OLD_CURRY = recipe('old', 'Old Japanese Curry', { origin: ['Japan'] });
const TACO = recipe('taco', 'Taco', { origin: ['Mexico'] });
const CATALOG = [RAMEN, CREPE];
// GET /recipes/origins: every origin of the database, Mexico included.
const ALL_ORIGINS = ['France', 'Japan', 'Mexico'];

const json = (body) => ({ ok: true, status: 200, json: () => Promise.resolve(body) });

// Filtered requests wait until the test answers them.
let filtered;

beforeEach(() => {
  filtered = [];
  global.fetch = jest.fn((url) => {
    if (url.includes('/recipes/all?')) {
      return new Promise((resolve) => filtered.push({ url, answer: (b) => resolve(json(b)) }));
    }
    if (url.includes('/recipes/all'))
      return Promise.resolve(json({ result: true, recipes: CATALOG }));
    if (url.includes('/recipes/origins')) {
      return Promise.resolve(json({ result: true, origins: ALL_ORIGINS }));
    }
    return Promise.resolve(json({ result: false }));
  });
});

afterEach(() => {
  delete global.fetch;
});

const renderScreen = (navigate = jest.fn()) =>
  renderWithProviders(<UserDashboardScreen navigation={{ navigate }} />, {
    preloadedState: { user: { value: {} }, recipe: makeRecipeState(CATALOG) },
  });

const shownRecipes = () =>
  screen
    .queryAllByLabelText(/^View recipe: /)
    .map((node) => node.props.accessibilityLabel.replace('View recipe: ', ''));

// Opens the panel and its Origins section, requires the origin, closes the panel.
const filterOnOrigin = async (origin) => {
  await fireEvent.press(screen.getByTestId('dashboard-filters-button'));
  await fireEvent.press(await screen.findByTestId('filters-section-origins'));
  await fireEvent.press(await screen.findByLabelText(`Origin ${origin} neutral`));
  await fireEvent.press(screen.getAllByLabelText('Close filters')[0]);
};

const answerFiltered = async (body) => {
  await act(async () => {
    filtered[0].answer(body);
  });
};

describe('UserDashboardScreen filters', () => {
  it('asks the server once the panel is closed and lists its recipes', async () => {
    await renderScreen();
    await filterOnOrigin('Japan');

    expect(filtered).toHaveLength(1);
    expect(new URL(filtered[0].url).searchParams.getAll('origins')).toEqual(['Japan']);
    // Never "no recipe" before the server has answered.
    expect(screen.getByTestId('dashboard-filtered-loading')).toBeTruthy();
    expect(screen.queryByText('No recipes match this filter.')).toBeNull();

    await answerFiltered({ result: true, recipes: [OLD_CURRY, RAMEN] });
    expect(shownRecipes().sort()).toEqual(['Old Japanese Curry', 'Ramen']);
  });

  it('offers an origin the loaded catalog lacks, and lists its recipes', async () => {
    await renderScreen();
    await filterOnOrigin('Mexico');

    expect(new URL(filtered[0].url).searchParams.getAll('origins')).toEqual(['Mexico']);
    await answerFiltered({ result: true, recipes: [TACO] });
    expect(shownRecipes()).toEqual(['Taco']);
  });

  it('shows the empty-filter message when no recipe matches', async () => {
    await renderScreen();
    await filterOnOrigin('Japan');
    await answerFiltered({ result: false, error: 'No recipe found' });

    expect(screen.getByText('No recipes match this filter.')).toBeTruthy();
    // The catalog stays: the full-screen empty state is not shown.
    expect(screen.getByTestId('dashboard-screen')).toBeTruthy();
  });

  it('offers a retry when the request fails', async () => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
    await renderScreen();
    await filterOnOrigin('Japan');
    await act(async () => {
      filtered[0].answer(null);
    });

    await fireEvent.press(screen.getByLabelText('Retry loading recipes'));
    expect(filtered).toHaveLength(2);
    await act(async () => {
      filtered[1].answer({ result: true, recipes: [OLD_CURRY] });
    });
    expect(shownRecipes()).toEqual(['Old Japanese Curry']);
    expect(logged).toHaveBeenCalledWith('useFilteredCatalog:', 'HTTP 200');
    logged.mockRestore();
  });

  it('shows a vote made on a recipe of the filtered list', async () => {
    const navigate = jest.fn();
    const { store } = await renderScreen(navigate);
    await filterOnOrigin('Japan');
    await answerFiltered({ result: true, recipes: [OLD_CURRY] });

    await act(() => {
      store.dispatch(updateRecipeVote({ _id: 'old', votes: [{ note: 5 }] }));
    });
    await fireEvent.press(screen.getByLabelText('View recipe: Old Japanese Curry'));
    expect(navigate).toHaveBeenCalledWith('Recipe', {
      recipe: expect.objectContaining({ _id: 'old', votes: [{ note: 5 }] }),
    });
  });
});
