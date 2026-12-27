// Base URL of the Cookez API. No fallback: a build or a CI run
// without the variable used to target production silently. In a bundle, the
// variable is inlined when Metro builds it, and metro.config.js already
// refuses to start without it; this error covers the other paths (Jest).
// Read literally (Metro inlines only `process.env.EXPO_PUBLIC_…`), then trimmed:
// a value made of spaces counts as missing.
//
// `metro:3000` resolves to the development machine's address as the device
// reaches Metro (modules/apiUrl.js), for a phone whose Wi-Fi address changes.
import { NativeModules, TurboModuleRegistry } from 'react-native';
import Constants from 'expo-constants';

import { devServerFromScriptUrl, resolveApiUrl } from './apiUrl';

// Expo Go knows the development server from its manifest; a development build
// only from the URL its bundle came from (the native SourceCode module, read
// through the new architecture first, then the legacy bridge).
const scriptUrl =
  TurboModuleRegistry.get('SourceCode')?.getConstants?.().scriptURL ??
  NativeModules.SourceCode?.scriptURL;
const devServer = Constants.expoConfig?.hostUri ?? devServerFromScriptUrl(scriptUrl);

const addressIp = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, devServer, __DEV__);

export default addressIp;
