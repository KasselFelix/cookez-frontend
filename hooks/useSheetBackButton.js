import { useContext, useEffect } from 'react';
import { BackHandler } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { useSharedValue } from 'react-native-reanimated';

/**
 * The Android back button (or back gesture) closes an open bottom sheet
 * instead of leaving the screen: @gorhom/bottom-sheet does not listen to it.
 *
 *   const animatedIndex = useSheetBackButton(sheetRef);
 *   <BottomSheet ref={sheetRef} animatedIndex={animatedIndex} … />
 *
 * Reads where the sheet is rather than its events: closed before it finished
 * opening, a sheet sends no onChange, and the button would stay taken.
 *
 * @param {{ current: { close: () => void } | null }} sheetRef
 * @param {number} [opening] another number at each opening, for a sheet that
 *   the app draws around its navigator: the button asks the last listener
 *   first, and the navigator's would leave the screen
 * @returns {import('react-native-reanimated').SharedValue<number>} position of
 *   the sheet, kept up to date by the sheet itself: -1 once closed
 */
export default function useSheetBackButton(sheetRef, opening) {
  const animatedIndex = useSharedValue(-1);
  // The context rather than useFocusEffect(), which throws out of a navigator.
  const navigation = useContext(NavigationContext);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      const open = animatedIndex.get() > -1;
      // A sheet left open on a screen no longer in front must not take the button.
      if (!open || navigation?.isFocused() === false) return false;
      sheetRef.current?.close();
      return true;
    });
    return () => subscription.remove();
  }, [animatedIndex, navigation, sheetRef, opening]);

  return animatedIndex;
}
