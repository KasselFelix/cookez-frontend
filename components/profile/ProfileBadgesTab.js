// ProfileBadgesTab — the user's badges, locked ones dimmed. Only the badges
// the app knows (modules/badges.js) are shown, under their translated title.
// When /users/me/badges could not be read, they stand in, all locked, so the
// tab keeps its shape.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Award } from 'lucide-react-native';

import BadgeCircle from './BadgeCircle';
import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { KNOWN_BADGE_KEYS, knownBadges } from '../../modules/badges';

const DEFAULT_BADGES = KNOWN_BADGE_KEYS.map((key) => ({ key, unlocked: false }));

/**
 * @param {{ badges: { key: string, label: string, unlocked: boolean }[] }} props
 */
export default function ProfileBadgesTab({ badges }) {
  const css = useTheme();
  const t = useT();
  const shown = knownBadges(badges);

  return (
    <View style={[styles.row, { paddingVertical: css.spacing.md, rowGap: css.spacing.md }]}>
      {(shown.length ? shown : DEFAULT_BADGES).map((badge) => {
        const title = t(`profile.badges.${badge.key}`);
        return (
          <View key={badge.key} style={[styles.badge, !badge.unlocked && styles.locked]}>
            <BadgeCircle
              icon={<Award size={20} color={css.palette.neutral900} />}
              label={title}
              accessibilityLabel={
                badge.unlocked ? title : t('profile.badgeLocked', { badge: title })
              }
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
  },
  badge: {
    alignItems: 'center',
  },
  locked: {
    opacity: 0.4,
  },
});
