// ProfileRecipeTile — one recipe of the Profile grid: picture, name, and the
// preparation time and average rating when the recipe has them.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Clock, Star } from 'lucide-react-native';

import RecipeImage from '../recipe/RecipeImage';
import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { hasDuration } from '../../modules/recipeDuration';
import { resolveRecipeImageSource } from '../../modules/recipeImage';

// null without a vote: the tile shows no rating rather than "0.0".
const averageNote = (votes) =>
  Array.isArray(votes) && votes.length > 0
    ? (votes.reduce((sum, vote) => sum + (vote?.note ?? 0), 0) / votes.length).toFixed(1)
    : null;

/**
 * @param {{ item: object, onPress: (item: object) => void }} props
 */
export default function ProfileRecipeTile({ item, onPress }) {
  const css = useTheme();
  const t = useT();
  const title = item?.name || t('profile.untitledRecipe');
  // Shown only when known: no invented time, no "0.0" without a vote.
  const showTime = hasDuration(item?.preparationTime);
  const note = averageNote(item?.votes);
  const metaText = {
    fontFamily: css.typography.fontUI,
    fontSize: css.typography.h6Size,
    lineHeight: css.typography.h6Line,
    color: css.palette.neutral500,
    marginLeft: css.spacing.xs,
  };

  // The shadow lives on the outer wrapper because the TouchableOpacity clips
  // the image's top corners with overflow:'hidden', and on iOS a shadow and
  // overflow:'hidden' on the same node make the shadow disappear.
  return (
    <View
      style={[
        styles.shadow,
        css.shadow.sm,
        {
          backgroundColor: css.palette.surfaceCard,
          borderRadius: css.radius.md,
          marginHorizontal: css.spacing.xs,
        },
      ]}
    >
      <TouchableOpacity
        style={[
          styles.tile,
          {
            backgroundColor: css.palette.surfaceCard,
            borderRadius: css.radius.md,
          },
        ]}
        onPress={() => onPress(item)}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <RecipeImage
          source={resolveRecipeImageSource(item)}
          style={styles.image}
          iconSize={20}
          accessibilityLabel={item?.name}
        />
        <View style={{ padding: css.spacing.sm }}>
          <Text
            style={[
              styles.title,
              {
                fontFamily: css.typography.fontUI,
                fontSize: css.typography.h6Size,
                lineHeight: css.typography.h6Line,
                color: css.palette.neutral900,
              },
            ]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {(showTime || note != null) && (
            <View style={styles.metaRow}>
              {showTime && (
                <>
                  <Clock size={12} color={css.palette.neutral500} />
                  <Text style={metaText}>
                    {t('recipe.meta.minutes', { count: item.preparationTime })}
                  </Text>
                </>
              )}
              {note != null && (
                <>
                  <Star
                    size={12}
                    color={css.palette.neutral500}
                    style={showTime ? { marginLeft: css.spacing.sm } : null}
                  />
                  <Text style={metaText}>{note}</Text>
                </>
              )}
            </View>
          )}
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    flex: 1,
  },
  tile: {
    flex: 1,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: 90,
  },
  title: {
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
});
