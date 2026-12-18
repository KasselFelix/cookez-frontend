// Development warnings that Cookez cannot fix, dropped from the console:
// from the Metro terminal and from LogBox alike (LogBox.ignoreLogs would
// still print them in the terminal).
//
// Each entry says which library emits it and why the warning stays.
const IGNORED_WARNINGS = [
  // @gorhom/bottom-sheet (5.2.10, still in 5.2.14) passes web-only dependency
  // arrays to its Reanimated hooks; Reanimated ignores them on native and
  // warns once per call site. Cookez's own hooks pass none.
  '[Reanimated] Dependencies should only be used on the web',
];

export function isIgnoredWarning(args) {
  const [first] = args;
  return typeof first === 'string' && IGNORED_WARNINGS.some((start) => first.startsWith(start));
}

/**
 * Wraps `target.warn` so that the warnings above are dropped. Installed once,
 * in development, after React Native and Expo have patched the console: the
 * filter then runs first. Returns a function that restores the previous warn.
 */
export function installDevWarningFilter(target = console) {
  const previous = target.warn;
  target.warn = (...args) => {
    if (!isIgnoredWarning(args)) previous.apply(target, args);
  };
  return () => {
    target.warn = previous;
  };
}
