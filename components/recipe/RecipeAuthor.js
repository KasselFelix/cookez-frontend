import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import AuthorPhoto from './AuthorPhoto';

const PHOTO = 32;

/**
 * RecipeAuthor
 * Under the title of a recipe: its creator, whose profile it opens, or the
 * catalog of the app, which opens nothing. Nothing until it is known.
 *
 * @param {{
 *   author?: { username: string, image: string | null } | null,
 *   user?: object,
 *   onOpenProfile: (username: string) => void,
 * }} props `author`: undefined while it is not loaded, null for a recipe of
 *   the catalog
 */
export default function RecipeAuthor({ author, user, onOpenProfile }) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();

  if (author === undefined) return null;

  const photo = <AuthorPhoto author={author} user={user} size={PHOTO} />;
  if (author === null) {
    return (
      <View style={styles.row}>
        {photo}
        <Text style={styles.catalog}>{t('recipe.author.catalog')}</Text>
      </View>
    );
  }
  return (
    <Pressable
      style={[styles.row, styles.link]}
      onPress={() => onOpenProfile(author.username)}
      accessibilityRole="button"
      accessibilityLabel={t('comments.openProfile', { username: author.username })}
    >
      {photo}
      <Text style={styles.name} numberOfLines={1}>
        {author.username}
      </Text>
    </Pressable>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: css.spacing.sm,
      minHeight: 48,
      marginTop: css.spacing.xs,
    },
    // As wide as what it shows: the rest of the line opens nothing.
    link: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
    },
    name: {
      flexShrink: 1,
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h5Size,
      lineHeight: css.typography.h5Line,
      color: css.palette.neutral900,
    },
    catalog: {
      flexShrink: 1,
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.palette.neutral700,
    },
  });
