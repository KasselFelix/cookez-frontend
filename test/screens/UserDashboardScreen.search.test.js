// The dashboard search asks the server, debounced, ranks by name
// relevance then votes, and never shows the answer to an older query.
import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
import { catalogKey } from '../../modules/catalogLoad';
import { setSessionExpiryHandler } from '../../modules/sessionExpiry';

// The harness has no SafeAreaProvider; the tab bar height is irrelevant here.
jest.mock('../../hooks/useTabBarHeight', () => ({ __esModule: true, default: () => 0 }));

import UserDashboardScreen from '../../screens/UserDashboardScreen';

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

const LOADED = [recipe('r1', 'Golompke'), recipe('r2', 'Tarte Tatin')];

const json = (body) => Promise.resolve({ json: () => Promise.resolve(body) });

// Answers per search query; a query listed in `held` waits until released.
let answers;
let held;
let searchCalls;
// Extra fields of the search answer, per query.
let searchExtra;

beforeEach(() => {
  answers = {};
  searchExtra = {};
  held = {};
  searchCalls = [];
  global.fetch = jest.fn((url) => {
    if (url.includes('/recipes/all')) return json({ result: true, recipes: LOADED });
    if (url.includes('/recipes/search')) {
      const q = new URL(url).searchParams.get('q');
      searchCalls.push(q);
      const body = { result: true, recipes: answers[q] || [], ...(searchExtra[q] || {}) };
      if (held[q])
        return new Promise((resolve) => {
          held[q] = () => resolve({ json: () => Promise.resolve(body) });
        });
      return json(body);
    }
    return json({ result: false });
  });
});

afterEach(() => {
  delete global.fetch;
});

const renderScreen = () =>
  renderWithProviders(<UserDashboardScreen navigation={{ navigate: jest.fn() }} />, {
    preloadedState: { user: { value: {} }, recipe: makeRecipeState(LOADED) },
  });

const typeSearch = (text) => fireEvent.changeText(screen.getByLabelText('Search recipes...'), text);

const shownRecipes = () =>
  screen
    .queryAllByLabelText(/^View recipe: /)
    .map((node) => node.props.accessibilityLabel.replace('View recipe: ', ''));

describe('UserDashboardScreen search', () => {
  it('finds a recipe the dashboard did not load, exact name first', async () => {
    answers.japchae = [
      recipe('s2', 'Easy Japchae', { matchRank: 2, votes: [{ username: 'a', note: 5 }] }),
      recipe('s1', 'Japchae', { matchRank: 0 }),
    ];
    await renderScreen();
    await typeSearch('japchae');

    expect(await screen.findByText('Search results')).toBeTruthy();
    await screen.findByLabelText('View recipe: Japchae');
    expect(shownRecipes().filter((n) => n.includes('Japchae'))).toEqual([
      'Japchae',
      'Easy Japchae',
    ]);
    expect(shownRecipes()).not.toContain('Golompke');
  });

  it('waits for the typing to stop before asking the server', async () => {
    await renderScreen();
    await typeSearch('ja');
    await typeSearch('jap');
    await typeSearch('japc');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    expect(searchCalls).toEqual(['japc']);
  });

  it('never shows the answer to an older query', async () => {
    held.jap = true;
    answers.jap = [recipe('old', 'Old Jap Answer', { matchRank: 1 })];
    answers.japchae = [recipe('new', 'Japchae', { matchRank: 0 })];
    await renderScreen();

    await typeSearch('jap');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    await typeSearch('japchae');
    await screen.findByLabelText('View recipe: Japchae');

    await act(async () => {
      held.jap();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(shownRecipes()).not.toContain('Old Jap Answer');
    expect(shownRecipes()).toContain('Japchae');
  });

  it('loads the recently viewed recipes with the token in the header, not the URL', async () => {
    await renderWithProviders(<UserDashboardScreen navigation={{ navigate: jest.fn() }} />, {
      preloadedState: {
        user: { value: { token: 'session-token' } },
        recipe: makeRecipeState(LOADED),
      },
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    const call = global.fetch.mock.calls.find(([url]) => url.includes('/users/me/last-viewed'));
    expect(call).toBeTruthy();
    expect(call[0]).not.toContain('session-token');
    expect(call[1].headers.Authorization).toBe('Bearer session-token');
  });

  it('reports a refused session and shows no message of its own', async () => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    answers.tatin = [recipe('s1', 'Tarte Tatin', { matchRank: 0 })];
    searchExtra.tatin = { isLogged: false };
    const user = { _id: 'u1', token: 'tok-1', username: 'cook' };
    await renderWithProviders(<UserDashboardScreen navigation={{ navigate: jest.fn() }} />, {
      preloadedState: {
        user: { value: user },
        recipe: makeRecipeState(LOADED, { catalogKey: catalogKey(user) }),
      },
    });
    await typeSearch('tatin');

    await waitFor(() =>
      expect(onRefused).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false }),
    );
    // The guest answer never shows.
    expect(shownRecipes()).toEqual([]);
    expect(screen.queryByText(/session has expired/)).toBeNull();
  });

  it('does not search with one letter', async () => {
    await renderScreen();
    await typeSearch('j');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    expect(searchCalls).toEqual([]);
  });
});
