// "3 hours ago" follows the language of the app, date by date. Importing the
// French of moment makes it the language of every date in the app.
import moment from 'moment';

import { timeAgo } from '../../modules/timeAgo';

const ago = (ms) => new Date(Date.now() - ms).toISOString();
const HOUR = 3600 * 1000;

describe('timeAgo', () => {
  it.each([
    ['fr', 5 * HOUR, 'il y a 5 heures'],
    ['en', 5 * HOUR, '5 hours ago'],
    ['fr', 26 * HOUR, 'il y a un jour'],
    ['en', 26 * HOUR, 'a day ago'],
  ])('writes the date in %s', (lang, ms, expected) => {
    expect(timeAgo(ago(ms), lang)).toBe(expected);
  });

  it('leaves the other dates of the app in English', () => {
    timeAgo(ago(HOUR), 'fr');
    expect(moment.locale()).toBe('en');
    expect(moment(ago(5 * HOUR)).fromNow()).toBe('5 hours ago');
  });

  it('never dates a comment in the future, on a phone whose clock is late', () => {
    expect(timeAgo(ago(-40 * 1000), 'fr')).toBe('il y a quelques secondes');
    expect(timeAgo(ago(-40 * 1000), 'en')).toBe('a few seconds ago');
  });

  it.each([undefined, null])('writes nothing for %s', (date) => {
    expect(timeAgo(date, 'fr')).toBe('');
  });
});
