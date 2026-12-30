import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

// iOS says it before the keyboard moves, Android once it is there.
const [SHOWN, HIDDEN] =
  Platform.OS === 'ios'
    ? ['keyboardWillShow', 'keyboardWillHide']
    : ['keyboardDidShow', 'keyboardDidHide'];

/**
 * Whether the keyboard is on screen. A field that has the focus does not say
 * it: the Android back button puts the keyboard away and leaves the focus.
 *
 * @returns {boolean}
 */
export default function useKeyboardShown() {
  const [isShown, setIsShown] = useState(() => Keyboard.isVisible());

  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener(SHOWN, () => setIsShown(true)),
      Keyboard.addListener(HIDDEN, () => setIsShown(false)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return isShown;
}
