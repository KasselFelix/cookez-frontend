// The comment threads of a recipe, worked out from the flat list the store
// keeps (`state.recipe.value[].comments`), where replies sit among the
// comments. A thread has one level: a reply to a reply carries the same
// `parent` as the reply it answers. A server older than the replies sends no
// `parent`: every comment is then a main one.
import { commentCounts } from './commentVotes';

/** Main comments shown when a recipe opens. */
export const FIRST_THREADS = 3;
/** Main comments, or replies of a thread, that each "show more" adds. */
export const PAGE_SIZE = 10;

const timeOf = (comment) => new Date(comment.date).getTime() || 0;
const scoreOf = (comment) => {
  const { up, down } = commentCounts(comment);
  return up - down;
};

/**
 * @typedef {{ comment: object, replies: object[] }} Thread
 * @typedef {{ comments: object[], threads: Thread[], count: number }} Threads
 */

/**
 * Whether the comments of a recipe are there. One opened from a profile holds
 * bare ids, or nothing, until it is loaded: that is not a recipe without
 * comments.
 *
 * @param {object[] | string[] | undefined} comments
 * @returns {boolean}
 */
export const areCommentsLoaded = (comments) =>
  Array.isArray(comments) && comments.every((comment) => comment?._id != null);

/**
 * Groups the comments of a recipe by thread: main comments by score then from
 * the latest, replies from the oldest. A reply whose main comment is gone is
 * left out, in `count` too.
 *
 * With `previous`, what this function gave for the list shown so far, a line
 * never moves under the finger: a vote, an edit or a deletion keeps the order,
 * and a comment just published goes first. A list loaded again is sorted anew.
 *
 * @param {object[]} comments
 * @param {Threads | null} [previous]
 * @returns {Threads}
 */
export function threadsOf(comments, previous = null) {
  if (previous && previous.comments === comments) return previous;

  // A recipe not loaded yet may hold bare comment ids.
  const list = Array.isArray(comments) ? comments.filter((comment) => comment?._id != null) : [];
  const mainComments = list.filter((comment) => comment.parent == null);
  const repliesById = new Map(mainComments.map((comment) => [String(comment._id), []]));
  for (const comment of list) {
    if (comment.parent != null) repliesById.get(String(comment.parent))?.push(comment);
  }

  const places = placesShown(list, previous);
  // Without a place yet, a comment goes before those that have one.
  const placeOf = (comment) => places.get(String(comment._id)) ?? -1;
  mainComments.sort(
    (a, b) => placeOf(a) - placeOf(b) || scoreOf(b) - scoreOf(a) || timeOf(b) - timeOf(a),
  );

  const threads = mainComments.map((comment) => ({
    comment,
    replies: repliesById.get(String(comment._id)).sort((a, b) => timeOf(a) - timeOf(b)),
  }));
  const count = threads.reduce((total, { replies }) => total + 1 + replies.length, 0);
  return { comments, threads, count };
}

// The place of each main comment on screen, or none when the list was loaded
// again. The slice replaces only the comment it changes, so a vote, an edit, a
// deletion or an addition leaves the other objects as they were; a response of
// the server is made of new objects only.
function placesShown(list, previous) {
  const shown = new Set(previous?.comments);
  if (!list.some((comment) => shown.has(comment))) return new Map();
  return new Map(previous.threads.map(({ comment }, index) => [String(comment._id), index]));
}

// The fewest lines that reach `position`, by whole pages after the first ones.
const pagesUpTo = (position, first) =>
  first + Math.ceil(Math.max(0, position - first) / PAGE_SIZE) * PAGE_SIZE;

/**
 * What to unfold for a comment to be on screen: how many threads to show, the
 * thread it belongs to and how many of its replies (0 for a main comment).
 *
 * @param {Thread[]} threads in the order shown
 * @param {string} commentId
 * @returns {{ threads: number, threadId: string, replies: number } | null}
 *   null when the comment is not in the threads
 */
export function linesToShow(threads, commentId) {
  const isTarget = (comment) => String(comment._id) === String(commentId);
  const index = threads.findIndex(
    ({ comment, replies }) => isTarget(comment) || replies.some(isTarget),
  );
  if (index < 0) return null;
  const { comment, replies } = threads[index];
  return {
    threads: pagesUpTo(index + 1, FIRST_THREADS),
    threadId: String(comment._id),
    replies: pagesUpTo(replies.findIndex(isTarget) + 1, 0),
  };
}
