// The calls of the comment threads. Each one returns the parsed body, with
// `result: false` and an `error` when the server refuses, and throws when
// there is no answer to read (network, plain text from the firewall).
import addressIp from './addressIp';
import { jsonAuthHeaders } from './authHeaders';
import { guardSession } from './sessionExpiry';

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
  return res.json();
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
  return res.json();
}
