// ProfileBadgesTab — the user's badges, locked ones dimmed. When
// /users/me/badges could not be read, the six keys the back exposes stand in,
// all locked, so the tab keeps its shape.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Award } from 'lucide-react-native';

import BadgeCircle from './BadgeCircle';
import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

const DEFAULT_BADGES = [
  { key: 'first_recipe', label: 'First recipe', unlocked: false },
  { key: 'ten_cooked', label: '10 cooked', unlocked: false },
  { key: 'seasonal', label: 'Seasonal', unlocked: false },
  { key: 'top_chef', label: 'Top chef', unlocked: false },
  { key: 'fifty_recipes', label: '50 recipes', unlocked: false },
  { key: 'rated', label: 'Top rated', unlocked: false },
];

/**
 * @param {{ badges: { key: string, label: string, unlocked: boolean }[] }} props
 */
export default function ProfileBadgesTab({ badges }) {
  const css = useTheme();
  const t = useT();

  return (
    <View style={[styles.row, { paddingVertical: css.spacing.md }]}>
      {(badges.length ? badges : DEFAULT_BADGES).map((badge) => (
        <View
          key={badge.key}
          style={{ opacity: badge.unlocked ? 1 : 0.4, alignItems: 'center' }}
          accessibilityLabel={badge.label}
        >
          <BadgeCircle
            icon={<Award size={20} color={css.palette.neutral900} />}
            label={t(`profile.badges.${badge.key}`, { defaultValue: badge.label })}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    rowGap: 16,
  },
});
