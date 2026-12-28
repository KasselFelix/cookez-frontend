// Avatar presets shared by ProfileScreen and PublicProfileScreen.
// Index 0/1 are the legacy default_M/default_F slots — pickers skip them.
const availableImages = [
  { nameFile: 'default_M', path: require('../assets/profile/avatar_M.jpg') },
  { nameFile: 'default_F', path: require('../assets/profile/avatar_F.jpg') },
  { nameFile: 'default_M1', path: require('../assets/profile/avatar_M1.jpg') },
  { nameFile: 'default_M2', path: require('../assets/profile/avatar_M2.jpg') },
  { nameFile: 'avatar_M3', path: require('../assets/profile/avatar_M3.jpg') },
  { nameFile: 'avatar_M4', path: require('../assets/profile/avatar_M4.jpg') },
  { nameFile: 'avatar_F1', path: require('../assets/profile/avatar_F1.jpg') },
  { nameFile: 'avatar_F2', path: require('../assets/profile/avatar_F2.jpg') },
  { nameFile: 'avatar_F3', path: require('../assets/profile/avatar_F3.jpg') },
  { nameFile: 'avatar_F4', path: require('../assets/profile/avatar_F4.jpg') },
];

// Resolves a stored image value (preset name or remote URL) to an <Image> source.
function getAvatarSource(image) {
  if (typeof image === 'string' && image.startsWith('http')) {
    return { uri: image };
  }
  const found = availableImages.find((e) => e.nameFile === image);
  return found?.path || availableImages[0].path;
}

// What an account has before it chooses a photo: every sign-up sends
// default_M, older ones had default_F. The same grey face for everyone.
const NEVER_CHOSEN = ['default_M', 'default_F'];

/**
 * The photo an account chose, or null: never chosen, unknown to this version
 * of the app, or an account deleted since. UserAvatar then shows the initial.
 *
 * @param {string | null | undefined} image preset name or address
 * @returns {number | { uri: string } | null} an <Image> source
 */
function chosenAvatarSource(image) {
  if (typeof image !== 'string' || NEVER_CHOSEN.includes(image)) return null;
  if (image.startsWith('http')) return { uri: image };
  return availableImages.find((e) => e.nameFile === image)?.path ?? null;
}

export { availableImages, chosenAvatarSource, getAvatarSource };
export default availableImages;
