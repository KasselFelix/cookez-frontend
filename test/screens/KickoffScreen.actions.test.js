// Kickoff around the camera: the button to the recipes waits for a first
// ingredient, the word of an empty slot stays readable, and the home
// button wears the colors of the other actions in every theme.
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { contrastRatio } from '../helpers/colorDistance';
import { makeLoggedOutUserState } from '../factories/user';
import AuthGateProvider from '../../contexts/AuthGateProvider';
import KickoffScreen from '../../screens/KickoffScreen';
import { THEMES, THEME_KEYS } from '../../styles/themes';
import en from '../../i18n/translations/en.json';

jest.mock('expo-camera', () => {
  const { View } = require('react-native');
  return {
    CameraView: () => <View testID="camera" />,
    useCameraPermissions: () => [{ granted: true, status: 'granted' }, jest.fn(), jest.fn()],
  };
});

const navigation = { navigate: jest.fn() };
const tomato = { photo: null, data: { _id: 'i1', display_name: 'Tomato', g_per_serving: 100 } };

const renderKickoff = (ingredients = []) =>
  renderWithProviders(
    <AuthGateProvider>
      <KickoffScreen navigation={navigation} />
    </AuthGateProvider>,
    {
      preloadedState: { user: makeLoggedOutUserState(), ingredient: { value: ingredients } },
    },
  );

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

beforeEach(() => {
  global.fetch = jest.fn(() => new Promise(() => {}));
  navigation.navigate.mockClear();
});

describe('KickoffScreen actions', () => {
  it('keeps the way to the recipes disabled until a first ingredient', async () => {
    await renderKickoff();
    const next = screen.getByRole('button', { name: 'Next' });
    expect(next.props.accessibilityState).toMatchObject({ disabled: true });
    // The button keeps its background; only its icon turns off.
    expect(StyleSheet.flatten(next.props.style).backgroundColor).toBe(THEMES.light.flow.actionBg);
    expect(iconColor(next)).toBe(THEMES.light.flow.actionIconDisabled);
    await fireEvent.press(next);
    await fireEvent(next, 'pressOut');
    // Longer than the 200 ms release animation that would run the action.
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('opens Recap once an ingredient is picked', async () => {
    await renderKickoff([tomato]);
    const next = screen.getByRole('button', { name: 'Next (1)' });
    expect(next.props.accessibilityState).toMatchObject({ disabled: false });
    expect(iconColor(next)).toBe(THEMES.light.flow.actionIcon);
    // MyButton runs its action when the release animation ends.
    await fireEvent(next, 'pressOut');
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('Recap'));
  });

  it('writes the word of an empty slot in the label ink', async () => {
    await renderKickoff();
    const [word] = screen.getAllByText('Ingredient');
    expect(StyleSheet.flatten(word.props.style).color).toBe(THEMES.light.flow.label);
  });

  it.each(THEME_KEYS)('reads the empty slot word at 4.5:1 or more in %s', (key) => {
    const { flow } = THEMES[key];
    expect(contrastRatio(flow.label, flow.background)).toBeGreaterThanOrEqual(4.5);
  });

  it('draws the home button like the other actions, 48 wide', async () => {
    await renderKickoff();
    const home = screen.getByRole('button', { name: 'Home' });
    expect(StyleSheet.flatten(home.props.style)).toMatchObject({
      width: 48,
      height: 48,
      backgroundColor: THEMES.light.flow.actionBg,
    });
    expect(iconColor(home)).toBe(THEMES.light.flow.actionIcon);
  });

  it.each(THEME_KEYS)('shows the home icon at 3:1 or more on its disc in %s', (key) => {
    const { flow } = THEMES[key];
    expect(contrastRatio(flow.actionIcon, flow.actionBg)).toBeGreaterThanOrEqual(3);
  });
});

describe('KickoffScreen search window', () => {
  // Android asks the window itself: without onRequestClose the button did nothing.
  it('closes on the Android back button', async () => {
    await renderKickoff();
    // The button acts once its release animation is over.
    await fireEvent(screen.getByRole('button', { name: 'Add ingredient' }), 'pressOut');
    await fireEvent(await screen.findByTestId('kickoff-modal-close'), 'requestClose');
    await waitFor(() => expect(screen.queryByTestId('kickoff-modal-close')).toBeNull(), {
      timeout: 3000,
    });
  });

  // On a phone, a cancelled fetch rejects with its own error, not an
  // AbortError: every letter typed logged a failure.
  it('logs a search that failed, not the one the next letter cancels', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const failures = () => error.mock.calls.filter(([m]) => m === 'Ingredient search failed:');
    const searches = [];
    global.fetch = jest.fn(
      (url, { signal } = {}) =>
        new Promise((_, reject) => {
          if (!String(url).includes('/ingredients/')) return;
          searches.push({ url: String(url), reject });
          signal.addEventListener('abort', () =>
            reject(new TypeError('Fetch request has been canceled')),
          );
        }),
    );
    await renderKickoff();
    await fireEvent(screen.getByRole('button', { name: 'Add ingredient' }), 'pressOut');
    await screen.findByTestId('kickoff-modal-close');
    const field = screen.getByPlaceholderText(en.kickoff.modal.searchPlaceholder);

    await fireEvent.changeText(field, 'tom');
    await waitFor(() => expect(searches).toHaveLength(1));
    await fireEvent.changeText(field, 'toma');
    await waitFor(() => expect(searches).toHaveLength(2));
    expect(failures()).toEqual([]);

    await act(async () => searches[1].reject(new TypeError('Network request failed')));
    expect(failures()).toEqual([['Ingredient search failed:', 'Network request failed']]);
    error.mockRestore();
  });
});
