// Global Jest setup — runs once per test file via `setupFilesAfterEnv`.
//
// This is the REUSABLE native-mock layer. Every native module that the app
// imports on boot (or that a screen pulls in) is stubbed here so that:
//   1. tests run in plain Node — no device, no emulator, no Metro;
//   2. no test ever hits the real network (the `fetch` mock below);
//   3. animation / GPU / storage side-effects are inert and deterministic.
//
// Add a new mock here (not in individual suites) whenever a shared native
// dependency starts breaking renders — that keeps the per-test files clean.

/* eslint-disable global-require */

// @testing-library/react-native v13 auto-registers its jest matchers on import
// of the main entry — the legacy `/extend-expect` subpath was removed, so no
// explicit matcher import is needed here.

// ---------------------------------------------------------------------------
// react-native-gesture-handler — official jest setup. Must run before any
// component that imports gesture-handler (App.js wraps everything in
// GestureHandlerRootView).
// ---------------------------------------------------------------------------
import 'react-native-gesture-handler/jestSetup';
import { configure } from '@testing-library/react-native';

// waitFor and findBy* wait 1 s by default. In the full run (one Jest worker
// per core), a screen that renders, animates a press and awaits a fetch can
// take longer (SignUp's success path, Expo SDK 58), and fails while it passes
// alone. A passing test does not wait longer; only a failure takes 5 s to show.
configure({ asyncUtilTimeout: 5000 });

// ReanimatedSwipeable (Gesture Handler 3) runs its gesture on the UI thread
// and keeps its actions at pointerEvents 'none' until the row is swiped, which
// no unit test can do. Rendered here as an open row: its actions, reachable,
// next to its children, as the old Swipeable did under test.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const React = require('react');
  const { View } = require('react-native');
  const methods = { close: () => {}, openLeft: () => {}, openRight: () => {}, reset: () => {} };
  const open = { value: 1 };
  const closedTranslation = { value: 0 };
  function Swipeable({ children, renderLeftActions, renderRightActions }) {
    return React.createElement(
      View,
      null,
      renderLeftActions?.(open, closedTranslation, methods),
      children,
      renderRightActions?.(open, closedTranslation, methods),
    );
  }
  return { __esModule: true, default: Swipeable };
});

// ---------------------------------------------------------------------------
// react-native-reanimated v4 — the library's own Jest mock: every animation
// ends at once and runs its end callback right away. It loads only with the
// resolver of jest.config.js (web implementation) and the Worklets mock below;
// a hand-made fallback used to hide its failing load, and was removed so that
// a future upgrade that breaks it fails here, loudly.
// https://docs.swmansion.com/react-native-reanimated/docs/guides/testing-with-jest
// ---------------------------------------------------------------------------
jest.mock('react-native-reanimated', () => {
  // A test that races an action against a running animation holds the end
  // callbacks instead (test/helpers/animations.js): they wait in
  // global.__reanimatedHeld until finishAnimations().
  const holdEnd = (animate) => (toValue, config, callback) => {
    if (callback && global.__reanimatedHeld) {
      global.__reanimatedHeld.push(callback);
      return animate(toValue, config);
    }
    return animate(toValue, config, callback);
  };
  const Reanimated = require('react-native-reanimated/mock');
  return {
    ...Reanimated,
    withTiming: holdEnd(Reanimated.withTiming),
    withSpring: holdEnd(Reanimated.withSpring),
  };
});
// Silence the worklets init that reanimated 4 expects on the global.
global.__reanimatedWorkletInit = () => {};
// A test that held animation ends never leaks the hold into the next test.
afterEach(() => {
  global.__reanimatedHeld = null;
});
// A refusal handler or a pending refusal (modules/sessionExpiry.js) never
// leaks into the next test.
afterEach(() => {
  require('../modules/sessionExpiry').resetSessionExpiry();
});

// ---------------------------------------------------------------------------
// react-native-worklets — reanimated 4 split the worklet runtime out into
// this package. Its own mock (the Worklets testing guide) covers what
// Reanimated's mock imports. It calls back to the JS thread in a microtask;
// the calls are made synchronous here, so that an animation's end callback
// (`scheduleOnRN(remove, id)` in ToastProvider, OptionPicker's unmount) runs
// at once, as test/helpers/animations.js expects.
// ---------------------------------------------------------------------------
jest.mock('react-native-worklets', () => {
  const Worklets = require('react-native-worklets/lib/module/mock');
  const runOnJS =
    (fn) =>
    (...args) =>
      fn(...args);
  return {
    ...Worklets,
    runOnJS,
    scheduleOnRN: (fn, ...args) => fn(...args),
  };
});

// ---------------------------------------------------------------------------
// @shopify/react-native-skia — Skia touches the GPU and a native canvas;
// it cannot run in Node. Stub every export as an inert component / no-op so
// any screen that imports Skia still renders a tree.
// ---------------------------------------------------------------------------
jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const Noop = (props) => React.createElement('skia-noop', props, props && props.children);
  return new Proxy(
    {
      Canvas: Noop,
      Group: Noop,
      Path: Noop,
      Rect: Noop,
      Circle: Noop,
      Skia: { Path: { Make: () => ({}) } },
      // Value constructors, called at module scope (NutritionPill): plain objects, not components.
      rect: (x, y, width, height) => ({ x, y, width, height }),
      rrect: (r, rx, ry) => ({ rect: r, rx, ry }),
      vec: (x = 0, y = x) => ({ x, y }),
      useFont: () => null,
      useImage: () => null,
      Shader: Noop,
      Fill: Noop,
      Blur: Noop,
    },
    {
      // Any export we forgot resolves to an inert component.
      get: (target, prop) => (prop in target ? target[prop] : Noop),
    },
  );
});

