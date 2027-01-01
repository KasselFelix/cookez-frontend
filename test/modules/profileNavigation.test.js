// A tap on a username: someone else's public profile, or the Profile tab for
// one's own. The routes are the ones the real stack router works out.
import { CommonActions, StackRouter } from '@react-navigation/native';

import { navigateToProfile } from '../../modules/profileNavigation';

const NAMES = ['Home', 'TabNavigator', 'Recipe', 'PublicProfile'];
const OPTIONS = { routeNames: NAMES, routeParamList: {}, routeGetIdList: {} };
const router = StackRouter({});

// The stack after a tap on `username` from a recipe opened over the tabs.
function afterTapOn(username, currentUsername) {
  let state = router.getRehydratedState(
    {
      index: 1,
      routes: [{ name: 'TabNavigator', params: { screen: 'UserDashboard' } }, { name: 'Recipe' }],
    },
    OPTIONS,
  );
  const navigation = {
    navigate: (...args) => {
      state = router.getStateForAction(state, CommonActions.navigate(...args), OPTIONS);
    },
  };
  navigateToProfile(navigation, username, currentUsername);
  return state.routes.map(({ name, params }) => ({ name, params }));
}

describe('navigateToProfile', () => {
  it('opens the public profile of someone else over the recipe', () => {
    expect(afterTapOn('chef', 'alex')).toEqual([
      { name: 'TabNavigator', params: { screen: 'UserDashboard' } },
      { name: 'Recipe', params: undefined },
      { name: 'PublicProfile', params: { username: 'chef' } },
    ]);
  });

  // `navigate` alone pushed a second set of tabs over the recipe.
  it('goes back to the tabs, on Profile, for my own username', () => {
    expect(afterTapOn('alex', 'alex')).toEqual([
      { name: 'TabNavigator', params: { screen: 'Profile' } },
    ]);
  });

  it('opens a public profile for a guest', () => {
    expect(afterTapOn('chef', null).at(-1)).toEqual({
      name: 'PublicProfile',
      params: { username: 'chef' },
    });
  });

  it('does nothing without a username', () => {
    expect(afterTapOn(undefined, 'alex')).toHaveLength(2);
  });
});
