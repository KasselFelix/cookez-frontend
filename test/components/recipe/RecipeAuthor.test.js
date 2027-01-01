// Who created the recipe, above its title: a profile to open, the catalog, or
// nothing while nobody knows.
import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import RecipeAuthor from '../../../components/recipe/RecipeAuthor';
import { renderWithProviders } from '../../helpers/renderWithProviders';

const show = async (author, { user = { username: 'camille' }, lang = 'en' } = {}) => {
  const onOpenProfile = jest.fn();
  await renderWithProviders(
    <RecipeAuthor author={author} user={user} onOpenProfile={onOpenProfile} />,
    { preloadedState: { locale: { value: { lang } } } },
  );
  return onOpenProfile;
};

describe('RecipeAuthor', () => {
  it('opens the profile of the creator', async () => {
    const onOpenProfile = await show({ username: 'marie', image: null });
    // The name, then the photo.
    const button = screen.getByRole('button');
    expect(button.children).toHaveLength(2);
    expect(button.children[0]).toBe(screen.getByText('marie'));
    await fireEvent.press(screen.getByRole('button', { name: "marie's profile" }));
    expect(onOpenProfile).toHaveBeenCalledWith('marie');
  });

  it.each([
    ['en', 'Cookez catalog'],
    ['fr', 'Catalogue Cookez'],
  ])('names the catalog, which opens nothing (%s)', async (lang, name) => {
    await show(null, { lang });
    const icon = screen.getByTestId('author-catalog', { includeHiddenElements: true });
    expect(icon.parent.children).toEqual([screen.getByText(name), icon]);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows nothing until the creator is known', async () => {
    await show(undefined);
    expect(screen.queryByTestId('author-catalog', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText(/./)).toBeNull();
  });

  // The recipe was loaded before I changed my photo.
  it('shows my photo as my profile does', async () => {
    const old = 'https://res.cloudinary.com/demo/old.jpg';
    const now = 'https://res.cloudinary.com/demo/now.jpg';
    await show({ username: 'camille', image: old }, { user: { username: 'camille', image: now } });
    expect(JSON.stringify(screen.toJSON())).toContain(now);
    expect(JSON.stringify(screen.toJSON())).not.toContain(old);
  });
});
