// FloatingTabBar — floating liquid-glass capsule.
// Replaces the default React Navigation tab bar via the `tabBar` prop on
// Tab.Navigator. Renders a detached pill at the bottom of the screen, slides
// a glass lens ("puck") behind the active icon, and fires a light haptic on
// press. No labels by design.
//
// Glass — on iOS 26 the capsule and the lens are system glass (GlassView).
// Elsewhere the look-alike is drawn: a fill from the theme (over a real blur
// on older iOS; Android gets a denser fill, its blur being experimental in
// SDK 54 and drawn wrongly during react-native-screens transitions), a
// reflection on the upper half and a bright edge. The lens is a capsule of
// clear glass with a lit rim and an iridescent fringe along its lower edge.
// Colours come from `css.tabBar.glass`.
//
// Hide behavior — if the focused route declares
// `options.tabBarStyle = { display: 'none' }`, we return null. This preserves
// the existing Kickoff behavior (camera screen takes the full viewport).
//
// Geometry — the wrapper paddingBottom math MUST stay in sync with
// hooks/useTabBarHeight.js so screens can compute the correct bottom padding.

import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { GlassView } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { ClipPath, Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { Camera, Home, MessageCircle, Plus, User } from 'lucide-react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { BAR_HEIGHT, BAR_MARGIN_BOTTOM, BAR_PADDING_HORIZONTAL } from '../../hooks/useTabBarHeight';
import { useUnreadInForeground } from '../../hooks/useUnreadNotifications';
import { hasLiquidGlass } from '../../modules/liquidGlass';

// Map route.name → Lucide icon component.
// Order in App.js Tab.Screen declarations:
//   UserDashboard, Kickoff, AddRecipe, Comment, Profile
const ROUTE_ICONS = {
  UserDashboard: Home,
  Kickoff: Camera,
  AddRecipe: Plus,
  Comment: MessageCircle,
  Profile: User,
};

const LIQUID_GLASS = hasLiquidGlass();
const REAL_BLUR = Platform.OS === 'ios';

// Slightly less than a full pill radius so the capsule reads as a rounded
// bar rather than a tablet.
const BAR_RADIUS = 32;
const BAR_RIM = 1.5;
// The lens is a capsule inside the bar, wider than tall.
const PUCK_INSET_V = 5;
const PUCK_HEIGHT = BAR_HEIGHT - PUCK_INSET_V * 2;
const PUCK_MAX_WIDTH = 72;
const PUCK_SLOT_INSET = 4;
const PUCK_RIM = 1.5;
const ICON_SIZE = 22;

function puckGeometry(rowWidth, count, index) {
  const slot = rowWidth / count;
  const width = Math.min(PUCK_MAX_WIDTH, slot - PUCK_SLOT_INSET * 2);
  return { width, x: index * slot + (slot - width) / 2 };
}

// react-native-svg drops the alpha of an rgba() stop colour: it has to go in
// stopOpacity.
function splitAlpha(color) {
  const match = /^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/.exec(color);
  if (!match) return { rgb: color, alpha: 1 };
  return { rgb: `rgb(${match[1]},${match[2]},${match[3]})`, alpha: Number(match[4]) };
}

// A gradient stroke along a rounded rectangle, optionally kept to its lower
// part. react-native-svg ids are document-wide on the web only; on native
// each <Svg> has its own, so the fixed ids below do not collide.
function GradientEdge({ id, width, height, radius, stroke, colors, vertical, fromY }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Defs>
        <SvgGradient id={id} x1="0" y1="0" x2={vertical ? '0' : '1'} y2="1">
          {colors.map((color, i) => {
            const { rgb, alpha } = splitAlpha(color);
            return (
              <Stop
                key={`${id}-${i}`}
                offset={i / (colors.length - 1)}
                stopColor={rgb}
                stopOpacity={alpha}
              />
            );
          })}
        </SvgGradient>
        {fromY != null ? (
          <ClipPath id={`${id}-clip`}>
            <Rect x={0} y={fromY} width={width} height={height - fromY} />
          </ClipPath>
        ) : null}
      </Defs>
      <Rect
        x={stroke / 2}
        y={stroke / 2}
        width={width - stroke}
        height={height - stroke}
        rx={radius - stroke / 2}
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth={stroke}
        clipPath={fromY != null ? `url(#${id}-clip)` : undefined}
      />
    </Svg>
  );
}

