// HeroScrollView — scrolling page of the Dashboard, under a hero header that
// runs up to the top edge of the screen and scrolls away with the content.
//
// The status bar follows what is behind it: the hero style over the header,
// the theme style over the surface. Its state lives here, not in the screen:
// it goes away with the scroll view while the catalog reloads, and a new scroll
// view starts at the top, without any scroll event to correct it.
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../contexts/ThemeProvider';
import useTabBarHeight from '../../hooks/useTabBarHeight';
import StaticScreenStatusBar from '../StaticScreenStatusBar';

/**
 * @param {{ title: string, subtitle: string, children: React.ReactNode }} props
 */
export default function HeroScrollView({ title, subtitle, children }) {
  const css = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();

  const headerHeight = useRef(0);
  const [isHeroBehindClock, setIsHeroBehindClock] = useState(true);

  const handleHeaderLayout = (e) => {
    headerHeight.current = e.nativeEvent.layout.height;
  };

  const handleScroll = (e) => {
    // The clock sits in the middle of the status bar. The hero leaves it
    // upwards with the list, and downwards when iOS bounces past the top.
    const clockLine = insets.top / 2;
    const heroTop = -e.nativeEvent.contentOffset.y;
    const heroBottom = heroTop + headerHeight.current;
    setIsHeroBehindClock(heroTop <= clockLine && heroBottom > clockLine);
  };

  return (
    <>
      <StaticScreenStatusBar
        style={isHeroBehindClock ? css.heroStatusBarStyle : css.statusBarStyle}
      />
      <ScrollView
        testID="dashboard-scroll"
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: tabBarHeight + css.spacing.lg }}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        <LinearGradient
          testID="dashboard-header"
          onLayout={handleHeaderLayout}
          colors={css.gradient.hero.colors}
          locations={css.gradient.hero.locations}
          style={[
            styles.header,
            {
              paddingBottom: css.spacing.lg,
              paddingHorizontal: css.spacing.md,
            },
          ]}
        >
          <Text
            style={{
              fontFamily: css.typography.fontHeading,
              fontSize: css.typography.h2Size,
              lineHeight: css.typography.h2Line,
              color: css.palette.white,
            }}
          >
            {title}
          </Text>
          <Text
            style={{
              fontFamily: css.typography.fontBody,
              fontSize: css.typography.captionSize,
              color: css.palette.secondary200,
              marginTop: css.spacing.xs,
            }}
          >
            {subtitle}
          </Text>
        </LinearGradient>

        {children}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  header: {
    paddingTop: 60,
  },
});
