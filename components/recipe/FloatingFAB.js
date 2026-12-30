import React from 'react';
import { StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../contexts/ThemeProvider';

/** What a page keeps free at its end, for its last line to stop above it. */
export const FAB_ROOM = 112;

/**
 * FloatingFAB
 * Bottom-right floating action button — primary entry point to comment composer.
 */
export default function FloatingFAB({ onPress, accessibilityLabel }) {
  const css = useTheme();
  const styles = makeStyles(css);

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onPress?.();
  };

  return (
    <TouchableOpacity
      style={styles.fab}
      onPress={handlePress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <FontAwesome name="plus" size={24} color={css.flow.actionIcon} />
    </TouchableOpacity>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    fab: {
      position: 'absolute',
      right: css.spacing.lg,
      bottom: Platform.OS === 'ios' ? css.spacing.xl : css.spacing.lg,
      width: 56,
      height: 56,
      borderRadius: css.radius.pill,
      // The theme's action colours: white on primary800 fell to 2.5:1 in dark.
      backgroundColor: css.flow.actionBg,
      alignItems: 'center',
      justifyContent: 'center',
      ...css.shadow.lg,
    },
  });
