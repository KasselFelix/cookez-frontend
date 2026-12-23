// InventorySummaryRow — one line that sums up the pantry: the item count,
// then what needs attention (expiring soon, expired), each behind a dot of
// its colour. A count at 0 is left out, so a healthy pantry reads "4 items".
//
// It replaced a 2x2 grid of shadowed cards that took a screen band for four
// numbers. The colour sits on the dot, not on the text: amber text on the
// cream surfaces would fall under 4.5:1.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

const DOT_SIZE = 8;

/**
 * @param {{ summary?: { total?: number, expiringSoon?: number, expired?: number } }} props
 */
export default function InventorySummaryRow({ summary }) {
  const css = useTheme();
  const t = useT();

  const total = summary?.total ?? 0;
  const expiringSoon = summary?.expiringSoon ?? 0;
  const expired = summary?.expired ?? 0;

  const segments = [
    { key: 'total', text: t('profile.inventory.summary.items', { count: total }) },
    expiringSoon > 0 && {
      key: 'expiringSoon',
      text: t('profile.inventory.summary.expiringSoon', { count: expiringSoon }),
      dot: css.palette.warningInk,
    },
    expired > 0 && {
      key: 'expired',
      text: t('profile.inventory.summary.expired', { count: expired }),
      dot: css.palette.error,
    },
  ].filter(Boolean);

  const textStyle = {
    fontFamily: css.typography.fontUI,
    fontSize: css.typography.bodySmSize,
    lineHeight: css.typography.bodySmLine,
  };

  return (
    <View
      testID="inventory-summary"
      accessible
      accessibilityRole="summary"
      accessibilityLabel={segments.map((s) => s.text).join(', ')}
      style={[
        styles.row,
        { paddingHorizontal: css.spacing.md, columnGap: css.spacing.md, rowGap: css.spacing.xs },
      ]}
    >
      {segments.map((s) => (
        <View key={s.key} style={[styles.segment, { gap: css.spacing.xs }]}>
          {s.dot ? (
            <View style={[styles.dot, { backgroundColor: s.dot, borderRadius: css.radius.pill }]} />
          ) : null}
          <Text
            style={[
              textStyle,
              s.dot
                ? { color: css.palette.neutral700 }
                : { color: css.palette.neutral900, fontWeight: '600' },
            ]}
          >
            {s.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
  },
});
