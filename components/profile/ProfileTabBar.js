// ProfileTabBar — the Profile tabs (recipes, favorites, inventory, badges),
// with one underline that slides to the active tab.
//
// The slot width is measured once by onLayout; the underline is 60% of a slot.
// It uses the Animated API of React Native, kept until the screen moves to
// Reanimated.
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Award, Bookmark, LayoutGrid, Package } from 'lucide-react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

const TAB_ICONS = {
  recipes: LayoutGrid,
  favorites: Bookmark,
  inventory: Package,
  badges: Award,
};

/**
 * @param {{
 *   tabs: string[],
 *   activeTab: string,
 *   onChange: (key: string) => void,
 *   counts?: Record<string, number>,
 * }} props
 *   `tabs` keys of `profile.tabs` in the translations, each with an icon above.
 *   `counts` puts a number after the label of the tabs it names (recipes,
 *   favorites): the profile has no separate stats block.
 */
export default function ProfileTabBar({ tabs, activeTab, onChange, counts = {} }) {
  const css = useTheme();
  const t = useT();

  const [layoutWidth, setLayoutWidth] = useState(0);
  // Created once, like useRef(...).current, without reading a ref in render.
  const [indicatorX] = useState(() => new Animated.Value(0));
  const slotWidth = layoutWidth / tabs.length;
  const indicatorWidth = slotWidth * 0.6;
  const indicatorInset = (slotWidth - indicatorWidth) / 2;

  useEffect(() => {
    if (!layoutWidth) return;
    const idx = tabs.indexOf(activeTab);
    if (idx < 0) return;
    Animated.timing(indicatorX, {
      toValue: idx * slotWidth + indicatorInset,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [activeTab, layoutWidth, indicatorInset, indicatorX, slotWidth, tabs]);

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: css.palette.surfaceCard,
          paddingTop: css.spacing.cardGap,
        },
      ]}
      onLayout={(e) => setLayoutWidth(e.nativeEvent.layout.width)}
    >
      {tabs.map((key) => {
        const Icon = TAB_ICONS[key];
        const isActive = activeTab === key;
        const label = t(`profile.tabs.${key}`);
        const count = counts[key];
        const hasCount = typeof count === 'number';
        return (
          <Pressable
            key={key}
            testID={`profile-tab-${key}`}
            onPress={() => onChange(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={hasCount ? t('profile.tabs.withCount', { label, count }) : label}
            hitSlop={4}
            style={styles.tab}
          >
            <View
              style={[
                styles.tabInner,
                {
                  paddingHorizontal: css.spacing.xs,
                  paddingBottom: css.spacing.sm,
                },
                !isActive && styles.tabInnerInactive,
              ]}
            >
              <Icon size={16} color={css.palette.neutral900} />
              <Text
                style={[
                  styles.label,
                  {
                    fontFamily: css.typography.fontUI,
                    fontSize: css.typography.h6Size,
                    lineHeight: css.typography.h6Line,
                    color: css.palette.neutral900,
                    marginTop: css.spacing.xs,
                  },
                  isActive && styles.labelActive,
                ]}
                numberOfLines={1}
              >
                {label}
                {hasCount ? (
                  <Text style={[styles.count, { fontFamily: css.typography.fontDisplay }]}>
                    {` ${count}`}
                  </Text>
                ) : null}
              </Text>
            </View>
          </Pressable>
        );
      })}
      {layoutWidth > 0 ? (
        <Animated.View
          style={[
            styles.indicator,
            {
              width: indicatorWidth,
              backgroundColor: css.palette.neutral900,
              transform: [{ translateX: indicatorX }],
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  tabInnerInactive: { opacity: 0.5 },
  label: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '500',
  },
  labelActive: { fontWeight: '600' },
  count: { fontVariant: ['tabular-nums'] },
  indicator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    height: 2,
    borderRadius: 1,
  },
});
