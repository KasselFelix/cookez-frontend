import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';

import SettingsScreen from '../../screens/SettingsScreen';
import { makeUserState } from '../factories/user';
import { renderWithProviders } from '../helpers/renderWithProviders';

// The Reanimated test mock has no LinearTransition, and these rows are unrelated.
jest.mock('../../components/profile/ExpandableSettingsRow', () => () => null);

// PUT /users/profile refuses with an English `error`: the modal shows it translated.
async function saveRefusedWith(body, status = 200) {
  global.fetch = jest.fn(async () => ({ status, ok: status < 400, json: async () => body }));
  renderWithProviders(<SettingsScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />, {
    preloadedState: { user: makeUserState() },
  });
  await act(async () => {
    fireEvent.press(screen.getByText('Personal info'));
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  });
  return screen.findByTestId('settings-modal-message');
}

describe('SettingsScreen, refused profile save', () => {
  const realFetch = global.fetch;

  afterEach(() => {
    global.fetch = realFetch;
  });

  it.each([
    ['Email already exists', 409, 'This email address is already used by another account.'],
    ['Email is not valid', 200, 'This email address is not valid.'],
    ['Age out of range', 200, 'Age must be between 1 and 130.'],
    ['Invalid location', 400, 'City or region must be 100 characters or fewer.'],
    [
      'Invalid allergy list',
      400,
      'The allergy list is too long: at most 100 terms of 100 characters.',
    ],
  ])('translates "%s"', async (error, status, text) => {
    const message = await saveRefusedWith({ result: false, error }, status);
    expect(message).toHaveTextContent(text);
    expect(message).not.toHaveTextContent(error);
  });

  it('shows a generic message for any other refusal, never the raw error', async () => {
    const message = await saveRefusedWith({ result: false, error: 'Internal server error' }, 500);
    expect(message).toHaveTextContent('Your changes could not be saved. Please try again.');
    expect(message).not.toHaveTextContent('Internal server error');
  });
});
