// Messages of the two share actions: the invite (Settings, Social) and
// the profile share (ProfileScreen).
//
// Cookez has no public website yet, so both point to the install page
// of the latest Android `preview` build on expo.dev (an iPhone cannot
// install it, hence "Android" in the messages). That page belongs to a
// single build: replace this URL with each new build that reaches users.
// The URL lives here, not in the translations, so it changes in one place.
export const INSTALL_URL =
  'https://expo.dev/accounts/wycherley/projects/cookez/builds/355fdd1c-8af3-4cdd-a85b-61dda4d06b67';

export const inviteMessage = (t) => t('settings.socialSection.shareLink', { url: INSTALL_URL });

export const profileShareMessage = (t, username) =>
  t('profile.shareMessage', { username, url: INSTALL_URL });
