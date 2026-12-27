// navigationRef — the root navigation, for what happens outside any screen:
// a session the server refused signs out from wherever the user is.
//
// Before the container is ready, a navigation action only logs an error, so
// whoever navigates from outside a screen waits for `whenNavigationReady`.
import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

let waiting = [];

/** `onReady` of App.js's NavigationContainer. */
export function onNavigationReady() {
  const ready = waiting;
  waiting = [];
  ready.forEach((resolve) => resolve());
}

/**
 * Resolves once the root navigation can take actions.
 *
 * @returns {Promise<void>}
 */
export function whenNavigationReady() {
  if (navigationRef.isReady()) return Promise.resolve();
  return new Promise((resolve) => waiting.push(resolve));
}
