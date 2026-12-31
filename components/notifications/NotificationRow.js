import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Bell, ImageOff } from 'lucide-react-native';

import UserAvatar from '../profile/UserAvatar';
import RecipeImage from '../recipe/RecipeImage';
import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { resolveRecipeImageSource } from '../../modules/recipeImage';

const PHOTO = 44;
const DAY_MS = 24 * 60 * 60 * 1000;

const daysUntil = (date) =>
  date ? Math.max(0, Math.ceil((new Date(date) - Date.now()) / DAY_MS)) : 0;

// What an account did, by type of notification: each text names who, and the
// recipe where there is one.
const BY_SOMEONE = {
  new_recipe: 'notifications.newRecipe',
  new_follower: 'notifications.newFollower',
  comment_reply: 'notifications.commentReply',
  comment_mention: 'notifications.commentMention',
  recipe_comment: 'notifications.recipeComment',
};

/**
 * NotificationRow
 * One notification: the photo of who caused it, or of the ingredient about to
 * expire, what happened, and the photo of the recipe. A type
 * that this version does not know, sent by a newer server, says only that there
 * is something new.
 *
 * @param {{ notif: object, onPress: () => void }} props `notif` as GET
 *   /notifications sends it
 */
export default function NotificationRow({ notif, onPress }) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();

  const { type, read, actor, recipe, ingredient, expiryDate } = notif;
  const isExpiry = type === 'expiry_warning';
  const isBySomeone = Object.hasOwn(BY_SOMEONE, type);

  const text = () => {
    if (isExpiry) {
      return t('notifications.expiryWarning', {
        ingredient: ingredient?.name || t('notifications.expiryWarningFallbackName'),
        days: daysUntil(expiryDate),
      });
    }
    if (!isBySomeone) return t('notifications.unknown');
    return t(BY_SOMEONE[type], {
      // Deleted since, neither has a name any more.
      who: actor?.username ? `@${actor.username}` : t('notifications.deletedAccount'),
      title: recipe?.name || t('notifications.deletedRecipe'),
    });
  };

  const photo = () => {
    if (isBySomeone) {
      return <UserAvatar username={actor?.username} image={actor?.image} size={PHOTO} />;
    }
    const isPhoto = isExpiry && /^https?:/.test(ingredient?.photoUrl ?? '');
    if (isPhoto) {
      return (
        <Image
          source={{ uri: ingredient.photoUrl }}
          style={styles.circle}
          accessibilityIgnoresInvertColors
        />
      );
    }
    const Icon = isExpiry ? ImageOff : Bell;
    return (
      <View style={styles.circle}>
        <Icon size={20} color={css.palette.neutral700} />
      </View>
    );
  };

  const message = text();
  return (
    <TouchableOpacity
      testID={`notification-${type}`}
      style={[styles.row, !read && styles.unreadRow]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={read ? message : `${message} ${t('notifications.unread')}`}
    >
      {photo()}
      <Text style={[styles.message, !read && styles.unreadMessage]} numberOfLines={3}>
        {message}
      </Text>
      {isBySomeone && recipe ? (
        <RecipeImage
          testID="notification-recipe"
          source={resolveRecipeImageSource(recipe)}
          style={styles.recipe}
          iconSize={14}
        />
      ) : null}
      {read ? null : <View testID="notification-unread" style={styles.dot} />}
    </TouchableOpacity>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 64,
      padding: css.spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: css.palette.neutral200,
      backgroundColor: css.palette.surfaceCard,
    },
    unreadRow: {
      backgroundColor: css.palette.surface,
    },
    circle: {
      width: PHOTO,
      height: PHOTO,
      borderRadius: PHOTO / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: css.palette.neutral200,
    },
    message: {
      flex: 1,
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.palette.neutral900,
    },
    unreadMessage: {
      fontWeight: '600',
    },
    recipe: {
      width: PHOTO,
      height: PHOTO,
      borderRadius: css.radius.sm,
      backgroundColor: css.palette.neutral200,
    },
    dot: {
      position: 'absolute',
      top: 12,
      right: 12,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: css.surface.commentLink,
    },
  });
