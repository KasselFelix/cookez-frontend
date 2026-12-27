// SignIn: a failed sign-in shows its error inside the modal,
// where a toast would stay hidden, and typing again clears it.
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeResponse, mockFetchError, mockFetchJson } from '../mocks/api';
import SignIn from '../../components/SignIn';

// MyButton runs its action at the end of its press-out animation.
const pressButton = (label) => fireEvent(screen.getByRole('button', { name: label }), 'pressOut');

async function openAndSubmit() {
  const navigation = { reset: jest.fn(), navigate: jest.fn() };
  const view = await renderWithProviders(<SignIn navigation={navigation} />);
  await pressButton('SIGN IN');
  await fireEvent.changeText(await screen.findByTestId('login-username'), 'chef');
  await fireEvent.changeText(screen.getByTestId('login-password'), 'wrong');
  await pressButton('Signin');
  return { ...view, navigation };
}

const signedIn = { result: true, userLogged: { username: 'chef', token: 'tok-1' } };

describe('SignIn', () => {
  it('keeps the token in the encrypted store only', async () => {
    mockFetchJson(signedIn);
    const { store } = await openAndSubmit();

    await waitFor(async () => expect(await SecureStore.getItemAsync('userToken')).toBe('tok-1'));
    expect(store.getState().user.value.token).toBe('tok-1');
    const inClear = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    expect(JSON.stringify(inClear)).not.toContain('tok-1');
  });

  it('signs in even when the token cannot be stored', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    SecureStore.setItemAsync.mockRejectedValueOnce(new Error('keystore'));
    mockFetchJson(signedIn);
    const { store } = await openAndSubmit();

    await waitFor(() => expect(store.getState().user.value.token).toBe('tok-1'));
    expect(screen.queryByText('Network error. Please try again.')).toBeNull();
  });

  // A refused token being removed must see the new session (sessionToken.js
  // runs the storage accesses one after the other).
  it('enters the store without waiting for the storage', async () => {
    SecureStore.setItemAsync.mockImplementationOnce(() => new Promise(() => {}));
    mockFetchJson(signedIn);
    const { store } = await openAndSubmit();

    await waitFor(() => expect(store.getState().user.value.token).toBe('tok-1'));
  });

  it('shows the server error in the modal, then clears it on typing', async () => {
    mockFetchJson({ result: false, error: 'User not found or wrong password' });
    await openAndSubmit();

    expect(await screen.findByText('User not found or wrong password')).toBeTruthy();
    expect(screen.getByTestId('login-error')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('login-password'), 'right');
    expect(screen.queryByTestId('login-error')).toBeNull();
  });

  it.each([
    [
      'the API (JSON, English error)',
      { result: false, error: 'Too many sign-in attempts, try again later' },
    ],
    ['the firewall (plain text)', 'Too Many Requests'],
  ])('shows a translated message on a 429 from %s', async (_label, body) => {
    mockFetchJson(body, { status: 429, ok: false });
    await openAndSubmit();

    expect(
      await screen.findByText('Too many sign-in attempts. Please try again in a few minutes.'),
    ).toBeTruthy();
    expect(screen.queryByText('Network error. Please try again.')).toBeNull();
  });

  it('shows a network error in the modal', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockFetchError();
    await openAndSubmit();

    expect(await screen.findByText('Network error. Please try again.')).toBeTruthy();
  });

  // Android asks the window itself: without onRequestClose the button did nothing.
  it('closes on the Android back button', async () => {
    await renderWithProviders(<SignIn navigation={{}} />);
    await pressButton('SIGN IN');
    await fireEvent(await screen.findByTestId('login-username'), 'requestClose');
    await waitFor(() => expect(screen.queryByTestId('login-username')).toBeNull());
  });

  // The end of the animation enters the app: closed before, the window never would.
  it('ignores the back button during the success animation', async () => {
    mockFetchJson(signedIn);
    await openAndSubmit();
    await fireEvent(await screen.findByTestId('login-success'), 'requestClose');
    expect(screen.getByTestId('login-success')).toBeTruthy();
  });

  // Closed during the request, the window has no animation left to end: the user
  // stayed on the login screen, signed in.
  it.each([
    ['the back button', () => fireEvent(screen.getByTestId('login-username'), 'requestClose')],
    ['Close', () => pressButton('Close')],
  ])('enters the app when %s closed the window before the answer', async (_label, closeWindow) => {
    let answer;
    global.fetch.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { navigation, store } = await openAndSubmit();
    await closeWindow();
    expect(navigation.reset).not.toHaveBeenCalled();

    await act(() => answer(makeResponse(signedIn)));
    await waitFor(() => expect(navigation.reset).toHaveBeenCalledTimes(1));
    expect(navigation.reset.mock.calls[0][0].routes[0].name).toBe('TabNavigator');
    expect(store.getState().user.value.username).toBe('chef');
  });

  it('stays on the login screen when the API refuses after the window closed', async () => {
    let answer;
    global.fetch.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { navigation } = await openAndSubmit();
    await pressButton('Close');

    await act(() => answer(makeResponse({ result: false, error: 'refused' })));
    expect(navigation.reset).not.toHaveBeenCalled();
  });

  it('enters the app once, at the end of the success animation', async () => {
    mockFetchJson(signedIn);
    const { navigation } = await openAndSubmit();
    const animation = await screen.findByTestId('login-success');
    expect(navigation.reset).not.toHaveBeenCalled();

    await fireEvent(animation, 'animationFinish');
    expect(navigation.reset).toHaveBeenCalledTimes(1);
  });
});
