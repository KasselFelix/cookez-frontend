// Turns EXPO_PUBLIC_API_URL into the URL the app calls.
//
// `metro:<port>` targets the backend on the development machine, at the
// address the device already uses to reach Metro. On a phone over Wi-Fi that
// address changes with the network (DHCP); read from the Metro connection, it
// is always the right one, with no URL to rewrite. Only the development server
// knows that address, so the form is refused anywhere else: a build or an
// update made with it could not reach any API.
//
// Limits: the backend must answer at the same address as Metro. Through an
// Expo tunnel (`expo start --tunnel`, host *.exp.direct) it does not, and the
// form is refused: requests would leave in clear text for a public host. A
// device that reaches Metro on localhost through `adb reverse` reaches the
// backend only after `adb reverse tcp:<port> tcp:<port>` as well.

export const METRO_URL_PATTERN = /^metro:(\d{1,5})$/i;

const TUNNEL_HOST = /\.exp\.direct$/i;

/**
 * "host:port" of the development server a bundle was loaded from, or null.
 * Expo Go gives it as Constants.expoConfig.hostUri; a development build loads
 * its bundle straight from Metro, without Expo's manifest, so only the bundle
 * URL (SourceCode.scriptURL, e.g. "http://192.168.1.20:8081/index.bundle?…")
 * carries it. An embedded bundle (file:// or assets) has none. Credentials
 * before the host, if any, are left out.
 * @param {string | undefined | null} scriptUrl
 * @returns {string | null}
 */
export function devServerFromScriptUrl(scriptUrl) {
  const match = /^https?:\/\/(?:[^@/?#]*@)?([^/?#]+)/i.exec(scriptUrl ?? '');
  return match ? match[1] : null;
}

/**
 * @param {string | undefined} raw value of EXPO_PUBLIC_API_URL
 * @param {string | undefined | null} hostUri "host:port" of the development server, e.g. "192.168.1.20:8081"
 * @param {boolean} isDev __DEV__
 * @returns {string}
 */
export function resolveApiUrl(raw, hostUri, isDev) {
  const value = raw?.trim();
  if (!value) {
    throw new Error(
      'EXPO_PUBLIC_API_URL is not set: give the API URL in .env or in the environment.',
    );
  }

  const metro = METRO_URL_PATTERN.exec(value);
  if (!metro) return value;

  const port = Number(metro[1]);
  if (port < 1 || port > 65535) {
    throw new Error(`EXPO_PUBLIC_API_URL=${value}: the port must be between 1 and 65535.`);
  }

  // Drop Metro's own port; keep the host (an IPv6 host comes in brackets).
  const host = isDev && hostUri ? hostUri.trim().replace(/:\d+$/, '') : '';
  if (!host) {
    throw new Error(
      `EXPO_PUBLIC_API_URL=${value} needs the development server, which gives the ` +
        'address of the development machine: give a full URL for a build or an update.',
    );
  }
  if (TUNNEL_HOST.test(host)) {
    throw new Error(
      `EXPO_PUBLIC_API_URL=${value} cannot follow an Expo tunnel (${host}), which does not ` +
        'carry the backend: give the full URL of the backend.',
    );
  }
  return `http://${host}:${port}`;
}
