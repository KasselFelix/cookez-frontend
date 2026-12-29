import { useState } from 'react';

import { FIRST_THREADS, PAGE_SIZE, linesToShow, threadsOf } from '../modules/commentThreads';

/**
 * What is on screen of a list of comments: the first threads, their replies
 * folded, then ten more of either at each request.
 *
 * @param {object[] | undefined} comments the flat list, the same array while
 *   it does not change
 * @param {string | null} [revealId] a comment to unfold the list up to, once,
 *   as soon as the list has it: the user may fold its thread again
 */
export default function useCommentThreads(comments, revealId = null) {
  // Worked out while rendering, from what was shown just before: that is what
  // keeps each line in place after a vote (modules/commentThreads.js).
  const [shown, setShown] = useState(null);
  const current = threadsOf(comments, shown);
  if (current !== shown) setShown(current);

  const [threadsShown, setThreadsShown] = useState(FIRST_THREADS);
  // Number of replies shown, by thread; a thread that is not there is folded.
  const [repliesShown, setRepliesShown] = useState({});

  const [revealed, setRevealed] = useState(null);
  const lines = revealId && revealId !== revealed ? linesToShow(current.threads, revealId) : null;
  if (lines) {
    setRevealed(revealId);
    setThreadsShown(Math.max(threadsShown, lines.threads));
    setRepliesShown({
      ...repliesShown,
      [lines.threadId]: Math.max(repliesShown[lines.threadId] ?? 0, lines.replies),
    });
  }

  return {
    /** Every comment shown or not, replies included. */
    count: current.count,
    threads: current.threads.slice(0, threadsShown),
    hasMore: current.threads.length > threadsShown,
    showMore: () => setThreadsShown((shownSoFar) => shownSoFar + PAGE_SIZE),
    repliesShown,
    showReplies: (threadId) =>
      setRepliesShown((all) => ({ ...all, [threadId]: (all[threadId] ?? 0) + PAGE_SIZE })),
    hideReplies: (threadId) => setRepliesShown((all) => ({ ...all, [threadId]: 0 })),
  };
}
