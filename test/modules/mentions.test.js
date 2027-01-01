// Where the mentions of a comment stand in its text, read as the server does.
import { accountsToMention, mentionAt, mentionParts, putMention } from '../../modules/mentions';

// The parts that open a profile: what is shown, and whose.
const links = (message, usernames) =>
  mentionParts(message, usernames)
    .filter(({ username }) => username)
    .map(({ text, username }) => [text, username]);

describe('mentionParts', () => {
  it('cuts the message around each account it mentions', () => {
    expect(mentionParts('Ask @lea and @tom.b, now', ['lea', 'tom.b'])).toEqual([
      { text: 'Ask ' },
      { text: '@lea', username: 'lea' },
      { text: ' and ' },
      { text: '@tom.b', username: 'tom.b' },
      { text: ', now' },
    ]);
  });

  it.each([
    ['whatever its case', '@LEA', ['Lea'], [['@LEA', 'Lea']]],
    ['before the final punctuation', '(@lea!)', ['lea'], [['@lea', 'lea']]],
    ['ending with a punctuation mark', '@lea.', ['lea.'], [['@lea.', 'lea.']]],
    ['ending with _', '@lea_.', ['lea_'], [['@lea_', 'lea_']]],
    ['before another @', '@lea@tom', ['lea', 'tom'], [['@lea', 'lea']]],
    [
      'twice',
      '@lea @lea',
      ['lea'],
      [
        ['@lea', 'lea'],
        ['@lea', 'lea'],
      ],
    ],
    ['with accents', '@Éloïse', ['éloïse'], [['@Éloïse', 'éloïse']]],
  ])('finds a username %s', (_label, message, usernames, expected) => {
    expect(links(message, usernames)).toEqual(expected);
  });

  it.each([
    ['an unknown username', '@nobody', ['lea']],
    ['the start of a longer name', '@leaf', ['lea']],
    ['a name that _ makes longer', '@lea_', ['lea']],
    ['an address', 'contact@lea', ['lea']],
    ['an address after an accent of its own', 'cafe\u0301@lea', ['lea']],
    ['a lone @', 'Two @ 3 euros', ['lea']],
    ['a server older than the mentions', '@lea', undefined],
  ])('leaves %s as text', (_label, message, usernames) => {
    expect(mentionParts(message, usernames)).toEqual([{ text: message }]);
  });

  it('gives nothing for an empty message', () => {
    expect(mentionParts('', [])).toEqual([]);
  });
});

describe('mentionAt', () => {
  // `|` is the cursor.
  const at = (marked) => mentionAt(marked.replace('|', ''), marked.indexOf('|'));

  it.each([
    ['at its @', 'Ask @|', { start: 4, typed: '' }],
    ['at its end', '@le|', { start: 0, typed: 'le' }],
    ['inside it', '(@l|ea) or', { start: 1, typed: 'l' }],
    ['before another', '@l|@tom', { start: 0, typed: 'l' }],
  ])('finds the mention with the cursor %s', (_label, marked, expected) => {
    expect(at(marked)).toEqual(expected);
  });

  it.each([
    ['in an address', 'contact@le|'],
    ['after a space', '@lea |'],
    ['before the @', '|@lea'],
    ['in another word', '@lea sa|lt'],
    ['in an empty text', '|'],
  ])('finds none %s', (_label, marked) => {
    expect(at(marked)).toBeNull();
  });
});

describe('putMention', () => {
  it.each([
    ['at the end', 'Ask @l|', 'Ask @lea |'],
    ['before a space, which it takes', '@l| about it', '@lea |about it'],
    ['before a new line, which it keeps', '@l|\nSalt', '@lea |\nSalt'],
    ['inside this username', 'Ask @L|EA or', 'Ask @lea |or'],
    ['inside it, before a comma', '@l|ea, thanks', '@lea |, thanks'],
    ['against a word, which it keeps', '@l|nice', '@lea |nice'],
    ['inside a longer word, which it keeps', '@l|eave', '@lea |eave'],
  ])('puts the account and the cursor after it: %s', (_label, before, after) => {
    const text = before.replace('|', '');
    const cursor = before.indexOf('|');
    const put = putMention(text, mentionAt(text, cursor), 'lea');
    expect(`${put.text.slice(0, put.cursor)}|${put.text.slice(put.cursor)}`).toBe(after);
  });
});

describe('accountsToMention', () => {
  const accounts = ['Léa', 'lea_m', 'Leo', 'le chef', 'le@x', 'lilou', 'lou', 'luc', 'tom'].map(
    (username) => ({ username }),
  );
  const names = (typed) => accountsToMention(accounts, typed).map(({ username }) => username);

  it('keeps those that start with the letters, whatever their case', () => {
    expect(names('LE')).toEqual(['lea_m', 'Leo']);
    expect(names('x')).toEqual([]);
  });

  it('gives five at most, none with a space or an @', () => {
    expect(names('')).toEqual(['Léa', 'lea_m', 'Leo', 'lilou', 'lou']);
  });
});
