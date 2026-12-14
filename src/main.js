'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog, safeStorage, Notification, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const dns = require('dns').promises;
const { ImapFlow } = require('imapflow');
const nodemailer = require('nodemailer');
const _mc = require('nodemailer/lib/mail-composer');
const MailComposer = _mc.default || _mc;
const { simpleParser } = require('mailparser');
const { PROVIDERS, providerForEmail } = require('./providers');

let win = null;
const DATA_DIR = () => app.getPath('userData');
const ACCOUNTS_FILE = () => path.join(DATA_DIR(), 'accounts.json');
const SETTINGS_FILE = () => path.join(DATA_DIR(), 'settings.json');

// ───────────────────────── Speicher ─────────────────────────
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}
function encrypt(obj) {
  const s = JSON.stringify(obj);
  if (safeStorage.isEncryptionAvailable()) return 'enc:' + safeStorage.encryptString(s).toString('base64');
  return 'raw:' + Buffer.from(s).toString('base64');
}
function decrypt(str) {
  if (!str) return {};
  if (str.startsWith('enc:')) return JSON.parse(safeStorage.decryptString(Buffer.from(str.slice(4), 'base64')));
  return JSON.parse(Buffer.from(str.slice(4), 'base64').toString());
}
let accounts = [];
let settings = {};
function loadStore() {
  accounts = readJson(ACCOUNTS_FILE(), []);
  settings = readJson(SETTINGS_FILE(), { googleClientId: '', googleClientSecret: '', microsoftClientId: '', loadRemoteImages: false });
}
const saveAccounts = () => writeJson(ACCOUNTS_FILE(), accounts);
const saveSettings = () => writeJson(SETTINGS_FILE(), settings);
const publicAccount = (a) => ({ id: a.id, email: a.email, name: a.name, provider: a.provider, color: a.color, authType: a.authType });
const getAccount = (id) => {
  const a = accounts.find((x) => x.id === id);
  if (!a) throw new Error('Konto nicht gefunden');
  return a;
};

// ───────────────────────── OAuth2 (PKCE, Loopback) ─────────────────────────
const OAUTH = {
  'oauth-google': {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'https://mail.google.com/ openid email',
    clientId: () => settings.googleClientId,
    clientSecret: () => settings.googleClientSecret,
    extra: { access_type: 'offline', prompt: 'consent' }
  },
  'oauth-microsoft': {
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send offline_access openid email',
    clientId: () => settings.microsoftClientId,
    clientSecret: () => '',
    extra: { prompt: 'select_account' }
  }
};
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function oauthLogin(type, loginHint) {
  const cfg = OAUTH[type];
  const clientId = cfg.clientId();
  if (!clientId) {
    throw new Error(type === 'oauth-google'
      ? 'Keine Google-Client-ID hinterlegt. Trage sie unter Einstellungen ein (siehe README).'
      : 'Keine Microsoft-Client-ID hinterlegt. Trage sie unter Einstellungen ein (siehe README).');
  }
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(16));

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== '/') { res.writeHead(404); return res.end(); }
      const done = (ok, msg) => {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<html><body style="font-family:Segoe UI,sans-serif;background:#0d0f1a;color:#e8e9f3;display:grid;place-items:center;height:100vh;margin:0">
          <div style="text-align:center"><h1>${ok ? '✓ Angemeldet' : '✕ Fehler'}</h1><p>${msg}</p></div></body></html>`);
        clearTimeout(timer);
        server.close();
      };
      if (url.searchParams.get('state') !== state) { done(false, 'Ungültige Anfrage.'); return reject(new Error('OAuth: state stimmt nicht')); }
      const code = url.searchParams.get('code');
      if (!code) { done(false, url.searchParams.get('error_description') || 'Abgebrochen.'); return reject(new Error('Anmeldung abgebrochen')); }
      try {
        const body = new URLSearchParams({
          client_id: clientId, code, code_verifier: verifier,
          grant_type: 'authorization_code', redirect_uri: redirectUri
        });
        if (cfg.clientSecret()) body.set('client_secret', cfg.clientSecret());
        const r = await fetch(cfg.tokenUrl, { method: 'POST', body });
        const tok = await r.json();
        if (!r.ok) throw new Error(tok.error_description || tok.error || 'Token-Fehler');
        let email = loginHint || '';
        if (tok.id_token) {
          try {
            const p = JSON.parse(Buffer.from(tok.id_token.split('.')[1], 'base64').toString());
            email = p.email || p.preferred_username || email;
          } catch { /* egal */ }
        }
        done(true, 'Du kannst dieses Fenster schliessen und zu Aurora Mail zurückkehren.');
        if (win) { win.show(); win.focus(); }
        resolve({
          email,
          refreshToken: tok.refresh_token,
          accessToken: tok.access_token,
          expires: Date.now() + (tok.expires_in || 3600) * 1000
        });
      } catch (e) { done(false, e.message); reject(e); }
    });
    let redirectUri = '';
    const timer = setTimeout(() => { server.close(); reject(new Error('Zeitüberschreitung bei der Anmeldung')); }, 5 * 60 * 1000);
    server.listen(0, '127.0.0.1', () => {
      redirectUri = `http://localhost:${server.address().port}/`;
      const params = new URLSearchParams({
        client_id: clientId, response_type: 'code', redirect_uri: redirectUri, scope: cfg.scope,
        state, code_challenge: challenge, code_challenge_method: 'S256', ...cfg.extra
      });
      if (loginHint) params.set('login_hint', loginHint);
      shell.openExternal(`${cfg.authUrl}?${params}`);
    });
  });
}

