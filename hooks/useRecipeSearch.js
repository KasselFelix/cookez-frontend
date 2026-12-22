// useRecipeSearch — the Dashboard's server search by name,
// debounced; an answer to an older query never shows.
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

import addressIp from '../modules/addressIp';
import { authHeaders } from '../modules/authHeaders';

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
  // Signed in, the server leaves out what the saved allergies and diets exclude.
  const token = useSelector((state) => state.user.value?.token ?? null);

  useEffect(() => {
    if (!isSearching) {
      setSearchResults([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `${addressIp}/recipes/search?q=${encodeURIComponent(trimmedQuery)}&limit=50`,
          { headers: authHeaders(token), signal: controller.signal },
        );
        const data = await response.json();
        if (!controller.signal.aborted) {
          setSearchResults(data?.result && Array.isArray(data.recipes) ? data.recipes : []);
        }
      } catch (error) {
        if (error?.name !== 'AbortError') {
          console.error('useRecipeSearch:', error?.message);
          // Never leave the previous query's results under the new one.
          setSearchResults([]);
        }
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isSearching, trimmedQuery, token]);

  return { isSearching, searchResults };
}
