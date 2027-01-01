// Whether an account is followed: read from the server once per session, and
// never at the expense of what the user did meanwhile. Run as written, then
// compiled by the React Compiler, as the app runs it.
import path from 'node:path';
import React from 'react';
import { Text } from 'react-native';
import { act, screen } from '@testing-library/react-native';

import useIsFollowing from '../../hooks/useIsFollowing';
import { clearFollow, commitFollow, setFollowOptimistic } from '../../reducers/follow';
import { addUserToStore } from '../../reducers/user';
import { makeLoggedOutUserState, makeUserState } from '../factories/user';
import { requireCompiled } from '../helpers/reactCompiler';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { makeResponse } from '../mocks/api';

// The requests, in order, each one answered by the test.
let asked;
beforeEach(() => {
  asked = [];
  global.fetch.mockImplementation(
    (url) =>
      new Promise((resolve, reject) => {
        asked.push({
          path: new URL(url).pathname,
          give: (...usernames) => {
            const following = usernames.map((username) => ({ username, image: null }));
            return act(async () => resolve(makeResponse({ result: true, following })));
          },
          refuse: () =>
            act(async () => resolve(makeResponse('<html>', { status: 404, ok: false }))),
          fail: () => act(async () => reject(new TypeError('Network request failed'))),
        });
      }),
  );
});

const FILE = path.resolve(__dirname, '../../hooks/useIsFollowing.js');

describe.each([
  ['as written', () => useIsFollowing],
  ['compiled', () => requireCompiled(FILE).default],
])('useIsFollowing, %s', (_label, load) => {
  async function ask(username = 'ana', user = makeUserState()) {
    const useHook = load();
    const Probe = ({ name }) => <Text testID={name}>{String(useHook(name))}</Text>;
    const { store, rerender } = await renderWithProviders(<Probe name={username} />, {
      withNavigation: false,
      preloadedState: { user },
    });
    return {
      dispatch: (...actions) => act(async () => actions.forEach(store.dispatch)),
      // Another screen that asks, for another account.
      askNext: (name) => rerender(<Probe key={name} name={name} />),
    };
  }
  const answer = (username = 'ana') => screen.getByTestId(username).props.children;

  it('knows the accounts followed before the app started', async () => {
    const { askNext } = await ask();
    expect(answer()).toBe('false');
    expect(asked[0].path).toBe('/users/me/following');
    await asked[0].give('ana', 'ben');
    expect(answer()).toBe('true');

    await askNext('ben');
    expect(answer('ben')).toBe('true');
    await askNext('zoe');
    expect(answer('zoe')).toBe('false');
    expect(asked).toHaveLength(1);
  });

  it.each([
    ['a follow', true, []],
    ['an unfollow', false, ['ana']],
  ])('keeps %s made before the answer', async (_name, value, listed) => {
    const { dispatch } = await ask();
    await dispatch(setFollowOptimistic({ username: 'ana', value }));
    await dispatch(commitFollow({ username: 'ana', ok: true, value }));
    await asked[0].give(...listed);
    expect(answer()).toBe(String(value));
  });

  // Pressed before the app knew that the account was followed already.
  it.each(['before', 'after'])('trusts the list that comes %s a follow fails', async (when) => {
    const { dispatch } = await ask();
    await dispatch(setFollowOptimistic({ username: 'ana', value: true }));
    if (when === 'before') await asked[0].give('ana');
    await dispatch(commitFollow({ username: 'ana', ok: false, value: true }));
    if (when === 'after') await asked[0].give('ana');
    expect(answer()).toBe('true');
  });

  it('takes back an unfollow that fails', async () => {
    const { dispatch } = await ask();
    await asked[0].give('ana');
    await dispatch(setFollowOptimistic({ username: 'ana', value: false }));
    expect(answer()).toBe('false');
    await dispatch(commitFollow({ username: 'ana', ok: false, value: false }));
    expect(answer()).toBe('true');
  });

  it('shows the last press while two answers are awaited', async () => {
    const { dispatch } = await ask();
    await dispatch(
      setFollowOptimistic({ username: 'ana', value: true }),
      setFollowOptimistic({ username: 'ana', value: false }),
      commitFollow({ username: 'ana', ok: true, value: true }),
    );
    expect(answer()).toBe('false');
    await dispatch(commitFollow({ username: 'ana', ok: false, value: false }));
    expect(answer()).toBe('true');
  });

  it.each(['refuse', 'fail'])(
    'asks again for the next profile after a failure (%s)',
    async (how) => {
      const { askNext } = await ask();
      await asked[0][how]();
      expect(answer()).toBe('false');
      await askNext('ben');
      await asked[1].give('ben');
      expect(answer('ben')).toBe('true');
    },
  );

  it('leaves the answer of one account out of the next session', async () => {
    const { dispatch } = await ask();
    await dispatch(clearFollow(), addUserToStore({ username: 'zoe', token: 'other' }));
    await asked[0].give('ana');
    expect(answer()).toBe('false');
    await asked[1].give('ben');
    expect(answer()).toBe('false');
  });

  it('asks nothing for a guest', async () => {
    await ask('ana', makeLoggedOutUserState());
    expect(asked).toHaveLength(0);
    expect(answer()).toBe('false');
  });

  it('follows no account called as a property of every object', async () => {
    await ask('constructor');
    await asked[0].give();
    expect(answer('constructor')).toBe('false');
  });
});