async function getAccessToken(acc) {
  const sec = decrypt(acc.secret);
  if (sec.accessToken && sec.expires > Date.now() + 60_000) return sec.accessToken;
  const cfg = OAUTH[acc.authType];
  const body = new URLSearchParams({ client_id: cfg.clientId(), grant_type: 'refresh_token', refresh_token: sec.refreshToken });
  if (cfg.clientSecret()) body.set('client_secret', cfg.clientSecret());
  if (acc.authType === 'oauth-microsoft') body.set('scope', cfg.scope);
  const r = await fetch(cfg.tokenUrl, { method: 'POST', body });
  const tok = await r.json();
  if (!r.ok) throw new Error('Anmeldung abgelaufen – bitte Konto neu verbinden. (' + (tok.error_description || tok.error) + ')');
  sec.accessToken = tok.access_token;
  sec.expires = Date.now() + (tok.expires_in || 3600) * 1000;
  if (tok.refresh_token) sec.refreshToken = tok.refresh_token;
  acc.secret = encrypt(sec);
  saveAccounts();
  return sec.accessToken;
}

async function imapAuth(acc) {
  if (acc.authType === 'password') return { user: acc.username || acc.email, pass: decrypt(acc.secret).password };
  return { user: acc.email, accessToken: await getAccessToken(acc) };
}
async function smtpAuth(acc) {
  if (acc.authType === 'password') return { user: acc.username || acc.email, pass: decrypt(acc.secret).password };
  return { type: 'OAuth2', user: acc.email, accessToken: await getAccessToken(acc) };
}

// ───────────────────────── IMAP-Verbindungen ─────────────────────────
const clients = new Map();
async function connect(acc) {
  const client = new ImapFlow({
    host: acc.imap.host, port: acc.imap.port, secure: acc.imap.secure,
    auth: await imapAuth(acc), logger: false, emitLogs: false
  });
  client.on('error', () => clients.delete(acc.id));
  client.on('close', () => clients.delete(acc.id));
  await client.connect();
  return client;
}
async function getClient(accId) {
  const existing = clients.get(accId);
  if (existing && existing.usable) return existing;
  const c = await connect(getAccount(accId));
  clients.set(accId, c);
  return c;
}
// Serialisiert Zugriffe je Konto (eine IMAP-Verbindung = ein Postfach gleichzeitig)
const queues = new Map();
function withClient(accId, fn) {
  const prev = queues.get(accId) || Promise.resolve();
  const run = prev.catch(() => {}).then(async () => {
    try { return await fn(await getClient(accId)); }
    catch (e) {
      if (/closed|ECONNRESET|not available|NoConnection|socket/i.test(String(e.message || e.code))) {
        clients.delete(accId);
        return fn(await getClient(accId)); // ein Wiederholungsversuch
      }
      throw e;
    }
  });
  queues.set(accId, run);
  return run;
}

