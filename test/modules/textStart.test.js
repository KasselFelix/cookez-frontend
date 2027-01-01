import { textStart } from '../../modules/textStart';

describe('textStart', () => {
  it.each([
    ['a short text as it is', 'Warm rice.', 10, 'Warm rice.'],
    ['a long one, after a whole word', 'Warm rice and beans', 12, 'Warm rice…'],
    ['a word that ends on the limit', 'Warm rice and beans', 9, 'Warm rice…'],
    ['no punctuation before the dots', 'Warm rice, and beans', 12, 'Warm rice…'],
    ['one paragraph', ' Warm\n\n  rice ', 20, 'Warm rice'],
    ['a single long word', 'abcdefgh', 4, 'abcd…'],
    ['an emoji whole', '🍚🍚🍚', 2, '🍚🍚…'],
    ['nothing for spaces', ' \n ', 5, ''],
    ['nothing for null', null, 5, ''],
    ['nothing when absent', undefined, 5, ''],
  ])('gives %s', (_what, text, max, expected) => {
    expect(textStart(text, max)).toBe(expected);
  });
});
