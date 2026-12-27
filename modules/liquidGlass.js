// Whether the iOS 26 system glass (expo-glass-effect) can be drawn.
//
// Android and iOS before 26 get the look-alike built from expo-blur. The check
// reads a native module: a binary without it (an older Expo Go, a build made
// before the module was added) throws, and some iOS 26 betas lack the API and
// crash the view (expo/expo#40911). Both fall back to the look-alike.

import { Platform } from 'react-native';
import { isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';

export function hasLiquidGlass(os = Platform.OS) {
  if (os !== 'ios') return false;
  try {
    return isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
  } catch {
    return false;
  }
}