const SPECIAL_ORDER = ['\\Inbox', '\\Flagged', '\\Drafts', '\\Sent', '\\Archive', '\\Junk', '\\Trash', '\\All'];
const SPECIAL_NAMES = {
  '\\Inbox': 'Posteingang', '\\Sent': 'Gesendet', '\\Drafts': 'Entwürfe', '\\Trash': 'Papierkorb',
  '\\Junk': 'Spam', '\\Archive': 'Archiv', '\\All': 'Alle Nachrichten', '\\Flagged': 'Markiert'
};
async function listFolders(client) {
  const list = await client.list();
  const folders = list
    .filter((f) => !f.flags.has('\\Noselect'))
    .map((f) => ({
      path: f.path,
      name: SPECIAL_NAMES[f.specialUse] || f.name,
      specialUse: f.specialUse || (f.path.toUpperCase() === 'INBOX' ? '\\Inbox' : null),
      depth: f.path.split(f.delimiter || '/').length - 1
    }));
  folders.sort((a, b) => {
    const ia = SPECIAL_ORDER.indexOf(a.specialUse), ib = SPECIAL_ORDER.indexOf(b.specialUse);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.path.localeCompare(b.path);
  });
  return folders;
}
async function findSpecial(client, use) {
  const list = await client.list();
  return list.find((f) => f.specialUse === use)?.path;
}

function addr(a) {
  if (!a) return [];
  return a.map((x) => ({ name: x.name || '', address: x.address || '' }));
}
function hasAttachment(bs) {
  if (!bs) return false;
  if (bs.disposition === 'attachment') return true;
  return (bs.childNodes || []).some(hasAttachment);
}
function toSummary(m) {
  return {
    uid: m.uid,
    subject: m.envelope?.subject || '(kein Betreff)',
    from: addr(m.envelope?.from)[0] || { name: '', address: '' },
    to: addr(m.envelope?.to),
    date: (m.envelope?.date || m.internalDate || new Date()).toISOString(),
    seen: m.flags?.has('\\Seen') || false,
    flagged: m.flags?.has('\\Flagged') || false,
    attachment: hasAttachment(m.bodyStructure)
  };
}

const PAGE = 50;
async function listMessages(accId, folder, { beforeUid, query } = {}) {
  return withClient(accId, async (client) => {
    const lock = await client.getMailboxLock(folder);
    try {
      let uids;
      if (query) {
        uids = await client.search({ or: [{ subject: query }, { from: query }, { to: query }] }, { uid: true });
      } else {
        uids = await client.search({ all: true }, { uid: true });
      }
      uids = (uids || []).sort((a, b) => a - b);
      if (beforeUid) uids = uids.filter((u) => u < beforeUid);
      const slice = uids.slice(-PAGE);
      const out = [];
      if (slice.length) {
        for await (const m of client.fetch(slice.join(','), { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true }, { uid: true })) {
          out.push(toSummary(m));
        }
      }
      out.sort((a, b) => b.uid - a.uid);
      return { messages: out, hasMore: uids.length > slice.length, total: client.mailbox.exists };
    } finally { lock.release(); }
  });
}

// Zuletzt geöffnete Nachrichten (für Anhänge)
const msgCache = new Map();
function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
async function getMessage(accId, folder, uid) {
  const parsed = await withClient(accId, async (client) => {
    const lock = await client.getMailboxLock(folder);
    try {
      const { content } = await client.download(String(uid), undefined, { uid: true });
      const p = await simpleParser(content);
      await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true });
      return p;
    } finally { lock.release(); }
  });

  let html = parsed.html || (parsed.textAsHtml ? parsed.textAsHtml : `<pre>${escapeHtml(parsed.text || '')}</pre>`);
  const attachments = [];
  (parsed.attachments || []).forEach((att, i) => {
    if (att.contentId && att.related) {
      const cid = att.contentId.replace(/[<>]/g, '');
      const dataUri = `data:${att.contentType};base64,${att.content.toString('base64')}`;
      html = html.split(`cid:${cid}`).join(dataUri);
    } else {
      attachments.push({ index: i, filename: att.filename || `anhang-${i + 1}`, size: att.size, contentType: att.contentType });
    }
  });
  const key = `${accId}|${folder}|${uid}`;
  msgCache.set(key, parsed);
  if (msgCache.size > 20) msgCache.delete(msgCache.keys().next().value);

  return {
    uid, folder,
    subject: parsed.subject || '(kein Betreff)',
    from: addr(parsed.from?.value), to: addr(parsed.to?.value), cc: addr(parsed.cc?.value),
    replyTo: addr(parsed.replyTo?.value),
    date: (parsed.date || new Date()).toISOString(),
    messageId: parsed.messageId || '', references: parsed.references || [],
    html, text: parsed.text || '', attachments
  };
}

