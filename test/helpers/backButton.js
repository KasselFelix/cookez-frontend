// The Android back button. Jest runs as iOS, where BackHandler does nothing.
import { BackHandler } from 'react-native';

/**
 * Call it before the render.
 *
 * @returns {() => boolean} presses the button: asks the listeners as Android
 *   does, the latest first, and says whether one of them took it. When none
 *   does, the app leaves the screen.
 */
export function fakeBackButton() {
  const listeners = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.push(listener);
    return { remove: () => listeners.splice(listeners.indexOf(listener), 1) };
  });
  return () => [...listeners].reverse().some((listener) => listener() === true);
}
