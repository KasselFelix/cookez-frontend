// IngredientNutritionSheet — nutrition facts of one Recap ingredient, per
// 100 g: calories large, then protein, carbohydrates, fat and fibre, as in
// the recipe's NutritionSheet. Most catalogue ingredients have no values
// yet; the sheet then says so instead of showing zeros.
//
// Modal structure of components/recipeFilters/TagsMultiSelect.js
// (statusBarTranslucent, navigationBarTranslucent, animationType="none",
// `rendered` kept while the closing animation plays), animated with
// Reanimated as components/profile/AvatarPickerModal.js.
import React, { useEffect, useState } from 'react';
import { Dimensions, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
// Root import: see the Lucide note in the frontend conventions.
import { X } from 'lucide-react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import { resolveLocale } from '../../i18n';
import useT from '../../i18n/useT';

const SCREEN_HEIGHT = Dimensions.get('screen').height;

// Rows under the calories, in the order of the recipe's nutrition sheet.
const ROWS = [
  ['proteins', 'proteins_100g'],
  ['carbs', 'carbs_100g'],
  ['fat', 'fat_100g'],
  ['fibers', 'fibers_100g'],
];

// A stored value, or null when the catalogue does not know it.
const known = (value) => (value == null || !Number.isFinite(Number(value)) ? null : Number(value));

/**
 * @param {{
 *   visible: boolean,
 *   onClose: Function,
 *   name: string,
 *   nutrition?: object,
 * }} props `nutrition` is the ingredient's `nutrition` from the catalogue
 *   (`calories_100g`, `proteins_100g`, …), values per 100 g.
 */
export default function IngredientNutritionSheet({ visible, onClose, name, nutrition }) {
  const css = useTheme();
  const t = useT();
  const lang = resolveLocale(useSelector((state) => state?.locale?.value?.lang ?? 'system'));
  // The navigation bar is translucent: keep the last row above it.
  const insets = useSafeAreaInsets();

  // `visible` is the parent's intent; `rendered` keeps the Modal mounted
  // while the slide-down plays, then the animation's end unmounts it.
  const [rendered, setRendered] = useState(visible);
  if (visible && !rendered) setRendered(true);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      progress.value = withTiming(1, { duration: css.animation.normal });
    } else if (rendered) {
      progress.value = withTiming(0, { duration: css.animation.fast }, (finished) => {
        if (finished) scheduleOnRN(setRendered, false);
      });
    }
  }, [visible, rendered, progress, css.animation.normal, css.animation.fast]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * SCREEN_HEIGHT }],
  }));

  const format = (value) => value.toLocaleString(lang, { maximumFractionDigits: 1 });
  const calories = known(nutrition?.calories_100g);
  const rows = ROWS.map(([key, field]) => [key, known(nutrition?.[field])]).filter(
    ([, value]) => value != null,
  );
  const hasData = calories != null || rows.length > 0;

  return (
    <Modal
      testID="recap-nutrition-sheet"
      visible={rendered}
      animationType="none"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Animated.View style={[styles.fill, { backgroundColor: css.palette.overlayDark }, fadeStyle]}>
        <Pressable
          style={styles.fill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.sheet,
          {
            backgroundColor: css.palette.surfaceCard,
            borderTopLeftRadius: css.radius.card,
            borderTopRightRadius: css.radius.card,
            paddingHorizontal: css.spacing.lg,
            paddingTop: css.spacing.sm,
            paddingBottom: css.spacing.xl + insets.bottom,
          },
          slideStyle,
        ]}
      >
        <View
          style={[styles.handle, { backgroundColor: css.palette.neutral500 }]}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />

        <View style={styles.header}>
          <View style={[styles.titleBlock, { paddingTop: css.spacing.sm }]}>
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: css.typography.fontHeading,
                fontSize: css.typography.h2Size,
                lineHeight: css.typography.h2Line,
                color: css.palette.neutral900,
              }}
            >
              {name}
            </Text>
            {hasData && (
              <Text
                style={{
                  fontFamily: css.typography.fontBody,
                  fontSize: css.typography.bodySmSize,
                  lineHeight: css.typography.bodySmLine,
                  // neutral500 falls under 4.5:1 on the mint, lavender and dark cards.
                  color: css.palette.neutral700,
                }}
              >
                {t('recap.nutrition.per100g')}
              </Text>
            )}
          </View>
          <Pressable
            testID="recap-nutrition-close"
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            style={styles.close}
          >
            <X size={22} color={css.palette.neutral700} />
          </Pressable>
        </View>

        {!hasData && (
          <Text
            style={{
              marginTop: css.spacing.md,
              fontFamily: css.typography.fontBody,
              fontSize: css.typography.bodySize,
              lineHeight: css.typography.bodyLine,
              color: css.palette.neutral700,
            }}
          >
            {t('recap.nutrition.unknown')}
          </Text>
        )}

        {calories != null && (
          <View
            style={[styles.kcal, { marginTop: css.spacing.md, gap: css.spacing.xs }]}
            accessible
            accessibilityLabel={`${format(calories)} ${t('recap.nutrition.kcal')}`}
          >
            <Text
              style={{
                fontFamily: css.typography.fontDisplay,
                fontSize: css.typography.h1Size,
                lineHeight: css.typography.h1Line,
                // Not primary800: on the mint and peach cards it falls to 2.7 and 3.1:1.
                color: css.palette.neutral900,
              }}
            >
              {format(calories)}
            </Text>
            <Text
              style={{
                fontFamily: css.typography.fontUI,
                fontSize: css.typography.bodySize,
                color: css.palette.neutral900,
              }}
            >
              {t('recap.nutrition.kcal')}
            </Text>
          </View>
        )}

        {rows.length > 0 && (
          <View style={{ marginTop: css.spacing.md }}>
            {rows.map(([key, value], i) => (
              <View
                key={key}
                accessible
                style={[
                  styles.row,
                  {
                    paddingVertical: css.spacing.cardGap,
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderBottomWidth: i === rows.length - 1 ? StyleSheet.hairlineWidth : 0,
                    borderColor: css.palette.neutral200,
                  },
                ]}
              >
                <Text
                  style={{
                    fontFamily: css.typography.fontBody,
                    fontSize: css.typography.bodySize,
                    color: css.palette.neutral700,
                  }}
                >
                  {t(`recap.nutrition.${key}`)}
                </Text>
                <Text
                  style={{
                    fontFamily: css.typography.fontUI,
                    fontSize: css.typography.bodySize,
                    color: css.palette.neutral900,
                  }}
                >
                  {t('recap.nutrition.grams', { value: format(value) })}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    opacity: 0.45,
    marginTop: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  titleBlock: {
    flex: 1,
  },
  close: {
    width: 48,
    height: 48,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kcal: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
