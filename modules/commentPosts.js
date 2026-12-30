// The posts of the comments tab, worked out from what the user wrote
// (`state.comment.value.comments`): one per recipe, with my reviews under it.
import { commentCounts } from './commentVotes';

const timeOf = (comment) => new Date(comment.date).getTime() || 0;
const byDate = (a, b) => timeOf(b) - timeOf(a);
const SORTS = {
  recent: byDate,
  // As they were when the list was loaded: a vote moves nothing under the finger.
  liked: (a, b) => (b.loadedUps ?? 0) - (a.loadedUps ?? 0) || byDate(a, b),
};

// What is left of a deleted recipe has none.
const onRecipes = (comments) => comments.filter(({ recipe }) => recipe?._id != null);

// My answers in my own threads are read there, never a second time.
function reviewsOf(comments) {
  const mine = onRecipes(comments);
  const mainIds = new Set(mine.filter(({ parent }) => parent == null).map(({ _id }) => _id));
  return mine.filter(({ parent }) => parent == null || !mainIds.has(parent));
}

/**
 * @typedef {{ recipe: object, threads: import('./commentThreads').Thread[] }} Post
 *   a recipe, and each review of mine on it with the replies it got
 */

/**
 * One post per recipe, in the order of its first review: the latest, or the
 * most liked. The reviews of a post are in the same order.
 *
 * @param {object[]} comments
 * @param {'recent' | 'liked'} sort
 * @returns {Post[]}
 */
export function postsOf(comments, sort) {
  const posts = new Map();
  for (const comment of reviewsOf(comments).sort(SORTS[sort])) {
    const { recipe, replies = [] } = comment;
    if (!posts.has(recipe._id)) posts.set(recipe._id, { recipe, threads: [] });
    posts.get(recipe._id).threads.push({ comment, replies });
  }
  return [...posts.values()];
}

/**
 * The likes received on everything the user wrote, answers in their own
 * threads included.
 *
 * @param {object[]} comments
 * @returns {number}
 */
export const likesOf = (comments) =>
  onRecipes(comments).reduce((total, comment) => total + commentCounts(comment).up, 0);
