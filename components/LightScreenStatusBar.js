// LightScreenStatusBar — dark status bar icons for a screen still styled by the
// static `styles/Global` (always light, whatever the theme).
//
// The root ThemedStatusBar draws light icons in the dark theme, which vanish
// on these light screens. Rendered only while the screen is focused: a tab or
// a screen left under the stack unmounts it, and the theme style comes back
// (expo-status-bar applies the last mounted StatusBar).
//
// Reads the navigation context instead of useIsFocused(), which throws outside
// a navigator (screen tests render screens alone): no navigator, no blur.
//
// Remove it from a screen once that screen reads its colors from useTheme().

import React, { useContext, useEffect, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';

export default function LightScreenStatusBar() {
  const navigation = useContext(NavigationContext);
  const [isFocused, setIsFocused] = useState(() => navigation?.isFocused() ?? true);

  useEffect(() => {
    if (!navigation) return undefined;
    setIsFocused(navigation.isFocused());
    const offFocus = navigation.addListener('focus', () => setIsFocused(true));
    const offBlur = navigation.addListener('blur', () => setIsFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);

  return isFocused ? <StatusBar style="dark" /> : null;
}
