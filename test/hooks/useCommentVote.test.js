// A vote on a comment sends its id only: the backend reads the voter from the
// token in the Authorization header. The answer updates the counts of the
// comment and the user's own vote, in either shape of the server.
import React from 'react';
import { Text } from 'react-native';
import { act, screen } from '@testing-library/react-native';

import AuthGateProvider from '../../contexts/AuthGateProvider';
import useCommentVote from '../../hooks/useCommentVote';
import { addUserToStore } from '../../reducers/user';
import { makeRecipeState } from '../factories/recipe';
import { makeLoggedOutUserState, makeUserState } from '../factories/user';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeResponse, mockFetchError, mockFetchJson } from '../mocks/api';

const comment = { _id: 'c1', username: 'chef', message: 'Tasty', upCount: 0, downCount: 0 };

// The hook as RecipeScreen uses it, its `vote` handed to the test.
async function setUp(user = makeUserState()) {
  let vote;
  function Probe() {
    vote = useCommentVote('r1');
    return <Text>probe</Text>;
  }
  const { store } = await renderWithProviders(
    <AuthGateProvider>
      <Probe />
    </AuthGateProvider>,
    {
      preloadedState: {
        locale: { value: { lang: 'en' } },
        user,
        recipe: makeRecipeState([{ _id: 'r1', name: 'Rice bowl', comments: [comment] }]),
      },
    },
  );
  return {
    store,
    vote: (direction) => act(() => vote(comment, direction)),
    stored: () => store.getState().recipe.value[0].comments[0],
    myVotes: () => store.getState().user.value.commentVotes,
  };
}

describe('useCommentVote', () => {
  it.each([
    ['up', '/comments/upvote'],
    ['down', '/comments/downvote'],
  ])('sends the comment id alone for a vote %s', async (direction, route) => {
    const user = makeUserState();
    const { vote } = await setUp(user);
    await vote(direction);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url.endsWith(route)).toBe(true);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ _id: 'c1' });
    expect(init.headers.Authorization).toBe(`Bearer ${user.value.token}`);
  });

  it.each([
    ['new shape', { upCount: 1, downCount: 0 }],
    ['old shape', { up: ['user_test_id'], down: [], usersAlreadyUpVoted: ['testuser'] }],
  ])('keeps the counts and the vote of the answer, %s', async (_label, voted) => {
    const { vote, stored, myVotes } = await setUp();
    mockFetchJson({ result: true, upVote: true, downVote: false, comment: voted });
    await vote('up');

    expect(stored()).toEqual({ ...comment, upCount: 1, downCount: 0 });
    expect(myVotes()).toEqual({ c1: 'up' });
  });

  it('writes a removed vote as null', async () => {
    const { vote, myVotes } = await setUp(makeUserState({ commentVotes: { c1: 'up' } }));
    mockFetchJson({ result: true, upVote: false, downVote: false, comment });
    await vote('up');
    expect(myVotes()).toEqual({ c1: null });
  });

  it.each([
    [
      'refuses',
      () => mockFetchJson({ result: false, error: 'Comment not found' }, { status: 404 }),
    ],
    ['does not answer', () => mockFetchError()],
  ])('changes nothing when the server %s', async (_label, answer) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { vote, stored, myVotes } = await setUp();
    answer();
    await vote('up');
    expect(stored()).toBe(comment);
    expect(myVotes()).toBeUndefined();
    error.mockRestore();
  });

  it('gives nothing to the next account when the answer comes late', async () => {
    const { store, vote, stored, myVotes } = await setUp();
    let answer;
    global.fetch.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const voted = vote('up');
    await act(async () => store.dispatch(addUserToStore({ username: 'ben', token: 'other' })));
    answer(makeResponse({ result: true, upVote: true, downVote: false, comment }));
    await voted;
    expect(myVotes()).toBeUndefined();
    expect(stored()).toBe(comment);
  });

  it('invites a guest to sign up instead of voting', async () => {
    const { vote } = await setUp(makeLoggedOutUserState());
    await vote('up');
    expect(global.fetch).not.toHaveBeenCalled();
    expect(await screen.findByText(/sign up to upvote/)).toBeTruthy();
  });
});
