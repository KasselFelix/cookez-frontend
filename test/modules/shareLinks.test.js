import { I18n } from 'i18n-js';
import { INSTALL_URL, inviteMessage, profileShareMessage } from '../../modules/shareLinks';
import en from '../../i18n/translations/en.json';
import fr from '../../i18n/translations/fr.json';

const translatorFor = (locale) => {
  const i18n = new I18n({ en, fr });
  i18n.locale = locale;
  i18n.enableFallback = false;
  return (key, vars) => i18n.t(key, vars);
};

describe.each(['fr', 'en'])('share messages in %s', (locale) => {
  const t = translatorFor(locale);

  it('invites with the install link', () => {
    const message = inviteMessage(t);
    expect(message).toContain(INSTALL_URL);
    expect(message).not.toMatch(/\{\{|\[missing/);
  });

  it('shares a profile with the install link and the username', () => {
    const message = profileShareMessage(t, 'chef_lea');
    expect(message).toContain(INSTALL_URL);
    expect(message).toContain('chef_lea');
    expect(message).not.toMatch(/\{\{|\[missing/);
  });

  it('never points to the cookez.app domain, which does not exist', () => {
    expect(inviteMessage(t)).not.toContain('cookez.app');
    expect(profileShareMessage(t, 'chef_lea')).not.toContain('cookez.app');
  });
});

it('points to an https install page', () => {
  expect(INSTALL_URL).toMatch(/^https:\/\/expo\.dev\/accounts\/[^/]+\/projects\/cookez\/builds\//);
});
