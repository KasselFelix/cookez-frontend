// commentPublisher — publishes one comment, however many attempts it takes.
//
// An attempt without an answer says nothing of the comment: the network may
// have dropped before the server had it, or right after. Sent again as it is,
// it could be there twice. So the next attempt looks for it among the comments
// of the recipe first, and sends nothing while they cannot be read. The server
// may also write it after that reading: every attempt carries the same
// `submissionId`, for which it keeps one comment only.
import { addComment, editComment } from './commentsApi';
import { fetchRecipeDetail } from './recipesApi';
import { withTimeout } from './withTimeout';

// How far the clock of the phone may be from the server's.
const CLOCK_GAP_MS = 5 * 60 * 1000;

// Tells the comments of one account apart, nothing more: it need not be secret.
const randomPart = () => Math.random().toString(36).slice(2, 12).padEnd(10, '0');
const newSubmissionId = () => `${Date.now().toString(36)}-${randomPart()}${randomPart()}`;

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
  const submissionId = newSubmissionId();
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
    let published = sent.size > 0 ? await findPublished({ token, username }) : undefined;

    // From here on the server may hold this text, even if no answer comes.
    sent.add(message);
    if (!published) {
      const data = await addComment({
        token,
        recipeId,
        message,
        replyTo: target?._id,
        submissionId,
      });
      if (data.result !== true) return data;
      // That of an earlier attempt, written since, may have an older text.
      published = data.comment;
    }
    if (published.message === message) return { result: true, comment: published };

    const data = await editComment({ token, commentId: published._id, message });
    if (data.result !== true) return { result: false };
    return { ...data, comment: { ...published, message, mentions: data.comment.mentions } };
  };

  const findIn = ({ username, comments: list }) => list?.find(isPublished(username));

  return { send, findIn };
}
