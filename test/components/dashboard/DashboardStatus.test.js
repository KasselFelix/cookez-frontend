// DashboardLoadError: a network failure asks to check the connection, a
// session the server no longer knows asks to sign in again.
import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { DashboardLoadError } from '../../../components/dashboard/DashboardStatus';
import { renderWithProviders } from '../../helpers/renderWithProviders';

describe('DashboardLoadError', () => {
  it('asks to check the connection, and retries', async () => {
    const onRetry = jest.fn();
    await renderWithProviders(<DashboardLoadError onRetry={onRetry} />);
    expect(screen.getByText('Check your connection and try again.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Retry loading recipes'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('asks to sign in again when the session expired', async () => {
    await renderWithProviders(<DashboardLoadError onRetry={jest.fn()} sessionExpired />);
    expect(
      screen.getByText('Your session has expired. Sign out in Settings, then sign in again.'),
    ).toBeTruthy();
    expect(screen.queryByText('Check your connection and try again.')).toBeNull();
  });
});
