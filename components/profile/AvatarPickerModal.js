// AvatarPickerModal — the grid of avatars the user can pick for their
// profile. A tap outside the card closes it.
import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { availableImages } from '../../modules/avatars';

// The first two images of the list are not offered as avatars.
const AVATARS = availableImages.slice(2);

/**
 * @param {{ visible: boolean, onClose: Function, onChoose: (nameFile: string) => void }} props
 */
export default function AvatarPickerModal({ visible, onClose, onChoose }) {
  const css = useTheme();
  const t = useT();

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[styles.overlay, { backgroundColor: css.palette.overlayDark }]}
        onPress={onClose}
        accessibilityLabel={t('profile.avatarModalDismiss')}
      >
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: css.palette.surfaceCard,
              borderRadius: css.radius.lg,
              padding: css.spacing.md,
              ...css.shadow.card,
            },
          ]}
          onPress={() => {}}
        >
          <Text
            style={{
              fontFamily: css.typography.fontHeading,
              fontSize: css.typography.h4Size,
              lineHeight: css.typography.h4Line,
              color: css.palette.neutral900,
              fontWeight: '600',
              marginBottom: css.spacing.md,
            }}
          >
            {t('profile.avatarModalTitle')}
          </Text>
          <ScrollView contentContainerStyle={styles.grid}>
            {AVATARS.map((image) => (
              <TouchableOpacity
                key={image.nameFile}
                onPress={() => onChoose(image.nameFile)}
                accessibilityRole="button"
                accessibilityLabel={t('profile.avatarChoose', { name: image.nameFile })}
                style={styles.optionWrap}
              >
                <Image
                  source={image.path}
                  style={[
                    styles.option,
                    {
                      borderRadius: css.radius.md,
                      backgroundColor: css.palette.neutral200,
                    },
                  ]}
                  accessibilityIgnoresInvertColors
                />
              </TouchableOpacity>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  card: {
    width: '100%',
    maxWidth: 480,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  optionWrap: {
    width: '30%',
    aspectRatio: 1,
    marginBottom: 12,
  },
  option: {
    width: '100%',
    height: '100%',
  },
});
