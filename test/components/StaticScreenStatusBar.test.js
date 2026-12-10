import React from 'react';
import { act, render } from '@testing-library/react-native';
import { NavigationContext } from '@react-navigation/native';

import StaticScreenStatusBar from '../../components/StaticScreenStatusBar';

const mockStatusBar = jest.fn(() => null);
jest.mock('expo-status-bar', () => ({
  StatusBar: (props) => mockStatusBar(props),
}));

// Screen navigation object reduced to what the component reads.
function makeNavigation(focused) {
  const listeners = { focus: new Set(), blur: new Set() };
  return {
    isFocused: () => focused,
    addListener: (event, cb) => {
      listeners[event].add(cb);
      return () => listeners[event].delete(cb);
    },
    emit: (event) => {
      focused = event === 'focus';
      listeners[event].forEach((cb) => cb());
    },
  };
}

function renderInScreen(navigation) {
  return render(
    <NavigationContext.Provider value={navigation}>
      <StaticScreenStatusBar />
    </NavigationContext.Provider>,
  );
}

describe('StaticScreenStatusBar', () => {
  beforeEach(() => {
    mockStatusBar.mockClear();
  });

  it('draws dark icons while its light screen is focused', async () => {
    await renderInScreen(makeNavigation(true));

    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });
  });

  it('draws light icons for a screen with a dark header', async () => {
    await render(
      <NavigationContext.Provider value={makeNavigation(true)}>
        <StaticScreenStatusBar style="light" />
      </NavigationContext.Provider>,
    );

    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'light' });
  });

  it('leaves the status bar to the theme while its screen is blurred, and takes it back on focus', async () => {
    const navigation = makeNavigation(true);
    await renderInScreen(navigation);
    mockStatusBar.mockClear();

    await act(() => navigation.emit('blur'));
    expect(mockStatusBar).not.toHaveBeenCalled();

    await act(() => navigation.emit('focus'));
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });
  });

  it('renders nothing for a screen opened under another one', async () => {
    await renderInScreen(makeNavigation(false));

    expect(mockStatusBar).not.toHaveBeenCalled();
  });

  it('keeps the dark icons outside a navigator', async () => {
    await render(<StaticScreenStatusBar />);

    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });
  });
});
