// AvatarPickerModal — the grid of avatars the user can pick for their
// profile. A tap outside the card closes it.
//
// Modal structure of components/recipeFilters/TagsMultiSelect.js
// (statusBarTranslucent, navigationBarTranslucent, animationType="none",
// `rendered` kept while the closing animation plays), animated with
// Reanimated: without the translucent bars, Android left the status and
// navigation bars undimmed above and below the dark backdrop.
import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { availableImages } from '../../modules/avatars';

// The first two images of the list are not offered as avatars.
const AVATARS = availableImages.slice(2);

// Three avatars a row, spread by `space-between`. A last row left short
// pushed its avatars to the edges with a hole in the middle: empty slots
// fill it, so every avatar stays in its column.
const COLUMNS = 3;
const FILLERS = (COLUMNS - (AVATARS.length % COLUMNS)) % COLUMNS;

/**
 * @param {{ visible: boolean, onClose: Function, onChoose: (nameFile: string) => void }} props
 */
export default function AvatarPickerModal({ visible, onClose, onChoose }) {
  const css = useTheme();
  const t = useT();
  // `visible` is the parent's intent; `rendered` keeps the Modal mounted
  // while the fade-out plays, then the animation's end unmounts it.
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

  return (
    <Modal
      testID="avatar-modal"
      visible={rendered}
      animationType="none"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Animated.View style={[styles.fill, { backgroundColor: css.palette.overlayDark }, fadeStyle]}>
        <Pressable
          testID="avatar-modal-backdrop"
          style={[styles.overlay, { paddingHorizontal: css.spacing.md }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('profile.avatarModalDismiss')}
        >
          <Pressable
            style={[
              styles.card,
              {
                backgroundColor: css.palette.surfaceCard,
                borderRadius: css.radius.lg,
                padding: css.spacing.md,
                ...css.shadow.card,
              },
            ]}
            onPress={() => {}}
          >
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: css.typography.fontHeading,
                fontSize: css.typography.h4Size,
                lineHeight: css.typography.h4Line,
                color: css.palette.neutral900,
                fontWeight: '600',
                marginBottom: css.spacing.md,
              }}
            >
              {t('profile.avatarModalTitle')}
            </Text>
            <ScrollView contentContainerStyle={styles.grid}>
              {AVATARS.map((image) => (
                <TouchableOpacity
                  key={image.nameFile}
                  onPress={() => onChoose(image.nameFile)}
                  accessibilityRole="button"
                  accessibilityLabel={t('profile.avatarChoose', { name: image.nameFile })}
                  style={[styles.optionWrap, { marginBottom: css.spacing.cardGap }]}
                >
                  <Image
                    source={image.path}
                    style={[
                      styles.option,
                      {
                        borderRadius: css.radius.md,
                        backgroundColor: css.palette.neutral200,
                      },
                    ]}
                    accessibilityIgnoresInvertColors
                  />
                </TouchableOpacity>
              ))}
              {Array.from({ length: FILLERS }, (_, i) => (
                <View
                  key={`filler-${i}`}
                  testID="avatar-grid-filler"
                  style={styles.optionWrap}
                  importantForAccessibility="no-hide-descendants"
                  accessibilityElementsHidden
                />
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 480,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  optionWrap: {
    width: '30%',
    aspectRatio: 1,
  },
  option: {
    width: '100%',
    height: '100%',
  },
});
