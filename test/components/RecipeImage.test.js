import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '../helpers/renderWithProviders';
import RecipeImage from '../../components/recipe/RecipeImage';
import recipeImages from '../../modules/images';
import { PLACEHOLDER_IMAGE_KEY } from '../../modules/recipeImage';

const render = (ui) => renderWithProviders(ui, { withNavigation: false });

describe('RecipeImage', () => {
  it('shows the photo when the source is usable', async () => {
    await render(
      <RecipeImage
        source={{ uri: 'https://example.com/a.jpg' }}
        accessibilityLabel="Ratatouille"
      />,
    );
    expect(screen.getByTestId('recipe-image')).toBeTruthy();
    expect(screen.queryByTestId('recipe-image-placeholder')).toBeNull();
  });

  it.each([
    ['null', null],
    ['an empty uri', { uri: '' }],
    ['the bundled placeholder file', recipeImages[PLACEHOLDER_IMAGE_KEY]],
  ])('shows the themed placeholder for %s', async (_label, source) => {
    await render(<RecipeImage source={source} />);
    expect(screen.getByTestId('recipe-image-placeholder')).toBeTruthy();
    expect(screen.queryByTestId('recipe-image')).toBeNull();
  });

  // A public profile tile is only its picture: without the name, a recipe without a photo was
  // read "No photo yet for this recipe", like every other one.
  it('gives the placeholder the recipe name for a screen reader', async () => {
    await render(<RecipeImage source={null} accessibilityLabel="Ratatouille" />);
    expect(screen.getByTestId('recipe-image-placeholder').props.accessibilityLabel).toBe(
      'Ratatouille',
    );
  });

  it('keeps the "no photo" label when no name is given', async () => {
    await render(<RecipeImage source={null} />);
    expect(screen.getByTestId('recipe-image-placeholder').props.accessibilityLabel).toBe(
      'No photo for this recipe yet',
    );
  });

  it('falls back to the placeholder when the photo fails to load', async () => {
    await render(<RecipeImage source={{ uri: 'https://example.com/missing.jpg' }} />);
    await fireEvent(screen.getByTestId('recipe-image'), 'error', {
      nativeEvent: { error: 'HTTP 404' },
    });
    expect(screen.getByTestId('recipe-image-placeholder')).toBeTruthy();
  });
});
