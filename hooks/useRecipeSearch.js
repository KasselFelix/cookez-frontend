// useRecipeSearch — the Dashboard's server search by name,
// debounced; an answer to an older query never shows.
//
// Signed in, the server leaves out what the saved allergies and diets exclude:
// a change of user or of those filters (catalogKey) asks again for the query
// on screen. A session the server no longer knows signs out (searchRecipes):
// nothing changes here meanwhile.
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

import { catalogKey } from '../modules/catalogLoad';
import { searchRecipes } from '../modules/recipesApi';

// The search runs on the server from this many characters: the dashboard only
// holds the 200 most recent recipes, the catalog has thousands.
export const SEARCH_MIN_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 250;

/**
 * @param {string} query - the raw text of the search field
 * @returns {{ isSearching: boolean, searchResults: object[] }}
 */
export default function useRecipeSearch(query) {
  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length >= SEARCH_MIN_LENGTH;
  const [searchResults, setSearchResults] = useState([]);
  const token = useSelector((state) => state.user.value?.token ?? null);
  // A string: a new user object with the same filters asks nothing.
  const userKey = useSelector((state) => catalogKey(state.user.value));

  useEffect(() => {
    if (!isSearching) {
      setSearchResults([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await searchRecipes({
          token,
          query: trimmedQuery,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setSearchResults(data?.result && Array.isArray(data.recipes) ? data.recipes : []);
      } catch (error) {
        // A failure of a query left meanwhile says nothing about the new one.
        if (controller.signal.aborted || error?.name === 'AbortError') return;
        console.error('useRecipeSearch:', error?.message);
        // Never leave the previous query's results under the new one.
        setSearchResults([]);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isSearching, trimmedQuery, token, userKey]);

  return { isSearching, searchResults };
}
