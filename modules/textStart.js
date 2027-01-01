/**
 * The start of a text on one paragraph, cut after a whole word with "…".
 * To use where `numberOfLines` would cut it: Android makes room for the "…" of
 * its own font, narrower than the one of ours, and clips the last dot.
 *
 * @param {string | null | undefined} text
 * @param {number} max characters kept, "…" not counted
 * @returns {string} '' without a text
 */
export function textStart(text, max) {
  const words = (text ?? '').replace(/\s+/g, ' ').trim();
  // By character, not by code unit: an emoji is never cut in two.
  const characters = [...words];
  if (characters.length <= max) return words;
  const kept = characters.slice(0, max).join('');
  const isWholeWord = characters[max] === ' ';
  const lastSpace = kept.lastIndexOf(' ');
  const start = isWholeWord || lastSpace === -1 ? kept : kept.slice(0, lastSpace);
  return `${start.replace(/[\s.,;:!?…-]+$/, '')}…`;
}
