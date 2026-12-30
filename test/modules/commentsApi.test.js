// A call of the comments ends even when no answer comes: the button that sent
// it is given back.
import {
  addComment,
  answeredCommentCalls,
  downvoteComment,
  editComment,
  removeComment,
  upvoteComment,
} from '../../modules/commentsApi';
import { REQUEST_TIMEOUT_MS } from '../../modules/withTimeout';
import { mockFetchJson } from '../mocks/api';

const token = 'tok';
const calls = [
  ['addComment', () => addComment({ token, recipeId: 'r1', message: 'Tasty' })],
  ['editComment', () => editComment({ token, commentId: 'c1', message: 'Tasty' })],
  ['removeComment', () => removeComment({ token, commentId: 'c1' })],
  ['upvoteComment', () => upvoteComment({ token, commentId: 'c1' })],
  ['downvoteComment', () => downvoteComment({ token, commentId: 'c1' })],
];

afterEach(() => jest.useRealTimers());

it.each(calls)('%s gives up on an answer that does not come', async (_name, call) => {
  jest.useFakeTimers();
  global.fetch.mockImplementationOnce(
    (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () =>
          reject(new TypeError('Fetch request has been canceled')),
        );
      }),
  );
  const before = answeredCommentCalls();
  const outcome = expect(call()).rejects.toThrow('canceled');
  jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);
  await outcome;
  expect(answeredCommentCalls()).toBe(before);
});

it.each(calls)('%s gives the body, and counts the answer', async (_name, call) => {
  mockFetchJson({ result: true, comment: { _id: 'c1' } });
  const before = answeredCommentCalls();
  expect(await call()).toEqual({ result: true, comment: { _id: 'c1' } });
  expect(answeredCommentCalls()).toBe(before + 1);
});
