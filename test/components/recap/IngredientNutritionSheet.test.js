// Recap's nutrition sheet: values per 100 g in the reader's language, and a
// plain sentence instead of zeros when the catalogue has no values (most
// ingredients). It showed "0" for every missing value, in English.
import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import IngredientNutritionSheet from '../../../components/recap/IngredientNutritionSheet';
import Recap from '../../../components/Recap';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const EGG = {
  calories_100g: 143,
  proteins_100g: 12.6,
  carbs_100g: 0.72,
  fat_100g: 9.51,
  fibers_100g: 0,
};

const renderSheet = ({ nutrition = EGG, lang = 'fr', onClose = jest.fn() } = {}) =>
  renderWithProviders(
    <IngredientNutritionSheet visible onClose={onClose} name="Œuf" nutrition={nutrition} />,
    { preloadedState: { locale: { value: { lang } } }, withNavigation: false },
  );

describe('IngredientNutritionSheet', () => {
  it('shows the calories and the four values per 100 g, in French', async () => {
    await renderSheet();
    expect(screen.getByText('Œuf')).toBeTruthy();
    expect(screen.getByText('Pour 100 g')).toBeTruthy();
    expect(screen.getByLabelText('143 kcal')).toBeTruthy();
    expect(screen.getByText('Protéines')).toBeTruthy();
    expect(screen.getByText('12,6 g')).toBeTruthy();
    expect(screen.getByText('0,7 g')).toBeTruthy();
    expect(screen.getByText('9,5 g')).toBeTruthy();
    // A known zero stays a value.
    expect(screen.getByText('0 g')).toBeTruthy();
    expect(screen.queryByText(/Sugars|Sucres/)).toBeNull();
  });

  it('formats in English', async () => {
    await renderSheet({ lang: 'en' });
    expect(screen.getByText('Per 100 g')).toBeTruthy();
    expect(screen.getByText('Protein')).toBeTruthy();
    expect(screen.getByText('12.6 g')).toBeTruthy();
  });

  it('says the values are not known instead of showing zeros', async () => {
    await renderSheet({ nutrition: { calories_100g: null, proteins_100g: null } });
    expect(
      screen.getByText('Les valeurs nutritionnelles de cet ingrédient ne sont pas encore connues.'),
    ).toBeTruthy();
    expect(screen.queryByText('Pour 100 g')).toBeNull();
    expect(screen.queryByText(/^0/)).toBeNull();
  });

  it('treats a missing nutrition object as unknown', async () => {
    await renderWithProviders(<IngredientNutritionSheet visible onClose={jest.fn()} name="Œuf" />, {
      preloadedState: { locale: { value: { lang: 'fr' } } },
      withNavigation: false,
    });
    expect(screen.getByText(/pas encore connues/)).toBeTruthy();
  });

  it('leaves out a single unknown value', async () => {
    await renderSheet({ nutrition: { calories_100g: 41, proteins_100g: 0.93 } });
    expect(screen.getByLabelText('41 kcal')).toBeTruthy();
    expect(screen.getByText('Protéines')).toBeTruthy();
    expect(screen.queryByText('Lipides')).toBeNull();
    expect(screen.queryByText(/pas encore connues/)).toBeNull();
  });

  it('closes from its button', async () => {
    const onClose = jest.fn();
    await renderSheet({ onClose });
    await fireEvent.press(screen.getByTestId('recap-nutrition-close'));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Recap nutrition button', () => {
  const data = {
    display_name: 'Œuf',
    g_per_serving: 100,
    defaultUnit: 'unit',
    nutrition: EGG,
  };

  it('opens the sheet of its ingredient and closes it', async () => {
    await renderWithProviders(<Recap data={data} photo={null} />, {
      preloadedState: { locale: { value: { lang: 'fr' } } },
      withNavigation: false,
    });
    expect(screen.queryByTestId('recap-nutrition-sheet')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Valeurs nutritionnelles de Œuf'));
    expect(screen.getByTestId('recap-nutrition-sheet')).toBeTruthy();
    expect(screen.getByText('12,6 g')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('recap-nutrition-close'));
    expect(screen.queryByTestId('recap-nutrition-sheet')).toBeNull();
  });
});
