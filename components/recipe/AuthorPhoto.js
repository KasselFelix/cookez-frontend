import React from 'react';
import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';

import UserAvatar from '../profile/UserAvatar';

/**
 * AuthorPhoto
 * Who created a recipe, as a round photo: the account, or the icon of the app
 * for a recipe of the catalog. Hidden from screen readers: the name next to it
 * says the same.
 *
 * @param {{
 *   author: { username: string, image: string | null } | null,
 *   user?: object,
 *   size: number,
 * }} props `author` as the API sends it, null for the catalog; `user` is
 *   `state.user.value`
 */
export default function AuthorPhoto({ author, user, size }) {
  if (!author) {
    return (
      <Image
        testID="author-catalog"
        source={require('../../assets/images/icon.png')}
        style={[styles.icon, { width: size, height: size, borderRadius: size / 2 }]}
        accessible={false}
        accessibilityIgnoresInvertColors
      />
    );
  }
  // My photo as my profile shows it, even if I changed it since.
  const image = (author.username === user?.username && user?.image) || author.image;
  return <UserAvatar username={author.username} image={image} size={size} />;
}

const styles = StyleSheet.create({
  icon: {
    overflow: 'hidden',
  },
});
