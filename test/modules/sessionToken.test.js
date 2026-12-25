// sessionToken: the token is in the encrypted store and nowhere else, the
// clear copy of an older version is moved once, and a sign-in that lands
// during the move wins.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { readToken, removeToken, storeToken } from '../../modules/sessionToken';

const inClear = () => AsyncStorage.getItem('userToken');
const encrypted = () => SecureStore.getItemAsync('userToken');

let warn;

beforeEach(async () => {
  await AsyncStorage.clear();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  // No failure message ever carries the token.
  expect(JSON.stringify(warn.mock.calls)).not.toMatch(/tok-/);
  warn.mockRestore();
});

describe('readToken', () => {
  it('returns null without a token', async () => {
    expect(await readToken()).toBeNull();
  });

  it('moves the clear token of an older version', async () => {
    await AsyncStorage.setItem('userToken', 'tok-old');

    expect(await readToken()).toBe('tok-old');

    expect(await encrypted()).toBe('tok-old');
    expect(await inClear()).toBeNull();
    expect(await readToken()).toBe('tok-old');
  });

  it('keeps the clear token for the next launch when the move fails', async () => {
    await AsyncStorage.setItem('userToken', 'tok-old');
    SecureStore.setItemAsync.mockRejectedValueOnce(new Error('keystore'));

    expect(await readToken()).toBe('tok-old');
    expect(await inClear()).toBe('tok-old');

    expect(await readToken()).toBe('tok-old');
    expect(await inClear()).toBeNull();
  });

  it('removes a clear copy left beside the encrypted token', async () => {
    await SecureStore.setItemAsync('userToken', 'tok-new');
    await AsyncStorage.setItem('userToken', 'tok-old');

    expect(await readToken()).toBe('tok-new');
    expect(await inClear()).toBeNull();
    expect(await encrypted()).toBe('tok-new');
  });

  it('answers null, without failing the launch, when the store cannot be read', async () => {
    await SecureStore.setItemAsync('userToken', 'tok-1');
    SecureStore.getItemAsync.mockRejectedValueOnce(new Error('keystore'));

    expect(await readToken()).toBeNull();
    expect(await readToken()).toBe('tok-1');
  });

  // The clear copy outlived a sign-in whose removal of it failed.
  it('never replaces a token it could not read with the clear copy', async () => {
    await SecureStore.setItemAsync('userToken', 'tok-new');
    await AsyncStorage.setItem('userToken', 'tok-old');
    SecureStore.getItemAsync.mockRejectedValueOnce(new Error('keystore'));

    expect(await readToken()).toBeNull();

    expect(await readToken()).toBe('tok-new');
    expect(await inClear()).toBeNull();
  });
});

describe('storeToken', () => {
  it('writes the encrypted store, bound to this phone, and never in clear', async () => {
    await storeToken('tok-1');

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('userToken', 'tok-1', {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
    expect(await inClear()).toBeNull();
  });

  it('leaves no previous session behind when the write fails', async () => {
    await SecureStore.setItemAsync('userToken', 'tok-previous');
    await AsyncStorage.setItem('userToken', 'tok-older');
    SecureStore.setItemAsync.mockRejectedValueOnce(new Error('keystore'));

    await expect(storeToken('tok-new')).resolves.toBeUndefined();

    expect(await readToken()).toBeNull();
  });

  // The move is held while it writes the old token, the moment a sign-in
  // could be overwritten.
  it('wins over a move under way', async () => {
    await AsyncStorage.setItem('userToken', 'tok-old');
    const write = SecureStore.setItemAsync.getMockImplementation();
    let release;
    const writing = new Promise((started) => {
      SecureStore.setItemAsync.mockImplementationOnce(async (...args) => {
        started();
        await new Promise((resolve) => {
          release = resolve;
        });
        return write(...args);
      });
    });

    const read = readToken();
    await writing;
    const stored = storeToken('tok-new');
    await new Promise((resolve) => setTimeout(resolve, 0));
    release();
    await Promise.all([read, stored]);

    expect(await encrypted()).toBe('tok-new');
    expect(await inClear()).toBeNull();
  });
});

describe('removeToken', () => {
  it('removes the token from both places', async () => {
    await SecureStore.setItemAsync('userToken', 'tok-1');
    await AsyncStorage.setItem('userToken', 'tok-1');

    await removeToken();

    expect(await encrypted()).toBeNull();
    expect(await inClear()).toBeNull();
  });

  it('tries both places, then reports the failure', async () => {
    await AsyncStorage.setItem('userToken', 'tok-1');
    SecureStore.deleteItemAsync.mockRejectedValueOnce(new Error('keystore'));

    await expect(removeToken()).rejects.toThrow('keystore');
    expect(await inClear()).toBeNull();
    // Released by the failure: the next access runs.
    await expect(removeToken()).resolves.toBeUndefined();
  });
});
