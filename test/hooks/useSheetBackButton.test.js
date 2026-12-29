// The Android back button closes an open sheet, and only then. Run as written,
// then as the app runs it, compiled by the React Compiler.
import path from 'node:path';
import React from 'react';
import { BackHandler } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { renderHook } from '@testing-library/react-native';

import { fakeBackButton } from '../helpers/backButton';
import { requireCompiled } from '../helpers/reactCompiler';

const HOOK = path.resolve(__dirname, '../../hooks/useSheetBackButton.js');

afterEach(() => jest.restoreAllMocks());

describe.each([
  ['as written', () => require('../../hooks/useSheetBackButton').default],
  ['compiled', () => requireCompiled(HOOK).default],
])('useSheetBackButton, %s', (_how, load) => {
  const setUp = async ({ focused } = {}) => {
    const useSheetBackButton = load();
    const press = fakeBackButton();
    const sheet = { current: { close: jest.fn() } };
    const navigation = { isFocused: () => focused };
    const wrapper = ({ children }) => (
      <NavigationContext.Provider value={navigation}>{children}</NavigationContext.Provider>
    );
    const options = focused === undefined ? undefined : { wrapper };
    const { result, rerender, unmount } = await renderHook(
      ({ opening }) => useSheetBackButton(sheet, opening),
      { initialProps: {}, ...options },
    );
    const open = (opening) => rerender({ opening });
    return { press, sheet, position: result.current, open, unmount };
  };

  it('closes the sheet, open or still moving, and keeps the screen', async () => {
    const { press, sheet, position } = await setUp({ focused: true });
    for (const index of [0, 1, -0.4]) {
      sheet.current.close.mockClear();
      position.set(index);
      expect(press()).toBe(true);
      expect(sheet.current.close).toHaveBeenCalledTimes(1);
    }
  });

  // No event says so when the sheet is closed before it finished opening.
  it('leaves the button to the screen once the sheet is closed', async () => {
    const { press, sheet, position } = await setUp({ focused: true });
    expect(press()).toBe(false);
    position.set(-0.6);
    position.set(-1);
    expect(press()).toBe(false);
    expect(sheet.current.close).not.toHaveBeenCalled();
  });

  it('leaves the button to the screen in front', async () => {
    const { press, sheet, position } = await setUp({ focused: false });
    position.set(0);
    expect(press()).toBe(false);
    expect(sheet.current.close).not.toHaveBeenCalled();
  });

  // A sheet around the navigator is there first, and the button asks the last one.
  it('comes before the navigator each time it opens', async () => {
    const { press, sheet, position, open } = await setUp();
    const leave = jest.fn(() => true);
    BackHandler.addEventListener('hardwareBackPress', leave);
    for (const opening of [1, 2]) {
      sheet.current.close.mockClear();
      await open(opening);
      position.set(0);
      expect(press()).toBe(true);
      expect(sheet.current.close).toHaveBeenCalledTimes(1);
      expect(leave).not.toHaveBeenCalled();
      position.set(-1);
      press();
      expect(leave).toHaveBeenCalledTimes(1);
      leave.mockClear();
      BackHandler.addEventListener('hardwareBackPress', leave);
    }
  });

  it('works out of a navigator, and stops with its component', async () => {
    const { press, position, unmount } = await setUp();
    position.set(0);
    expect(press()).toBe(true);
    await unmount();
    expect(press()).toBe(false);
  });
});
