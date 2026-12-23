// LoginScreen says the session expired only when the app signed the user out
// for it (exitToLogin's param), never on a normal visit.
import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import LoginScreen from '../../screens/LoginScreen';
import { renderWithProviders } from '../helpers/renderWithProviders';

// The sign-in and sign-up buttons open their own modals, unrelated here.
jest.mock('../../components/SignIn', () => () => null);
jest.mock('../../components/SignUp', () => () => null);

const MESSAGE = 'Your session has expired. Please sign in again.';

function renderLogin(params, lang = 'en') {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  return renderWithProviders(
    <LoginScreen navigation={navigation} route={{ name: 'Login', params }} />,
    { preloadedState: { locale: { value: { lang } } } },
  ).then((result) => ({ ...result, navigation }));
}

describe('LoginScreen', () => {
  it('says the session expired after a refused session', async () => {
    await renderLogin({ sessionExpired: true });
    expect(await screen.findByText(MESSAGE)).toBeTruthy();
  });

  it('says it in French too', async () => {
    await renderLogin({ sessionExpired: true }, 'fr');
    expect(await screen.findByText('Votre session a expiré. Reconnectez-vous.')).toBeTruthy();
  });

  it('says nothing on a normal visit', async () => {
    await renderLogin(undefined);
    expect(screen.queryByText(MESSAGE)).toBeNull();
    expect(screen.queryByTestId('login-session-expired')).toBeNull();
  });

  it('goes back to Home from a labelled button', async () => {
    const { navigation } = await renderLogin({ sessionExpired: true });
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});
