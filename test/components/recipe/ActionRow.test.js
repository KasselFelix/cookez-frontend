// ActionRow (recipe screen): its labels follow the reader's language; they
// were written in English in the component.
import React from 'react';
import { screen } from '@testing-library/react-native';

import ActionRow from '../../../components/recipe/ActionRow';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const renderRow = (props, lang) =>
  renderWithProviders(<ActionRow avgNote={4} nbVotes={3} {...props} />, {
    preloadedState: { locale: { value: { lang } } },
    withNavigation: false,
  });

describe('ActionRow labels', () => {
  it('are in French', async () => {
    await renderRow({}, 'fr');
    expect(screen.getByText('Enregistrer')).toBeTruthy();
    expect(screen.getByText('3 votes')).toBeTruthy();
    expect(screen.getByText('Commenter')).toBeTruthy();
    expect(screen.getByLabelText('Ajouter aux favoris')).toBeTruthy();
    expect(screen.getByLabelText('Noter cette recette. Note actuelle 4.0, 3 votes')).toBeTruthy();
    expect(screen.getByLabelText('Ajouter un commentaire')).toBeTruthy();
  });

  it('say when the recipe is saved, and count one vote', async () => {
    await renderRow({ isFavorite: true, nbVotes: 1 }, 'fr');
    expect(screen.getByText('Enregistrée')).toBeTruthy();
    expect(screen.getByLabelText('Retirer des favoris')).toBeTruthy();
    expect(screen.getByText('1 vote')).toBeTruthy();
  });

  it('are in English', async () => {
    await renderRow({ nbVotes: 1 }, 'en');
    expect(screen.getByText('Save')).toBeTruthy();
    expect(screen.getByText('1 vote')).toBeTruthy();
    expect(screen.getByText('Comment')).toBeTruthy();
    expect(screen.getByLabelText('Rate this recipe. Current rating 4.0 from 1 vote')).toBeTruthy();
  });
});
