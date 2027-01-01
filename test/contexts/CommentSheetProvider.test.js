// The sheet of the comments belongs to the app: what is being written, or on
// its way, outlives the screen that opened it. Not the session.
import React from 'react';
import { Button } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import AuthGateProvider from '../../contexts/AuthGateProvider';
import CommentSheetProvider, { useCommentSheet } from '../../contexts/CommentSheetProvider';
import { addUserToStore, removeUserToStore } from '../../reducers/user';
import { makeRecipeState } from '../factories/recipe';
import { makeUserState } from '../factories/user';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

jest.mock('@gorhom/bottom-sheet', () => require('../helpers/movingBottomSheet'));

const published = { _id: 'c9', username: 'testuser', message: 'Great dish', parent: null };

function Recipe({ onPublished }) {
  const sheet = useCommentSheet();
  return (
    <Button
      title="Write"
      onPress={() => sheet.current.write({ recipeId: 'r1', onPublished, onGone: jest.fn() })}
    />
  );
}

async function openApp() {
  const told = { first: jest.fn(), second: jest.fn() };
  const app = (recipe) => (
    <AuthGateProvider>
      <CommentSheetProvider>
        {recipe ? <Recipe key={recipe} onPublished={told[recipe]} /> : null}
      </CommentSheetProvider>
    </AuthGateProvider>
  );
  const { store, rerender } = await renderWithProviders(app('first'), {
    preloadedState: {
      locale: { value: { lang: 'en' } },
      user: makeUserState(),
      recipe: makeRecipeState([{ _id: 'r1', comments: [] }]),
    },
  });
  return { store, told, show: (recipe) => rerender(app(recipe)) };
}

const press = (name) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
const field = () => screen.queryByPlaceholderText('A tip, a result, a question…');
const write = async (text) => {
  await press('Write');
  if (text) await fireEvent.changeText(field(), text);
};
// The answer of the server, kept until the test gives it.
function holdAnswer() {
  let settle;
  global.fetch.mockImplementationOnce(
    () => new Promise((resolve, reject) => (settle = { resolve, reject })),
  );
  return {
    answer: (body) => act(async () => settle.resolve(makeResponse(body))),
    fail: () => act(async () => settle.reject(new TypeError('Network request failed'))),
  };
}

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

describe('CommentSheetProvider', () => {
  it('gives a text back when its recipe is opened again', async () => {
    const { show } = await openApp();
    await write('Great di');
    await press('Close');
    await show(null);
    await show('second');
    await write();
    expect(field().props.value).toBe('Great di');
  });

  it('says a refusal that comes once the recipe is left, and gives the text back', async () => {
    const { fail } = holdAnswer();
    const { show } = await openApp();
    await write('Great dish');
    await press('Post');
    await press('Close');
    await show(null);
    await fail();
    expect(screen.getByTestId('toast')).toHaveTextContent(/your comment was not sent/);

    await show('second');
    await write();
    expect(field().props.value).toBe('Great dish');
  });

  it('gives a comment to the recipe on screen when its answer comes', async () => {
    const { answer } = holdAnswer();
    const { store, told, show } = await openApp();
    await write('Great dish');
    await press('Post');
    await press('Close');
    await show(null);
    await show('second');
    await write();
    expect(screen.getByRole('button', { name: 'Post' })).toBeBusy();

    await answer({ result: true, comment: published });
    expect(field()).toBeNull();
    expect(told.second).toHaveBeenCalledWith(published);
    expect(told.first).not.toHaveBeenCalled();
    expect(store.getState().recipe.value[0].comments).toEqual([published]);
  });

  it('says nothing of a refusal that comes after the session', async () => {
    const { fail } = holdAnswer();
    const { store } = await openApp();
    await write('Great dish');
    await press('Post');
    await press('Close');
    await act(async () => store.dispatch(removeUserToStore()));
    await fail();
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('closes with the session, and keeps nothing for the next one', async () => {
    const { store } = await openApp();
    await write('For me only');
    await act(async () => store.dispatch(removeUserToStore()));
    expect(field()).toBeNull();

    await act(async () => store.dispatch(addUserToStore({ username: 'ben', token: 'other' })));
    await write();
    expect(field().props.value).toBe('');
  });
});
