// The calls of the comment threads. Each one returns the parsed body, with
// `result: false` and an `error` when the server refuses, and throws when
// there is no answer to read (network, plain text from the firewall).
import addressIp from './addressIp';
import { authHeaders, jsonAuthHeaders } from './authHeaders';
import { guardSession } from './sessionExpiry';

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

async function read(res) {
  const data = await res.json();
  answered += 1;
  return data;
}

/**
 * POST /comments/add: a comment on a recipe, or the answer to one.
 *
 * @param {{
 *   token: string,
 *   recipeId: string,
 *   message: string,
 *   replyTo?: string,
 * }} call `replyTo`: the id of the comment answered, a reply included
 * @returns {Promise<object>} `{ result, comment }`
 */
export async function addComment({ token, recipeId, message, replyTo }) {
  const res = await guardSession(
    token,
    fetch(`${addressIp}/comments/add`, {
      method: 'POST',
      headers: jsonAuthHeaders(token),
      body: JSON.stringify({ message, recipe: recipeId, replyTo }),
    }),
  );
  return read(res);
}

/**
 * PUT /comments/update/:commentId, for one's own comment.
 *
 * @param {{ token: string, commentId: string, message: string }} call
 * @returns {Promise<object>} `{ result, comment }`
 */
export async function editComment({ token, commentId, message }) {
  const res = await guardSession(
    token,
    fetch(`${addressIp}/comments/update/${commentId}`, {
      method: 'PUT',
      headers: jsonAuthHeaders(token),
      body: JSON.stringify({ message }),
    }),
  );
  return read(res);
}

/**
 * DELETE /comments/delete/:commentId, for one's own comment. Its replies go
 * with it, and the answer does not name them.
 *
 * @param {{ token: string, commentId: string }} call
 * @returns {Promise<object>} `{ result, commentId }`
 */
export async function removeComment({ token, commentId }) {
  const res = await guardSession(
    token,
    fetch(`${addressIp}/comments/delete/${commentId}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),
  );
  return read(res);
}

/**
 * POST /comments/upvote. A second vote the same way removes it.
 *
 * @param {{ token: string, commentId: string }} call
 * @returns {Promise<object>} `{ result, upVote, downVote, comment }`
 */
export async function upvoteComment({ token, commentId }) {
  const res = await guardSession(
    token,
    fetch(`${addressIp}/comments/upvote`, {
      method: 'POST',
      headers: jsonAuthHeaders(token),
      body: JSON.stringify({ _id: commentId }),
    }),
  );
  return read(res);
}

/** POST /comments/downvote, same call and answer as `upvoteComment`. */
export async function downvoteComment({ token, commentId }) {
  const res = await guardSession(
    token,
    fetch(`${addressIp}/comments/downvote`, {
      method: 'POST',
      headers: jsonAuthHeaders(token),
      body: JSON.stringify({ _id: commentId }),
    }),
  );
  return read(res);
}
