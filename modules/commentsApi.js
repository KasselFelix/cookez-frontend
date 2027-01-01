// The calls about comments. Each one returns the parsed body, with
// `result: false` and an `error` when the server refuses, and throws when
// there is no answer to read (network, plain text from the firewall).
import addressIp from './addressIp';
import { authHeaders, jsonAuthHeaders } from './authHeaders';
import { guardSession } from './sessionExpiry';
import { withTimeout } from './withTimeout';

/** `error` of a call about a comment deleted since, or whose thread was. */
export const COMMENT_GONE = 'Comment not found';
/** `error` of a banned account that publishes a comment. */
export const USER_BANNED = 'User banned';

let answered = 0;

/**
 * How many of these calls the server answered so far. A recipe asked for
 * before one of them, and received after, would undo it on screen
 * (`fetchRecipeDetail`).
 *
 * @returns {number}
 */
export const answeredCommentCalls = () => answered;

/**
 * GET /comments/:username: what an account wrote, public. Asks again when a
 * comment was written here while the answer was on its way: read before it,
 * that answer would undo it on screen.
 *
 * @param {string} username
 * @returns {Promise<object>} `{ result, commentsByAuthor }`, each comment with
 *   its `recipe`; a main one with its `replies`, an answer in someone else's
 *   thread with `parentUsername`
 */
export async function fetchCommentsBy(username) {
  const written = answered;
  const data = await withTimeout(async (signal) => {
    const url = `${addressIp}/comments/${encodeURIComponent(username)}`;
    return (await fetch(url, { signal })).json();
  });
  return answered === written ? data : fetchCommentsBy(username);
}

const answerTo = (request) =>
  withTimeout(async (signal) => {
    const res = await request(signal);
    const data = await res.json();
    answered += 1;
    return data;
  });

/**
 * POST /comments/add: a comment on a recipe, or the answer to one.
 *
 * @param {{
 *   token: string,
 *   recipeId: string,
 *   message: string,
 *   replyTo?: string,
 *   submissionId?: string,
 * }} call `replyTo`: the id of the comment answered, a reply included;
 *   `submissionId`: the same one gives back the comment it already published
 * @returns {Promise<object>} `{ result, comment }`
 */
export function addComment({ token, recipeId, message, replyTo, submissionId }) {
  return answerTo((signal) =>
    guardSession(
      token,
      fetch(`${addressIp}/comments/add`, {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ message, recipe: recipeId, replyTo, submissionId }),
        signal,
      }),
    ),
  );
}

/**
 * PUT /comments/update/:commentId, for one's own comment.
 *
 * @param {{ token: string, commentId: string, message: string }} call
 * @returns {Promise<object>} `{ result, comment }`
 */
export function editComment({ token, commentId, message }) {
  return answerTo((signal) =>
    guardSession(
      token,
      fetch(`${addressIp}/comments/update/${commentId}`, {
        method: 'PUT',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ message }),
        signal,
      }),
    ),
  );
}

/**
 * DELETE /comments/delete/:commentId, for one's own comment. Its replies go
 * with it, and the answer does not name them.
 *
 * @param {{ token: string, commentId: string }} call
 * @returns {Promise<object>} `{ result, commentId }`
 */
export function removeComment({ token, commentId }) {
  return answerTo((signal) =>
    guardSession(
      token,
      fetch(`${addressIp}/comments/delete/${commentId}`, {
        method: 'DELETE',
        headers: authHeaders(token),
        signal,
      }),
    ),
  );
}

/**
 * POST /comments/upvote. A second vote the same way removes it.
 *
 * @param {{ token: string, commentId: string }} call
 * @returns {Promise<object>} `{ result, upVote, downVote, comment }`
 */
export function upvoteComment({ token, commentId }) {
  return answerTo((signal) =>
    guardSession(
      token,
      fetch(`${addressIp}/comments/upvote`, {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ _id: commentId }),
        signal,
      }),
    ),
  );
}

/** POST /comments/downvote, same call and answer as `upvoteComment`. */
export function downvoteComment({ token, commentId }) {
  return answerTo((signal) =>
    guardSession(
      token,
      fetch(`${addressIp}/comments/downvote`, {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ _id: commentId }),
        signal,
      }),
    ),
  );
}
