import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';

import SettingsScreen from '../../screens/SettingsScreen';
import { makeUserState } from '../factories/user';
import { renderWithProviders } from '../helpers/renderWithProviders';

// The Reanimated test mock has no LinearTransition, and these rows are unrelated.
jest.mock('../../components/profile/ExpandableSettingsRow', () => () => null);

async function savePersonal({
  body = { result: true, updated: {} },
  status = 200,
  user,
  edit,
} = {}) {
  global.fetch = jest.fn(async () => ({ status, ok: status < 400, json: async () => body }));
  await renderWithProviders(
    <SettingsScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />,
    {
      preloadedState: { user: makeUserState(user) },
    },
  );
  await act(async () => {
    await fireEvent.press(screen.getByText('Personal info'));
  });
  if (edit) await edit();
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  });
}

// PUT /users/profile refuses with an English `error`: the modal shows it translated.
async function saveRefusedWith(body, status = 200) {
  await savePersonal({ body, status });
  return screen.findByTestId('settings-modal-message');
}

const sentBody = () => {
  const call = global.fetch.mock.calls.find(([url]) => String(url).includes('/users/profile'));
  return JSON.parse(call[1].body);
};

describe('SettingsScreen, personal info save', () => {
  const realFetch = global.fetch;

  afterEach(() => {
    global.fetch = realFetch;
  });

  it('sends no email when it is unchanged, so an account without one can still save', async () => {
    await savePersonal({
      user: { email: '' },
      edit: async () => await fireEvent.changeText(screen.getByLabelText('Bio'), 'new bio'),
    });
    expect(sentBody()).toMatchObject({ bio: 'new bio' });
    expect(sentBody()).not.toHaveProperty('email');
  });

  it('sends no age when it is unchanged, so an account without one can still save', async () => {
    await savePersonal({
      user: { age: undefined },
      edit: async () => await fireEvent.changeText(screen.getByLabelText('Bio'), 'new bio'),
    });
    expect(sentBody()).toMatchObject({ bio: 'new bio' });
    expect(sentBody()).not.toHaveProperty('age');
  });

  it('sends the age once changed', async () => {
    await savePersonal({
      edit: async () => await fireEvent.changeText(screen.getByLabelText('Age'), '42'),
    });
    expect(sentBody().age).toBe(42);
  });

  it('sends the email once changed', async () => {
    await savePersonal({
      edit: async () =>
        await fireEvent.changeText(screen.getByLabelText('Email'), 'new@cookez.app'),
    });
    expect(sentBody().email).toBe('new@cookez.app');
  });
});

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
    ['Invalid token', 401, 'Your session has expired. Sign in again to save your changes.'],
    ['Unauthorized', 401, 'Your session has expired. Sign in again to save your changes.'],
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
