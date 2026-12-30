// Development only (mounted under __DEV__ in App.js): listens for
// cookez-dev://dev/theme?name=<themeKey> and applies the theme, so a Maestro flow can capture one
// screen in the five themes without navigating through Settings. The view it draws carries the name
// of the theme on screen: a loaded screen takes seconds to change in a debug build, and the flow
// waits for `dev-theme-<themeKey>` before it captures.
import { useEffect } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { useThemeControls } from '../../contexts/ThemeProvider';
import { parseDevThemeUrl } from '../../modules/devThemeLink';

export default function DevThemeLink() {
  const { setTheme, themeKey } = useThemeControls();

  useEffect(() => {
    const apply = (url) => {
      const themeKey = parseDevThemeUrl(url);
      if (themeKey) setTheme(themeKey);
    };
    Linking.getInitialURL()
      .then(apply)
      .catch(() => {});
    const subscription = Linking.addEventListener('url', ({ url }) => apply(url));
    return () => subscription.remove();
  }, [setTheme]);

  return (
    <View
      testID={`dev-theme-${themeKey}`}
      collapsable={false}
      pointerEvents="none"
      style={styles.marker}
    />
  );
}

const styles = StyleSheet.create({
  marker: { position: 'absolute', top: '50%', left: 0, width: 1, height: 1 },
});
