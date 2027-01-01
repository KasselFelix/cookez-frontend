import React from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeRecipeState } from '../factories/recipe';
import { updateUserInStore } from '../../reducers/user';
import { filtersKey } from '../../modules/userFilters';

// Mock the three external collaborators so we drive each terminal state.
jest.mock('../../modules/recipesApi', () => {
  class ApiError extends Error {
    constructor(message, { status } = {}) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }
  return { __esModule: true, ApiError, fetchRecipeResult: jest.fn() };
});
jest.mock('../../hooks/useConnectivity', () => ({ useConnectivity: jest.fn() }));
jest.mock('../../modules/recipeCache', () => ({
  getCachedResult: jest.fn(),
  setCachedResult: jest.fn(),
  makeCacheKey: jest.fn(() => 'k'),
}));

import ResultScreen from '../../screens/ResultScreen';
import { fetchRecipeResult, ApiError } from '../../modules/recipesApi';
import { useConnectivity } from '../../hooks/useConnectivity';
import { getCachedResult, setCachedResult } from '../../modules/recipeCache';

const preloadedState = {
  user: { value: {} },
  ingredient: {
    value: [{ data: { _id: 'ing1', display_name: 'apple', g_per_serving: 100, unit: 'g' } }],
  },
  recipeFilters: { value: { selectedTags: [], selectedOrigins: [], currentServings: 1 } },
  recipe: makeRecipeState(),
};
const nav = { navigate: jest.fn() };
const renderScreen = () =>
  renderWithProviders(<ResultScreen navigation={nav} />, { preloadedState, withNavigation: false });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ResultScreen error states', () => {
  it('shows ErrorScreen (not OfflineScreen) on a server 500 while online', async () => {
    useConnectivity.mockReturnValue({ isConnected: true, isInternetReachable: true });
    fetchRecipeResult.mockRejectedValue(new ApiError('boom', { status: 500 }));
    getCachedResult.mockResolvedValue(null);
    await renderScreen();
    expect(await screen.findByTestId('result-error-screen')).toBeTruthy();
    expect(screen.queryByTestId('result-offline-screen')).toBeNull();
  });

  it('shows OfflineScreen when genuinely offline with no cache', async () => {
    useConnectivity.mockReturnValue({ isConnected: false, isInternetReachable: false });
    getCachedResult.mockResolvedValue(null);
    await renderScreen();
    expect(await screen.findByTestId('result-offline-screen')).toBeTruthy();
  });

  it('falls back to stale cache on a server error when a cache exists', async () => {
    useConnectivity.mockReturnValue({ isConnected: true, isInternetReachable: true });
    fetchRecipeResult.mockRejectedValue(new ApiError('boom', { status: 500 }));
    getCachedResult.mockResolvedValue({
      data: { recipes: [{ _id: 'r1', name: 'Cached Dish' }] },
      stale: true,
    });
    await renderScreen();
    expect(await screen.findByText('Cached Dish')).toBeTruthy();
    expect(screen.queryByTestId('result-error-screen')).toBeNull();
  });

  it('shows ErrorScreen after the 15s timeout when the request hangs (online)', async () => {
    jest.useFakeTimers();
    useConnectivity.mockReturnValue({ isConnected: true, isInternetReachable: true });
    getCachedResult.mockResolvedValue(null);
    // Hang until aborted, then reject as AbortError — faithful to a real fetch.
    fetchRecipeResult.mockImplementation(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => {
            const e = new Error('Aborted');
            e.name = 'AbortError';
            reject(e);
          });
        }),
    );
    await renderScreen();
    await jest.advanceTimersByTimeAsync(15000);
    expect(await screen.findByTestId('result-error-screen')).toBeTruthy();
    jest.useRealTimers(); // assert BEFORE restoring real timers (avoids flake)
  });

  it('re-fetches when Retry is pressed (online recovery)', async () => {
    useConnectivity.mockReturnValue({ isConnected: true, isInternetReachable: true });
    getCachedResult.mockResolvedValue(null);
    // 1st call fails (500 -> ErrorScreen); after Retry, 2nd call succeeds.
    fetchRecipeResult
      .mockRejectedValueOnce(new ApiError('boom', { status: 500 }))
      .mockResolvedValueOnce({ result: true, recipes: [{ _id: 'r9', name: 'Recovered Dish' }] });
    await renderScreen();
    // The retry CTA of ErrorScreen (the result list also has a back button).
    const errorScreen = await screen.findByTestId('result-error-screen');
    const retry = within(errorScreen).getByRole('button');
    await fireEvent.press(retry);
    expect(await screen.findByText('Recovered Dish')).toBeTruthy();
    expect(screen.queryByTestId('result-error-screen')).toBeNull();
  });
});

describe('ResultScreen back button', () => {
  it('goes back to the Recap that opened it instead of pushing a second one', async () => {
    useConnectivity.mockReturnValue({ isConnected: true, isInternetReachable: true });
    getCachedResult.mockResolvedValue(null);
    fetchRecipeResult.mockResolvedValue({ result: true, recipes: [{ _id: 'r1', name: 'Dish' }] });
    const navigation = { navigate: jest.fn(), popTo: jest.fn() };
    await renderWithProviders(<ResultScreen navigation={navigation} />, {
      preloadedState,
      withNavigation: false,
    });
    await screen.findByText('Dish');

    await fireEvent.press(screen.getByTestId('result-back'));
    expect(navigation.popTo).toHaveBeenCalledWith('Recap');
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});

describe('ResultScreen diets', () => {
  const USER = {
    _id: 'u1',
    token: 'tok-1',
    dietRestrictions: ['no_pork', 'gluten_free', 'vegan'],
    settings: { allergy: [] },
  };

  it('sends the known diets in the body and the cache key, and asks again only when they change', async () => {
    useConnectivity.mockReturnValue({ isConnected: true, isInternetReachable: true });
    getCachedResult.mockResolvedValue(null);
    fetchRecipeResult.mockResolvedValue({ result: true, recipes: [{ _id: 'r1', name: 'Dish' }] });
    const { store, rerender } = await renderWithProviders(<ResultScreen navigation={nav} />, {
      preloadedState: { ...preloadedState, user: { value: USER } },
      withNavigation: false,
    });
    await screen.findByText('Dish');
    expect(fetchRecipeResult).toHaveBeenCalledTimes(1);
    expect(fetchRecipeResult.mock.calls[0][0].diets).toEqual(['gluten_free', 'no_pork']);
    expect(setCachedResult.mock.calls[0][0].diets).toEqual(['gluten_free', 'no_pork']);
    // RecipeScreen trusts the marks of a result only for the same filters.
    const markedFor = () => store.getState().recipe.value[0]._filtersKey;
    expect(markedFor()).toBe(filtersKey(store.getState().user.value));

    // A new render, and a new user object with the same diets: no request.
    await rerender(<ResultScreen navigation={nav} />);
    await act(async () =>
      store.dispatch(updateUserInStore({ dietRestrictions: ['gluten_free', 'no_pork'] })),
    );
    expect(fetchRecipeResult).toHaveBeenCalledTimes(1);

    await act(async () => store.dispatch(updateUserInStore({ dietRestrictions: ['no_meat'] })));
    await waitFor(() => expect(fetchRecipeResult).toHaveBeenCalledTimes(2));
    expect(fetchRecipeResult.mock.calls[1][0].diets).toEqual(['no_meat']);
    await waitFor(() => expect(markedFor()).toBe(filtersKey(store.getState().user.value)));
  });
});
