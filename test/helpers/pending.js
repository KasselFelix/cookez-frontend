// expectPending: a call abandoned on a refused session (guardSession,
// modules/sessionExpiry.js) returns a promise that never settles. This checks
// that it is still pending once everything queued so far has run.
//
// The wait uses the real setImmediate of Node's `timers` module: Jest's fake
// timers replace the global one only, so a test on fake timers does not hang.
const { setImmediate: realSetImmediate } = jest.requireActual('timers');

/**
 * @param {Promise<unknown>} promise
 * @returns {Promise<void>}
 */
export async function expectPending(promise) {
  const PENDING = Symbol('pending');
  const settled = promise.then(
    () => 'resolved',
    () => 'rejected',
  );
  // A few turns: the refusal check reads the response body asynchronously.
  const later = (async () => {
    for (let turn = 0; turn < 5; turn += 1) {
      await new Promise((resolve) => realSetImmediate(resolve));
    }
    return PENDING;
  })();
  expect(await Promise.race([settled, later])).toBe(PENDING);
}
