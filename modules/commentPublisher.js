// commentPublisher — publishes one comment, however many attempts it takes.
//
// An attempt without an answer says nothing of the comment: the network may
// have dropped before the server had it, or right after. Sent again as it is,
// it could be there twice. So the next attempt looks for it among the comments
// of the recipe first, and sends nothing while they cannot be read.
import { addComment, editComment } from './commentsApi';
import { fetchRecipeDetail } from './recipesApi';
import { withTimeout } from './withTimeout';

// How far the clock of the phone may be from the server's.
const CLOCK_GAP_MS = 5 * 60 * 1000;

/**
 * @param {{
 *   recipeId: string,
 *   target?: object,
 *   comments?: (object | string)[],
 * }} place `target`: the comment answered, none for a comment on the recipe;
 *   `comments`: those the app knows before the first attempt, or their ids;
 *   none when it does not know them
 * @returns {{
 *   send: (attempt: { token: string, username: string, message: string }) => Promise<object>,
 *   findIn: (list: { username: string, comments?: object[] }) => object | undefined,
 * }} `send`: one attempt, `{ result, comment }` as `addComment`, throws without
 *   an answer; the text may change from one to the next. `findIn`: the comment
 *   of an earlier attempt, in a list read since
 */
export default function commentPublisher({ recipeId, target, comments }) {
  const known = new Set((comments ?? []).map((comment) => String(comment?._id ?? comment)));
  const sent = new Set();
  // With nothing known, an older comment with the same text is told by its date.
  const since = comments ? null : Date.now() - CLOCK_GAP_MS;
  // Where the server puts it: a reply to a reply joins the thread, and names
  // who it answers.
  const parent = target ? String(target.parent ?? target._id) : null;
  const replyTo = target?.parent ? target.username : null;

  const isPublished = (username) => (comment) =>
    comment.username === username &&
    sent.has(comment.message) &&
    !known.has(String(comment._id)) &&
    (since === null || new Date(comment.date).getTime() >= since) &&
    (comment.parent == null ? null : String(comment.parent)) === parent &&
    (comment.replyTo ?? null) === replyTo;

  const findPublished = async ({ token, username }) => {
    const detail = await withTimeout((signal) => fetchRecipeDetail({ token, recipeId, signal }));
    if (!detail) throw new Error('the comments of the recipe could not be read');
    return detail.recipe.comments?.find(isPublished(username));
  };

  const send = async ({ token, username, message }) => {
    const published = sent.size > 0 ? await findPublished({ token, username }) : undefined;
    if (published?.message === message) return { result: true, comment: published };

    // From here on the server may hold this text, even if no answer comes.
    sent.add(message);
    if (!published) return addComment({ token, recipeId, message, replyTo: target?._id });
    const data = await editComment({ token, commentId: published._id, message });
    return data.result === true
      ? { ...data, comment: { ...published, message } }
      : { result: false };
  };

  const findIn = ({ username, comments: list }) => list?.find(isPublished(username));

  return { send, findIn };
}
