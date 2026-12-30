// A call of the comments ends even when no answer comes: the button that sent
// it is given back.
import {
  addComment,
  answeredCommentCalls,
  downvoteComment,
  editComment,
  fetchCommentsBy,
  removeComment,
  upvoteComment,
} from '../../modules/commentsApi';
import { REQUEST_TIMEOUT_MS } from '../../modules/withTimeout';
import { makeResponse, mockFetchJson } from '../mocks/api';

const token = 'tok';
const list = (...ids) => ({ result: true, commentsByAuthor: ids });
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

describe('fetchCommentsBy', () => {
  it('asks again when a comment was written while the answer was on its way', async () => {
    let answerFirst;
    global.fetch.mockImplementationOnce(
      () => new Promise((resolve) => (answerFirst = () => resolve(makeResponse(list('old'))))),
    );
    const asked = fetchCommentsBy('alex');
    mockFetchJson({ result: true });
    await editComment({ token, commentId: 'c1', message: 'Tasty' });
    global.fetch.mockResolvedValueOnce(makeResponse(list('new')));
    answerFirst();
    expect(await asked).toEqual(list('new'));
  });

  it('gives up on an answer that does not come', async () => {
    jest.useFakeTimers();
    global.fetch.mockImplementationOnce(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () =>
            reject(new TypeError('Fetch request has been canceled')),
          );
        }),
    );
    const outcome = expect(fetchCommentsBy('alex')).rejects.toThrow('canceled');
    jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);
    await outcome;
  });
});
