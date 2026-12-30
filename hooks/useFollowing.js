import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';

import { fetchFollowing } from '../modules/followingApi';

/**
 * The accounts the user follows, loaded the first time they are needed. A
 * failure stays silent: they are asked for again the next time.
 *
 * @param {boolean} isNeeded
 * @returns {{ username: string, image: string | null }[]} empty until loaded
 */
export default function useFollowing(isNeeded) {
  const token = useSelector((state) => state.user.value.token);
  const [following, setFollowing] = useState([]);
  const isAsked = useRef(false);

  useEffect(() => {
    if (!isNeeded || !token || isAsked.current) return;
    isAsked.current = true;
    fetchFollowing(token).then(setFollowing, () => {
      isAsked.current = false;
    });
  }, [isNeeded, token]);

  return following;
}
