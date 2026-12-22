import React, { useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Camera, Leaf } from 'lucide-react-native';

import { useResponsive } from '../../styles/responsive';
import { getAvatarSource } from '../../modules/avatars';
import PillChip from './PillChip';
import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { readDietRestrictions } from '../../modules/diets';

/**
 * ProfileIdentityBlock
 * Avatar + display name + subtitle + optional chips row.
 *
 * Used in two modes:
 *  - editable=true  → ProfileScreen (own profile, avatar shows camera badge,
 *                     pressing fires onAvatarPress).
 *  - editable=false → PublicProfileScreen (read-only, avatar is a static Image).
 *
 * Layout:
 *  - Phone: row with avatar on the left and identity text on the right.
 *  - Centered variant (set `centered`) stacks vertically (used by PublicProfile).
 *
 * Props:
 *  - user             : { username, firstname, lastname, image, settings,
 *                         cuisineSpecialty, ... }
 *  - editable         : boolean (default false)
 *  - centered         : boolean — stack vertically and center-align (default false)
 *  - onAvatarPress    : () => void — required when editable=true
 *  - subtitleOverride : string — bypass default `${cuisine} · ${household}` rule
 *  - showChips        : boolean (default true) — toggles diet/allergy chips row
 */
export default function ProfileIdentityBlock({
  user,
  editable = false,
  centered = false,
  onAvatarPress,
  subtitleOverride,
  showChips = true,
}) {
  const css = useTheme();
  const t = useT();
  const { isTablet } = useResponsive();
  const avatarSize = isTablet ? 96 : 72;
  const avatarSource = useMemo(() => getAvatarSource(user?.image), [user?.image]);

  const displayName =
    `${user?.firstname || ''} ${user?.lastname || ''}`.trim() || user?.username || 'Chef';

  const householdValue = user?.settings?.householdComposition || 0;
  // Reads `dietRestrictions[]` (written by DietMultiSelect) and falls back
  // to the legacy `settings.diet` string.
  const diets = readDietRestrictions(user);
  const dietLabel =
    diets.length === 0
      ? t('profile.identity.noDiet')
      : t('profile.identity.dietSummary', {
          first: t(`settings.diets.${diets[0]}`, { defaultValue: diets[0] }),
          more: diets.length > 1 ? ` +${diets.length - 1}` : '',
        });
  const allergyCount = user?.settings?.allergy?.length || 0;
  const cuisineSpecialty = user?.cuisineSpecialty;

  // i18n-js picks `zero`, `one` or `other` from `count`.
  const householdLabel = t('profile.identity.household', { count: householdValue });
  const allergyLabel = t('profile.identity.allergies', { count: allergyCount });

  const subtitle =
    subtitleOverride ?? `${cuisineSpecialty || t('profile.identity.homeCook')} · ${householdLabel}`;

  const avatarStyle = {
    width: avatarSize,
    height: avatarSize,
    borderRadius: avatarSize / 2,
  };
  // Camera badge sized proportionally to avatar so it stays visually balanced
  // on both phone (72) and tablet (96).
  const badgeSize = Math.round(avatarSize * 0.3);
  const badgeStyle = {
    width: badgeSize,
    height: badgeSize,
    borderRadius: badgeSize / 2,
  };

  const Avatar = (
    <View style={[styles.avatarWrap, avatarStyle]}>
      <Image
        source={avatarSource}
        style={[avatarStyle, { backgroundColor: css.palette.neutral200 }]}
        accessibilityIgnoresInvertColors
      />
      {editable ? (
        <View
          testID="profile-avatar-badge"
          style={[
            styles.avatarBadge,
            badgeStyle,
            // Ink disc, icon and ring in the card colour: neutral900 is dark in
            // the light themes and light in the dark one, `white` is not.
            { backgroundColor: css.palette.neutral900, borderColor: css.palette.surfaceCard },
          ]}
          pointerEvents="none"
        >
          <Camera size={Math.round(badgeSize * 0.55)} color={css.palette.surfaceCard} />
        </View>
      ) : null}
    </View>
  );

  const AvatarTouchable =
    editable && onAvatarPress ? (
      <Pressable
        onPress={onAvatarPress}
        accessibilityRole="button"
        accessibilityLabel={t('profile.avatarChange')}
        hitSlop={8}
      >
        {Avatar}
      </Pressable>
    ) : (
      Avatar
    );

  const NameAndSubtitle = (
    <>
      <Text
        style={[
          styles.name,
          centered && styles.centeredLine,
          {
            fontFamily: css.typography.fontHeading,
            fontSize: css.typography.h4Size,
            lineHeight: css.typography.h4Line,
            color: css.palette.neutral900,
          },
        ]}
        numberOfLines={1}
        accessibilityRole="header"
      >
        {displayName}
      </Text>
      <Text
        style={[
          centered && styles.centeredLine,
          {
            fontFamily: css.typography.fontUI,
            fontSize: css.typography.h6Size,
            lineHeight: css.typography.h6Line,
            marginTop: css.spacing.xs,
            color: css.palette.neutral500,
          },
        ]}
        numberOfLines={1}
      >
        {subtitle}
      </Text>
    </>
  );

  const Chips = showChips ? (
    <View
      style={[
        styles.chipsRow,
        centered && styles.chipsRowCentered,
        { marginTop: css.spacing.sm, gap: css.spacing.sm },
      ]}
      accessibilityRole="list"
    >
      <PillChip icon={<Leaf size={12} color={css.palette.neutral900} />}>{dietLabel}</PillChip>
      <PillChip>{allergyLabel}</PillChip>
    </View>
  ) : null;

  if (centered) {
    return (
      <View
        style={[
          styles.containerCentered,
          { padding: css.spacing.md, backgroundColor: css.palette.surfaceCard },
        ]}
      >
        {AvatarTouchable}
        <View style={[styles.centeredText, { marginTop: css.spacing.cardGap }]}>
          {NameAndSubtitle}
          {Chips}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          padding: css.spacing.md,
          gap: css.spacing.cardGap,
          backgroundColor: css.palette.surfaceCard,
        },
      ]}
    >
      {AvatarTouchable}
      <View style={styles.right}>
        {NameAndSubtitle}
        {Chips}
      </View>
    </View>
  );
}

// Layout only: every value that comes from the theme (spacing, type,
// colours) is applied inline from useTheme(), so the block follows the
// active theme.
const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  containerCentered: {
    alignItems: 'center',
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  right: {
    flex: 1,
    justifyContent: 'center',
  },
  centeredText: {
    alignItems: 'center',
    width: '100%',
  },
  name: {
    fontWeight: '700',
  },
  centeredLine: {
    textAlign: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // `gap` also spaces the pills when the longer French labels wrap them
    // onto two lines; a spacer view only spaced them horizontally.
    flexWrap: 'wrap',
  },
  chipsRowCentered: {
    justifyContent: 'center',
  },
});
