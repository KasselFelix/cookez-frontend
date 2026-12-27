// sessionExpiry: what counts as the server refusing the session, and how a
// refusal reaches the one handler, even before it is set.
import {
  guardSession,
  isSessionRefusal,
  refusedAsGuest,
  reportRefusedToken,
  setSessionExpiryHandler,
} from '../../modules/sessionExpiry';
import { expectPending } from '../helpers/pending';
import { makeResponse } from '../mocks/api';

const refused = () =>
  makeResponse({ result: false, error: 'Invalid token' }, { status: 401, ok: false });

// A 401 from something in between the app and the back: an HTML page.
const htmlUnauthorized = () => ({
  status: 401,
  ok: false,
  clone: () => ({ json: () => Promise.reject(new SyntaxError('Unexpected token <')) }),
});

describe('isSessionRefusal', () => {
  it("is a 401 with the back's error body", async () => {
    expect(await isSessionRefusal(refused())).toBe(true);
    expect(
      await isSessionRefusal(
        makeResponse({ result: false, error: 'Unauthorized' }, { status: 401, ok: false }),
      ),
    ).toBe(true);
  });

  it('is not a 401 page from a proxy or a Vercel preview', async () => {
    expect(await isSessionRefusal(htmlUnauthorized())).toBe(false);
    expect(await isSessionRefusal(makeResponse('<html>', { status: 401, ok: false }))).toBe(false);
    expect(
      await isSessionRefusal(makeResponse({ message: 'no' }, { status: 401, ok: false })),
    ).toBe(false);
  });

  it('is not another status, whatever the body', async () => {
    for (const status of [400, 403, 404, 429, 500]) {
      const response = makeResponse(
        { result: false, error: 'Invalid token' },
        { status, ok: false },
      );
      expect(await isSessionRefusal(response)).toBe(false);
    }
    expect(await isSessionRefusal(makeResponse({ result: false, error: 'Email exists' }))).toBe(
      false,
    );
  });

  it('leaves the body readable for the caller', async () => {
    const response = refused();
    await isSessionRefusal(response);
    expect(await response.json()).toEqual({ result: false, error: 'Invalid token' });
  });
});

describe('reportRefusedToken', () => {
  it('hands a refusal to the handler', () => {
    const handler = jest.fn();
    setSessionExpiryHandler(handler);
    reportRefusedToken('tok-1');
    expect(handler).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false });
  });

  it('ignores a call without a token', () => {
    const handler = jest.fn();
    setSessionExpiryHandler(handler);
    reportRefusedToken(null);
    reportRefusedToken('');
    expect(handler).not.toHaveBeenCalled();
  });

  it('keeps a refusal reported before the handler, and hands it over once', () => {
    reportRefusedToken('tok-1', { atStartup: true });
    const handler = jest.fn();
    setSessionExpiryHandler(handler);
    expect(handler).toHaveBeenCalledWith({ token: 'tok-1', atStartup: true });

    const next = jest.fn();
    setSessionExpiryHandler(next);
    expect(next).not.toHaveBeenCalled();
  });

  it('stops handing refusals to a removed handler', () => {
    const handler = jest.fn();
    const remove = setSessionExpiryHandler(handler);
    remove();
    reportRefusedToken('tok-1');
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('guardSession', () => {
  it('reports a refusal and abandons the call', async () => {
    const handler = jest.fn();
    setSessionExpiryHandler(handler);

    const call = guardSession('tok-1', Promise.resolve(refused()));

    await expectPending(call);
    expect(handler).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false });
  });

  it('passes a 401 through when the call sent no token', async () => {
    const handler = jest.fn();
    setSessionExpiryHandler(handler);
    const response = refused();

    await expect(guardSession(null, Promise.resolve(response))).resolves.toBe(response);
    expect(handler).not.toHaveBeenCalled();
  });

  it('passes through any other answer and any failure', async () => {
    const handler = jest.fn();
    setSessionExpiryHandler(handler);
    const html = htmlUnauthorized();
    const ok = makeResponse({ result: true });
    const failed = makeResponse({ result: false, error: 'Server error' }, { status: 500 });

    await expect(guardSession('tok-1', Promise.resolve(html))).resolves.toBe(html);
    await expect(guardSession('tok-1', Promise.resolve(ok))).resolves.toBe(ok);
    await expect(guardSession('tok-1', Promise.resolve(failed))).resolves.toBe(failed);
    await expect(
      guardSession('tok-1', Promise.reject(new Error('Network request failed'))),
    ).rejects.toThrow('Network request failed');
    expect(handler).not.toHaveBeenCalled();
  });

  it('gives the refused response back with abandon: false', async () => {
    const handler = jest.fn();
    setSessionExpiryHandler(handler);
    const response = refused();

    await expect(
      guardSession('tok-1', Promise.resolve(response), { abandon: false }),
    ).resolves.toBe(response);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('refusedAsGuest', () => {
  it('reports a call that sent a token and was answered as a guest', () => {
    const handler = jest.fn();
    setSessionExpiryHandler(handler);
    expect(refusedAsGuest('tok-1', { result: true, isLogged: false })).toBe(true);
    expect(handler).toHaveBeenCalledWith({ token: 'tok-1', atStartup: false });
  });

  it('is false for a guest call, a signed-in answer or a server without the field', () => {
    const handler = jest.fn();
    setSessionExpiryHandler(handler);
    expect(refusedAsGuest(null, { isLogged: false })).toBe(false);
    expect(refusedAsGuest('tok-1', { isLogged: true })).toBe(false);
    expect(refusedAsGuest('tok-1', { result: true })).toBe(false);
    expect(refusedAsGuest('tok-1', null)).toBe(false);
    expect(handler).not.toHaveBeenCalled();
  });
});
