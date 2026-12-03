// FiltersModal: Tags and Origins fold, one open at a time; origins show a
// flag and the country name in the reader's effective language, sorted.
import React, { useState } from 'react';
import * as Localization from 'expo-localization';
import { fireEvent, screen } from '@testing-library/react-native';

import FiltersModal from '../../components/FiltersModal';
import { renderWithProviders } from '../helpers/renderWithProviders';

// The panel with its four filter lists held in state, as the Dashboard does.
function Panel({ origins, initial = {} }) {
  const [requiredTags, setRequiredTags] = useState(initial.requiredTags ?? []);
  const [excludedTags, setExcludedTags] = useState(initial.excludedTags ?? []);
  const [requiredOrigins, setRequiredOrigins] = useState(initial.requiredOrigins ?? []);
  const [excludedOrigins, setExcludedOrigins] = useState(initial.excludedOrigins ?? []);
  return (
    <FiltersModal
      visible
      onClose={jest.fn()}
      requiredTags={requiredTags}
      excludedTags={excludedTags}
      setRequiredTags={setRequiredTags}
      setExcludedTags={setExcludedTags}
      requiredOrigins={requiredOrigins}
      excludedOrigins={excludedOrigins}
      setRequiredOrigins={setRequiredOrigins}
      setExcludedOrigins={setExcludedOrigins}
      availableOrigins={origins}
    />
  );
}

const renderPanel = ({ origins = ['Japan', 'France'], lang = 'en', initial } = {}) =>
  renderWithProviders(<Panel origins={origins} initial={initial} />, {
    preloadedState: { locale: { value: { lang } } },
    withNavigation: false,
  });

const expanded = (testID) => screen.getByTestId(testID).props.accessibilityState.expanded;

const originLabels = () =>
  screen
    .queryAllByLabelText(/^(Origin|Origine) /)
    .map((node) => node.props.accessibilityLabel.replace(/^(Origin|Origine) /, ''));

describe('FiltersModal sections', () => {
  it('opens Tags first, with Origins folded', () => {
    renderPanel();
    expect(expanded('filters-section-tags')).toBe(true);
    expect(expanded('filters-section-origins')).toBe(false);
    expect(screen.getByLabelText('Tag Vegan neutral')).toBeTruthy();
    expect(originLabels()).toEqual([]);
  });

  it('opening one section closes the other', () => {
    renderPanel();
    fireEvent.press(screen.getByTestId('filters-section-origins'));
    expect(expanded('filters-section-origins')).toBe(true);
    expect(expanded('filters-section-tags')).toBe(false);
    expect(screen.queryByLabelText('Tag Vegan neutral')).toBeNull();
    expect(originLabels().length).toBe(2);

    fireEvent.press(screen.getByTestId('filters-section-tags'));
    expect(expanded('filters-section-tags')).toBe(true);
    expect(expanded('filters-section-origins')).toBe(false);
  });

  it('folds the open section when its header is tapped again', () => {
    renderPanel();
    fireEvent.press(screen.getByTestId('filters-section-tags'));
    expect(expanded('filters-section-tags')).toBe(false);
    expect(expanded('filters-section-origins')).toBe(false);
  });

  it('gives each header a button role and the count of its active filters', () => {
    renderPanel({
      initial: { requiredTags: ['vegan'], excludedTags: ['dessert'], excludedOrigins: ['Japan'] },
    });
    const tags = screen.getByTestId('filters-section-tags');
    expect(tags.props.accessibilityRole).toBe('button');
    expect(tags.props.accessibilityLabel).toBe('Tags, 2 active filters');
    expect(screen.getByTestId('filters-section-origins').props.accessibilityLabel).toBe(
      'Origins, 1 active filter',
    );
  });

  it('keeps the counts live while chips are tapped', () => {
    renderPanel();
    fireEvent.press(screen.getByLabelText('Tag Vegan neutral'));
    expect(screen.getByTestId('filters-section-tags').props.accessibilityLabel).toBe(
      'Tags, 1 active filter',
    );
    expect(screen.getByTestId('filters-section-origins').props.accessibilityLabel).toBe(
      'Origins, no active filter',
    );
  });
});

describe('FiltersModal origin labels', () => {
  const openOrigins = () => fireEvent.press(screen.getByTestId('filters-section-origins'));

  it('shows a flag and the English name, sorted', () => {
    renderPanel({ origins: ['Japan', 'Germany', 'Cajun'] });
    openOrigins();
    expect(originLabels()).toEqual(['Cajun neutral', 'Germany neutral', 'Japan neutral']);
    expect(screen.getByText('🇯🇵 Japan')).toBeTruthy();
    // An origin that is not a country keeps its name, with a globe.
    expect(screen.getByText('🌍 Cajun')).toBeTruthy();
  });

  it('shows French names sorted in French', () => {
    renderPanel({ origins: ['Japan', 'Germany', 'United States'], lang: 'fr' });
    openOrigins();
    expect(originLabels()).toEqual(['Allemagne neutre', 'États-Unis neutre', 'Japon neutre']);
    expect(screen.getByText('🇩🇪 Allemagne')).toBeTruthy();
  });

  it('follows the phone language in system mode', () => {
    const spy = jest
      .spyOn(Localization, 'getLocales')
      .mockReturnValue([{ languageCode: 'fr', languageTag: 'fr-FR' }]);
    renderPanel({ origins: ['Germany'], lang: 'system' });
    openOrigins();
    expect(screen.getByText('🇩🇪 Allemagne')).toBeTruthy();
    spy.mockRestore();
  });

  it('cycles an origin by its stored value', () => {
    renderPanel({ origins: ['Germany'], lang: 'fr' });
    openOrigins();
    fireEvent.press(screen.getByLabelText('Origine Allemagne neutre'));
    expect(screen.getByLabelText('Origine Allemagne requis')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Origine Allemagne requis'));
    expect(screen.getByLabelText('Origine Allemagne exclu')).toBeTruthy();
  });
});
