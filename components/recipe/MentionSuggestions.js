import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions } from 'react-native';

import UserAvatar from '../profile/UserAvatar';
import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

const PHOTO = 32;
const ROW = 48;
// Each height cuts a row, which shows that the list scrolls. On a small phone the
// keyboard leaves no room for more above the field and its button.
const HEIGHT = 212;
const SMALL_HEIGHT = 164;
const SMALL_WINDOW = 740;

/**
 * MentionSuggestions
 * The accounts to mention, above the field where an `@` is being typed.
 *
 * @param {{
 *   accounts: { username: string, image: string | null }[],
 *   onPick: (username: string) => void,
 * }} props
 */
export default function MentionSuggestions({ accounts, onPick }) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();
  const isSmall = useWindowDimensions().height < SMALL_WINDOW;

  return (
    <ScrollView
      testID="mention-suggestions"
      style={[styles.list, { maxHeight: isSmall ? SMALL_HEIGHT : HEIGHT }]}
      // The sheet around it scrolls too.
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      alwaysBounceVertical={false}
    >
      {accounts.map(({ username, image }) => (
        <Pressable
          key={username}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          onPress={() => onPick(username)}
          accessibilityRole="button"
          accessibilityLabel={t('comments.composer.mention', { username })}
        >
          <UserAvatar username={username} image={image} size={PHOTO} />
          <Text style={styles.name} numberOfLines={1}>
            {username}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    // To the edges of the sheet, over its margins.
    list: {
      marginHorizontal: -css.spacing.md,
      marginBottom: css.spacing.sm,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: ROW,
      paddingHorizontal: css.spacing.md,
    },
    pressed: {
      opacity: 0.7,
    },
    name: {
      flex: 1,
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h5Size,
      lineHeight: css.typography.h5Line,
      color: css.palette.neutral900,
    },
  });
