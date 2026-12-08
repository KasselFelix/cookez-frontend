import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useSelector, shallowEqual } from 'react-redux';
import CommentCard from './CommentCard';
import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

/**
 * CommentsSection
 * Reads comments from Redux (single source of truth) — never holds local state.
 *
 * @param {string} recipeId
 * @param {() => void} onPromptCompose — opens the BottomSheet composer
 */
export default function CommentsSection({ recipeId, onPromptCompose }) {
  const css = useTheme();
  const styles = makeStyles(css);

  const t = useT();
  const comments = useSelector((state) => {
    const recipe = state.recipe.value.find((r) => r._id === recipeId);
    return recipe?.comments ?? [];
  }, shallowEqual);

  const hasComments = comments.length > 0;

  const sortedComments = useMemo(() => {
    if (!hasComments) return comments;
    // Newest first — defensive fallback if `date` missing
    return [...comments].sort((a, b) => {
      const ta = a?.date ? new Date(a.date).getTime() : 0;
      const tb = b?.date ? new Date(b.date).getTime() : 0;
      return tb - ta;
    });
  }, [comments, hasComments]);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>
          {t('recipe.comments.title')}
          {hasComments ? ` (${comments.length})` : ''}
        </Text>
      </View>

      {!hasComments ? (
        <TouchableOpacity
          style={styles.emptyState}
          onPress={onPromptCompose}
          accessibilityRole="button"
          accessibilityLabel={t('recipe.comments.empty.title')}
          activeOpacity={0.7}
        >
          <FontAwesome name="comment-o" size={32} color={css.palette.neutral700} />
          <Text style={styles.emptyTitle}>{t('recipe.comments.empty.title')}</Text>
          <Text style={styles.emptyHint}>{t('recipe.comments.empty.hint')}</Text>
        </TouchableOpacity>
      ) : (
        <View>
          {sortedComments.map((c, i) => (
            <CommentCard
              // _id is the canonical key; index fallback guarantees uniqueness
              // even if both _id and username/date are missing — fixes
              // "Encountered two children with the same key (undefined-undefined)".
              key={c._id ? String(c._id) : `comment-fallback-${i}`}
              recipeId={recipeId}
              // Votes in either shape: CommentCard reads them through
              // modules/commentVotes.
              {...c}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    container: {
      marginTop: css.spacing.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: css.spacing.sm,
    },
    title: {
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h3Size,
      color: css.palette.neutral900,
    },
    emptyState: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: css.spacing.xl,
      paddingHorizontal: css.spacing.lg,
      // The card surface of each theme, like the sections above: secondary200,
      // which no theme overrides, stayed light in the dark theme.
      backgroundColor: css.palette.surfaceCard,
      borderRadius: css.radius.lg,
      minHeight: 44,
    },
    emptyTitle: {
      marginTop: css.spacing.sm,
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h4Size,
      color: css.palette.neutral900,
    },
    emptyHint: {
      marginTop: css.spacing.xs,
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySmSize,
      color: css.palette.neutral700,
      textAlign: 'center',
    },
  });
