// SignUp: a failed sign-up shows its error inside the modal; the
// network error, swallowed before, is shown too. A password under 8
// characters, counted in code points as the API counts them, is refused
// before any request, and the API's own refusal is translated.
import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeResponse, mockFetchError, mockFetchJson } from '../mocks/api';
import SignUp from '../../components/SignUp';

// MyButton runs its action at the end of its press-out animation.
const pressButton = (label) => fireEvent(screen.getByRole('button', { name: label }), 'pressOut');

// Without a password, the form goes to the API, which refuses it.
async function openAndSubmit(password) {
  const navigation = { reset: jest.fn(), navigate: jest.fn() };
  const view = await renderWithProviders(<SignUp navigation={navigation} />);
  await pressButton('SIGN UP');
  await fireEvent.changeText(await screen.findByPlaceholderText('Username'), 'chef');
  if (password) await fireEvent.changeText(screen.getByPlaceholderText('Password'), password);
  await pressButton('Sign up');
  return { ...view, navigation };
}

const signedUp = { result: true, newUser: { username: 'chef' } };

// The sign-up requests, whatever else the app fetches.
const signUpCalls = () =>
  global.fetch.mock.calls.filter(([url]) => String(url).includes('/users/signup'));

const TOO_SHORT = 'Password must be at least 8 characters.';
// One code point, two UTF-16 units: `.length` would count 7 of them as 14.
const TOMATO = '\u{1F345}';

describe('SignUp', () => {
  it('shows the server error in the modal, then clears it on typing', async () => {
    mockFetchJson({ result: false, error: 'User already exists' });
    await openAndSubmit();

    expect(await screen.findByText('User already exists')).toBeTruthy();

    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'chef@example.com');
    expect(screen.queryByTestId('signup-error')).toBeNull();
  });

  it.each([
    [
      'the API (JSON, English error)',
      { result: false, error: 'Too many accounts created, try again later' },
    ],
    ['the firewall (plain text)', 'Too Many Requests'],
  ])('shows a translated message on a 429 from %s', async (_label, body) => {
    mockFetchJson(body, { status: 429, ok: false });
    await openAndSubmit();

    expect(
      await screen.findByText(
        'Too many accounts created from this network. Please try again later.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Network error. Please try again.')).toBeNull();
  });

  it('shows a network error in the modal', async () => {
    mockFetchError();
    await openAndSubmit();

    expect(await screen.findByText('Network error. Please try again.')).toBeTruthy();
  });

  it('closes on the Android back button', async () => {
    await renderWithProviders(<SignUp navigation={{}} />);
    await pressButton('SIGN UP');
    await fireEvent(await screen.findByPlaceholderText('Username'), 'requestClose');
    await waitFor(() => expect(screen.queryByPlaceholderText('Username')).toBeNull());
  });

  // The end of the animation enters the app: closed before, the window never would.
  it('ignores the back button during the success animation', async () => {
    mockFetchJson(signedUp);
    await openAndSubmit('abcdefgh');
    await fireEvent(await screen.findByTestId('signup-success'), 'requestClose');
    expect(screen.getByTestId('signup-success')).toBeTruthy();
  });

  // Closed during the request, the window has no animation left to end: the user
  // stayed on the login screen, signed in.
  it.each([
    ['the back button', () => fireEvent(screen.getByPlaceholderText('Username'), 'requestClose')],
    ['Close', () => pressButton('Close')],
  ])('enters the app when %s closed the window before the answer', async (_label, closeWindow) => {
    let answer;
    global.fetch.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { navigation, store } = await openAndSubmit('abcdefgh');
    await closeWindow();
    expect(navigation.reset).not.toHaveBeenCalled();

    await act(() => answer(makeResponse(signedUp)));
    await waitFor(() => expect(navigation.reset).toHaveBeenCalledTimes(1));
    expect(navigation.reset.mock.calls[0][0].routes[0].name).toBe('TabNavigator');
    expect(store.getState().user.value.username).toBe('chef');
  });

  it('stays on the login screen when the API refuses after the window closed', async () => {
    let answer;
    global.fetch.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { navigation } = await openAndSubmit('abcdefgh');
    await pressButton('Close');

    await act(() => answer(makeResponse({ result: false, error: 'refused' })));
    expect(navigation.reset).not.toHaveBeenCalled();
  });

  it('enters the app once, at the end of the success animation', async () => {
    mockFetchJson(signedUp);
    const { navigation } = await openAndSubmit('abcdefgh');
    const animation = await screen.findByTestId('signup-success');
    expect(navigation.reset).not.toHaveBeenCalled();

    await fireEvent(animation, 'animationFinish');
    expect(navigation.reset).toHaveBeenCalledTimes(1);
  });

  describe('password length', () => {
    it.each([
      ['7 characters', 'abcdefg'],
      ['7 emoji (14 UTF-16 units)', TOMATO.repeat(7)],
    ])('refuses %s without calling the API', async (_label, password) => {
      await openAndSubmit(password);

      expect(await screen.findByText(TOO_SHORT)).toBeTruthy();
      expect(signUpCalls()).toHaveLength(0);
    });

    it('sends 8 characters as typed, spaces included', async () => {
      mockFetchJson({ result: true, newUser: { username: 'chef' } });
      await openAndSubmit(' a b c d');

      // Accepted: the modal leaves the form for the success animation.
      await waitFor(() => expect(screen.queryByText('Register')).toBeNull());
      expect(signUpCalls()).toHaveLength(1);
      expect(JSON.parse(signUpCalls()[0][1].body).password).toBe(' a b c d');
    });

    it("translates the API's refusal instead of showing its English text", async () => {
      mockFetchJson({ result: false, error: 'Password too short' }, { status: 400, ok: false });
      await openAndSubmit('abcdefgh');

      expect(await screen.findByText(TOO_SHORT)).toBeTruthy();
      expect(screen.queryByText('Password too short')).toBeNull();
    });

    it('clears the message when typing again', async () => {
      await openAndSubmit('abcdefg');
      expect(await screen.findByText(TOO_SHORT)).toBeTruthy();

      await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'abcdefgh');
      expect(screen.queryByTestId('signup-error')).toBeNull();
    });
  });
});
