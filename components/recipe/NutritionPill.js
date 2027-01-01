// NutritionPill — compact, tappable pill in RecipeScreen's meta row. It shows
// the calories per serving, like the NutritionSheet it opens.
//
// A golden pill with a halo, and soft orbs that drift inside it when it appears
// (a quiet "lava lamp"): a hint that it can be tapped. Its colours are the
// accent ramp of the active theme.
//
// Renders nothing without calories: "0 kcal" would be a lie.

import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

// The size of the other pills of the row. The halo spreads over the neighbours
// without moving them.
const PILL_W = 90;
const PILL_H = 24;

const ORB_OPACITY = 0.55;

// The centre of each orb at each stop of its way, from the top left corner of
// the pill. The last stop is the first one. No two orbs take the same time, so
// they never move in step.
const STOPS = [0, 1 / 3, 2 / 3, 1];
const ORBS = [
  { color: 'accent300', radius: 6, blur: 2, ms: 6500, x: [0, 45, 19, 0], y: [6, 16, 11, 6] },
  { color: 'accent500', radius: 7, blur: 3, ms: 7200, x: [58, 0, 39, 58], y: [12, 9, 16, 12] },
  { color: 'accent400', radius: 9, blur: 4, ms: 6800, x: [-6, 51, 13, -6], y: [9, 13, 6, 9] },
  { color: 'accent400', radius: 7, blur: 4, ms: 7500, x: [71, 6, 45, 71], y: [13, 6, 11, 13] },
  { color: 'accent500', radius: 9, blur: 6, ms: 7000, x: [6, 64, 26, 6], y: [11, 9, 16, 11] },
  { color: 'accent500', radius: 7, blur: 4, ms: 7800, x: [39, 0, 58, 39], y: [10, 13, 6, 10] },
  { color: 'accent500', radius: 6, blur: 3, ms: 7300, x: [19, 64, 6, 19], y: [7, 15, 11, 7] },
  { color: 'accent300', radius: 6, blur: 2, ms: 7600, x: [51, 0, 26, 51], y: [12, 9, 13, 12] },
];

// Light on the top of the pill, warmth at its bottom, in every theme.
const GLOSS =
  'linear-gradient(to bottom, rgba(255, 250, 215, 0.45), rgba(255, 250, 215, 0) 30%, ' +
  'rgba(255, 223, 52, 0) 70%, rgba(255, 223, 52, 0.25))';

function withAlpha(hex, alpha) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// How far from its centre an orb is still visible.
const reachOf = ({ radius, blur }) => radius + 2 * blur;

// A disc blurred by a Gaussian, as a gradient. One blur before its edge, on the
// edge and one blur after it, 84 %, 50 % and 16 % of the centre are left; the
// centre itself fades when the blur nears the radius.
//
// Drawn with SVG, which Android turns into a picture once. As a radial-gradient
// in backgroundImage, eight of them made the Android emulator crash when it
// draws without a graphics card, as on a CI runner.
function SoftDisc({ orb, color }) {
  const { radius, blur } = orb;
  const reach = reachOf(orb);
  const centre = ORB_OPACITY * (1 - Math.exp(-(radius ** 2) / (2 * blur ** 2)));
  const stops = [
    [0, 1],
    [radius - blur, 0.84],
    [radius, 0.5],
    [radius + blur, 0.16],
    [reach, 0],
  ];
  return (
    <Svg width={2 * reach} height={2 * reach}>
      <Defs>
        <RadialGradient id="orb" gradientUnits="userSpaceOnUse" cx={reach} cy={reach} r={reach}>
          {stops.map(([distance, share]) => (
            <Stop
              key={distance}
              offset={distance / reach}
              stopColor={color}
              stopOpacity={centre * share}
            />
          ))}
        </RadialGradient>
      </Defs>
      <Rect width={2 * reach} height={2 * reach} fill="url(#orb)" />
    </Svg>
  );
}

function Orb({ orb, color }) {
  const progress = useSharedValue(0);
  const reach = reachOf(orb);

  // Once, then at rest: an endless loop redraws the recipe screen at every frame
  // and never lets Android's accessibility services settle, for as long as the
  // recipe stays open. With "reduce motion" on, the orb is at rest from the start.
  useEffect(() => {
    progress.value = withTiming(1, {
      duration: orb.ms,
      easing: Easing.out(Easing.sin),
    });
  }, [progress, orb]);

  const drift = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(progress.value, STOPS, orb.x) - reach },
      { translateY: interpolate(progress.value, STOPS, orb.y) - reach },
    ],
  }));

  return (
    <Animated.View style={[styles.orb, { width: 2 * reach, height: 2 * reach }, drift]}>
      <SoftDisc orb={orb} color={color} />
    </Animated.View>
  );
}

export default function NutritionPill({ caloriesPerServing, onPress }) {
  const css = useTheme();
  const t = useT();

  if (caloriesPerServing == null) return null;
  const kcal = Math.round(caloriesPerServing);
  const { accent200, accent400, accent500 } = css.palette;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('recipe.nutrition.openSheet')}
      hitSlop={12}
      style={({ pressed }) => [styles.pressable, { opacity: pressed ? 0.85 : 1 }]}
    >
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.halo,
          {
            boxShadow: [
              { offsetX: 0, offsetY: 0, blurRadius: 8, color: withAlpha(accent500, 0.9) },
              { offsetX: 0, offsetY: 0, blurRadius: 28, color: withAlpha(accent400, 0.7) },
            ],
          },
        ]}
      >
        <View
          testID="nutrition-pill-surface"
          style={[
            styles.surface,
            {
              backgroundImage: `radial-gradient(circle 49.5px at center, ${accent200}, ${accent500})`,
            },
          ]}
        >
          {ORBS.map((orb) => (
            <Orb key={orb.ms} orb={orb} color={css.palette[orb.color]} />
          ))}
          <View style={[StyleSheet.absoluteFill, { backgroundImage: GLOSS }]} />
        </View>
      </View>

      <View style={styles.contentWrap} pointerEvents="none">
        <FontAwesome name="bolt" size={14} color={css.pill.nutritionInk} />
        <Text
          style={[
            styles.text,
            {
              color: css.pill.nutritionInk,
              fontFamily: css.typography.fontUI,
              fontSize: css.typography.captionSize,
            },
          ]}
        >
          {t('recipe.nutrition.kcal', { count: kcal })}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Only the pill itself counts in the row's layout, never the halo.
  pressable: {
    width: PILL_W,
    height: PILL_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Apart from the surface: a view that clips its children may clip its shadow.
  halo: {
    borderRadius: PILL_H / 2,
  },
  surface: {
    flex: 1,
    borderRadius: PILL_H / 2,
    overflow: 'hidden',
  },
  orb: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  contentWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
  },
  // Dark ink on the light gradient: no text shadow, which only blurred it.
  text: {
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
