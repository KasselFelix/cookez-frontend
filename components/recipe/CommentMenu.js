import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Pencil, Trash2 } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

/**
 * CommentMenu
 * What one can do with one's own comment, in the sheet of the comments.
 *
 * @param {{ onEdit: () => void, onDelete: () => void }} props
 */
export default function CommentMenu({ onEdit, onDelete }) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();
  const insets = useSafeAreaInsets();

  const row = (label, Icon, color, onPress) => (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
    >
      <Icon size={22} color={color} />
      <Text style={styles.label}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={{ paddingBottom: css.spacing.sm + insets.bottom }}>
      {row(t('comments.edit'), Pencil, css.palette.neutral900, onEdit)}
      {row(t('comments.delete.action'), Trash2, css.palette.error, onDelete)}
    </View>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: css.spacing.md,
      minHeight: 56,
    },
    label: {
      flexShrink: 1,
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.bodySize,
      lineHeight: css.typography.bodyLine,
      color: css.palette.neutral900,
    },
  });
