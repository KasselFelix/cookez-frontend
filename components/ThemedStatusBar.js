// ThemedStatusBar — status bar icons and clock that follow the theme chosen
// in the app, not the phone's light or dark mode.
//
// Without it, `userInterfaceStyle: automatic` lets the system pick the style:
// a phone in dark mode drew white icons on the light pastel themes, and a
// phone in light mode drew dark icons on the dark theme.

import React from 'react';
import { StatusBar } from 'expo-status-bar';

import { useTheme } from '../contexts/ThemeProvider';

export default function ThemedStatusBar() {
  const css = useTheme();
  return <StatusBar style={css.statusBarStyle} />;
}
