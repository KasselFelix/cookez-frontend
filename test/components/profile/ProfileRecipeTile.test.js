// ProfileRecipeTile shows the preparation time and the average rating only
// when the recipe has them: no invented "25 min", no "0.0" without a vote.
import React from 'react';
import { screen } from '@testing-library/react-native';

import ProfileRecipeTile from '../../../components/profile/ProfileRecipeTile';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const renderTile = (item) =>
  renderWithProviders(<ProfileRecipeTile item={item} onPress={jest.fn()} />, {
    withNavigation: false,
    preloadedState: { locale: { value: { lang: 'en' } } },
  });

describe('ProfileRecipeTile', () => {
  it('shows the time and the average rating of a timed, rated recipe', async () => {
    await renderTile({
      _id: 'r1',
      name: 'Rice bowl',
      preparationTime: 15,
      votes: [{ note: 4 }, { note: 5 }],
    });
    expect(screen.getByText('15 min')).toBeTruthy();
    expect(screen.getByText('4.5')).toBeTruthy();
  });

  it.each([
    ['without a time', null],
    ['at 0 min', 0],
  ])('shows no time for a recipe %s', async (_label, preparationTime) => {
    await renderTile({ _id: 'r1', name: 'Rice bowl', preparationTime, votes: [{ note: 4 }] });
    expect(screen.queryByText(/min/)).toBeNull();
    expect(screen.getByText('4.0')).toBeTruthy();
  });

  it('shows no rating for a recipe without a vote', async () => {
    await renderTile({ _id: 'r1', name: 'Rice bowl', preparationTime: 15, votes: [] });
    expect(screen.getByText('15 min')).toBeTruthy();
    expect(screen.queryByText('0.0')).toBeNull();
  });
});
