import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import { chosenAvatarSource } from '../../modules/avatars';

/**
 * UserAvatar
 * The photo an account chose, or the initial of its username in a circle:
 * without a chosen photo, everyone had the same grey face.
 *
 * Hidden from screen readers: the name next to it, or the button around it,
 * says whose it is.
 *
 * @param {{
 *   username?: string | null,
 *   image?: string | null,
 *   size: number,
 *   testID?: string,
 * }} props
 */
export default function UserAvatar({ username, image, size, testID }) {
  const css = useTheme();
  // A photo that does not load (deleted, no network) leaves the initial.
  const [brokenImage, setBrokenImage] = useState(null);
  const source = image && image !== brokenImage ? chosenAvatarSource(image) : null;

  return (
    <View
      testID={testID}
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: source ? css.palette.neutral200 : css.surface.avatar,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {source ? (
        <Image
          source={source}
          style={{ width: size, height: size }}
          onError={() => setBrokenImage(image)}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text
          // The circle does not grow with the text size of the phone.
          allowFontScaling={false}
          style={{
            color: css.surface.avatarInk,
            fontFamily: css.typography.fontHeading,
            fontSize: Math.max(css.typography.h5Size, Math.round(size * 0.4)),
          }}
        >
          {/* By character, not by code unit: an emoji is two of them. */}
          {([...(username || '')][0] ?? '?').toUpperCase()}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
