// ProfileRecipeGrid — the user's recipes or favorites as a grid of tiles,
// or a line of text when there are none. It sits inside the screen's list,
// so it does not scroll by itself.
import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import ProfileRecipeTile from './ProfileRecipeTile';
import { useTheme } from '../../contexts/ThemeProvider';

/**
 * @param {{
 *   data: object[]|undefined,
 *   prefix: string,
 *   emptyLabel: string,
 *   columns: number,
 *   onOpen: (item: object) => void,
 * }} props - `prefix` builds the key of a recipe without an id
 */
export default function ProfileRecipeGrid({ data, prefix, emptyLabel, columns, onOpen }) {
  const css = useTheme();

  if (!data || data.length === 0) {
    return (
      <View style={[styles.empty, { paddingVertical: css.spacing.xl }]}>
        <Text
          style={{
            fontFamily: css.typography.fontUI,
            fontSize: css.typography.h6Size,
            lineHeight: css.typography.h6Line,
            color: css.palette.neutral500,
          }}
        >
          {emptyLabel}
        </Text>
      </View>
    );
  }
  return (
    <FlatList
      data={data}
      numColumns={columns}
      key={`grid-${columns}`}
      keyExtractor={(item, idx) => item?._id || `${prefix}-${idx}`}
      renderItem={({ item }) => <ProfileRecipeTile item={item} onPress={onOpen} />}
      columnWrapperStyle={[styles.row, { marginBottom: css.spacing.sm }]}
      contentContainerStyle={{ paddingBottom: css.spacing.md }}
      scrollEnabled={false}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'space-between',
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
