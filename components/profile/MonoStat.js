import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../contexts/ThemeProvider';

/**
 * MonoStat
 * Single numeric stat cell — value on top, label below. The value uses the
 * display font with tabular figures, so numbers keep the same width (what the
 * system monospace font gave before, without its out-of-place look); the label
 * uses the UI font.
 *
 * Props:
 *  - value: string | number
 *  - label: string
 *  - valueColor: optional palette colour override for the value text
 *    (lets callers tint a single cell — e.g. accent for "expiring soon",
 *     error for "expired" — without forking the component).
 *  - labelColor: optional palette colour override for the label text.
 */
export default function MonoStat({ value, label, valueColor, labelColor }) {
  const css = useTheme();
  return (
    <View style={[styles.container, { paddingHorizontal: css.spacing.xs }]}>
      <Text
        style={[
          styles.value,
          {
            fontFamily: css.typography.fontDisplay,
            fontSize: css.typography.h4Size,
            color: valueColor ?? css.palette.neutral900,
          },
        ]}
        numberOfLines={1}
        accessibilityRole="text"
      >
        {String(value)}
      </Text>
      {/* Four cells share a 320 dp row: a long label ("CUISINÉS") shrinks a
          little instead of ending in an ellipsis. Short labels keep the caption size. */}
      <Text
        style={[
          styles.label,
          {
            fontFamily: css.typography.fontUI,
            fontSize: css.typography.captionSize,
            color: labelColor ?? css.palette.neutral500,
          },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  label: {
    // Fixed so a shrunk label keeps the cell height: values stay aligned.
    lineHeight: 18,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
    textAlign: 'center',
  },
});
