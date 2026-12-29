// withTimeout — gives up on a request that stays without an answer.
//
// fetch has no limit of its own: when the connection dies on the way, the
// button that waits for the answer would turn for ever.

/** Leaves its time to a server that wakes up. */
export const REQUEST_TIMEOUT_MS = 20 * 1000;

/**
 * @template T
 * @param {(signal: AbortSignal) => Promise<T>} request sends the request with
 *   this signal and reads its answer
 * @returns {Promise<T>} rejects once the limit is reached
 */
export async function withTimeout(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await request(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}
