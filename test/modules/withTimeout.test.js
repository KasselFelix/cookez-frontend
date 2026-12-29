// A request without an answer is given up on, and one that answered leaves no
// timer behind.
import { REQUEST_TIMEOUT_MS, withTimeout } from '../../modules/withTimeout';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('aborts a request that stays without an answer', async () => {
  const request = jest.fn(
    (signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new TypeError('Fetch request canceled')));
      }),
  );
  const answer = withTimeout(request);
  const outcome = expect(answer).rejects.toThrow('Fetch request canceled');
  jest.advanceTimersByTime(REQUEST_TIMEOUT_MS - 1);
  expect(request.mock.calls[0][0].aborted).toBe(false);
  jest.advanceTimersByTime(1);
  expect(request.mock.calls[0][0].aborted).toBe(true);
  await outcome;
});

it.each([
  ['answers', () => Promise.resolve('data'), (answer) => expect(answer).resolves.toBe('data')],
  [
    'fails',
    () => Promise.reject(new TypeError('Network request failed')),
    (answer) => expect(answer).rejects.toThrow('Network request failed'),
  ],
])('gives what the request %s, and stops counting', async (_label, request, check) => {
  await check(withTimeout(request));
  expect(jest.getTimerCount()).toBe(0);
});
