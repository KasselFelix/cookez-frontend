// LocationToggle: its messages are toasts, not alerts — an info
// when location is off or refused, an error when saving fails.
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { mockFetchError, mockFetchJsonAlways } from '../../mocks/api';
import LocationToggle from '../../../components/profile/LocationToggle';
import { setSessionExpiryHandler } from '../../../modules/sessionExpiry';

jest.mock('expo-location', () => ({
  hasServicesEnabledAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));
const Location = require('expo-location');

const render = (consent = false) =>
  renderWithProviders(<LocationToggle />, {
    withNavigation: false,
    preloadedState: {
      locale: { value: { lang: 'en' } },
      user: { value: { username: 'chef', token: 'tok', location: { consent } } },
    },
  });

describe('LocationToggle', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows an info toast when location services are off', async () => {
    Location.hasServicesEnabledAsync.mockResolvedValue(false);
    await render();

    await fireEvent(screen.getByRole('switch'), 'valueChange', true);

    expect(await screen.findByText('Location services off')).toBeTruthy();
    expect(screen.getByTestId('toast')).toBeTruthy();
  });

  it('shows an info toast when the permission is refused', async () => {
    Location.hasServicesEnabledAsync.mockResolvedValue(true);
    Location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    mockFetchJsonAlways({ result: true, updated: { location: { consent: false } } });
    await render();

    await fireEvent(screen.getByRole('switch'), 'valueChange', true);

    expect(await screen.findByText('Permission denied')).toBeTruthy();
  });

  it('shows an error toast when saving fails', async () => {
    mockFetchError();
    await render(true);

    await fireEvent(screen.getByRole('switch'), 'valueChange', false);

    expect(await screen.findByText('Network error. Please try again.')).toBeTruthy();
  });

  it.each([
    // The shared text names a city or region, which the toggle never sends:
    // it reads like the other location errors, title included.
    ['Invalid location', 400, 'Could not retrieve your location.', 'Location error'],
    ['Internal server error', 500, 'Your changes could not be saved. Please try again.', null],
  ])('translates the refusal "%s" in its error toast', async (error, status, text, title) => {
    mockFetchJsonAlways({ result: false, error }, { status, ok: false });
    await render(true);

    await fireEvent(screen.getByRole('switch'), 'valueChange', false);

    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByText(error)).toBeNull();
    if (title) expect(screen.getByText(title)).toBeTruthy();
    else expect(screen.queryByText('Location error')).toBeNull();
  });

  it('shows no toast of its own when the server refuses the session', async () => {
    const onRefused = jest.fn();
    setSessionExpiryHandler(onRefused);
    mockFetchJsonAlways({ result: false, error: 'Invalid token' }, { status: 401, ok: false });
    await render(true);

    // Not awaited: fireEvent returns the handler's promise, abandoned on a
    // refused session, which never settles.
    fireEvent(screen.getByRole('switch'), 'valueChange', false);

    await waitFor(() => expect(onRefused).toHaveBeenCalledWith({ token: 'tok', atStartup: false }));
    expect(screen.queryByTestId('toast')).toBeNull();
  });
});

// The save goes through putUserProfile (modules/recipesApi.js).
describe('LocationToggle, saved', () => {
  it('sends consent=false by PUT /users/profile and stores the diff', async () => {
    mockFetchJsonAlways({ result: true, updated: { location: { consent: false } } });
    const { store } = await render(true);

    await fireEvent(screen.getByRole('switch'), 'valueChange', false);

    await waitFor(() => expect(store.getState().user.value.location.consent).toBe(false));
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.invalid/users/profile');
    expect(init.method).toBe('PUT');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({ location: { consent: false } });
  });

  it('sends the position with consent=true when enabled, and stores the diff', async () => {
    Location.hasServicesEnabledAsync.mockResolvedValue(true);
    Location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
    Location.getCurrentPositionAsync.mockResolvedValue({
      coords: { latitude: 48.8566, longitude: 2.3522 },
    });
    const location = { consent: true, coords: { lat: 48.8566, lng: 2.3522 } };
    mockFetchJsonAlways({ result: true, updated: { location } });
    const { store } = await render(false);

    await fireEvent(screen.getByRole('switch'), 'valueChange', true);

    await waitFor(() => expect(store.getState().user.value.location.consent).toBe(true));
    expect(store.getState().user.value.location.coords).toEqual({ lat: 48.8566, lng: 2.3522 });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.invalid/users/profile');
    expect(init.method).toBe('PUT');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({
      location: { coords: { lat: 48.8566, lng: 2.3522 }, consent: true },
    });
    expect(screen.queryByTestId('toast')).toBeNull();
  });
});

describe('LocationToggle, refused permission and failed save', () => {
  it('keeps the save error instead of the refusal info', async () => {
    Location.hasServicesEnabledAsync.mockResolvedValue(true);
    Location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    mockFetchError();
    await render();

    await fireEvent(screen.getByRole('switch'), 'valueChange', true);

    expect(await screen.findByText('Network error. Please try again.')).toBeTruthy();
    expect(screen.queryByText('Permission denied')).toBeNull();
  });
});
