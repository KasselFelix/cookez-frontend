// ProfileTopBar — the top of the user's own profile: the username, then the
// public-profile preview, share, notifications (with the unread badge) and
// settings buttons.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Bell, Eye, Settings as SettingsIcon, Share2 } from 'lucide-react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

function TopBarButton({ label, onPress, badge, children, testID }) {
  const css = useTheme();
  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={[
        styles.button,
        {
          paddingHorizontal: css.spacing.sm,
          paddingVertical: css.spacing.xs,
        },
      ]}
    >
      {children}
      {badge ? (
        <View
          style={[
            styles.badgeDot,
            { backgroundColor: css.palette.error, borderColor: css.palette.surfaceCard },
          ]}
          accessibilityLabel={`${badge}`}
        >
          <Text
            style={{
              color: css.palette.white,
              fontSize: 10,
              fontFamily: css.typography.fontUI,
              fontWeight: '700',
            }}
          >
            {badge > 9 ? '9+' : badge}
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

/**
 * @param {{
 *   username: string,
 *   unread: number,
 *   onPreview: Function,
 *   onShare: Function,
 *   onNotifications: Function,
 *   onSettings: Function,
 * }} props
 */
export default function ProfileTopBar({
  username,
  unread,
  onPreview,
  onShare,
  onNotifications,
  onSettings,
}) {
  const css = useTheme();
  const t = useT();
  const iconColor = css.palette.neutral900;

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: css.palette.surfaceCard,
          borderBottomColor: css.palette.neutral200,
          paddingVertical: css.spacing.cardGap,
          paddingHorizontal: css.spacing.md,
        },
      ]}
    >
      <Text
        style={[
          styles.username,
          {
            fontFamily: css.typography.fontUI,
            fontSize: css.typography.h6Size,
            lineHeight: css.typography.h6Line,
            color: css.palette.neutral500,
          },
        ]}
        numberOfLines={1}
      >
        @{username}
      </Text>
      <View style={styles.actions}>
        <TopBarButton
          label={t('profile.topBarPreview')}
          onPress={onPreview}
          testID="profile-preview"
        >
          <Eye size={25} color={iconColor} />
        </TopBarButton>
        <TopBarButton label={t('profile.topBarShare')} onPress={onShare}>
          <Share2 size={25} color={iconColor} />
        </TopBarButton>
        <TopBarButton
          label={t('profile.topBarNotifications')}
          onPress={onNotifications}
          testID="profile-notifications"
          badge={unread}
        >
          <Bell size={25} color={iconColor} />
        </TopBarButton>
        <TopBarButton
          label={t('profile.topBarSettings')}
          onPress={onSettings}
          testID="profile-settings"
        >
          <SettingsIcon size={25} color={iconColor} />
        </TopBarButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  username: {
    flexShrink: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  button: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badgeDot: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
});
