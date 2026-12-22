// useRecipeSearch — the Dashboard's server search by name,
// debounced; an answer to an older query never shows.
//
// Signed in, the server leaves out what the saved allergies and diets exclude:
// a change of user or of those filters (catalogKey) asks again for the query
// on screen.
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

import addressIp from '../modules/addressIp';
import { authHeaders } from '../modules/authHeaders';
import { catalogKey } from '../modules/catalogLoad';

// The search runs on the server from this many characters: the dashboard only
// holds the 200 most recent recipes, the catalog has thousands.
export const SEARCH_MIN_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 250;

/**
 * @param {string} query - the raw text of the search field
 * @returns {{ isSearching: boolean, searchResults: object[], sessionExpired: boolean }}
 */
export default function useRecipeSearch(query) {
  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length >= SEARCH_MIN_LENGTH;
  const [searchResults, setSearchResults] = useState([]);
  // The last search failed because the server no longer knows the session.
  const [sessionExpired, setSessionExpired] = useState(false);
  const token = useSelector((state) => state.user.value?.token ?? null);
  // A string: a new user object with the same filters asks nothing.
  const userKey = useSelector((state) => catalogKey(state.user.value));

  useEffect(() => {
    if (!isSearching) {
      setSearchResults([]);
      setSessionExpired(false);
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
        if (controller.signal.aborted) return;
        // The server did not know the token and answered as to a guest: the
        // results may hold what the user's filters exclude. Absent (a server
        // not yet updated), they show as before.
        const expired = Boolean(token) && data?.isLogged === false;
        setSessionExpired(expired);
        if (expired) {
          setSearchResults([]);
          return;
        }
        setSearchResults(data?.result && Array.isArray(data.recipes) ? data.recipes : []);
      } catch (error) {
        if (error?.name !== 'AbortError') {
          console.error('useRecipeSearch:', error?.message);
          // Never leave the previous query's results under the new one.
          setSearchResults([]);
          setSessionExpired(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isSearching, trimmedQuery, token, userKey]);

  return { isSearching, searchResults, sessionExpired: isSearching && sessionExpired };
}
