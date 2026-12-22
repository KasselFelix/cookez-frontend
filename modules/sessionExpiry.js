// sessionExpiry — the one place that recognises a session the server refused,
// and hands it to the handler that signs the user out.
//
// A sign-in on another device replaces the token: from then on, every call
// this phone makes with the old one is refused. Every call that sends the
// token goes through `guardSession` (test/security/authHeader.test.js checks
// it), so the first refusal signs out, wherever it happens, invisible calls
// included (notification count, recently viewed).
//
// A refusal is one of two answers to a call that sent a token:
// - a 401 whose JSON body is the back's own `{ result: false, error: <string> }`.
//   A 401 from something in between (Vercel protection of a preview, a proxy,
//   a Wi-Fi portal) is an HTML page: not a refusal, the screen keeps its error;
// - `isLogged: false` from one of the three routes open to guests
//   (`refusedAsGuest`): the server did not know the token and answered as to
//   a guest.

let handler = null;
// A refusal reported before the handler was set (at startup), handed to it
// when it comes.
let pending = null;

/**
 * Whether a response is the server refusing the session: a 401 with the
 * back's error body. Reads a clone, so the caller can still read the body.
 *
 * @param {Response} response
 * @returns {Promise<boolean>}
 */
export async function isSessionRefusal(response) {
  if (response?.status !== 401) return false;
  try {
    const body = await response.clone().json();
    return body?.result === false && typeof body.error === 'string';
  } catch {
    return false;
  }
}

/**
 * Reports that the server refused `token`. Without a token (a guest call),
 * nothing happens: there is no session to end.
 *
 * @param {string | null | undefined} token - the token the refused call sent
 * @param {{ atStartup?: boolean }} [options] - `atStartup`: the stored token,
 *   refused by GET /users/me before any user is in the store
 */
export function reportRefusedToken(token, { atStartup = false } = {}) {
  if (!token) return;
  const refusal = { token, atStartup };
  if (handler) handler(refusal);
  else pending = refusal;
}

/**
 * Sets the one handler of refusals (SessionExpiryHandler). A refusal reported
 * before it is handed to it at once.
 *
 * @param {(refusal: { token: string, atStartup: boolean }) => void} next
 * @returns {() => void} removes this handler
 */
export function setSessionExpiryHandler(next) {
  handler = next;
  if (pending) {
    const refusal = pending;
    pending = null;
    next(refusal);
  }
  return () => {
    if (handler === next) handler = null;
  };
}

/** Forgets the handler and any pending refusal (tests). */
export function resetSessionExpiry() {
  handler = null;
  pending = null;
}

/**
 * Wraps a fetch that sent `token`. A refusal is reported, then the call is
 * abandoned: the returned promise never settles, so the caller shows no
 * error of its own and changes no state, while the sign-out takes the user
 * to the login screen. Any other response, and any failure, goes through
 * unchanged.
 *
 * Condition of the abandon: no guarded promise is kept in a module or a
 * provider, where it would hold its waiters forever. A caller that must
 * settle (catalogLoad, shared by the whole app) passes `abandon: false`
 * and gets the refused response back.
 *
 * @param {string | null | undefined} token - the token the call sends
 * @param {Promise<Response>} fetchPromise - the `fetch(...)` itself
 * @param {{ abandon?: boolean }} [options]
 * @returns {Promise<Response>}
 */
export function guardSession(token, fetchPromise, { abandon = true } = {}) {
  if (!token) return fetchPromise;
  return Promise.resolve(fetchPromise).then(async (response) => {
    if (!(await isSessionRefusal(response))) return response;
    reportRefusedToken(token);
    return abandon ? abandonCall() : response;
  });
}

/**
 * A promise that never settles: what a call refused for its session returns,
 * so its caller neither shows an error nor changes any state (same condition
 * as `guardSession`: never kept in a module or a provider).
 *
 * @returns {Promise<never>}
 */
export function abandonCall() {
  return new Promise(() => {});
}

/**
 * For a route open to guests: whether the server answered a call that sent
 * `token` as to a guest, which means it no longer knows the token. Reports
 * the refusal when it did.
 *
 * @param {string | null | undefined} token - the token the call sent
 * @param {object | null | undefined} data - the JSON answer
 * @returns {boolean} true when refused: the caller drops the answer
 */
export function refusedAsGuest(token, data) {
  if (!token || data?.isLogged !== false) return false;
  reportRefusedToken(token);
  return true;
}
