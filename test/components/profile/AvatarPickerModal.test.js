// The avatar modal used `animationType="fade"` and opaque system bars: on
// Android the status and navigation bars stayed undimmed above and below its
// dark backdrop. It takes the structure of the app's dark-backdrop modals
// (TagsMultiSelect): translucent bars, no native animation, and a fade-out
// that plays before the Modal unmounts.
import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import { finishAnimations, holdAnimations } from '../../helpers/animations';
import AvatarPickerModal from '../../../components/profile/AvatarPickerModal';

const en = { locale: { value: { lang: 'en' } } };

function renderModal(visible, handlers = {}) {
  const props = { onClose: jest.fn(), onChoose: jest.fn(), ...handlers };
  return renderWithProviders(<AvatarPickerModal visible={visible} {...props} />, {
    withNavigation: false,
    preloadedState: en,
  }).then((utils) => ({ ...utils, props }));
}

describe('AvatarPickerModal', () => {
  it('dims the system bars and leaves the animation to Reanimated', async () => {
    await renderModal(true);

    const modal = screen.getByTestId('avatar-modal');
    expect(modal.props.statusBarTranslucent).toBe(true);
    expect(modal.props.navigationBarTranslucent).toBe(true);
    expect(modal.props.animationType).toBe('none');
  });

  it('closes on a tap outside the card and hands over the chosen avatar', async () => {
    const { props } = await renderModal(true);

    await fireEvent.press(screen.getByTestId('avatar-modal-backdrop'));
    expect(props.onClose).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText('Choose avatar_M3'));
    expect(props.onChoose).toHaveBeenCalledWith('avatar_M3');
  });

  // 8 avatars, 3 a row, spread by space-between: the last row of 2 put
  // them at the edges with a hole in the middle. A filler completes it.
  it('fills the last row so every avatar stays in its column', async () => {
    await renderModal(true);

    const avatars = screen.getAllByRole('button', { name: /^Choose / });
    // Hidden from screen readers, so not found by default.
    const fillers = screen.getAllByTestId('avatar-grid-filler', { includeHiddenElements: true });
    expect((avatars.length + fillers.length) % 3).toBe(0);
    expect(fillers.length).toBeLessThan(3);
  });

  it('stays on screen while it fades out, then unmounts', async () => {
    const { rerender, props } = await renderModal(true);
    holdAnimations();

    await rerender(<AvatarPickerModal visible={false} {...props} />);
    expect(screen.getByText('Select your avatar')).toBeTruthy();

    await act(() => finishAnimations());
    expect(screen.queryByText('Select your avatar')).toBeNull();
  });
});
