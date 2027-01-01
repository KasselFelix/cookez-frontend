// "3 hours ago", in the language of the app.
import moment from 'moment';
import 'moment/locale/fr';

// Loading a language makes it the one of every date in the app: back to
// English, and each date below names its own.
moment.locale('en');

/**
 * @param {string | null | undefined} date ISO date, as the API sends it
 * @param {string} lang 'en' or 'fr'
 * @returns {string} empty without a date
 */
export function timeAgo(date, lang) {
  const written = moment(date ?? null);
  if (!written.isValid()) return '';
  // On a phone whose clock is late, a comment just published would read "in a
  // few seconds".
  return moment.min(written, moment()).locale(lang).fromNow();
}
