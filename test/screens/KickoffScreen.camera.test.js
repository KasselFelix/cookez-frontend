// Camera permission on Kickoff: the system asks by itself only the first
// time; after a refusal the camera frame says why and offers to allow it,
// or to open the settings once the refusal is final, while the search and
// the home button stay available. The flip and flash buttons over the
// preview are named for screen readers.
import React from 'react';
import { AppState, Linking, Platform, StyleSheet } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { THEMES } from '../../styles/themes';
import { fakeNavigation } from '../helpers/fakeNavigation';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeLoggedOutUserState, makeUserState } from '../factories/user';
import AuthGateProvider from '../../contexts/AuthGateProvider';
import KickoffScreen from '../../screens/KickoffScreen';
import en from '../../i18n/translations/en.json';

let mockPermission;
const mockRequestPermission = jest.fn();
const mockGetPermission = jest.fn();

jest.mock('expo-camera', () => {
  const { View } = require('react-native');
  return {
    CameraView: ({ style }) => <View testID="camera" style={style} />,
    useCameraPermissions: () => [mockPermission, mockRequestPermission, mockGetPermission],
  };
});

const DENIED = { granted: false, status: 'denied', canAskAgain: true };
const DENIED_FOR_GOOD = { granted: false, status: 'denied', canAskAgain: false };

// Color of the glyph a FontAwesome icon renders inside a button, found by
// its icon font (the button may also hold a count or carry a text color).
const iconColor = (node) => {
  const style = StyleSheet.flatten(node.props?.style);
  if (/FontAwesome/.test(style?.fontFamily ?? '')) return style.color;
  for (const child of node.children ?? []) {
    const found = typeof child === 'object' ? iconColor(child) : undefined;
    if (found) return found;
  }
  return undefined;
};

const navigation = { navigate: jest.fn() };
const kickoff = (nav = navigation) => (
  <AuthGateProvider>
    <KickoffScreen navigation={nav} />
  </AuthGateProvider>
);

const renderKickoff = (nav, user = makeLoggedOutUserState()) =>
  renderWithProviders(kickoff(nav), { preloadedState: { user } });

beforeEach(() => {
  global.fetch = jest.fn(() => new Promise(() => {}));
  mockRequestPermission.mockClear();
  mockGetPermission.mockClear();
});

describe('KickoffScreen camera permission', () => {
  it('asks the system by itself the first time', async () => {
    mockPermission = { granted: false, status: 'undetermined', canAskAgain: true };
    await renderKickoff();
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
  });

  it('asks only once even if a later read still says undetermined', async () => {
    // The system dialog sends the app to the background; read on its
    // return, the permission can still be undetermined just after a refusal.
    mockPermission = { granted: false, status: 'undetermined', canAskAgain: true };
    const { rerender } = await renderKickoff();
    mockPermission = { granted: false, status: 'undetermined', canAskAgain: true };
    await rerender(kickoff());
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
  });

  it('shows the camera and the shutter once allowed', async () => {
    mockPermission = { granted: true, status: 'granted', canAskAgain: true };
    await renderKickoff();
    expect(screen.getByTestId('camera')).toBeTruthy();
    expect(screen.getByTestId('kickoff-snap')).toBeTruthy();
    expect(screen.queryByTestId('kickoff-camera-denied')).toBeNull();
    expect(mockRequestPermission).not.toHaveBeenCalled();
  });

  it('after a refusal, explains and offers to allow the camera, without asking by itself', async () => {
    mockPermission = DENIED;
    await renderKickoff();
    expect(mockRequestPermission).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        'Allow the camera to recognise your ingredients from a photo. You can also add them with the search.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Allow the camera' }));
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
  });

  it('keeps the home button and the search, without camera, shutter or camera buttons', async () => {
    mockPermission = DENIED;
    await renderKickoff();
    expect(screen.queryByTestId('camera')).toBeNull();
    expect(screen.queryByTestId('kickoff-snap')).toBeNull();
    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
    expect(screen.getByTestId('kickoff-add-ingredient')).toBeTruthy();
  });

  it('opens the settings once the refusal is final', async () => {
    mockPermission = DENIED_FOR_GOOD;
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderKickoff();
    expect(screen.queryByRole('button', { name: 'Allow the camera' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Open settings' }));
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(mockRequestPermission).not.toHaveBeenCalled();
    openSettings.mockRestore();
  });

  it('names the flip and flash buttons, 48 wide, the lit flash in the theme amber', async () => {
    mockPermission = { granted: true, status: 'granted', canAskAgain: true };
    await renderKickoff();
    const flip = screen.getByRole('button', { name: 'Switch camera' });
    expect(StyleSheet.flatten(flip.props.style)).toMatchObject({ width: 48, height: 48 });

    const flash = screen.getByRole('button', { name: 'Turn the flash on' });
    expect(StyleSheet.flatten(flash.props.style)).toMatchObject({ width: 48, height: 48 });
    await fireEvent.press(flash);
    const lit = screen.getByRole('button', { name: 'Turn the flash off' });
    expect(iconColor(lit)).toBe(THEMES.light.flow.flashOn);
  });

  it('reads the permission again when the app comes back from the settings', async () => {
    mockPermission = DENIED_FOR_GOOD;
    const listeners = [];
    const addListener = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((type, listener) => {
        if (type === 'change') listeners.push(listener);
        return { remove: jest.fn() };
      });
    await renderKickoff();
    await act(async () => listeners.forEach((listener) => listener('active')));
    expect(mockGetPermission).toHaveBeenCalled();
    addListener.mockRestore();
  });
});

describe('KickoffScreen camera preview', () => {
  // Without a size the CameraView is 0 px high and its frame stays black, with
  // no error: a style name React Native had removed left it that way.
  it('gives the preview the size of its frame', async () => {
    mockPermission = { granted: true, status: 'granted', canAskAgain: true };
    await renderKickoff();

    const style = StyleSheet.flatten(screen.getByTestId('camera').props.style);
    expect(style).toMatchObject({ width: '100%', height: '100%' });
  });

  it('starts again only once the screen has stopped sliding back', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    mockPermission = { granted: true, status: 'granted', canAskAgain: true };
    const nav = fakeNavigation('stack');
    await renderKickoff(nav);
    expect(screen.getByTestId('camera')).toBeTruthy();

    await act(async () => nav.leave());
    await act(async () => nav.comeBack());
    expect(screen.queryByTestId('camera')).toBeNull();
    expect(screen.getByTestId('kickoff-camera-flip')).toBeTruthy();

    await act(async () => nav.endSlide());
    expect(screen.getByTestId('camera')).toBeTruthy();
    platform.restore();
  });

  it('ignores the shutter while the screen slides back, without an error', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    mockPermission = { granted: true, status: 'granted', canAskAgain: true };
    const nav = fakeNavigation('stack');
    await renderKickoff(nav, makeUserState());
    await act(async () => nav.leave());
    await act(async () => nav.comeBack());

    await fireEvent.press(screen.getByTestId('kickoff-snap'));
    expect(screen.queryByText(en.kickoff.photoFailed)).toBeNull();

    // The camera of this test takes no photo: once back, the failure is told.
    await act(async () => nav.endSlide());
    await fireEvent.press(screen.getByTestId('kickoff-snap'));
    expect(await screen.findByText(en.kickoff.photoFailed)).toBeTruthy();
    platform.restore();
  });
});
