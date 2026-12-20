// OriginPicker (Recap): country names follow the reader's effective language,
// the system one included, and are sorted in that language.
import React from 'react';
import * as Localization from 'expo-localization';
import { fireEvent, screen } from '@testing-library/react-native';

import OriginPicker from '../../../components/recipeFilters/OriginPicker';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const renderPicker = ({ value = [], lang = 'en' } = {}) =>
  renderWithProviders(<OriginPicker value={value} onChange={jest.fn()} />, {
    preloadedState: { locale: { value: { lang } } },
    withNavigation: false,
  });

const frenchPhone = () =>
  jest
    .spyOn(Localization, 'getLocales')
    .mockReturnValue([{ languageCode: 'fr', languageTag: 'fr-FR' }]);

afterEach(() => jest.restoreAllMocks());

describe('OriginPicker language', () => {
  it('shows English names in English', async () => {
    await renderPicker({ value: ['Germany'] });
    expect(screen.getByLabelText('Origin').props.accessibilityValue.text).toBe('🇩🇪 Germany');
    await fireEvent.press(screen.getByLabelText('Origin'));
    expect(screen.getByText('Albania')).toBeTruthy();
    expect(screen.queryByText('Albanie')).toBeNull();
  });

  it('follows a French phone in system mode', async () => {
    frenchPhone();
    await renderPicker({ value: ['Germany'], lang: 'system' });
    expect(screen.getByLabelText('Origine').props.accessibilityValue.text).toBe('🇩🇪 Allemagne');
    await fireEvent.press(screen.getByLabelText('Origine'));
    expect(screen.getByText('Albanie')).toBeTruthy();
    expect(screen.queryByText('Albania')).toBeNull();
  });

  it('sorts on the French names', async () => {
    frenchPhone();
    await renderPicker({ lang: 'system' });
    await fireEvent.press(screen.getByLabelText('Origine'));
    // South Africa is "Afrique du Sud": second in French, near the end in English.
    const names = screen
      .getAllByText(/^(Afghanistan|Afrique du Sud|Albanie|Algérie)$/)
      .map((node) => node.props.children);
    expect(names).toEqual(['Afghanistan', 'Afrique du Sud', 'Albanie', 'Algérie']);
  });
});

describe('OriginPicker regions', () => {
  it('offers a region under its French name and sends its stored value', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<OriginPicker value={[]} onChange={onChange} />, {
      preloadedState: { locale: { value: { lang: 'fr' } } },
      withNavigation: false,
    });
    await fireEvent.press(screen.getByLabelText('Origine'));
    await fireEvent.changeText(screen.getByLabelText(/Rechercher/), 'médit');
    await fireEvent.press(screen.getByText('Méditerranée'));
    expect(onChange).toHaveBeenCalledWith(['Mediterranean']);
  });

  it('finds an accented name typed without its accent', async () => {
    await renderPicker({ lang: 'fr' });
    await fireEvent.press(screen.getByLabelText('Origine'));
    await fireEvent.changeText(screen.getByLabelText(/Rechercher/), 'equateur');
    expect(screen.getByText('Équateur')).toBeTruthy();
  });

  it('shows a picked region with a globe and its translated name', async () => {
    await renderPicker({ value: ['Caribbean'], lang: 'fr' });
    expect(screen.getByLabelText('Origine').props.accessibilityValue.text).toBe('🌍 Caraïbes');
  });
});