// ───────────────────────── Senden ─────────────────────────
async function sendMail(accId, mail) {
  const acc = getAccount(accId);
  const transporter = nodemailer.createTransport({
    host: acc.smtp.host, port: acc.smtp.port, secure: acc.smtp.secure,
    requireTLS: !acc.smtp.secure, auth: await smtpAuth(acc)
  });
  const msg = {
    from: { name: acc.name || '', address: acc.email },
    to: mail.to, cc: mail.cc || undefined, bcc: mail.bcc || undefined,
    subject: mail.subject, html: mail.html, text: mail.text,
    inReplyTo: mail.inReplyTo || undefined, references: mail.references || undefined,
    attachments: (mail.attachments || []).map((p) => ({ path: p, filename: path.basename(p) }))
  };
  const raw = await new MailComposer(msg).compile().build();
  const envelope = {
    from: acc.email,
    to: [mail.to, mail.cc, mail.bcc].filter(Boolean).join(',').split(/[,;]/).map((s) => s.trim()).filter(Boolean)
  };
  await transporter.sendMail({ envelope, raw });
  if (acc.saveSent) {
    withClient(accId, async (client) => {
      const sent = await findSpecial(client, '\\Sent');
      if (sent) await client.append(sent, raw, ['\\Seen']);
    }).catch(() => {});
  }
  return true;
}

// ───────────────────────── Auto-Erkennung ─────────────────────────
function parseIspdb(xml) {
  const pick = (block) => {
    if (!block) return null;
    const g = (t) => (block.match(new RegExp(`<${t}>([^<]+)</${t}>`)) || [])[1];
    return { host: g('hostname'), port: Number(g('port')), secure: g('socketType') === 'SSL' };
  };
  const imap = pick((xml.match(/<incomingServer type="imap">([\s\S]*?)<\/incomingServer>/) || [])[1]);
  const smtp = pick((xml.match(/<outgoingServer type="smtp">([\s\S]*?)<\/outgoingServer>/) || [])[1]);
  return imap?.host && smtp?.host ? { imap, smtp } : null;
}
async function ispdb(domain) {
  try {
    const ctl = AbortSignal.timeout(6000);
    const r = await fetch(`https://autoconfig.thunderbird.net/v1.1/${encodeURIComponent(domain)}`, { signal: ctl });
    if (!r.ok) return null;
    return parseIspdb(await r.text());
  } catch { return null; }
}
async function detect(email) {
  const domain = String(email).split('@')[1]?.toLowerCase().trim();
  if (!domain) throw new Error('Ungültige E-Mail-Adresse');
  const known = providerForEmail(email);
  if (known) return { provider: known, ...PROVIDERS[known] };

  let mx = [];
  try { mx = (await dns.resolveMx(domain)).sort((a, b) => a.priority - b.priority).map((m) => m.exchange.toLowerCase()); } catch { /* egal */ }
  const mx0 = mx[0] || '';
  if (/hostpoint\.ch$/.test(mx0)) return { provider: 'hostpoint', ...PROVIDERS.hostpoint };
  if (/google(mail)?\.com$/.test(mx0)) return { provider: 'gmail', ...PROVIDERS.gmail };
  if (/outlook\.com$/.test(mx0)) return { provider: 'microsoft', ...PROVIDERS.microsoft, smtp: { host: 'smtp.office365.com', port: 587, secure: false } };
  if (/bluewin\.ch$/.test(mx0)) return { provider: 'bluewin', ...PROVIDERS.bluewin };

  const found = (await ispdb(domain)) || (mx0 ? await ispdb(mx0.split('.').slice(-2).join('.')) : null);
  if (found) return { provider: 'custom', ...PROVIDERS.custom, ...found, detected: true };
  return {
    provider: 'custom', ...PROVIDERS.custom,
    imap: { host: `imap.${domain}`, port: 993, secure: true },
    smtp: { host: `smtp.${domain}`, port: 465, secure: true }, guessed: true
  };
}

