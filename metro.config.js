// Metro configuration: Expo's default, plus one guard.
// EXPO_PUBLIC_API_URL is inlined into the bundle when Metro builds it. Without
// it, the app would throw at launch on every device of a channel (eas update)
// or of a build. Metro reads this file for `expo start`, `expo export`,
// `eas update` and the bundle of a release build, so all of them stop here.
// Expo CLI loads .env before this file runs.
const { getDefaultConfig } = require('expo/metro-config');

// A value made of spaces counts as missing.
if (!process.env.EXPO_PUBLIC_API_URL?.trim()) {
  const message =
    'EXPO_PUBLIC_API_URL is not set: Metro refuses to bundle an app without its API URL. ' +
    'Set it in .env, in the environment, or in the eas.json build profile.';
  // Printed as well: when require() fails, Metro retries with import(), and on
  // Windows that second error (ERR_UNSUPPORTED_ESM_URL_SCHEME) hides this one.
  console.error(message);
  throw new Error(message);
}

// `metro:<port>` (modules/apiUrl.js) is resolved on the device from its
// connection to this development server. An export has no development server
// behind it: `expo export` (eas update) and `expo export:embed` (the bundle of
// a release build) would ship an app that reaches no API, so they stop here.
// Same pattern as modules/apiUrl.js, which Node cannot require from this file.
const METRO_URL_PATTERN = /^metro:(\d{1,5})$/i;
const metroUrl = METRO_URL_PATTERN.exec(process.env.EXPO_PUBLIC_API_URL.trim());
const isExport = process.argv.some((arg) => arg === 'export' || arg === 'export:embed');
if (metroUrl && isExport) {
  const message =
    `EXPO_PUBLIC_API_URL=${metroUrl[0]} works only with the development server: ` +
    'give a full URL to export a bundle (eas update, release build).';
  console.error(message);
  throw new Error(message);
}

// The guard above checks only that the variable is there, and the front's
// local env file targets production: print the URL this bundle will call, and
// warn when it is the production API. Nothing is blocked, since
// eas update and a device on the production API use it on purpose.
const PRODUCTION_API_HOST = 'cookez-backend.vercel.app';
const apiUrl = process.env.EXPO_PUBLIC_API_URL.trim();
let apiHost = '';
let printedUrl = apiUrl;
try {
  const url = new URL(apiUrl);
  // Lowercased by hand: Expo's URL polyfill, which Jest loads, keeps the case.
  // A final dot (fully qualified name) reaches the same host.
  apiHost = url.hostname.toLowerCase().replace(/\.$/, '');
  // The log never carries credentials, a query or a fragment.
  if (url.username || url.password || url.search || url.hash) {
    printedUrl = `${url.protocol}//${url.host}${url.pathname}`;
  }
} catch {
  // Not a URL: printed as is, no warning.
}
console.log(
  metroUrl
    ? `Metro: EXPO_PUBLIC_API_URL = ${apiUrl} (the device calls port ${metroUrl[1]} at the address it reaches Metro on)`
    : `Metro: EXPO_PUBLIC_API_URL = ${printedUrl}`,
);
if (apiHost === PRODUCTION_API_HOST) {
  console.warn('!! PRODUCTION API: every action writes to the production database');
}
// `http://metro:3000` is a full URL to a host named "metro", which no device
// can reach: every request fails with "Network request failed" (2026-12-08).
// The shorthand is written without a scheme.
if (apiHost === 'metro') {
  const port = new URL(apiUrl).port || '3000';
  console.warn(
    `!! ${printedUrl} calls a host named "metro", which does not exist: ` +
      `write EXPO_PUBLIC_API_URL=metro:${port} (no http://), then restart with --clear`,
  );
}

module.exports = getDefaultConfig(__dirname);