export default function FloatingTabBar({ state, descriptors, navigation }) {
  const css = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const hasUnread = useUnreadInForeground(state.routes[state.index].name) > 0;
  const glass = css.tabBar.glass;
  const colorScheme = css.key === 'dark' ? 'dark' : 'light';

  const focusedRoute = state.routes[state.index];
  const focusedOptions = descriptors[focusedRoute.key]?.options;
  // Honor `tabBarStyle: { display: 'none' }` on any focused screen.
  // Defensive against both an object and an array of styles.
  const tabBarStyle = focusedOptions?.tabBarStyle;
  const tabBarHidden = Array.isArray(tabBarStyle)
    ? tabBarStyle.some((s) => s && s.display === 'none')
    : tabBarStyle && tabBarStyle.display === 'none';

  const [innerWidth, setInnerWidth] = useState(0);
  const [barWidth, setBarWidth] = useState(0);
  const puckX = useSharedValue(0);
  // Index the puck is heading to, so the move started on press is not
  // restarted when the navigation state catches up.
  const puckTarget = useRef(null);

  const puckAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: puckX.value }],
  }));

  // A critically damped, duration-based spring glides to the tab without
  // passing it; the clamp also holds when a second tap retargets the puck
  // mid-flight with some velocity left. `slow` (400 ms): at `normal` (250 ms)
  // the glide read as a jump on a phone.
  const transitionDuration = css.animation.slow;
  const movePuck = (index) => {
    if (innerWidth <= 0 || puckTarget.current === index) return;
    puckTarget.current = index;
    const { x } = puckGeometry(innerWidth, state.routes.length, index);
    puckX.value = withSpring(x, {
      duration: transitionDuration,
      dampingRatio: 1,
      overshootClamping: true,
    });
  };

  // Follows a change of tab made elsewhere (a button that navigates, the back
  // gesture), and the first layout. A tab press has already started the move.
  // Only on an index or width change: run on every render, a re-render that
  // came before a slow screen (AddRecipe) committed its index sent the puck
  // back to the old tab, then forward again.
  const lastSync = useRef({ index: -1, width: 0 });
  useEffect(() => {
    const { index, width } = lastSync.current;
    if (index === state.index && width === innerWidth) return;
    lastSync.current = { index: state.index, width: innerWidth };
    movePuck(state.index);
  });

  const handleLayout = (event) => {
    const width = event.nativeEvent.layout.width;
    if (width === innerWidth) return;
    setInnerWidth(width);
    // Snap immediately so the very first paint is correct (no animation
    // from x=0 to slot-0). The spring kicks in only on subsequent changes.
    puckTarget.current = state.index;
    puckX.value = puckGeometry(width, state.routes.length, state.index).x;
  };

  if (tabBarHidden) return null;

  const puckWidth =
    innerWidth > 0 ? puckGeometry(innerWidth, state.routes.length, state.index).width : 0;
  const puckRadius = PUCK_HEIGHT / 2;

  const puck =
    innerWidth > 0 ? (
      <Animated.View
        pointerEvents="none"
        testID="tabbar-puck"
        style={[styles.puck, { width: puckWidth, borderRadius: puckRadius }, puckAnimatedStyle]}
      >
        {LIQUID_GLASS ? (
          <GlassView
            style={[StyleSheet.absoluteFill, { borderRadius: puckRadius }]}
            glassEffectStyle="clear"
            colorScheme={colorScheme}
          />
        ) : (
          <>
            <LinearGradient
              colors={glass.puckFill}
              style={[StyleSheet.absoluteFill, { borderRadius: puckRadius }]}
            />
            <GradientEdge
              id="puckRim"
              width={puckWidth}
              height={PUCK_HEIGHT}
              radius={puckRadius}
              stroke={PUCK_RIM}
              colors={glass.puckRim}
              vertical
            />
            <GradientEdge
              id="puckFringe"
              width={puckWidth}
              height={PUCK_HEIGHT}
              radius={puckRadius}
              stroke={PUCK_RIM + 1}
              colors={glass.puckFringe}
              fromY={PUCK_HEIGHT * 0.6}
            />
          </>
        )}
      </Animated.View>
    ) : null;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          paddingBottom: Math.max(insets.bottom, 8) + BAR_MARGIN_BOTTOM,
          paddingHorizontal: BAR_PADDING_HORIZONTAL,
        },
      ]}
    >
      <View
        style={styles.bar}
        testID="tabbar-glass"
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {LIQUID_GLASS ? (
          <GlassView
            style={[StyleSheet.absoluteFill, { borderRadius: BAR_RADIUS }]}
            glassEffectStyle="regular"
            colorScheme={colorScheme}
          />
        ) : (
          <>
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.clip,
                {
                  borderRadius: BAR_RADIUS,
                  backgroundColor: REAL_BLUR ? undefined : glass.tintNoBlur,
                },
                css.shadow.lg,
              ]}
            >
              {REAL_BLUR ? (
                <>
                  <BlurView intensity={40} tint={glass.blurTint} style={StyleSheet.absoluteFill} />
                  <View style={[StyleSheet.absoluteFill, { backgroundColor: glass.tint }]} />
                </>
              ) : null}
              <LinearGradient colors={glass.sheen} style={styles.sheen} />
            </View>
            {barWidth > 0 ? (
              <GradientEdge
                id="barRim"
                width={barWidth}
                height={BAR_HEIGHT}
                radius={BAR_RADIUS}
                stroke={BAR_RIM}
                colors={glass.rim}
              />
            ) : null}
          </>
        )}
        {/* The row sits outside the clipped glass: the lens keeps its own
            shape and shadow-free edge. */}
        <View style={styles.row} onLayout={handleLayout} testID="tabbar-row">
          {puck}
          {state.routes.map((route, index) => {
            const isActive = index === state.index;
            const Icon = ROUTE_ICONS[route.name];
            const color = isActive ? glass.puckIcon : css.tabBar.inactiveTintColor;
            // The notifications open from the profile: its tab says there are some.
            const hasDot = hasUnread && route.name === 'Profile';
            const a11yLabel = t(
              hasDot ? 'tabBar.profileUnread' : `tabBar.${routeKeyToI18n(route.name)}`,
            );

            const onPress = () => {
              // Fire-and-forget light haptic. Catch swallows the rejection on
              // simulators/web where the native module is a no-op.
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isActive && !event.defaultPrevented) {
                // Start the slide now: the screen about to mount can hold the
                // next render (and the index change) for several frames.
                movePuck(index);
                navigation.navigate(route.name);
              }
            };

            return (
              <Pressable
                key={route.key}
                testID={`tabbar-${route.name}`}
                onPress={onPress}
                style={styles.slot}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={a11yLabel}
                hitSlop={8}
              >
                {Icon ? (
                  <View>
                    <Icon size={ICON_SIZE} color={color} />
                    {hasDot ? (
                      <View
                        testID="tabbar-unread"
                        style={[
                          styles.dot,
                          {
                            backgroundColor: css.palette.error,
                            boxShadow: [
                              {
                                offsetX: 0,
                                offsetY: 0,
                                blurRadius: 5,
                                spreadDistance: 1,
                                color: css.tabBar.unreadGlow,
                              },
                            ],
                          },
                        ]}
                      />
                    ) : null}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// route.name uses PascalCase ('UserDashboard'); i18n keys use camelCase.
// Lowercasing the first character keeps the namespace tidy without a heavy
// dependency on a string-utils helper.
function routeKeyToI18n(routeName) {
  if (!routeName) return '';
  return routeName.charAt(0).toLowerCase() + routeName.slice(1);
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bar: {
    height: BAR_HEIGHT,
  },
  clip: {
    overflow: 'hidden',
  },
  // Reflection on the upper half of the capsule, fading to nothing.
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: BAR_HEIGHT / 2,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  // At the top right of the icon, over its edge.
  dot: {
    position: 'absolute',
    top: -4,
    right: -6,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  slot: {
    flex: 1,
    height: BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    // Slots must sit above the puck — explicit zIndex avoids any z-order
    // surprise where the puck would intercept the touch on Android.
    zIndex: 1,
  },
  puck: {
    position: 'absolute',
    left: 0,
    top: PUCK_INSET_V,
    height: PUCK_HEIGHT,
    zIndex: 0,
  },
});
