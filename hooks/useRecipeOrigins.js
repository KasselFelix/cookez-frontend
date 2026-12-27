// useRecipeOrigins — every origin of the database, for the Dashboard filters.
//
// The catalog the app boots with holds only the 200 most recent recipes, so
// the origins it shows miss older ones. GET /recipes/origins lists them all; it
// is asked the first time the panel opens, again at the next opening if it
// failed, and the catalog's origins stand in meanwhile. An origin already
// chosen stays in the list, so it can always be cleared.
import { useEffect, useMemo, useState } from 'react';

import { fetchOrigins } from '../modules/recipesApi';

const isOrigin = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * @param {{
 *   active: boolean,
 *   fallback: string[],
 *   selected: string[],
 * }} options - `active` while the filters panel is open; `fallback` the
 *   origins of the loaded catalog; `selected` the required and excluded ones
 * @returns {string[]} distinct origins, unsorted (the panel sorts its labels)
 */
export default function useRecipeOrigins({ active, fallback, selected }) {
  const [origins, setOrigins] = useState(null);
  const loaded = origins !== null;

  useEffect(() => {
    if (!active || loaded) return undefined;
    const controller = new AbortController();
    const load = async () => {
      try {
        const data = await fetchOrigins({ signal: controller.signal });
        if (controller.signal.aborted) return;
        if (data?.result && Array.isArray(data.origins)) {
          setOrigins(data.origins.filter(isOrigin));
        }
      } catch (error) {
        // Cancelled by the closing panel: on a phone, not always an AbortError.
        if (!controller.signal.aborted) console.error('useRecipeOrigins:', error?.message);
      }
    };
    load();
    return () => controller.abort();
  }, [active, loaded]);

  return useMemo(
    () => [...new Set([...(origins ?? fallback), ...selected].filter(isOrigin))],
    [origins, fallback, selected],
  );
}
