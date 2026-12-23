// RecipeImagePlaceholder — stands in for a recipe photo that is missing or fails to load (recipe
// card, recipe hero). A soft themed gradient (the tag tone, slightly deeper toward one corner)
// with a chef-hat medallion, instead of the cropped logo image: it reads as an image slot, set
// apart from the card in all five themes, without shouting.
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
// Root import until the migration to per-icon imports: 1.14 exports no per-icon path, and the 17
// existing root imports already bundle the whole library, so this one adds no bytes.
// eslint-disable-next-line no-restricted-imports
import { ChefHat } from 'lucide-react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';

/**
 * @param {{ iconSize?: number, style?: any, accessibilityLabel?: string, testID?: string }} props
 *   iconSize: icon size in points (the medallion is twice as large).
 *   accessibilityLabel: what the photo would be (the recipe name); without it, "no photo yet".
 */
export default function RecipeImagePlaceholder({
  iconSize = 40,
  style,
  accessibilityLabel,
  testID = 'recipe-image-placeholder',
}) {
  const css = useTheme();
  const t = useT();

  return (
    <LinearGradient
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel || t('recipe.image.placeholder')}
      colors={css.card.placeholderGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.root, style]}
    >
      <View
        style={[
          styles.medallion,
          {
            width: iconSize * 2,
            height: iconSize * 2,
            borderRadius: css.radius.pill,
            backgroundColor: css.palette.surfaceCard,
          },
        ]}
      >
        <ChefHat size={iconSize} color={css.palette.primary800} strokeWidth={1.5} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  medallion: { alignItems: 'center', justifyContent: 'center' },
});
