// The clear button takes room in the search bar: shown on an empty field, it
// narrowed the input until the French placeholder wrapped onto two lines
// (it followed a focus flag kept across a close and reopen of the Kickoff modal).
import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithProviders } from '../helpers/renderWithProviders';
import SearchIngredients from '../../components/SearchIngredients';

const renderSearch = (props) =>
  renderWithProviders(
    <SearchIngredients
      searchInput=""
      setSearchInput={jest.fn()}
      setDataListIngredient={jest.fn()}
      {...props}
    />,
  );

describe('SearchIngredients', () => {
  it('hides the clear button while the field is empty, even when focused', async () => {
    await renderSearch({ searchInput: '' });
    await fireEvent(screen.getByTestId('kickoff-search-input'), 'focus');
    expect(screen.queryByLabelText('Clear search')).toBeNull();
  });

  it('shows the clear button once there is text, and empties the search', async () => {
    const setSearchInput = jest.fn();
    const setDataListIngredient = jest.fn();
    await renderSearch({ searchInput: 'kiwi', setSearchInput, setDataListIngredient });
    await fireEvent.press(screen.getByLabelText('Clear search'));
    expect(setSearchInput).toHaveBeenCalledWith('');
    expect(setDataListIngredient).toHaveBeenCalledWith([]);
  });
});
