import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { isPlaceholderSource, resolveRecipeImageSource } from '../../modules/recipeImage';
import { textStart } from '../../modules/textStart';
import AuthorPhoto from './AuthorPhoto';
import CommentThread from './CommentThread';
import RecipeImage from './RecipeImage';
import { LINE, LINE_GAP, LINE_LEFT, MAIN } from './commentGeometry';

const PHOTO_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };
const NAME_SLOP = { top: 8, bottom: 4 };

/**
 * CommentPost
 * A recipe as a post of the comments tab: who created it, its name and photo, or
 * the start of its description when it has no photo, then my reviews under it,
 * linked by a line.
 *
 * @param {{
 *   post: import('../../modules/commentPosts').Post,
 *   user: object,
 *   repliesShown: Record<string, number>,
 *   onShowReplies: (threadId: string) => void,
 *   onHideReplies: (threadId: string) => void,
 *   onOpenRecipe: () => void,
 *   onOpenProfile: (username: string) => void,
 *   onOpenComment: (comment: object) => void,
 *   onVote: (comment: object, direction: 'up' | 'down') => void,
 *   onReply: (comment: object) => void,
 *   onOpenMenu: (comment: object, replyCount: number) => void,
 *   revealId?: string | null,
 *   onReveal?: (line: object) => void,
 * }} props `repliesShown`, `revealId` and `onReveal`: as CommentThread takes
 *   them, `repliesShown` by thread
 */
export default function CommentPost({
  post,
  user,
  repliesShown,
  onShowReplies,
  onHideReplies,
  onOpenRecipe,
  onOpenProfile,
  ...actions
}) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();

  const { recipe, threads } = post;
  // Absent while a server older than the creators answers: neither a name nor
  // the catalog, which would be a guess.
  const { author } = recipe;
  // Read here rather than in openAuthor: the React Compiler reads what a function
  // depends on while rendering, where the catalog has no author.
  const authorName = author?.username;
  const source = resolveRecipeImageSource({ picture: recipe.image });
  const hasPhoto = !isPlaceholderSource(source);
  // Absent while an older server answers.
  const description = hasPhoto ? '' : textStart(recipe.description, DESCRIPTION_LENGTH);
  const openAuthor = () => onOpenProfile(authorName);

  return (
    <View testID={`comment-post-${recipe._id}`} style={styles.post}>
      <View style={styles.head}>
        <View style={[styles.line, author === undefined ? styles.wholeLine : styles.headLine]} />
        {author === undefined ? <View style={styles.photo} /> : null}
        {author === null ? <AuthorPhoto author={null} size={MAIN.photo} /> : null}
        {author ? (
          // The name next to it is the same button for a screen reader.
          <Pressable
            testID={`comment-post-photo-${recipe._id}`}
            onPress={openAuthor}
            hitSlop={PHOTO_SLOP}
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <AuthorPhoto author={author} user={user} size={MAIN.photo} />
          </Pressable>
        ) : null}

        <View style={styles.body}>
          {author === null ? (
            <Text style={styles.catalog}>{t('recipe.author.catalog')}</Text>
          ) : null}
          {author ? (
            <Pressable
              style={styles.nameLink}
              onPress={openAuthor}
              hitSlop={NAME_SLOP}
              accessibilityRole="button"
              accessibilityLabel={t('comments.openProfile', { username: authorName })}
            >
              <Text style={styles.name} numberOfLines={1}>
                {authorName}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            testID="comment-post-recipe"
            style={styles.recipe}
            onPress={onOpenRecipe}
            accessibilityRole="button"
            accessibilityLabel={description ? `${recipe.name}. ${description}` : recipe.name}
            accessibilityHint={t('commentHub.openRecipe')}
          >
            <Text style={styles.title}>{recipe.name}</Text>
            {hasPhoto ? <RecipeImage source={source} style={styles.image} /> : null}
            {description ? <Text style={styles.description}>{description}</Text> : null}
          </Pressable>
        </View>
      </View>

      {threads.map((thread, index) => {
        const id = String(thread.comment._id);
        return (
          <View key={id}>
            {index < threads.length - 1 ? <View style={[styles.line, styles.reviewLine]} /> : null}
            <CommentThread
              thread={thread}
              user={user}
              repliesShown={repliesShown[id]}
              onShowReplies={() => onShowReplies(id)}
              onHideReplies={() => onHideReplies(id)}
              onOpenProfile={onOpenProfile}
              {...actions}
            />
          </View>
        );
      })}
    </View>
  );
}

const IMAGE_RATIO = 2;
// About three lines on a phone.
const DESCRIPTION_LENGTH = 110;

const makeStyles = (css) =>
  StyleSheet.create({
    post: {
      paddingTop: css.spacing.md,
      paddingBottom: css.spacing.xs,
      paddingHorizontal: css.spacing.md,
      borderTopWidth: 1,
      borderTopColor: css.border.default,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: MAIN.gap,
    },
    photo: {
      width: MAIN.photo,
    },
    body: {
      flex: 1,
    },
    // Each one stops just above the photo of the next review.
    line: {
      position: 'absolute',
      left: LINE_LEFT,
      bottom: LINE_GAP - MAIN.top,
      width: LINE,
      backgroundColor: css.border.default,
    },
    headLine: {
      top: MAIN.photo + LINE_GAP,
    },
    wholeLine: {
      top: 0,
    },
    reviewLine: {
      top: MAIN.top + MAIN.photo + LINE_GAP,
    },
    nameLink: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
    },
    name: {
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h5Size,
      lineHeight: css.typography.h5Line,
      color: css.palette.neutral900,
    },
    catalog: {
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.palette.neutral700,
    },
    // 48 high even with a name of one line and no photo, over the room that the
    // first review leaves above it.
    recipe: {
      minHeight: 48,
      marginBottom: -css.spacing.md,
      paddingBottom: css.spacing.md,
    },
    title: {
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h3Size,
      lineHeight: css.typography.h3Line,
      color: css.palette.neutral900,
    },
    image: {
      width: '100%',
      aspectRatio: IMAGE_RATIO,
      marginTop: css.spacing.sm,
      borderRadius: css.radius.lg,
    },
    description: {
      marginTop: css.spacing.xs,
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySize,
      lineHeight: css.typography.bodyLine,
      color: css.palette.neutral700,
    },
  });
