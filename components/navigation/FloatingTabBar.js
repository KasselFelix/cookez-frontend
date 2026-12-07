// FloatingTabBar — floating liquid-glass capsule.
// Replaces the default React Navigation tab bar via the `tabBar` prop on
// Tab.Navigator. Renders a detached pill at the bottom of the screen that
// blurs whatever is behind it, slides a lighter glass "puck" behind the
// active icon, and fires a light haptic on press. No labels by design.
//
// Glass — on iOS 26 the capsule and the puck are system glass (GlassView).
// Everywhere else (Android, older iOS) the look-alike is a real blur, a tint
// from the theme, a reflection on the upper half and a bright hairline; the
// puck is a raised pastille with an iridescent rim. Colours come from
// `css.tabBar.glass`.
//
// Hide behavior — if the focused route declares
// `options.tabBarStyle = { display: 'none' }`, we return null. This preserves
// the existing Kickoff behavior (camera screen takes the full viewport).
//
// Geometry — the wrapper paddingBottom math MUST stay in sync with
// hooks/useTabBarHeight.js so screens can compute the correct bottom padding.

import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { GlassView } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { Camera, Home, MessageCircle, Plus, User } from 'lucide-react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { BAR_HEIGHT, BAR_MARGIN_BOTTOM, BAR_PADDING_HORIZONTAL } from '../../hooks/useTabBarHeight';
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

// Slightly less than a full pill radius so the capsule reads as a rounded
// bar rather than a tablet.
const BAR_RADIUS = 32;
// The puck is a capsule wider than tall, inset from its slot.
const PUCK_HEIGHT = 44;
const PUCK_MAX_WIDTH = 64;
const PUCK_SLOT_INSET = 6;
const PUCK_RIM = 1.5;
const ICON_SIZE = 22;

function puckGeometry(rowWidth, count, index) {
  const slot = rowWidth / count;
  const width = Math.min(PUCK_MAX_WIDTH, slot - PUCK_SLOT_INSET * 2);
  return { width, x: index * slot + (slot - width) / 2 };
}

export default function FloatingTabBar({ state, descriptors, navigation }) {
  const css = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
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
  const puckX = useSharedValue(0);

  const puckAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: puckX.value }],
  }));

  // Re-target the puck whenever the active index changes OR when we first
  // learn the row width (onLayout). A critically damped, duration-based spring
  // glides to the tab without passing it; the clamp also holds when a second
  // tap retargets the puck mid-flight with some velocity left.
  const transitionDuration = css.animation.normal;
  useEffect(() => {
    if (innerWidth <= 0) return;
    const { x } = puckGeometry(innerWidth, state.routes.length, state.index);
    puckX.value = withSpring(x, {
      duration: transitionDuration,
      dampingRatio: 1,
      overshootClamping: true,
    });
  }, [state.index, innerWidth, state.routes.length, puckX, transitionDuration]);

  const handleLayout = (event) => {
    const width = event.nativeEvent.layout.width;
    if (width === innerWidth) return;
    setInnerWidth(width);
    // Snap immediately so the very first paint is correct (no animation
    // from x=0 to slot-0). The spring kicks in only on subsequent changes.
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
        style={[
          styles.puck,
          { width: puckWidth, top: (BAR_HEIGHT - PUCK_HEIGHT) / 2, borderRadius: puckRadius },
          LIQUID_GLASS ? null : [{ backgroundColor: glass.puckFill[1] }, css.shadow.sm],
          puckAnimatedStyle,
        ]}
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
            {/* The rim is a stroke, not a filled gradient under the fill: the
                dark theme's fill is translucent and would show it through. */}
            <Svg style={StyleSheet.absoluteFill} width={puckWidth} height={PUCK_HEIGHT}>
              <Defs>
                <SvgGradient id="puckRim" x1="0" y1="0" x2="1" y2="1">
                  {glass.puckRim.map((color, i) => (
                    <Stop key={color} offset={i / (glass.puckRim.length - 1)} stopColor={color} />
                  ))}
                </SvgGradient>
              </Defs>
              <Rect
                x={PUCK_RIM / 2}
                y={PUCK_RIM / 2}
                width={puckWidth - PUCK_RIM}
                height={PUCK_HEIGHT - PUCK_RIM}
                rx={puckRadius - PUCK_RIM / 2}
                fill="none"
                stroke="url(#puckRim)"
                strokeWidth={PUCK_RIM}
              />
            </Svg>
          </>
        )}
      </Animated.View>
    ) : null;

  const row = (
    <View style={styles.row} onLayout={handleLayout} testID="tabbar-row">
      {puck}
      {state.routes.map((route, index) => {
        const isActive = index === state.index;
        const Icon = ROUTE_ICONS[route.name];
        const color = isActive ? glass.puckIcon : css.tabBar.inactiveTintColor;
        const a11yLabel = t(`tabBar.${routeKeyToI18n(route.name)}`);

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
            {Icon ? <Icon size={ICON_SIZE} color={color} /> : null}
          </Pressable>
        );
      })}
    </View>
  );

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
      {LIQUID_GLASS ? (
        <GlassView
          testID="tabbar-glass"
          style={[styles.pill, { borderRadius: BAR_RADIUS }]}
          glassEffectStyle="regular"
          colorScheme={colorScheme}
        >
          {row}
        </GlassView>
      ) : (
        <View
          testID="tabbar-glass"
          style={[
            styles.pill,
            styles.pillClip,
            { borderRadius: BAR_RADIUS, borderColor: glass.border },
            css.shadow.lg,
          ]}
        >
          <BlurView
            intensity={Platform.OS === 'android' ? 60 : 40}
            tint={glass.blurTint}
            experimentalBlurMethod="dimezisBlurView"
            style={StyleSheet.absoluteFill}
          />
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: glass.tint }]}
          />
          <LinearGradient pointerEvents="none" colors={glass.sheen} style={styles.sheen} />
          {row}
        </View>
      )}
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
  pill: {
    height: BAR_HEIGHT,
  },
  pillClip: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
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
    height: PUCK_HEIGHT,
    zIndex: 0,
  },
});
