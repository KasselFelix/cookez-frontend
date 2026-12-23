// InventoryItemCard — single pantry item row with inline edit/delete.
//
// `daysUntilExpiry` is precomputed server-side on every populated
// PantryItem so the UI never has to parse the ISO date itself for the
// badge state. moment is imported only as a defensive fallback in case
// a future code path delivers an item without the server field.

import React from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertOctagon, AlertTriangle, ImageOff, Pencil, Trash2 } from 'lucide-react-native';
import moment from 'moment';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

const resolveDaysUntilExpiry = (item) => {
  if (item == null) return null;
  if (typeof item.daysUntilExpiry === 'number') return item.daysUntilExpiry;
  if (!item.expiryDate) return null;
  // Fallback: compute client-side from ISO string if backend didn't populate.
  const diff = moment(item.expiryDate).startOf('day').diff(moment().startOf('day'), 'days');
  return Number.isFinite(diff) ? diff : null;
};

export default function InventoryItemCard({ item, onEdit, onDelete }) {
  const css = useTheme();
  const t = useT();

  if (!item || !item.ingredient) return null;

  const days = resolveDaysUntilExpiry(item);
  const photoUrl = item.ingredient.photoUrl;

  // Build the expiry label AND, when the date is close or past, a leading
  // icon in the urgency colour. The colour sits on the icon only: as text,
  // amber fell to 1.1:1 on the lavender card and red stayed under 4.5:1 in
  // every light theme. The label is neutral700, bold when it needs
  // attention. The icon doubles as a colourblind-safe channel: AlertOctagon
  // vs AlertTriangle stay distinguishable by shape alone.
  let iconColor = null;
  let expiryLabel = null;
  let ExpiryIcon = null;
  if (days !== null) {
    if (days < 0) {
      iconColor = css.palette.error;
      expiryLabel = t('profile.inventory.card.expired');
      ExpiryIcon = AlertOctagon;
    } else if (days === 0) {
      iconColor = css.palette.warningInk;
      expiryLabel = t('profile.inventory.card.expires_today');
      ExpiryIcon = AlertTriangle;
    } else if (days <= 2) {
      iconColor = css.palette.warningInk;
      expiryLabel = t('profile.inventory.card.expires_in', { count: days });
      ExpiryIcon = AlertTriangle;
    } else {
      expiryLabel = t('profile.inventory.card.expires_in', { count: days });
    }
  }

  const locationLabel = item.storageLocation
    ? t(`profile.inventory.location.${item.storageLocation}`)
    : '';
  const subLine = [`${item.quantity} ${item.unit}`, locationLabel].filter(Boolean).join(' · ');

  return (
    <View
      style={[
        styles.card,
        css.shadow.card,
        {
          backgroundColor: css.palette.surfaceCard,
          borderRadius: css.radius.card,
          padding: css.spacing.md,
          marginHorizontal: css.spacing.md,
          marginBottom: css.spacing.sm,
        },
      ]}
    >
      {photoUrl ? (
        <Image
          source={{ uri: photoUrl }}
          style={[styles.photo, { borderRadius: css.radius.md }]}
          contentFit="cover"
          transition={200}
          accessibilityIgnoresInvertColors
        />
      ) : (
        // No Pexels hit yet — render a tokenized placeholder tile rather
        // than requiring a binary asset that Metro would have to bundle.
        <View
          style={[
            styles.photo,
            {
              borderRadius: css.radius.md,
              backgroundColor: css.palette.neutral200,
              alignItems: 'center',
              justifyContent: 'center',
            },
          ]}
        >
          <ImageOff size={24} color={css.palette.neutral500} />
        </View>
      )}

      <View style={[styles.textBlock, { marginLeft: css.spacing.md }]}>
        <Text
          numberOfLines={1}
          style={{
            fontFamily: css.typography.fontHeading,
            fontSize: css.typography.h5Size,
            color: css.palette.neutral900,
            fontWeight: '600',
          }}
        >
          {item.ingredient.name}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            fontFamily: css.typography.fontBody,
            fontSize: 13,
            color: css.palette.neutral700,
            marginTop: 2,
          }}
        >
          {subLine}
        </Text>
        {expiryLabel ? (
          <View style={styles.expiryRow}>
            {ExpiryIcon ? (
              <View testID="inventory-expiry-icon">
                <ExpiryIcon size={12} color={iconColor} strokeWidth={2.5} />
              </View>
            ) : null}
            <Text
              numberOfLines={1}
              style={{
                fontFamily: css.typography.fontBody,
                fontSize: css.typography.captionSize,
                color: css.palette.neutral700,
                fontWeight: ExpiryIcon ? '600' : '500',
                marginLeft: ExpiryIcon ? css.spacing.xs : 0,
              }}
            >
              {expiryLabel}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.actions, { gap: css.spacing.xs }]}>
        <Pressable
          onPress={() => onEdit?.(item)}
          accessibilityRole="button"
          accessibilityLabel={t('profile.inventory.card.edit_a11y', {
            name: item.ingredient.name,
          })}
          hitSlop={8}
          style={({ pressed }) => [
            styles.iconBtn,
            { padding: css.spacing.xs, opacity: pressed ? 0.5 : 1 },
          ]}
        >
          <Pencil size={20} color={css.palette.neutral700} />
        </Pressable>
        <Pressable
          onPress={() => onDelete?.(item._id)}
          accessibilityRole="button"
          accessibilityLabel={t('profile.inventory.card.delete_a11y', {
            name: item.ingredient.name,
          })}
          hitSlop={8}
          style={({ pressed }) => [
            styles.iconBtn,
            { padding: css.spacing.xs, opacity: pressed ? 0.5 : 1 },
          ]}
        >
          <Trash2 size={20} color={css.palette.error} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  photo: {
    width: 64,
    height: 64,
  },
  textBlock: {
    flex: 1,
  },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
