import React from 'react';
import { act, render } from '@testing-library/react-native';
import { NavigationContext } from '@react-navigation/native';

import LightScreenStatusBar from '../../components/LightScreenStatusBar';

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
      <LightScreenStatusBar />
    </NavigationContext.Provider>,
  );
}

describe('LightScreenStatusBar', () => {
  beforeEach(() => {
    mockStatusBar.mockClear();
  });

  it('draws dark icons while its light screen is focused', () => {
    renderInScreen(makeNavigation(true));

    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });
  });

  it('leaves the status bar to the theme while its screen is blurred, and takes it back on focus', () => {
    const navigation = makeNavigation(true);
    renderInScreen(navigation);
    mockStatusBar.mockClear();

    act(() => navigation.emit('blur'));
    expect(mockStatusBar).not.toHaveBeenCalled();

    act(() => navigation.emit('focus'));
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });
  });

  it('renders nothing for a screen opened under another one', () => {
    renderInScreen(makeNavigation(false));

    expect(mockStatusBar).not.toHaveBeenCalled();
  });

  it('keeps the dark icons outside a navigator', () => {
    render(<LightScreenStatusBar />);

    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'dark' });
  });
});