// ---------------------------------------------------------------------------
// @gorhom/bottom-sheet — official mock: its real module calls Reanimated APIs
// the Reanimated mock does not provide. Sheets render their children inline.
// The mock is CommonJS without __esModule: flag it so `import BottomSheet` gets
// its `default` export instead of the whole module object.
// ---------------------------------------------------------------------------
jest.mock('@gorhom/bottom-sheet', () => ({
  __esModule: true,
  ...require('@gorhom/bottom-sheet/mock'),
}));

// ---------------------------------------------------------------------------
// react-native-safe-area-context — official mock: zero insets on a 320×640
// frame, so useSafeAreaInsets works without a SafeAreaProvider (App.js has one).
// ---------------------------------------------------------------------------
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

// ---------------------------------------------------------------------------
// AsyncStorage — official in-memory mock. ThemeProvider + i18n read/write it
// on boot, so without this every render logs an unmocked-module warning.
// ---------------------------------------------------------------------------
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// ---------------------------------------------------------------------------
// expo-secure-store — the encrypted store of the phone, in memory here and
// emptied before each test. The functions are jest.fn: a test makes one fail
// with mockRejectedValueOnce.
// ---------------------------------------------------------------------------
jest.mock('expo-secure-store', () => {
  const values = new Map();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'afterFirstUnlockThisDeviceOnly',
    getItemAsync: jest.fn(async (key) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key, value) => {
      values.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key) => {
      values.delete(key);
    }),
    __clear: () => values.clear(),
  };
});
beforeEach(() => {
  require('expo-secure-store').__clear();
});

// ---------------------------------------------------------------------------
// expo-localization — `getLocales()` drives the i18n 'system' mode. Pin it
// to English so 'system' resolves deterministically in tests.
// ---------------------------------------------------------------------------
jest.mock('expo-localization', () => ({
  getLocales: () => [
    { languageCode: 'en', languageTag: 'en-US', regionCode: 'US', textDirection: 'ltr' },
  ],
  getCalendars: () => [{ calendar: 'gregory', timeZone: 'UTC' }],
}));

// ---------------------------------------------------------------------------
// @react-native-community/netinfo — boot-time connectivity probe. Default to
// "connected" so any NetInfo.fetch()/addEventListener call is inert.
// ---------------------------------------------------------------------------
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    fetch: jest.fn(() =>
      Promise.resolve({ isConnected: true, isInternetReachable: true, type: 'wifi' }),
    ),
    addEventListener: jest.fn(() => jest.fn()), // returns an unsubscribe fn
    useNetInfo: () => ({ isConnected: true, isInternetReachable: true, type: 'wifi' }),
  },
  fetch: jest.fn(() =>
    Promise.resolve({ isConnected: true, isInternetReachable: true, type: 'wifi' }),
  ),
  addEventListener: jest.fn(() => jest.fn()),
  useNetInfo: () => ({ isConnected: true, isInternetReachable: true, type: 'wifi' }),
}));

// ---------------------------------------------------------------------------
// Lottie animations — both the legacy native player and the dotlottie web
// player are rendered as inert views.
// ---------------------------------------------------------------------------
jest.mock('lottie-react-native', () => {
  const React = require('react');
  const LottieView = (props) => React.createElement('lottie-noop', props, props && props.children);
  LottieView.displayName = 'LottieView';
  return LottieView;
});
jest.mock('@lottiefiles/dotlottie-react', () => {
  const React = require('react');
  return {
    DotLottieReact: (props) =>
      React.createElement('dotlottie-noop', props, props && props.children),
  };
});

// ---------------------------------------------------------------------------
// FontAwesome — the SVG core occasionally trips Jest's ESM handling; render
// the icon component as an inert view.
// ---------------------------------------------------------------------------
jest.mock('@fortawesome/react-native-fontawesome', () => {
  const React = require('react');
  return {
    FontAwesomeIcon: (props) => React.createElement('fa-icon-noop', props),
  };
});

// ---------------------------------------------------------------------------
// react-native-popover-view — portal-based popover that needs measurement;
// render its anchor (`from`, always on screen in the app) and children inline.
// ---------------------------------------------------------------------------
jest.mock('react-native-popover-view', () => {
  const React = require('react');
  const Popover = (props) =>
    React.createElement('popover-noop', props, props && props.from, props && props.children);
  Popover.Mode = { TOOLTIP: 'tooltip', RN_MODAL: 'rn-modal', JS_MODAL: 'js-modal' };
  return { __esModule: true, default: Popover, Popover };
});

// ---------------------------------------------------------------------------
// GLOBAL fetch mock — the single most important guard. App.js calls
// `fetch(addressIp + '/recipes/all')` and `/users/me` on boot.
// We replace global.fetch with a jest.fn that resolves an empty-but-valid
// JSON envelope by default. Individual tests override it via the
// `mockFetchResponse` helper (see test/mocks/api.js). A test that needs to
// assert a network call can read `global.fetch.mock.calls`.
// ---------------------------------------------------------------------------
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ result: true }),
    text: () => Promise.resolve(''),
  }),
);

// Reset the fetch mock implementation before every test so each suite starts
// from the same neutral baseline (clearMocks in jest.config clears calls).
beforeEach(() => {
  if (global.fetch && global.fetch.mockClear) {
    global.fetch.mockClear();
    global.fetch.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ result: true }),
        text: () => Promise.resolve(''),
      }),
    );
  }
});

// Silence the noisy boot-time console.* the app emits (ThemeProvider and
// i18n warnings) so the test output stays readable. Comment this block out
// when debugging a suite.
const origWarn = console.warn;
console.warn = (...args) => {
  const msg = String(args[0] ?? '');
  if (msg.includes('[ThemeProvider]') || msg.includes('[i18n]')) return;
  origWarn(...args);
};
