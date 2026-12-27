// The Android back button closes the pantry sheet before it leaves the profile.
import React from 'react';
import { act, screen } from '@testing-library/react-native';

import InventoryAddSheet from '../../../components/inventory/InventoryAddSheet';
import { makeUserState } from '../../factories/user';
import { fakeBackButton } from '../../helpers/backButton';
import { renderWithProviders } from '../../helpers/renderWithProviders';

jest.mock('@gorhom/bottom-sheet', () => require('../../helpers/movingBottomSheet'));

afterEach(() => jest.restoreAllMocks());

it('closes on the back button, then leaves it to the screen', async () => {
  const press = fakeBackButton();
  const sheet = React.createRef();
  await renderWithProviders(<InventoryAddSheet bottomSheetRef={sheet} onSubmit={jest.fn()} />, {
    withNavigation: false,
    preloadedState: { locale: { value: { lang: 'en' } }, user: makeUserState() },
  });
  await act(async () => sheet.current.snapToIndex(0));
  expect(screen.getByText('Add to inventory')).toBeTruthy();

  let taken;
  await act(async () => {
    taken = press();
  });
  expect(taken).toBe(true);
  expect(screen.queryByText('Add to inventory')).toBeNull();
  expect(press()).toBe(false);
});
