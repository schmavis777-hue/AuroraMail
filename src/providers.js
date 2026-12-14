// Vorkonfigurierte Anbieter. "auth": password | oauth-google | oauth-microsoft
// Für alle anderen Domains: automatische Erkennung (Mozilla ISPDB + MX) oder manuelle Eingabe.

const PROVIDERS = {
  gmail: {
    name: 'Google / Gmail',
    color: '#ea4335',
    domains: ['gmail.com', 'googlemail.com'],
    imap: { host: 'imap.gmail.com', port: 993, secure: true },
    smtp: { host: 'smtp.gmail.com', port: 465, secure: true },
    auth: ['password', 'oauth-google'],
    saveSent: false, // Gmail legt gesendete Mails selbst ab
    hint: 'Mit App-Passwort (Google-Konto → Sicherheit → 2-Faktor → App-Passwörter) oder per Google-Login (Client-ID nötig, siehe README).'
  },
  microsoft: {
    name: 'Outlook / Hotmail / Microsoft 365',
    color: '#0078d4',
    domains: ['outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'outlook.de', 'hotmail.de', 'hotmail.ch', 'live.de'],
    imap: { host: 'outlook.office365.com', port: 993, secure: true },
    smtp: { host: 'smtp-mail.outlook.com', port: 587, secure: false },
    auth: ['oauth-microsoft'],
    saveSent: false,
    hint: 'Microsoft erlaubt nur noch den Login über Microsoft (OAuth). Dafür brauchst du einmalig eine kostenlose Client-ID (siehe README).'
  },
  hostpoint: {
    name: 'Hostpoint',
    color: '#e2001a',
    domains: [],
    imap: { host: 'imap.mail.hostpoint.ch', port: 993, secure: true },
    smtp: { host: 'asmtp.mail.hostpoint.ch', port: 465, secure: true },
    auth: ['password'],
    saveSent: true,
    hint: 'Deine volle E-Mail-Adresse und das Passwort des Postfachs.'
  },
  bluewin: {
    name: 'Bluewin / Swisscom',
    color: '#1781e3',
    domains: ['bluewin.ch'],
    imap: { host: 'imaps.bluewin.ch', port: 993, secure: true },
    smtp: { host: 'smtpauths.bluewin.ch', port: 465, secure: true },
    auth: ['password'],
    saveSent: true
  },
  gmx: {
    name: 'GMX',
    color: '#1c449b',
    domains: ['gmx.ch', 'gmx.net', 'gmx.de', 'gmx.at', 'gmx.com'],
    imap: { host: 'imap.gmx.net', port: 993, secure: true },
    smtp: { host: 'mail.gmx.net', port: 465, secure: true },
    auth: ['password'],
    saveSent: true,
    hint: 'IMAP muss in den GMX-Einstellungen aktiviert sein.'
  },
  webde: {
    name: 'WEB.DE',
    color: '#ffd800',
    domains: ['web.de'],
    imap: { host: 'imap.web.de', port: 993, secure: true },
    smtp: { host: 'smtp.web.de', port: 587, secure: false },
    auth: ['password'],
    saveSent: true,
    hint: 'IMAP muss in den WEB.DE-Einstellungen aktiviert sein.'
  },
  icloud: {
    name: 'iCloud',
    color: '#8e8e93',
    domains: ['icloud.com', 'me.com', 'mac.com'],
    imap: { host: 'imap.mail.me.com', port: 993, secure: true },
    smtp: { host: 'smtp.mail.me.com', port: 587, secure: false },
    auth: ['password'],
    saveSent: true,
    hint: 'App-spezifisches Passwort von appleid.apple.com verwenden.'
  },
  yahoo: {
    name: 'Yahoo',
    color: '#6001d2',
    domains: ['yahoo.com', 'yahoo.de', 'ymail.com'],
    imap: { host: 'imap.mail.yahoo.com', port: 993, secure: true },
    smtp: { host: 'smtp.mail.yahoo.com', port: 465, secure: true },
    auth: ['password'],
    saveSent: true,
    hint: 'App-Passwort aus den Yahoo-Kontoeinstellungen verwenden.'
  },
  custom: {
    name: 'Andere / eigene Domain',
    color: '#7c5cff',
    domains: [],
    imap: { host: '', port: 993, secure: true },
    smtp: { host: '', port: 465, secure: true },
    auth: ['password'],
    saveSent: true,
    hint: 'Server werden automatisch gesucht. Du kannst sie unten aber auch selbst eintragen.'
  }
};

function providerForEmail(email) {
  const domain = String(email || '').split('@')[1]?.toLowerCase();
  if (!domain) return null;
  for (const [id, p] of Object.entries(PROVIDERS)) {
    if (p.domains.includes(domain)) return id;
  }
  return null;
}

module.exports = { PROVIDERS, providerForEmail };