// ───────────────────────── Konto hinzufügen ─────────────────────────
async function addAccount(data) {
  const preset = PROVIDERS[data.provider] || PROVIDERS.custom;
  const acc = {
    id: crypto.randomUUID(),
    email: data.email.trim(),
    name: (data.name || '').trim(),
    username: (data.username || '').trim() || undefined,
    provider: data.provider,
    color: data.color || preset.color,
    authType: data.authType || 'password',
    imap: data.imap || preset.imap,
    smtp: data.smtp || preset.smtp,
    saveSent: preset.saveSent
  };
  if (acc.authType === 'password') {
    acc.secret = encrypt({ password: data.password });
  } else {
    const tok = await oauthLogin(acc.authType, acc.email);
    if (!tok.refreshToken) throw new Error('Kein Refresh-Token erhalten. Bitte erneut versuchen.');
    if (tok.email) acc.email = tok.email;
    acc.secret = encrypt(tok);
  }
  if (!acc.email.includes('@')) throw new Error('E-Mail-Adresse fehlt');
  // Verbindung testen
  const test = await connect(acc).catch((e) => {
    throw new Error('IMAP-Anmeldung fehlgeschlagen: ' + (e.responseText || e.message));
  });
  await test.logout().catch(() => {});
  accounts.push(acc);
  saveAccounts();
  return publicAccount(acc);
}

// ───────────────────────── Neue Mails prüfen ─────────────────────────
const lastSeenUid = new Map();
async function poll() {
  for (const acc of accounts) {
    try {
      const res = await withClient(acc.id, async (client) => {
        const st = await client.status('INBOX', { unseen: true, uidNext: true });
        return st;
      });
      const prev = lastSeenUid.get(acc.id);
      lastSeenUid.set(acc.id, res.uidNext);
      win?.webContents.send('unread', { accountId: acc.id, unseen: res.unseen });
      if (prev && res.uidNext > prev) {
        const latest = await withClient(acc.id, async (client) => {
          const lock = await client.getMailboxLock('INBOX');
          try {
            const out = [];
            for await (const m of client.fetch(`${prev}:*`, { uid: true, envelope: true, flags: true }, { uid: true })) {
              if (m.uid >= prev) out.push(toSummary(m));
            }
            return out;
          } finally { lock.release(); }
        });
        const fresh = latest.filter((m) => !m.seen);
        if (fresh.length) {
          win?.webContents.send('new-mail', { accountId: acc.id, count: fresh.length });
          if (Notification.isSupported()) {
            const m = fresh[fresh.length - 1];
            const n = new Notification({
              title: fresh.length > 1 ? `${fresh.length} neue Nachrichten` : (m.from.name || m.from.address),
              body: fresh.length > 1 ? acc.email : m.subject,
              icon: path.join(__dirname, '..', 'build', 'icon.png')
            });
            n.on('click', () => { win?.show(); win?.focus(); });
            n.show();
          }
        }
      }
    } catch { /* Offline o.ä. – nächster Versuch */ }
  }
}

