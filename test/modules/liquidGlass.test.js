// The iOS 26 system glass is drawn only when its native module answers; any
// other case (Android, a binary without the module, an iOS 26 beta without the
// API) must fall back to the blur look-alike instead of crashing the tab bar.
jest.mock('expo-glass-effect', () => ({
  isGlassEffectAPIAvailable: jest.fn(),
  isLiquidGlassAvailable: jest.fn(),
}));

const glassEffect = require('expo-glass-effect');
const { hasLiquidGlass } = require('../../modules/liquidGlass');

describe('hasLiquidGlass', () => {
  beforeEach(() => {
    glassEffect.isGlassEffectAPIAvailable.mockReset().mockReturnValue(true);
    glassEffect.isLiquidGlassAvailable.mockReset().mockReturnValue(true);
  });

  it('uses the system glass on iOS when the API and the components are there', () => {
    expect(hasLiquidGlass('ios')).toBe(true);
  });

  it('never uses it on Android', () => {
    expect(hasLiquidGlass('android')).toBe(false);
    expect(glassEffect.isLiquidGlassAvailable).not.toHaveBeenCalled();
  });

  it('falls back when the iOS API is missing', () => {
    glassEffect.isGlassEffectAPIAvailable.mockReturnValue(false);
    expect(hasLiquidGlass('ios')).toBe(false);
  });

  it('falls back when the native module is absent from the binary', () => {
    glassEffect.isGlassEffectAPIAvailable.mockImplementation(() => {
      throw new Error("Cannot find native module 'ExpoGlassEffect'");
    });
    expect(hasLiquidGlass('ios')).toBe(false);
  });
});
