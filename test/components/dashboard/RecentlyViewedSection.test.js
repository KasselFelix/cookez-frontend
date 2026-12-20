// Recently viewed cards (Dashboard): the origin pill shows the origin in the
// reader's language; it showed the stored English value ("Mediterranean").
import React from 'react';
import { screen } from '@testing-library/react-native';

import RecentlyViewedSection from '../../../components/dashboard/RecentlyViewedSection';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const recipes = [
  { _id: 'r1', name: 'Baked Falafel', votes: [], origin: ['Mediterranean'] },
  { _id: 'r2', name: 'Pizza', votes: [], origin: ['Italy'] },
];

const renderSection = (lang) =>
  renderWithProviders(<RecentlyViewedSection recipes={recipes} onOpen={jest.fn()} />, {
    preloadedState: { locale: { value: { lang } } },
    withNavigation: false,
  });

describe('RecentlyViewedSection origin', () => {
  it('is translated in French', async () => {
    await renderSection('fr');
    expect(screen.getByText('Méditerranée')).toBeTruthy();
    expect(screen.getByText('Italie')).toBeTruthy();
  });

  it('stays English in English', async () => {
    await renderSection('en');
    expect(screen.getByText('Mediterranean')).toBeTruthy();
    expect(screen.getByText('Italy')).toBeTruthy();
  });
});
