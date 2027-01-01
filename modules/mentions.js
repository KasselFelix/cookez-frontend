// The mentions of a comment: the `@username` of its text. The server says which
// accounts they name (`comment.mentions`), this file where they stand in the
// text. It reads the text as the server does: a name runs to the next space or
// `@`, and an `@` that follows a letter or a digit belongs to an address
// (contact@marc.fr). An accent may be a character of its own (\p{M}).
const MENTION = /(?<![\p{L}\p{M}\p{N}])@([^\s@]+)/gu;

// The punctuation of the sentence, not of the name, which often ends with `_`.
// Not `[^\P{P}_]`: in the engine of the app (Hermes), a `\P{…}` inside a class
// matches everything, while the tests, run by Node, pass.
const FINAL_PUNCTUATION = /(?:(?!_)\p{P})+$/u;

const lower = (name) => name.toLowerCase();

/**
 * Cuts a message around its mentions. The rest of the text, an unknown username
 * included, stays plain.
 *
 * @param {string} message
 * @param {string[]} [usernames] the accounts it mentions, as the server names
 *   them; absent from a server older than the mentions
 * @returns {{ text: string, username?: string }[]} in order, the message once
 *   joined; `username`: the account that this part names
 */
export function mentionParts(message, usernames = []) {
  const byName = new Map(usernames.map((username) => [lower(username), username]));
  const parts = [];
  let end = 0;
  for (const { 1: written, index } of message.matchAll(MENTION)) {
    // As written first: a username may end with a punctuation mark.
    const name = [written, written.replace(FINAL_PUNCTUATION, '')].find((spelling) =>
      byName.has(lower(spelling)),
    );
    if (!name) continue;
    if (index > end) parts.push({ text: message.slice(end, index) });
    parts.push({ text: `@${name}`, username: byName.get(lower(name)) });
    end = index + 1 + name.length;
  }
  if (end < message.length) parts.push({ text: message.slice(end) });
  return parts;
}

/** Accounts proposed at most. */
const MAX_SUGGESTIONS = 5;

const TYPED = /(?<![\p{L}\p{M}\p{N}])@([^\s@]*)$/u;

/**
 * The mention being typed: the one the cursor is in, or right after.
 *
 * @param {string} text
 * @param {number} cursor
 * @returns {{ start: number, typed: string } | null} `start`: its `@`; `typed`:
 *   the letters between it and the cursor
 */
export function mentionAt(text, cursor) {
  const match = TYPED.exec(text.slice(0, cursor));
  return match && { start: match.index, typed: match[1] };
}

/**
 * Puts an account in place of the mention being typed, and a space after it.
 * What follows the cursor stays, but for the end of that same username.
 *
 * @param {string} text
 * @param {{ start: number, typed: string }} mention as `mentionAt` gives it
 * @param {string} username
 * @returns {{ text: string, cursor: number }} `cursor`: after the space
 */
export function putMention(text, { start, typed }, username) {
  const mention = `@${username} `;
  const rest = text.slice(start + 1 + typed.length);
  const [word] = /^[^\s@]*/.exec(rest);
  const ending = username.slice(typed.length);
  const isSameName = lower(word.replace(FINAL_PUNCTUATION, '')) === lower(ending);
  const after = rest.slice(isSameName ? ending.length : 0).replace(/^ /, '');
  return { text: text.slice(0, start) + mention + after, cursor: start + mention.length };
}

/**
 * The accounts whose username starts with the letters typed. One with a space
 * or an `@` is left out: the server would not read it back.
 *
 * @template {{ username: string }} Account
 * @param {Account[]} accounts
 * @param {string} typed
 * @returns {Account[]} five at most, in the order given
 */
export const accountsToMention = (accounts, typed) =>
  accounts
    .filter(({ username }) => !/[\s@]/.test(username) && lower(username).startsWith(lower(typed)))
    .slice(0, MAX_SUGGESTIONS);
