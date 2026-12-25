// sessionToken — where the session token lives on the phone: the encrypted
// store of the system (Android Keystore, iOS Keychain), nowhere else.
//
// Up to version 2.0.0 the token was in AsyncStorage, in clear. The first read
// after the update moves it, so nobody has to sign in again.
//
// The accesses run one after the other: a sign-in that lands while the old
// token is being moved (or removed) must be written last, not overwritten.
//
// iOS keeps the Keychain when the app is uninstalled: reinstalled, the app
// opens on the same session, as long as the server still accepts it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const KEY = 'userToken';
// The AsyncStorage key of the versions that did not encrypt the token.
const LEGACY_KEY = 'userToken';

// Never copied to another phone by an iOS backup. Readable once the phone was
// unlocked since it started, not only while it is unlocked: the token is read
// once, at launch, and a phone locked at that moment would open signed out.
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

let last = Promise.resolve();

function inTurn(access) {
  const result = last.then(access);
  last = result.catch(() => {});
  return result;
}

// Resolves to whether `access` succeeded. Never logs the token.
async function attempt(label, access) {
  try {
    await access();
    return true;
  } catch (error) {
    console.warn(`sessionToken: ${label} failed:`, error?.message);
    return false;
  }
}

const writeEncrypted = (token) =>
  attempt('write', () => SecureStore.setItemAsync(KEY, token, OPTIONS));

const removeEncrypted = () => attempt('removal', () => SecureStore.deleteItemAsync(KEY, OPTIONS));

const removeLegacy = () => attempt('legacy removal', () => AsyncStorage.removeItem(LEGACY_KEY));

/**
 * The token kept on the phone, moved to the encrypted store if an older
 * version left it in clear. When the move fails, the clear copy stays for the
 * next launch: the user keeps their session.
 *
 * When the encrypted store cannot be read, nothing moves: it may hold a newer
 * token than the clear copy, which would overwrite it. The next launch tries
 * again.
 *
 * @returns {Promise<string | null>} null without a token, or when the
 *   encrypted store cannot be read
 */
export function readToken() {
  return inTurn(async () => {
    let token = null;
    const readable = await attempt('read', async () => {
      token = await SecureStore.getItemAsync(KEY, OPTIONS);
    });
    if (!readable) return null;
    let legacy = null;
    await attempt('legacy read', async () => {
      legacy = await AsyncStorage.getItem(LEGACY_KEY);
    });
    if (!legacy) return token;
    // Both: an earlier removal of the clear copy failed.
    if (token || (await writeEncrypted(legacy))) await removeLegacy();
    return token || legacy;
  });
}

/**
 * Keeps the token of a sign-in. Never rejects: on a phone whose encrypted
 * store fails, the user stays signed in until the app closes. The token of the
 * previous session goes too, or the next launch would open that account.
 *
 * @param {string} token
 * @returns {Promise<void>}
 */
export function storeToken(token) {
  return inTurn(async () => {
    if (!(await writeEncrypted(token))) await removeEncrypted();
    await removeLegacy();
  });
}

/**
 * Removes the token from the phone, wherever a version of the app put it.
 *
 * @returns {Promise<void>}
 * @throws the storage error, once both places were tried
 */
export function removeToken() {
  return inTurn(async () => {
    const results = await Promise.allSettled([
      SecureStore.deleteItemAsync(KEY, OPTIONS),
      AsyncStorage.removeItem(LEGACY_KEY),
    ]);
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
  });
}
