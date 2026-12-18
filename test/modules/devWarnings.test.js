import { installDevWarningFilter, isIgnoredWarning } from '../../modules/devWarnings';

// The exact text Reanimated 4 prints (hook/useAnimatedStyle.native.ts).
const REANIMATED_DEPS =
  '[Reanimated] Dependencies should only be used on the web and are always ignored on native. Check DevTools to see the offending code.';

describe('dev warning filter', () => {
  it('drops the Reanimated dependencies warning of @gorhom/bottom-sheet', () => {
    expect(isIgnoredWarning([REANIMATED_DEPS])).toBe(true);
  });

  it.each([
    ['[Reanimated] Reading from `value` during component render.'],
    ['Warning: Each child in a list should have a unique "key" prop.'],
    [{ message: REANIMATED_DEPS }],
    [],
  ])('keeps every other warning: %p', (...args) => {
    expect(isIgnoredWarning(args)).toBe(false);
  });

  it('wraps console.warn, passes the other warnings through, and can be removed', () => {
    const warn = jest.fn();
    const target = { warn };
    const restore = installDevWarningFilter(target);

    target.warn(REANIMATED_DEPS);
    target.warn('[Reanimated] Another warning', 42);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('[Reanimated] Another warning', 42);

    restore();
    expect(target.warn).toBe(warn);
  });
});