// ───────────────────────── IPC ─────────────────────────
function handle(name, fn) {
  ipcMain.handle(name, async (_e, ...args) => {
    try { return { ok: true, data: await fn(...args) }; }
    catch (e) { return { ok: false, error: e.responseText || e.message || String(e) }; }
  });
}
function registerIpc() {
  handle('providers', () => PROVIDERS);
  handle('accounts:list', () => accounts.map(publicAccount));
  handle('accounts:detect', (email) => detect(email));
  handle('accounts:add', (data) => addAccount(data));
  handle('accounts:remove', async (id) => {
    const c = clients.get(id);
    if (c && c.logout) c.logout().catch(() => {});
    clients.delete(id);
    accounts = accounts.filter((a) => a.id !== id);
    saveAccounts();
    return true;
  });
  handle('accounts:update', (id, patch) => {
    const a = getAccount(id);
    if (patch.name !== undefined) a.name = patch.name;
    if (patch.color) a.color = patch.color;
    saveAccounts();
    return publicAccount(a);
  });
  handle('settings:get', () => ({ ...settings, googleClientSecret: settings.googleClientSecret ? '••••••' : '' }));
  handle('settings:set', (patch) => {
    for (const k of ['googleClientId', 'microsoftClientId', 'loadRemoteImages']) if (k in patch) settings[k] = patch[k];
    if (patch.googleClientSecret && patch.googleClientSecret !== '••••••') settings.googleClientSecret = patch.googleClientSecret;
    saveSettings();
    return true;
  });
  handle('folders', (accId) => withClient(accId, listFolders));
  handle('messages', (accId, folder, opts) => listMessages(accId, folder, opts));
  handle('message', (accId, folder, uid) => getMessage(accId, folder, uid));
  handle('flag', (accId, folder, uid, flag, on) => withClient(accId, async (client) => {
    const lock = await client.getMailboxLock(folder);
    try {
      if (on) await client.messageFlagsAdd(String(uid), [flag], { uid: true });
      else await client.messageFlagsRemove(String(uid), [flag], { uid: true });
      return true;
    } finally { lock.release(); }
  }));
  handle('delete', (accId, folder, uid) => withClient(accId, async (client) => {
    const trash = await findSpecial(client, '\\Trash');
    const lock = await client.getMailboxLock(folder);
    try {
      if (trash && trash !== folder) await client.messageMove(String(uid), trash, { uid: true });
      else await client.messageDelete(String(uid), { uid: true });
      return true;
    } finally { lock.release(); }
  }));
  handle('archive', (accId, folder, uid) => withClient(accId, async (client) => {
    const target = (await findSpecial(client, '\\Archive')) || (await findSpecial(client, '\\All'));
    if (!target) throw new Error('Kein Archiv-Ordner gefunden');
    const lock = await client.getMailboxLock(folder);
    try { await client.messageMove(String(uid), target, { uid: true }); return true; }
    finally { lock.release(); }
  }));
  handle('send', (accId, mail) => sendMail(accId, mail));
  handle('pickFiles', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] });
    return r.canceled ? [] : r.filePaths.map((p) => ({ path: p, name: path.basename(p), size: fs.statSync(p).size }));
  });
  handle('saveAttachment', async (accId, folder, uid, index) => {
    const parsed = msgCache.get(`${accId}|${folder}|${uid}`);
    const att = parsed?.attachments?.[index];
    if (!att) throw new Error('Anhang nicht mehr im Speicher – Nachricht neu öffnen');
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), att.filename || 'anhang') });
    if (r.canceled) return false;
    fs.writeFileSync(r.filePath, att.content);
    shell.showItemInFolder(r.filePath);
    return true;
  });
  handle('openExternal', (url) => {
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
    return true;
  });
  handle('pollNow', () => poll());
}

// ───────────────────────── Fenster ─────────────────────────
function createWindow() {
  nativeTheme.themeSource = 'dark';
  win = new BrowserWindow({
    width: 1380, height: 860, minWidth: 980, minHeight: 600,
    backgroundColor: '#0b0d17',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#c9cbe0', height: 38 },
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Links aus Mails im Standardbrowser öffnen, nie in der App
  const openSafe = (url) => { if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { openSafe(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); openSafe(url); } });
  win.webContents.on('did-create-window', (w) => w.close());
  app.on('web-contents-created', (_e, wc) => {
    wc.setWindowOpenHandler(({ url }) => { openSafe(url); return { action: 'deny' }; });
    wc.on('will-navigate', (e, url) => { if (!url.startsWith('file://') && !url.startsWith('about:')) { e.preventDefault(); openSafe(url); } });
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.setAppUserModelId('ch.aurora.mail');

app.whenReady().then(() => {
  loadStore();
  registerIpc();
  createWindow();
  setTimeout(poll, 4000);
  setInterval(poll, 90 * 1000);
});
app.on('window-all-closed', async () => {
  for (const c of clients.values()) { try { await c.logout(); } catch { /* egal */ } }
  app.quit();
});
