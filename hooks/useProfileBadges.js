// useProfileBadges — the user's badges from GET /users/me/badges, with their
// unlocked state. The catalog lives server-side; an empty list until the
// answer comes, and on failure (the badges tab then shows its fallback).
import { useEffect, useState } from 'react';

import addressIp from '../modules/addressIp';
import { authHeaders } from '../modules/authHeaders';
import { guardSession } from '../modules/sessionExpiry';

/**
 * @param {string|undefined} token - the signed-in user's token
 * @returns {{ key: string, label: string, unlocked: boolean }[]}
 */
export default function useProfileBadges(token) {
  const [badges, setBadges] = useState([]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await guardSession(
          token,
          fetch(`${addressIp}/users/me/badges`, {
            headers: authHeaders(token),
          }),
        );
        const data = await res.json();
        if (!cancelled && data.result) {
          setBadges(data.badges || []);
        }
      } catch {
        // Silent: the tab falls back to the known badges, all locked.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return badges;
}
