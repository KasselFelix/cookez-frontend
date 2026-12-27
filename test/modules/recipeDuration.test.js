// hasDuration: an absent time and 0 are not durations.
import { hasDuration } from '../../modules/recipeDuration';

describe('hasDuration', () => {
  it('holds for a positive number of minutes', () => {
    expect(hasDuration(1)).toBe(true);
    expect(hasDuration(25)).toBe(true);
    expect(hasDuration('25')).toBe(true);
  });

  it('fails for an absent time, 0 and what is not a number', () => {
    for (const minutes of [null, undefined, 0, '0', '', '  ', -5, NaN, Infinity, 'soon', {}]) {
      expect(hasDuration(minutes)).toBe(false);
    }
  });
});
