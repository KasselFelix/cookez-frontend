import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { MAIN } from './commentGeometry';

const POSTS = ['first', 'second'];
const FAINT = 0.4;

/**
 * CommentPostsSkeleton
 * The shape of the posts of the comments tab, while they are on their way.
 */
export default function CommentPostsSkeleton() {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();
  const isMotionReduced = useReducedMotion();

  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!isMotionReduced) opacity.set(withRepeat(withTiming(FAINT, { duration: 800 }), -1, true));
  }, [isMotionReduced, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View
      testID="comment-skeleton"
      style={pulse}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('commentHub.loading')}
    >
      {POSTS.map((post) => (
        <View key={post} style={styles.post}>
          <View style={styles.row}>
            <View style={styles.photo} />
            <View style={styles.body}>
              <View style={[styles.text, styles.name]} />
              <View style={[styles.text, styles.title]} />
              <View style={styles.image} />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.photo} />
            <View style={styles.body}>
              <View style={[styles.text, styles.name]} />
              <View style={[styles.text, styles.message]} />
            </View>
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    post: {
      gap: css.spacing.md,
      padding: css.spacing.md,
      borderTopWidth: 1,
      borderTopColor: css.border.default,
    },
    row: {
      flexDirection: 'row',
      gap: MAIN.gap,
    },
    photo: {
      width: MAIN.photo,
      height: MAIN.photo,
      borderRadius: css.radius.pill,
      backgroundColor: css.border.default,
    },
    body: {
      flex: 1,
      gap: css.spacing.sm,
    },
    text: {
      height: 14,
      borderRadius: css.radius.xs,
      backgroundColor: css.border.default,
    },
    name: { width: '35%' },
    title: { width: '70%' },
    message: { width: '90%' },
    image: {
      width: '100%',
      aspectRatio: 2,
      borderRadius: css.radius.lg,
      backgroundColor: css.border.default,
    },
  });
