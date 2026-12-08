// `metro:<port>` spares rewriting the backend URL each time the development
// machine's Wi-Fi address changes: the device calls that port at the address it
// already reaches Metro on. Outside the development server there is no such
// address, and the form must fail loudly rather than reach nothing.
import { devServerFromScriptUrl, resolveApiUrl } from '../../modules/apiUrl';

// A development build has no Expo manifest: the development server is only in
// the URL its bundle came from (seen empty in Cookez Dev on 2026-12-07).
describe('devServerFromScriptUrl', () => {
  it.each([
    ['http://192.168.1.20:8081/index.bundle?platform=android&dev=true', '192.168.1.20:8081'],
    ['http://localhost:8081/node_modules/expo/AppEntry.bundle?platform=ios', 'localhost:8081'],
    ['https://abc.exp.direct/index.bundle', 'abc.exp.direct'],
    ['http://user:secret@192.168.1.20:8081/index.bundle', '192.168.1.20:8081'],
  ])('reads the server of %s', (url, expected) => {
    expect(devServerFromScriptUrl(url)).toBe(expected);
  });

  it.each([
    ['file:///data/user/0/com.v2.cookez/files/index.android.bundle'],
    ['assets://index.android.bundle'],
    [''],
    [undefined],
    [null],
  ])('finds none in an embedded bundle (%p)', (url) => {
    expect(devServerFromScriptUrl(url)).toBeNull();
  });
});

describe('resolveApiUrl', () => {
  it('keeps a full URL as it is, trimmed', () => {
    expect(resolveApiUrl('  http://10.0.2.2:3000 ', '192.168.1.20:8081', true)).toBe(
      'http://10.0.2.2:3000',
    );
    expect(resolveApiUrl('https://cookez-backend.vercel.app', null, false)).toBe(
      'https://cookez-backend.vercel.app',
    );
  });

  it.each([
    ['192.168.1.20:8081', 'http://192.168.1.20:3000'],
    ['192.168.1.37:8081', 'http://192.168.1.37:3000'],
    ['localhost:8081', 'http://localhost:3000'],
    ['[fe80::1]:8081', 'http://[fe80::1]:3000'],
  ])('resolves metro:3000 against Metro at %s', (hostUri, expected) => {
    expect(resolveApiUrl('metro:3000', hostUri, true)).toBe(expected);
  });

  it('accepts any case and surrounding spaces', () => {
    expect(resolveApiUrl(' METRO:4000 ', '192.168.1.20:8081', true)).toBe(
      'http://192.168.1.20:4000',
    );
  });

  it.each([
    ['without a development server address', undefined, true],
    ['with an empty address', '', true],
    ['outside development (build or update)', '192.168.1.20:8081', false],
  ])('throws %s', (_label, hostUri, isDev) => {
    expect(() => resolveApiUrl('metro:3000', hostUri, isDev)).toThrow(/development server/);
  });

  it.each([[undefined], [''], ['   ']])('throws without the variable (%p)', (value) => {
    expect(() => resolveApiUrl(value, '192.168.1.20:8081', true)).toThrow(/EXPO_PUBLIC_API_URL/);
  });

  // Through an Expo tunnel, requests would leave in clear text for a public
  // host that does not carry the backend.
  it('refuses to follow an Expo tunnel', () => {
    expect(() => resolveApiUrl('metro:3000', 'abc-anonymous-8081.exp.direct', true)).toThrow(
      /tunnel/,
    );
  });

  it.each([['metro:0'], ['metro:65536'], ['metro:99999']])('refuses the port of %p', (value) => {
    expect(() => resolveApiUrl(value, '192.168.1.20:8081', true)).toThrow(/between 1 and 65535/);
  });

  it('does not take a host named metro for the shorthand', () => {
    expect(resolveApiUrl('http://metro:3000', '192.168.1.20:8081', true)).toBe('http://metro:3000');
  });
});
