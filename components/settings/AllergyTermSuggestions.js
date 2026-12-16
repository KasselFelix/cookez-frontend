// AllergyTermSuggestions — catalog ingredients for the term being typed in the
// free text of the allergies modal. The recipes name their ingredients in
// English: "ananas" finds "pineapple" through its alias, and picking it stores
// the name the recipes carry. A term no ingredient carries says so before the
// save does.

import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSelector } from 'react-redux';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { lastAllergyTerm } from '../../modules/allergenOptions';
import { searchIngredients } from '../../modules/pantryApi';

const SEARCH_DEBOUNCE_MS = 250;
const MIN_TERM_LENGTH = 2;
const MAX_SUGGESTIONS = 5;

/**
 * @param {{ text?: string, onPick: (name: string) => void, onShown?: () => void }} props
 *   `text` is the comma-separated free text; `onPick` gets the picked name;
 *   `onShown` runs once the suggestions or the caption are laid out (and again
 *   when their size changes), so the parent can scroll them into view.
 */
export default function AllergyTermSuggestions({ text = '', onPick, onShown }) {
  const css = useTheme();
  const t = useT();
  const token = useSelector((state) => state.user.value?.token);
  const term = lastAllergyTerm(text);
  // The answer and the term it answers: an answer to an older term is never shown.
  const [answer, setAnswer] = useState({ term: '', names: [] });

  useEffect(() => {
    if (term.length < MIN_TERM_LENGTH) return undefined;
    let stale = false;
    const timer = setTimeout(async () => {
      const { ok, data } = await searchIngredients(token, term);
      if (stale) return;
      // A failed search (offline, server error) says nothing of the term: no
      // suggestion, and never "no ingredient has this name".
      if (!ok || !Array.isArray(data?.ingredients)) {
        setAnswer({ term, names: null });
        return;
      }
      const names = data.ingredients.map((i) => i.name);
      setAnswer({ term, names: [...new Set(names)].slice(0, MAX_SUGGESTIONS) });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [term, token]);

  if (term.length < MIN_TERM_LENGTH || answer.term !== term || !answer.names) return null;
  // The term already is an ingredient name: nothing to suggest.
  if (answer.names.some((name) => name.toLowerCase() === term.toLowerCase())) return null;

  const captionStyle = {
    fontFamily: css.typography.fontBody,
    fontSize: css.typography.captionSize,
    lineHeight: css.typography.captionLine,
    color: css.palette.neutral700,
    marginBottom: css.spacing.xs,
  };

  if (answer.names.length === 0) {
    return (
      <Text testID="allergy-suggestions-none" style={captionStyle} onLayout={onShown}>
        {t('settings.modals.allergySuggestionsNone', { term })}
      </Text>
    );
  }

  return (
    <View testID="allergy-suggestions" onLayout={onShown}>
      <Text style={captionStyle}>{t('settings.modals.allergySuggestionsTitle')}</Text>
      <View style={styles.wrap} accessibilityRole="list">
        {answer.names.map((name) => (
          <TouchableOpacity
            key={name}
            onPress={() => onPick(name)}
            accessibilityRole="button"
            accessibilityLabel={t('settings.modals.allergySuggestionA11y', { name })}
            style={[
              styles.chip,
              {
                borderRadius: css.radius.pill,
                borderColor: css.palette.neutral300,
                backgroundColor: css.palette.surface,
                paddingHorizontal: css.spacing.cardGap,
                marginRight: css.spacing.xs,
                marginBottom: css.spacing.xs,
              },
            ]}
          >
            <Text
              style={{
                fontFamily: css.typography.fontUI,
                fontSize: css.typography.bodySmSize,
                lineHeight: css.typography.bodySmLine,
                color: css.palette.neutral900,
              }}
            >
              {name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderWidth: 1,
  },
});
