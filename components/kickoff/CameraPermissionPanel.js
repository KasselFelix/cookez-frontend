// What the camera frame of Kickoff shows while the camera is not allowed:
// a sentence and one button. "Allow" while the system can still ask;
// once the refusal is final (twice on Android, once on iOS) only the
// system settings can give the camera back.

import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

export default function CameraPermissionPanel({ canAskAgain, onAllow }) {
  const css = useTheme();
  const t = useT();
  const label = canAskAgain ? t('kickoff.camera.allow') : t('kickoff.camera.openSettings');
  const onPress = canAskAgain ? onAllow : () => Linking.openSettings().catch(() => {});

  return (
    <View testID="kickoff-camera-denied" style={[styles.container, { padding: css.spacing.lg }]}>
      <Text
        style={[
          styles.message,
          {
            color: css.palette.white,
            fontFamily: css.typography.bodyFamily,
            fontSize: css.typography.bodySize,
            lineHeight: css.typography.bodyLine,
            marginBottom: css.spacing.md,
          },
        ]}
      >
        {t('kickoff.camera.denied')}
      </Text>
      <TouchableOpacity
        testID="kickoff-camera-permission"
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[
          styles.button,
          {
            backgroundColor: css.flow.actionBg,
            borderRadius: css.radius.pill,
            paddingHorizontal: css.spacing.lg,
          },
        ]}
      >
        <Text
          style={{
            color: css.flow.actionIcon,
            fontFamily: css.typography.fontUI,
            fontSize: css.typography.bodySize,
          }}
        >
          {label}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    textAlign: 'center',
  },
  button: {
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
