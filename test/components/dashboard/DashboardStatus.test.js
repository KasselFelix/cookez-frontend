// DashboardLoadError: a failed load asks to check the connection. A session
// the server no longer knows never reaches it: it signs out
// (modules/sessionExpiry.js).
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
});
