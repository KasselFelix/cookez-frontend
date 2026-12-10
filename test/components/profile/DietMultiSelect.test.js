// Emptying the list must not bring back the legacy
// single `settings.diet`, which readDietRestrictions falls back to.
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { mockFetchJsonAlways } from '../../mocks/api';
import DietMultiSelect from '../../../components/profile/DietMultiSelect';

describe('DietMultiSelect', () => {
  it('clears the legacy diet when the user unticks every restriction', async () => {
    mockFetchJsonAlways({
      result: true,
      updated: { dietRestrictions: [], settings: { diet: '' } },
    });
    const onClose = jest.fn();
    await renderWithProviders(<DietMultiSelect visible onClose={onClose} />, {
      withNavigation: false,
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user: {
          value: {
            username: 'chef',
            token: 'tok',
            dietRestrictions: [],
            settings: { diet: 'gluten_free' },
          },
        },
      },
    });

    await fireEvent.press(await screen.findByLabelText('Gluten free'));
    await fireEvent.press(screen.getByText('Save'));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [, init] = global.fetch.mock.calls.find(([url]) =>
      String(url).includes('/users/profile'),
    );
    expect(JSON.parse(init.body)).toEqual({ dietRestrictions: [], diet: '' });
  });
});

describe('DietMultiSelect errors', () => {
  it('shows a failed save inside the modal, translated, and keeps it open', async () => {
    mockFetchJsonAlways({ result: false, error: 'Invalid token' });
    const onClose = jest.fn();
    await renderWithProviders(<DietMultiSelect visible onClose={onClose} />, {
      withNavigation: false,
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user: { value: { username: 'chef', token: 'tok', dietRestrictions: [], settings: {} } },
      },
    });

    await fireEvent.press(await screen.findByLabelText('Gluten free'));
    await fireEvent.press(screen.getByText('Save'));

    expect(
      await screen.findByText('Your session has expired. Sign in again to save your changes.'),
    ).toBeTruthy();
    expect(screen.queryByText('Invalid token')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    // The next choice clears it.
    await fireEvent.press(screen.getByLabelText('Gluten free'));
    expect(screen.queryByTestId('diet-error')).toBeNull();
  });
});
