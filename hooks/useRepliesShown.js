import { useState } from 'react';

import { PAGE_SIZE, linesToShow } from '../modules/commentThreads';

/**
 * How many replies each thread shows: none at first, then ten more at each
 * request.
 *
 * @param {import('../modules/commentThreads').Thread[]} threads
 * @param {string | null} [revealId] a comment to unfold its thread up to, once,
 *   as soon as the threads have it: the user may fold it again
 * @returns {{
 *   repliesShown: Record<string, number>,
 *   showReplies: (threadId: string) => void,
 *   hideReplies: (threadId: string) => void,
 *   unfolded: { threads: number } | null,
 * }} `unfolded`: while `revealId` is being unfolded, how many threads are
 *   needed to reach it
 */
export default function useRepliesShown(threads, revealId = null) {
  // By thread; one that is not there is folded.
  const [repliesShown, setRepliesShown] = useState({});
  const [revealed, setRevealed] = useState(null);

  const unfolded = revealId && revealId !== revealed ? linesToShow(threads, revealId) : null;
  if (unfolded) {
    const { threadId, replies } = unfolded;
    setRevealed(revealId);
    setRepliesShown({
      ...repliesShown,
      [threadId]: Math.max(repliesShown[threadId] ?? 0, replies),
    });
  }

  return {
    repliesShown,
    showReplies: (threadId) =>
      setRepliesShown((all) => ({ ...all, [threadId]: (all[threadId] ?? 0) + PAGE_SIZE })),
    hideReplies: (threadId) => setRepliesShown((all) => ({ ...all, [threadId]: 0 })),
    unfolded,
  };
}
