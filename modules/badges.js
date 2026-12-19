// The badges the app knows how to show: each has a title in
// `profile.badges.<key>` of the translations. A badge is a title, like in a
// game. The server computes which ones a user holds (GET /users/me/badges,
// and `badges` of GET /users/public/:username).

export const KNOWN_BADGE_KEYS = ['first_recipe'];

/**
 * Keeps the badges the app knows, in the server's order. A back that still
 * lists placeholder badges nobody can unlock (the one in production until
 * its next release) does not put them on screen.
 * @param {{ key: string, unlocked?: boolean }[]|undefined} badges
 * @returns {{ key: string, unlocked?: boolean }[]}
 */
export function knownBadges(badges) {
  if (!Array.isArray(badges)) return [];
  return badges.filter((b) => b && KNOWN_BADGE_KEYS.includes(b.key));
}
