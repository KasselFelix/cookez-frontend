// RecapScreen's header: the back arrow returns to the Kickoff that opened
// Recap (the tab, or the guest's stack screen) instead of mounting a second
// one, and both icon buttons are named for a screen reader.
import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import RecapScreen from '../../screens/RecapScreen';
import { renderWithProviders } from '../helpers/renderWithProviders';

const renderRecap = (navigation) =>
  renderWithProviders(<RecapScreen navigation={navigation} />, {
    withNavigation: false,
    preloadedState: {
      user: { value: {} },
      locale: { value: { lang: 'en' } },
      ingredient: { value: [] },
      recipeFilters: { value: { selectedTags: [], selectedOrigins: [], currentServings: 1 } },
    },
  });

describe('RecapScreen header', () => {
  it('goes back to the Kickoff that opened it', async () => {
    const navigation = { canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() };
    await renderRecap(navigation);

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('opens Kickoff when Recap has nothing to go back to', async () => {
    const navigation = { canGoBack: () => false, goBack: jest.fn(), navigate: jest.fn() };
    await renderRecap(navigation);

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Kickoff');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('names the button that removes every ingredient', async () => {
    await renderRecap({ canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() });

    expect(screen.getByRole('button', { name: 'Remove all ingredients' })).toBeTruthy();
  });
});
