import { useState } from 'react';

import { FIRST_THREADS, PAGE_SIZE, threadsOf } from '../modules/commentThreads';

/**
 * What is on screen of a list of comments: the first threads, their replies
 * folded, then ten more of either at each request.
 *
 * @param {object[] | undefined} comments the flat list, the same array while
 *   it does not change
 */
export default function useCommentThreads(comments) {
  // Worked out while rendering, from what was shown just before: that is what
  // keeps each line in place after a vote (modules/commentThreads.js).
  const [shown, setShown] = useState(null);
  const current = threadsOf(comments, shown);
  if (current !== shown) setShown(current);

  const [threadsShown, setThreadsShown] = useState(FIRST_THREADS);
  // Number of replies shown, by thread; a thread that is not there is folded.
  const [repliesShown, setRepliesShown] = useState({});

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
