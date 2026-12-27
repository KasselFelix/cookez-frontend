import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

// Longer than the slide between two screens (400 ms): an end that is never
// announced must not leave the screen waiting for ever.
const FALLBACK_MS = 1000;

/**
 * Whether the screen has stopped moving after the user came back to it from
 * the screen above. False from the moment it is left until the end of the
 * slide that brings it back.
 *
 * For a native preview such as the camera: started while the screen still
 * slides, it can keep its raw size on Android, in a corner of its frame.
 * Always true on iOS, and when only the tab changes: nothing slides there.
 * True at the first opening too: the camera starts a second time there, once
 * its picture sizes are known, when the slide is over.
 *
 * @param {object} navigation the prop of the screen
 * @returns {boolean}
 */
export default function useSettledOnReturn(navigation) {
  const [settled, setSettled] = useState(true);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    // In a tab, the stack that slides is the parent of the tabs.
    const inStack = navigation.getState?.()?.type === 'stack';
    const stack = inStack ? navigation : navigation.getParent?.();
    if (!stack?.addListener) return undefined;

    let timer;
    const settle = () => {
      clearTimeout(timer);
      setSettled(true);
    };
    const subscriptions = [
      stack.addListener('blur', () => {
        clearTimeout(timer);
        setSettled(false);
      }),
      stack.addListener('focus', () => {
        clearTimeout(timer);
        timer = setTimeout(settle, FALLBACK_MS);
      }),
      stack.addListener('transitionEnd', (event) => {
        if (!event.data.closing && stack.isFocused()) settle();
      }),
    ];
    return () => {
      clearTimeout(timer);
      subscriptions.forEach((unsubscribe) => unsubscribe());
    };
  }, [navigation]);

  return settled;
}
