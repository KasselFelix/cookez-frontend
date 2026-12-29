import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';

import UserAvatar from '../profile/UserAvatar';
import { useTheme } from '../../contexts/ThemeProvider';
import useCommentThreads from '../../hooks/useCommentThreads';
import useT from '../../i18n/useT';
import { areCommentsLoaded } from '../../modules/commentThreads';
import CommentThread from './CommentThread';
import { FAB_ROOM } from './FloatingFAB';
import { MAIN } from './commentGeometry';

/**
 * CommentsSection
 * The comments of a recipe, as threads: the area that ends the recipe, from
 * edge to edge.
 *
 * @param {{
 *   comments?: object[],
 *   user: object,
 *   isLoading?: boolean,
 *   onRetry: () => void,
 *   onPromptCompose: () => void,
 *   onOpenProfile: (username: string) => void,
 *   onVote: (comment: object, direction: 'up' | 'down') => void,
 *   onReply?: (comment: object) => void,
 *   onOpenMenu?: (comment: object, replyCount: number) => void,
 *   revealId?: string | null,
 *   onReveal?: (line: object) => void,
 * }} props `comments` is the flat list of the store; `isLoading` while the
 *   recipe that brings them is on its way, `onRetry` asks for it again;
 *   `revealId`: a comment to unfold the list up to, `onReveal` is then given
 *   its line
 */
export default function CommentsSection({
  comments,
  user,
  isLoading = false,
  onRetry,
  onPromptCompose,
  onOpenProfile,
  onVote,
  onReply,
  onOpenMenu,
  revealId = null,
  onReveal,
}) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();
  const { count, threads, hasMore, showMore, repliesShown, showReplies, hideReplies } =
    useCommentThreads(comments, revealId);

  const isLoaded = areCommentsLoaded(comments);

  // Below what is there already: a comment published before the others came.
  const missing = () =>
    isLoading ? (
      <ActivityIndicator style={styles.loading} color={css.surface.commentLink} />
    ) : (
      <>
        <Text style={styles.hint}>{t('comments.loadFailed')}</Text>
        <TouchableOpacity
          style={styles.retry}
          onPress={onRetry}
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          <Text style={styles.moreText}>{t('common.retry')}</Text>
        </TouchableOpacity>
      </>
    );

  const content = () => {
    if (isLoaded && threads.length === 0) {
      return (
        <View style={styles.empty}>
          {user?.username ? (
            <UserAvatar username={user.username} image={user.image} size={MAIN.photo} />
          ) : null}
          <View style={styles.emptyBody}>
            <TouchableOpacity
              style={styles.field}
              onPress={onPromptCompose}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <Text style={styles.fieldText}>{t('recipe.comments.empty.title')}</Text>
            </TouchableOpacity>
            <Text style={styles.hint}>{t('recipe.comments.empty.hint')}</Text>
          </View>
        </View>
      );
    }
    // Between two comments, each with its replies; none among the replies.
    const separator = <View testID="comment-separator" style={styles.separator} />;
    return (
      <>
        {threads.map((thread, index) => {
          const id = String(thread.comment._id);
          return (
            <React.Fragment key={id}>
              {index > 0 ? separator : null}
              <CommentThread
                thread={thread}
                user={user}
                repliesShown={repliesShown[id]}
                onShowReplies={() => showReplies(id)}
                onHideReplies={() => hideReplies(id)}
                onOpenProfile={onOpenProfile}
                onVote={onVote}
                onReply={onReply}
                onOpenMenu={onOpenMenu}
                revealId={revealId}
                onReveal={onReveal}
              />
            </React.Fragment>
          );
        })}
        {hasMore ? (
          <>
            {separator}
            <TouchableOpacity
              style={styles.more}
              onPress={showMore}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <Text style={styles.moreText}>{t('comments.showMore')}</Text>
              <ChevronDown size={18} color={css.surface.commentLink} />
            </TouchableOpacity>
          </>
        ) : null}
        {isLoaded ? null : (
          <>
            {threads.length > 0 ? separator : null}
            {missing()}
          </>
        )}
      </>
    );
  };

  return (
    <View testID="comments-section" style={styles.zone}>
      <Text style={styles.title} accessibilityRole="header">
        {t('recipe.comments.title')}
        {isLoaded && count > 0 ? ` (${count})` : ''}
      </Text>
      {content()}
    </View>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    zone: {
      marginTop: css.spacing.xl,
      paddingTop: css.spacing.lg,
      paddingHorizontal: css.spacing.md,
      paddingBottom: FAB_ROOM,
      borderTopLeftRadius: css.radius.card,
      borderTopRightRadius: css.radius.card,
      backgroundColor: css.surface.comment,
    },
    title: {
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h3Size,
      lineHeight: css.typography.h3Line,
      color: css.palette.neutral900,
    },
    // From one edge of the screen to the other, over the margins of the zone.
    separator: {
      height: 1,
      marginHorizontal: -css.spacing.md,
      backgroundColor: css.border.default,
    },
    loading: {
      marginTop: css.spacing.lg,
    },
    empty: {
      flexDirection: 'row',
      gap: MAIN.gap,
      paddingTop: css.spacing.md,
    },
    emptyBody: {
      flex: 1,
    },
    field: {
      minHeight: 48,
      justifyContent: 'center',
      paddingVertical: css.spacing.sm,
      paddingHorizontal: css.spacing.md,
      borderRadius: css.radius.md,
      borderWidth: 1.5,
      borderColor: css.input.borderColor,
      backgroundColor: css.palette.surfaceCard,
    },
    fieldText: {
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.bodySize,
      lineHeight: css.typography.bodyLine,
      color: css.surface.commentInk,
    },
    hint: {
      marginTop: css.spacing.sm,
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.palette.neutral700,
    },
    retry: {
      alignSelf: 'flex-start',
      justifyContent: 'center',
      minWidth: 48,
      minHeight: 48,
    },
    more: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: css.spacing.xs,
      minHeight: 48,
    },
    moreText: {
      flexShrink: 1,
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.surface.commentLink,
    },
  });
