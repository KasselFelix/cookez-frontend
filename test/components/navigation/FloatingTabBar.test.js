// The puck behind the active tab used a loose physics spring (damping 18,
// stiffness 220): it ran past the tab and bounced back. It must glide there
// without passing it.
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';
import { renderWithProviders } from '../../helpers/renderWithProviders';
import FloatingTabBar from '../../../components/navigation/FloatingTabBar';
import css from '../../../styles/Global';
import { THEMES, THEME_KEYS } from '../../../styles/themes';
import { contrastRatio } from '../../helpers/colorDistance';

const ROUTES = ['UserDashboard', 'Kickoff', 'AddRecipe', 'Comment', 'Profile'].map((name) => ({
  key: `${name}-key`,
  name,
}));

const makeProps = (index, navigation) => ({
  state: { index, routes: ROUTES },
  descriptors: Object.fromEntries(ROUTES.map((r) => [r.key, { options: {} }])),
  navigation,
});

const makeNavigation = () => ({
  emit: jest.fn(() => ({ defaultPrevented: false })),
  navigate: jest.fn(),
});

describe('FloatingTabBar', () => {
  afterEach(() => jest.restoreAllMocks());

  it('moves the puck to a new tab with a spring that never passes it', async () => {
    const withSpring = jest.spyOn(Reanimated, 'withSpring');
    const navigation = makeNavigation();
    const { rerender } = await renderWithProviders(
      <FloatingTabBar {...makeProps(0, navigation)} />,
    );
    await fireEvent(screen.getByTestId('tabbar-row'), 'layout', {
      nativeEvent: { layout: { width: 380, height: 60 } },
    });

    await rerender(<FloatingTabBar {...makeProps(4, navigation)} />);

    const calls = withSpring.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    const [, config] = calls[calls.length - 1];
    expect(config.overshootClamping).toBe(true);
    expect(config.dampingRatio).toBeGreaterThanOrEqual(1);
    expect(config.stiffness).toBeUndefined();
    // At 250 ms the glide read as a jump on a phone: it takes the slow timing.
    expect(config.duration).toBe(css.animation.slow);
  });

  it('starts sliding on the press, before the next screen mounts', async () => {
    const withSpring = jest.spyOn(Reanimated, 'withSpring');
    const navigation = makeNavigation();
    let springsAtNavigate = null;
    navigation.navigate.mockImplementation(() => {
      springsAtNavigate = withSpring.mock.calls.length;
    });
    await renderWithProviders(<FloatingTabBar {...makeProps(0, navigation)} />);
    await fireEvent(screen.getByTestId('tabbar-row'), 'layout', {
      nativeEvent: { layout: { width: 380, height: 60 } },
    });

    await fireEvent.press(screen.getByTestId('tabbar-Profile'));

    expect(springsAtNavigate).toBe(1);
  });

  // A slow screen (AddRecipe) can commit its index several renders after the
  // press: a re-render in between sent the puck back, then forward again.
  it('keeps the puck on the pressed tab through a re-render before the index changes', async () => {
    const withSpring = jest.spyOn(Reanimated, 'withSpring');
    const navigation = makeNavigation();
    const { rerender } = await renderWithProviders(
      <FloatingTabBar {...makeProps(0, navigation)} />,
    );
    await fireEvent(screen.getByTestId('tabbar-row'), 'layout', {
      nativeEvent: { layout: { width: 380, height: 60 } },
    });
    await fireEvent.press(screen.getByTestId('tabbar-AddRecipe'));
    const afterPress = withSpring.mock.calls.length;

    await rerender(<FloatingTabBar {...makeProps(0, navigation)} />);
    expect(withSpring.mock.calls.length).toBe(afterPress);

    await rerender(<FloatingTabBar {...makeProps(2, navigation)} />);
    expect(withSpring.mock.calls.length).toBe(afterPress);
  });

  it('navigates to another tab, and stays put on the active one', async () => {
    const navigation = makeNavigation();
    await renderWithProviders(<FloatingTabBar {...makeProps(0, navigation)} />);

    await fireEvent.press(screen.getByTestId('tabbar-Profile'));
    expect(navigation.navigate).toHaveBeenCalledWith('Profile');

    navigation.navigate.mockClear();
    await fireEvent.press(screen.getByTestId('tabbar-UserDashboard'));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('hides itself when the focused screen asks for no tab bar', async () => {
    const props = makeProps(1, makeNavigation());
    props.descriptors['Kickoff-key'].options = { tabBarStyle: { display: 'none' } };
    await renderWithProviders(<FloatingTabBar {...props} />);
    expect(screen.queryByTestId('tabbar-row')).toBeNull();
  });
});

describe('FloatingTabBar, unread notifications', () => {
  const renderBar = (unread) =>
    renderWithProviders(<FloatingTabBar {...makeProps(0, makeNavigation())} />, {
      preloadedState: {
        locale: { value: { lang: 'en' } },
        notifications: { value: { items: [], unread } },
      },
    });

  it('puts a dot on the profile tab, and says it', async () => {
    await renderBar(2);
    const tab = screen.getByRole('button', { name: 'Profile, new notifications' });
    expect(within(tab).getByTestId('tabbar-unread')).toBeTruthy();
    expect(screen.getAllByTestId('tabbar-unread')).toHaveLength(1);
  });

  it('draws it as a plain red disc with a glow, without an outline', async () => {
    await renderBar(1);
    const dot = StyleSheet.flatten(screen.getByTestId('tabbar-unread').props.style);
    expect(dot).toMatchObject({ width: 8, height: 8, backgroundColor: css.palette.error });
    expect(dot.borderWidth).toBeUndefined();
    expect(dot.boxShadow[0].color).toBe(css.tabBar.unreadGlow);
  });

  it('has none when everything is read', async () => {
    await renderBar(0);
    expect(screen.getByRole('button', { name: 'Profile' })).toBeTruthy();
    expect(screen.queryByTestId('tabbar-unread')).toBeNull();
  });

  it.each(THEME_KEYS)('can be seen on the bar of the %s theme', (key) => {
    const { palette } = THEMES[key];
    expect(contrastRatio(palette.error, palette.surfaceCard)).toBeGreaterThanOrEqual(3);
  });
});
