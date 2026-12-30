// The photo an account chose, or the initial of its username. Every sign-up
// sends default_M: without the initial, all of them had the same grey face.
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import UserAvatar from '../../../components/profile/UserAvatar';
import { availableImages } from '../../../modules/avatars';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import { contrastRatio, deltaE } from '../../helpers/colorDistance';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const renderAvatar = (props) =>
  renderWithProviders(<UserAvatar username="marie" size={40} testID="avatar" {...props} />, {
    withNavigation: false,
  });
// Hidden from screen readers, so from the queries too unless asked for.
const hidden = { includeHiddenElements: true };
const avatar = () => screen.getByTestId('avatar', hidden);
const photo = () => avatar().queryAll((node) => node.type === 'Image')[0];

describe('UserAvatar', () => {
  it.each([
    ['the photo of every sign-up', 'default_M'],
    ['its older version', 'default_F'],
    ['a deleted account', null],
    ['a server that sends no photo', undefined],
    ['a photo this version does not know', 'avatar_X9'],
  ])('shows the initial for %s', async (_label, image) => {
    await renderAvatar({ image });
    expect(screen.getByText('M', hidden)).toBeTruthy();
    expect(photo()).toBeUndefined();
  });

  it('shows a chosen preset, also one named like a default', async () => {
    for (const image of ['avatar_F2', 'default_M1']) {
      const { unmount } = await renderAvatar({ image });
      const { path } = availableImages.find(({ nameFile }) => nameFile === image);
      expect(photo().props.source).toEqual(path);
      expect(screen.queryByText('M', hidden)).toBeNull();
      await unmount();
    }
  });

  it('shows an uploaded photo, then the initial if it does not load', async () => {
    await renderAvatar({ image: 'https://res.cloudinary.com/x/marie.jpg' });
    expect(photo().props.source).toEqual({ uri: 'https://res.cloudinary.com/x/marie.jpg' });

    await fireEvent(photo(), 'error');
    expect(screen.getByText('M', hidden)).toBeTruthy();
    expect(photo()).toBeUndefined();
  });

  it('gives a new photo its chance after a broken one', async () => {
    const { rerender } = await renderAvatar({ image: 'https://x.test/old.jpg' });
    await fireEvent(photo(), 'error');
    await rerender(
      <UserAvatar username="marie" size={40} testID="avatar" image="https://x.test/new.jpg" />,
    );
    expect(photo().props.source).toEqual({ uri: 'https://x.test/new.jpg' });
  });

  it.each([
    ['🍕pizzaiolo', '🍕'],
    ['éloïse', 'É'],
    [undefined, '?'],
  ])('writes a whole first character of %s', async (username, initial) => {
    await renderAvatar({ username });
    expect(screen.getByText(initial, hidden)).toBeTruthy();
  });

  it('says nothing to a screen reader', async () => {
    await renderAvatar({ image: 'avatar_F2' });
    expect(screen.queryByTestId('avatar')).toBeNull();
  });
});

describe('UserAvatar colours', () => {
  afterEach(() => AsyncStorage.clear());

  // Seen on the comments, on a card (profile) and on a sheet.
  it.each(THEME_KEYS)('keeps the initial readable and the circle visible in %s', async (key) => {
    await AsyncStorage.setItem('userTheme', key);
    await renderAvatar({ image: 'default_M' });
    const { surface, palette } = THEMES[key];
    const circle = () => StyleSheet.flatten(avatar().props.style).backgroundColor;
    await waitFor(() => expect(circle()).toBe(surface.avatar));
    const { color } = StyleSheet.flatten(screen.getByText('M', hidden).props.style);
    expect(contrastRatio(color, circle())).toBeGreaterThanOrEqual(4.5);
    expect(deltaE(circle(), surface.comment)).toBeGreaterThan(9);
    expect(deltaE(circle(), palette.surfaceCard)).toBeGreaterThan(9);
  });
});
