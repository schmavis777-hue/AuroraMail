'use strict';
/* global mail */

// ───────────── Hilfsfunktionen ─────────────
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

const ICONS = {
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
  sent: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
  drafts: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  junk: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  all: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  chev: '<path d="M6 9l6 6 6-6"/>',
  reply: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v5"/>',
  replyAll: '<path d="M7 14L2 9l5-5"/><path d="M12 14L7 9l5-5"/><path d="M7 9h8a6 6 0 0 1 6 6v5"/>',
  forward: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0-6 6v5"/>',
  unread: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  clip: '<path d="M21 11l-9 9a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>',
  max: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
  mail: '<path d="M3 7l9 6 9-6"/><rect x="3" y="5" width="18" height="14" rx="3"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>'
};
const icon = (n) => `<svg viewBox="0 0 24 24">${ICONS[n] || ICONS.folder}</svg>`;
const FOLDER_ICON = { '\\Inbox': 'inbox', '\\Sent': 'sent', '\\Drafts': 'drafts', '\\Trash': 'trash', '\\Junk': 'junk', '\\Archive': 'archive', '\\Flagged': 'star', '\\All': 'all' };

const PALETTE = ['#7c5cff', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316'];
function colorFor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; }
function initials(p) {
  const n = (p?.name || p?.address || '?').replace(/["']/g, '').trim();
  const parts = n.split(/[\s.@_-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
}
function avatar(p) {
  const c = colorFor(p?.address || p?.name);
  return `<div class="avatar" style="background:linear-gradient(135deg,${c},${c}99)">${esc(initials(p))}</div>`;
}
function fmtDate(iso, long = false) {
  const d = new Date(iso), now = new Date();
  if (long) return d.toLocaleString('de-CH', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Gestern';
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString('de-CH', { day: 'numeric', month: 'short' });
  return d.toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: '2-digit' });
}
const fmtSize = (b) => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const person = (p) => p ? (p.name ? `${p.name} <${p.address}>` : p.address) : '';

function toast(msg, type = '', ms = 3800) {
  const t = el(`<div class="toast ${type}">${esc(msg)}</div>`);
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.transition = '.3s'; t.style.opacity = 0; setTimeout(() => t.remove(), 300); }, ms);
}

// ───────────── Zustand ─────────────
const state = {
  providers: {}, accounts: [], settings: {},
  folders: {}, unread: {}, collapsed: new Set(),
  acc: null, folder: null, folderName: '',
  messages: [], hasMore: false, selected: null, current: null,
  query: '', loading: false, remoteOnce: false
};

// ───────────── Sidebar ─────────────
function renderSidebar() {
  const nav = $('#accountList');
  nav.innerHTML = '';
  for (const a of state.accounts) {
    const folders = state.folders[a.id];
    const wrap = el(`<div class="account ${state.collapsed.has(a.id) ? 'collapsed' : ''}">
      <button class="account-head"><span class="dot" style="background:${esc(a.color)};color:${esc(a.color)}"></span>
        <span class="email" title="${esc(a.email)}">${esc(a.name || a.email)}</span>${icon('chev').replace('<svg', '<svg class="chev"')}</button>
      <div class="folders"></div></div>`);
    wrap.querySelector('.account-head').onclick = () => {
      state.collapsed.has(a.id) ? state.collapsed.delete(a.id) : state.collapsed.add(a.id);
      renderSidebar();
    };
    const fc = wrap.querySelector('.folders');
    if (!folders) fc.innerHTML = '<div class="folder-loading">Lädt Ordner …</div>';
    else if (folders.error) fc.innerHTML = `<div class="folder-loading" style="color:var(--danger)" title="${esc(folders.error)}">Verbindung fehlgeschlagen</div>`;
    else {
      for (const f of folders) {
        const isInbox = f.specialUse === '\\Inbox';
        const unread = isInbox ? state.unread[a.id] : 0;
        const b = el(`<button class="folder ${state.acc === a.id && state.folder === f.path ? 'active' : ''}" style="padding-left:${10 + Math.min(f.depth, 3) * 12}px">
          ${icon(FOLDER_ICON[f.specialUse] || 'folder')}<span class="name">${esc(f.name)}</span>${unread ? `<span class="badge">${unread}</span>` : ''}</button>`);
        b.onclick = () => openFolder(a.id, f.path, f.name);
        fc.appendChild(b);
      }
    }
    nav.appendChild(wrap);
  }
}

async function loadFolders(accId) {
  try { state.folders[accId] = await mail.folders(accId); }
  catch (e) { state.folders[accId] = { error: e.message }; toast(`${accName(accId)}: ${e.message}`, 'error', 7000); }
  renderSidebar();
}
const accName = (id) => state.accounts.find((a) => a.id === id)?.email || '';

// ───────────── Nachrichtenliste ─────────────
async function openFolder(accId, folder, name, keepSelection = false) {
  state.acc = accId; state.folder = folder; state.folderName = name;
  if (!keepSelection) { state.selected = null; state.current = null; renderReader(); }
  renderSidebar();
  await loadMessages();
}

async function loadMessages(more = false) {
  if (!state.acc) return;
  const list = $('#messageList');
  $('#folderTitle').textContent = state.query ? `Suche: ${state.query}` : state.folderName;
  $('#folderSub').textContent = accName(state.acc);
  if (!more) list.innerHTML = '<div class="skeleton"></div>'.repeat(8);
  $('#refreshBtn').classList.add('spin');
  try {
    const beforeUid = more ? state.messages[state.messages.length - 1]?.uid : undefined;
    const res = await mail.messages(state.acc, state.folder, { beforeUid, query: state.query || undefined });
    state.messages = more ? state.messages.concat(res.messages) : res.messages;
    state.hasMore = res.hasMore;
    $('#folderSub').textContent = `${accName(state.acc)} · ${res.total} Nachrichten`;
    renderList();
  } catch (e) {
    list.innerHTML = `<div class="empty"><div><h3>Fehler</h3><p>${esc(e.message)}</p></div></div>`;
  } finally { $('#refreshBtn').classList.remove('spin'); }
}

function renderList() {
  const list = $('#messageList');
  if (!state.messages.length) {
    list.innerHTML = `<div class="empty"><div><p>${state.query ? 'Keine Treffer.' : 'Dieser Ordner ist leer.'}</p></div></div>`;
    return;
  }
  list.innerHTML = '';
  state.messages.forEach((m, i) => {
    const sentFolder = /sent|gesendet/i.test(state.folder);
    const who = sentFolder ? (m.to[0] || {}) : m.from;
    const row = el(`<div class="msg ${m.seen ? '' : 'unread'} ${state.selected === m.uid ? 'active' : ''}" style="animation-delay:${Math.min(i, 15) * 15}ms">
      ${avatar(who)}
      <div class="from">${sentFolder ? 'An: ' : ''}${esc(who.name || who.address || 'Unbekannt')}</div>
      <div class="date">${fmtDate(m.date)}</div>
      <div class="subject">${m.flagged ? icon('star').replace('<svg', '<svg class="flag"') : ''}${m.attachment ? icon('clip') : ''}<span>${esc(m.subject)}</span></div>
    </div>`);
    row.onclick = () => openMessage(m.uid);
    list.appendChild(row);
  });
  if (state.hasMore) {
    const b = el('<button class="load-more">Ältere Nachrichten laden</button>');
    b.onclick = () => { b.innerHTML = '<span class="spinner"></span>'; loadMessages(true); };
    list.appendChild(b);
  }
}

// ───────────── Lesen ─────────────
async function openMessage(uid) {
  state.selected = uid;
  state.remoteOnce = false;
  const m = state.messages.find((x) => x.uid === uid);
  if (m && !m.seen) { m.seen = true; if (state.unread[state.acc] && /inbox/i.test(state.folder)) state.unread[state.acc]--; renderSidebar(); }
  renderList();
  $('#reader').innerHTML = '<div class="empty"><span class="spinner"></span></div>';
  try {
    state.current = await mail.message(state.acc, state.folder, uid);
    if (state.selected === uid) renderReader();
  } catch (e) {
    $('#reader').innerHTML = `<div class="empty"><div><h3>Konnte nicht geladen werden</h3><p>${esc(e.message)}</p></div></div>`;
  }
}

function mailDoc(html, allowRemote) {
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data: ${allowRemote ? 'https: http:' : ''}; font-src data: ${allowRemote ? 'https:' : ''}`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank">
    <style>body{margin:0;padding:22px 26px;font:14px/1.6 "Segoe UI",system-ui,sans-serif;color:#1f2133;word-wrap:break-word}
    img{max-width:100%;height:auto}${allowRemote ? '' : 'img[src^="http"]{display:none}'}pre{white-space:pre-wrap;font-family:inherit}blockquote{border-left:3px solid #c7c9de;margin:8px 0;padding-left:12px;color:#555}a{color:#5b3fe0}</style>
    </head><body>${html}</body></html>`;
}

function renderReader() {
  const r = $('#reader');
  const c = state.current;
  if (!state.accounts.length) {
    r.innerHTML = `<div class="empty"><div><div class="art">${icon('mail')}</div><h3>Willkommen bei Aurora Mail</h3>
      <p>Verbinde Gmail, Outlook, Hostpoint, Bluewin, GMX oder jede andere Adresse – alles an einem Ort.</p>
      <button class="btn-primary" id="welcomeAdd">Erstes Konto hinzufügen</button></div></div>`;
    $('#welcomeAdd').onclick = openAddAccount;
    return;
  }
  if (!c) {
    r.innerHTML = `<div class="empty"><div><div class="art">${icon('mail')}</div><h3>Keine Nachricht ausgewählt</h3><p>Wähle links eine Nachricht aus.</p></div></div>`;
    return;
  }
  const m = state.messages.find((x) => x.uid === c.uid) || {};
  const allowRemote = state.settings.loadRemoteImages || state.remoteOnce;
  const hasRemote = /<img[^>]+src=["']?https?:/i.test(c.html) || /url\(\s*['"]?https?:/i.test(c.html);
  const rcpt = [...c.to, ...c.cc].map((p) => p.name || p.address).join(', ');
  r.innerHTML = `
    <div class="toolbar">
      <button class="tb" data-a="reply">${icon('reply')}Antworten</button>
      <button class="tb" data-a="replyAll">${icon('replyAll')}Allen</button>
      <button class="tb" data-a="forward">${icon('forward')}Weiterleiten</button>
      <span class="sep"></span>
      <button class="tb" data-a="archive" title="Archivieren (E)">${icon('archive')}</button>
      <button class="tb danger" data-a="delete" title="Löschen (Entf)">${icon('trash')}</button>
      <span class="spacer"></span>
      <button class="tb ${m.flagged ? 'on' : ''}" data-a="flag" title="Markieren">${icon('star')}</button>
      <button class="tb" data-a="unread" title="Als ungelesen markieren">${icon('unread')}</button>
    </div>
    <div class="mail-head">
      <h1>${esc(c.subject)}</h1>
      <div class="sender">${avatar(c.from[0])}
        <div class="who"><b>${esc(c.from[0]?.name || c.from[0]?.address || '')}</b> <span class="addr">&lt;${esc(c.from[0]?.address || '')}&gt;</span>
          <div class="rcpt">An: ${esc(rcpt)}</div></div>
        <time>${fmtDate(c.date, true)}</time></div>
    </div>
    ${hasRemote && !allowRemote ? '<div class="remote-bar">Externe Bilder wurden zum Schutz deiner Privatsphäre blockiert.<button id="loadRemote">Bilder laden</button></div>' : ''}
    ${c.attachments.length ? `<div class="attachments">${c.attachments.map((a) => `<button class="chip" data-att="${a.index}" title="Speichern">${icon('file')}<span>${esc(a.filename)}</span><small>${fmtSize(a.size)}</small></button>`).join('')}</div>` : ''}
    <div class="mail-body"><iframe sandbox="allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe></div>`;
  r.querySelector('iframe').srcdoc = mailDoc(c.html, allowRemote);
  const lr = $('#loadRemote'); if (lr) lr.onclick = () => { state.remoteOnce = true; renderReader(); };
  $$('[data-att]', r).forEach((b) => b.onclick = () => mail.saveAttachment(state.acc, state.folder, c.uid, Number(b.dataset.att)).catch((e) => toast(e.message, 'error')));
  $$('[data-a]', r).forEach((b) => b.onclick = () => action(b.dataset.a));
}

async function action(a) {
  const c = state.current; if (!c) return;
  const m = state.messages.find((x) => x.uid === c.uid);
  try {
    if (a === 'reply' || a === 'replyAll' || a === 'forward') return openCompose({ mode: a, msg: c });
    if (a === 'delete' || a === 'archive') {
      const idx = state.messages.findIndex((x) => x.uid === c.uid);
      await (a === 'delete' ? mail.remove : mail.archive)(state.acc, state.folder, c.uid);
      state.messages.splice(idx, 1);
      const next = state.messages[idx] || state.messages[idx - 1];
      toast(a === 'delete' ? 'Gelöscht' : 'Archiviert', 'ok', 2000);
      state.current = null; state.selected = null;
      renderList();
      if (next) openMessage(next.uid); else renderReader();
    }
    if (a === 'flag') { m.flagged = !m.flagged; await mail.flag(state.acc, state.folder, c.uid, '\\Flagged', m.flagged); renderList(); renderReader(); }
    if (a === 'unread') { m.seen = false; await mail.flag(state.acc, state.folder, c.uid, '\\Seen', false); state.current = null; state.selected = null; renderList(); renderReader(); mail.pollNow(); }
  } catch (e) { toast(e.message, 'error'); }
}

// ───────────── Verfassen ─────────────
function quoteHeader(c) { return `Am ${fmtDate(c.date, true)} schrieb ${esc(person(c.from[0]))}:`; }
function openCompose({ mode = 'new', msg = null, to = '' } = {}) {
  if (!state.accounts.length) return openAddAccount();
  $('.compose')?.remove();
  const accId = state.acc || state.accounts[0].id;
  const me = state.accounts.find((a) => a.id === accId)?.email.toLowerCase();
  let subject = '', cc = '', body = '', inReplyTo = '', references = '';
  if (msg) {
    const base = msg.subject.replace(/^((re|aw|wg|fw|fwd):\s*)+/i, '');
    if (mode === 'forward') {
      subject = 'WG: ' + base;
      body = `<p><br></p><p>---------- Weitergeleitete Nachricht ----------<br>Von: ${esc(person(msg.from[0]))}<br>Datum: ${fmtDate(msg.date, true)}<br>Betreff: ${esc(msg.subject)}<br>An: ${esc(msg.to.map(person).join(', '))}</p><blockquote>${esc(msg.text).replace(/\n/g, '<br>')}</blockquote>`;
    } else {
      subject = 'AW: ' + base;
      to = person((msg.replyTo[0]) || msg.from[0]);
      if (mode === 'replyAll') cc = [...msg.to, ...msg.cc].filter((p) => p.address.toLowerCase() !== me).map(person).join(', ');
      body = `<p><br></p><p>${quoteHeader(msg)}</p><blockquote>${esc(msg.text).replace(/\n/g, '<br>')}</blockquote>`;
      inReplyTo = msg.messageId;
      references = [...(Array.isArray(msg.references) ? msg.references : [msg.references]), msg.messageId].filter(Boolean).join(' ');
    }
  }
  const files = [];
  const box = el(`<div class="compose">
    <div class="compose-head"><b>${mode === 'new' ? 'Neue Nachricht' : mode === 'forward' ? 'Weiterleiten' : 'Antworten'}</b>
      <button class="btn-icon" data-x="max" title="Maximieren">${icon('max')}</button>
      <button class="btn-icon" data-x="close" title="Schliessen (Esc)">${icon('close')}</button></div>
    <div class="cline"><label>Von</label><select id="cFrom">${state.accounts.map((a) => `<option value="${esc(a.id)}" ${a.id === accId ? 'selected' : ''}>${esc(a.name ? `${a.name} <${a.email}>` : a.email)}</option>`).join('')}</select></div>
    <div class="cline"><label>An</label><input id="cTo" value="${esc(to)}" placeholder="name@beispiel.ch, …"><button class="link" id="ccToggle">Cc/Bcc</button></div>
    <div class="cline" id="ccLine" ${cc ? '' : 'hidden'}><label>Cc</label><input id="cCc" value="${esc(cc)}"></div>
    <div class="cline" id="bccLine" hidden><label>Bcc</label><input id="cBcc"></div>
    <div class="cline"><label>Betreff</label><input id="cSubject" value="${esc(subject)}"></div>
    <div class="fmt">
      <button data-cmd="bold" title="Fett">B</button><button data-cmd="italic" title="Kursiv"><i>I</i></button><button data-cmd="underline" title="Unterstrichen"><u>U</u></button>
      <button data-cmd="insertUnorderedList" title="Liste">${icon('list')}</button><button data-cmd="createLink" title="Link">${icon('link')}</button>
    </div>
    <div class="editor" id="cBody" contenteditable="true" data-placeholder="Schreib etwas Schönes …">${body}</div>
    <div class="compose-foot">
      <button class="btn-icon" id="cAttach" title="Anhang hinzufügen">${icon('clip')}</button>
      <div class="chips" id="cFiles"></div>
      <button class="btn-primary" id="cSend">${icon('send').replace('<svg', '<svg style="vertical-align:-4px;margin-right:6px"')}Senden</button>
    </div></div>`);
  document.body.appendChild(box);
  const close = () => box.remove();
  box.querySelector('[data-x=close]').onclick = close;
  box.querySelector('[data-x=max]').onclick = () => box.classList.toggle('max');
  $('#ccToggle').onclick = () => { $('#ccLine').hidden = false; $('#bccLine').hidden = false; $('#cCc').focus(); };
  $$('.fmt button', box).forEach((b) => b.onmousedown = (e) => {
    e.preventDefault();
    if (b.dataset.cmd === 'createLink') {
      const sel = getSelection();
      const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      askText('Link einfügen', 'https://').then((u) => {
        if (!u || !range) return;
        $('#cBody').focus(); sel.removeAllRanges(); sel.addRange(range);
        if (range.collapsed) document.execCommand('insertHTML', false, `<a href="${esc(u)}">${esc(u)}</a>`);
        else document.execCommand('createLink', false, u);
      });
    } else document.execCommand(b.dataset.cmd);
  });
  const renderFiles = () => {
    $('#cFiles').innerHTML = files.map((f, i) => `<span class="chip">${icon('file')}<span>${esc(f.name)}</span><small>${fmtSize(f.size)}</small><button class="x" data-rm="${i}">✕</button></span>`).join('');
    $$('[data-rm]', box).forEach((b) => b.onclick = () => { files.splice(Number(b.dataset.rm), 1); renderFiles(); });
  };
  $('#cAttach').onclick = async () => { files.push(...await mail.pickFiles()); renderFiles(); };
  const send = async () => {
    const to = $('#cTo').value.trim();
    if (!to) return toast('Bitte einen Empfänger angeben', 'error');
    const btn = $('#cSend'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Senden …';
    const ed = $('#cBody');
    try {
      await mail.send($('#cFrom').value, {
        to, cc: $('#cCc').value.trim(), bcc: $('#cBcc').value.trim(), subject: $('#cSubject').value,
        html: ed.innerHTML, text: ed.innerText, inReplyTo, references, attachments: files.map((f) => f.path)
      });
      toast('Nachricht gesendet', 'ok');
      close();
    } catch (e) {
      toast('Senden fehlgeschlagen: ' + e.message, 'error', 8000);
      btn.disabled = false; btn.innerHTML = 'Erneut senden';
    }
  };
  $('#cSend').onclick = send;
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
    if (e.key === 'Escape') close();
  });
  if (msg && mode !== 'forward') { const ed = $('#cBody'); ed.focus(); const r = document.createRange(); r.setStart(ed, 0); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); }
  else $('#cTo').focus();
}

// ───────────── Modals ─────────────
function modal(html, cls = '') {
  const back = el(`<div class="backdrop"><div class="modal ${cls}">${html}</div></div>`);
  back.addEventListener('mousedown', (e) => { if (e.target === back) back.remove(); });
  back.addEventListener('keydown', (e) => { if (e.key === 'Escape') back.remove(); });
  $('#modalRoot').appendChild(back);
  return back;
}

function askText(title, value = '') {
  return new Promise((resolve) => {
    const m = modal(`<div class="modal-head"><h2>${esc(title)}</h2></div>
      <div class="modal-body"><input class="input" id="askIn" value="${esc(value)}"></div>
      <div class="modal-foot"><button class="btn-secondary" id="askNo">Abbrechen</button><button class="btn-primary" id="askOk">OK</button></div>`);
    const done = (v) => { m.remove(); resolve(v); };
    $('#askNo').onclick = () => done(null);
    $('#askOk').onclick = () => done($('#askIn').value.trim());
    $('#askIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') done($('#askIn').value.trim()); });
    const i = $('#askIn'); i.focus(); i.select();
  });
}

const PROVIDER_LOGO = { gmail: 'G', microsoft: 'O', hostpoint: 'H', bluewin: 'B', gmx: 'GMX', webde: 'W', icloud: '', yahoo: 'Y!', custom: '@' };
function openAddAccount() {
  const m = modal(`<div class="modal-head"><h2>Konto hinzufügen</h2><button class="btn-icon" data-close>${icon('close')}</button></div>
    <div class="modal-body"><p style="color:var(--muted);margin:0 0 16px">Wähle deinen Anbieter – oder «Andere» für jede beliebige Adresse. Die Server werden automatisch gefunden.</p>
    <div class="providers">${Object.entries(state.providers).map(([id, p]) => `<button class="provider" data-p="${id}">
      <span class="pi" style="background:${p.color}${id === 'webde' ? ';color:#222' : ''}${(PROVIDER_LOGO[id] || '').length > 2 ? ';font-size:11px' : ''}">${PROVIDER_LOGO[id] || p.name[0]}</span><b>${esc(p.name)}</b></button>`).join('')}</div></div>`, 'wide');
  m.querySelector('[data-close]').onclick = () => m.remove();
  $$('[data-p]', m).forEach((b) => b.onclick = () => { m.remove(); openAccountForm(b.dataset.p); });
}

function openAccountForm(pid) {
  const p = state.providers[pid];
  let auth = p.auth[0];
  let imap = { ...p.imap }, smtp = { ...p.smtp }, provider = pid;
  const oauthLabel = { 'oauth-google': 'Mit Google anmelden', 'oauth-microsoft': 'Mit Microsoft anmelden' };
  const m = modal(`<div class="modal-head"><h2>${esc(p.name)}</h2><button class="btn-icon" data-close>${icon('close')}</button></div>
    <div class="modal-body">
      ${p.hint ? `<div class="hint">${esc(p.hint)}</div>` : ''}
      <div id="fErr"></div>
      ${p.auth.length > 1 ? `<div class="tabs">${p.auth.map((a) => `<button data-auth="${a}" class="${a === auth ? 'on' : ''}">${a === 'password' ? 'App-Passwort' : oauthLabel[a]}</button>`).join('')}</div>` : ''}
      <div class="field"><label>Dein Name (wird Empfängern angezeigt)</label><input class="input" id="fName" placeholder="Max Muster"></div>
      <div class="field"><label>E-Mail-Adresse</label><input class="input" id="fEmail" type="email" placeholder="du@beispiel.ch"></div>
      <div id="pwBlock">
        <div class="field"><label>Passwort</label><input class="input" id="fPass" type="password" placeholder="••••••••"></div>
        <details id="adv" ${pid === 'custom' ? '' : ''}><summary>Servereinstellungen (erweitert)</summary>
          <div class="field"><label>Benutzername (falls abweichend von der E-Mail)</label><input class="input" id="fUser"></div>
          <div class="field"><label>IMAP-Server · Port · Verschlüsselung</label><div class="row">
            <input class="input" id="iHost"><input class="input" id="iPort" type="number"><select class="input" id="iSec"><option value="1">SSL/TLS</option><option value="0">STARTTLS</option></select></div></div>
          <div class="field"><label>SMTP-Server · Port · Verschlüsselung</label><div class="row">
            <input class="input" id="sHost"><input class="input" id="sPort" type="number"><select class="input" id="sSec"><option value="1">SSL/TLS</option><option value="0">STARTTLS</option></select></div></div>
        </details>
      </div>
      <div id="oauthBlock" hidden><button class="oauth-btn" id="oauthGo" style="background:${p.color}"></button>
        <p style="color:var(--muted);font-size:12.5px;margin:10px 0 0">Es öffnet sich dein Browser. Nach der Anmeldung kommst du automatisch zurück.</p></div>
    </div>
    <div class="modal-foot"><button class="btn-secondary left" id="fBack">Zurück</button><button class="btn-primary" id="fSave">Verbinden</button></div>`);
  const setServers = () => {
    $('#iHost').value = imap.host; $('#iPort').value = imap.port; $('#iSec').value = imap.secure ? '1' : '0';
    $('#sHost').value = smtp.host; $('#sPort').value = smtp.port; $('#sSec').value = smtp.secure ? '1' : '0';
  };
  const readServers = () => {
    imap = { host: $('#iHost').value.trim(), port: Number($('#iPort').value), secure: $('#iSec').value === '1' };
    smtp = { host: $('#sHost').value.trim(), port: Number($('#sPort').value), secure: $('#sSec').value === '1' };
  };
  const applyAuth = () => {
    $('#pwBlock').hidden = auth !== 'password';
    $('#oauthBlock').hidden = auth === 'password';
    $('#fSave').hidden = auth !== 'password';
    if (auth !== 'password') $('#oauthGo').textContent = oauthLabel[auth];
    $$('[data-auth]', m).forEach((b) => b.classList.toggle('on', b.dataset.auth === auth));
  };
  setServers(); applyAuth();
  m.querySelector('[data-close]').onclick = () => m.remove();
  $('#fBack').onclick = () => { m.remove(); openAddAccount(); };
  $$('[data-auth]', m).forEach((b) => b.onclick = () => { auth = b.dataset.auth; applyAuth(); });

  // Automatische Erkennung für eigene Domains
  $('#fEmail').addEventListener('change', async () => {
    const email = $('#fEmail').value.trim();
    if (pid !== 'custom' || !email.includes('@')) return;
    $('#adv').open = true;
    $('#iHost').value = 'Suche Server …';
    try {
      const d = await mail.detect(email);
      if (d.provider !== 'custom' && d.provider !== pid) {
        toast(`Erkannt: ${state.providers[d.provider].name}`, 'ok');
        if (d.provider === 'microsoft' || (d.provider === 'gmail')) { m.remove(); openAccountForm(d.provider); setTimeout(() => { $('#fEmail').value = email; }, 0); return; }
      }
      provider = d.provider; imap = d.imap; smtp = d.smtp; setServers();
      if (d.guessed) toast('Server geraten – bitte prüfen', '', 4000);
    } catch (e) { setServers(); toast(e.message, 'error'); }
  });

  const save = async (btn) => {
    $('#fErr').innerHTML = '';
    const email = $('#fEmail').value.trim();
    if (auth === 'password') {
      readServers();
      if (!email.includes('@')) return $('#fErr').innerHTML = '<div class="err">Bitte eine gültige E-Mail-Adresse eingeben.</div>';
      if (!$('#fPass').value) return $('#fErr').innerHTML = '<div class="err">Bitte Passwort eingeben.</div>';
      if (!imap.host || !smtp.host) return $('#fErr').innerHTML = '<div class="err">IMAP- und SMTP-Server angeben.</div>';
    }
    const old = btn.innerHTML; btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> ${auth === 'password' ? 'Verbinde …' : 'Warte auf Browser …'}`;
    try {
      const acc = await mail.addAccount({
        provider, authType: auth, email, name: $('#fName').value, username: $('#fUser').value,
        password: $('#fPass').value, imap: auth === 'password' ? imap : undefined, smtp: auth === 'password' ? smtp : undefined
      });
      state.accounts.push(acc);
      m.remove();
      toast(`${acc.email} verbunden`, 'ok');
      await loadFolders(acc.id);
      const inbox = state.folders[acc.id]?.find?.((f) => f.specialUse === '\\Inbox');
      if (inbox) openFolder(acc.id, inbox.path, inbox.name);
      mail.pollNow();
    } catch (e) {
      $('#fErr').innerHTML = `<div class="err">${esc(e.message)}</div>`;
      btn.disabled = false; btn.innerHTML = old;
    }
  };
  $('#fSave').onclick = (e) => save(e.currentTarget);
  $('#oauthGo').onclick = (e) => save(e.currentTarget);
  m.addEventListener('keydown', (e) => { if (e.key === 'Enter' && auth === 'password' && e.target.tagName === 'INPUT') save($('#fSave')); });
  $('#fEmail').focus();
}

async function openSettings() {
  state.settings = await mail.getSettings();
  const s = state.settings;
  const m = modal(`<div class="modal-head"><h2>Einstellungen</h2><button class="btn-icon" data-close>${icon('close')}</button></div>
    <div class="modal-body">
      <h4>Konten</h4>
      ${state.accounts.length ? state.accounts.map((a) => `<div class="acc-row"><input type="color" value="${esc(a.color)}" data-color="${esc(a.id)}" title="Farbe">
        <div class="email"><b>${esc(a.name || a.email)}</b><div style="color:var(--muted);font-size:12px">${esc(a.email)} · ${esc(state.providers[a.provider]?.name || a.provider)}</div></div>
        <button class="btn-danger" data-del="${esc(a.id)}">Entfernen</button></div>`).join('') : '<p style="color:var(--muted)">Noch keine Konten.</p>'}
      <h4>Datenschutz</h4>
      <label class="switch"><input type="checkbox" id="sRemote" ${s.loadRemoteImages ? 'checked' : ''}> Externe Bilder in Mails immer laden</label>
      <h4>Login mit Google / Microsoft (OAuth)</h4>
      <div class="hint">Für «Mit Google/Microsoft anmelden» brauchst du einmalig eigene, kostenlose App-Zugangsdaten. Anleitung in der README.</div>
      <div class="field"><label>Microsoft Client-ID (Azure App-Registrierung)</label><input class="input" id="sMs" value="${esc(s.microsoftClientId)}" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"></div>
      <div class="field"><label>Google Client-ID</label><input class="input" id="sGid" value="${esc(s.googleClientId)}" placeholder="…apps.googleusercontent.com"></div>
      <div class="field"><label>Google Client-Secret</label><input class="input" id="sGsec" type="password" value="${esc(s.googleClientSecret)}"></div>
    </div>
    <div class="modal-foot"><button class="btn-secondary" data-close>Abbrechen</button><button class="btn-primary" id="sSave">Speichern</button></div>`);
  $$('[data-close]', m).forEach((b) => b.onclick = () => m.remove());
  $$('[data-color]', m).forEach((i) => i.onchange = async () => {
    const acc = await mail.updateAccount(i.dataset.color, { color: i.value });
    Object.assign(state.accounts.find((a) => a.id === acc.id), acc); renderSidebar();
  });
  $$('[data-del]', m).forEach((b) => b.onclick = async () => {
    const a = state.accounts.find((x) => x.id === b.dataset.del);
    if (!confirm(`Konto ${a.email} aus Aurora Mail entfernen?\n(Deine Mails auf dem Server bleiben erhalten.)`)) return;
    await mail.removeAccount(a.id);
    state.accounts = state.accounts.filter((x) => x.id !== a.id);
    delete state.folders[a.id];
    if (state.acc === a.id) { state.acc = null; state.messages = []; state.current = null; $('#messageList').innerHTML = ''; $('#folderTitle').textContent = 'Willkommen'; $('#folderSub').textContent = ''; }
    m.remove(); renderSidebar(); renderReader(); openSettings();
  });
  $('#sSave').onclick = async () => {
    await mail.setSettings({ loadRemoteImages: $('#sRemote').checked, microsoftClientId: $('#sMs').value.trim(), googleClientId: $('#sGid').value.trim(), googleClientSecret: $('#sGsec').value.trim() });
    state.settings = await mail.getSettings();
    m.remove(); toast('Gespeichert', 'ok', 2000);
    if (state.current) renderReader();
  };
}

// ───────────── Start ─────────────
async function init() {
  [state.providers, state.accounts, state.settings] = await Promise.all([mail.providers(), mail.accounts(), mail.getSettings()]);
  renderSidebar(); renderReader();
  $('#composeBtn').onclick = () => openCompose();
  $('#addAccountBtn').onclick = openAddAccount;
  $('#settingsBtn').onclick = openSettings;
  $('#refreshBtn').onclick = () => { loadMessages(); mail.pollNow(); };
  let t;
  $('#search').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => { state.query = e.target.value.trim(); state.selected = null; loadMessages(); }, 350);
  });
  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
    if (e.key === 'F5') { e.preventDefault(); loadMessages(); return; }
    if (typing || $('.backdrop')) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const keys = { n: () => openCompose(), r: () => action('reply'), f: () => action('forward'), e: () => action('archive'), Delete: () => action('delete'), '/': () => $('#search').focus() };
    if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'j' || e.key === 'k') {
      const i = state.messages.findIndex((x) => x.uid === state.selected);
      const n = state.messages[(e.key === 'ArrowDown' || e.key === 'j') ? i + 1 : Math.max(0, i - 1)];
      if (n) { e.preventDefault(); openMessage(n.uid); }
    }
  });
  mail.on('unread', ({ accountId, unseen }) => { state.unread[accountId] = unseen; renderSidebar(); });
  mail.on('new-mail', ({ accountId }) => {
    if (state.acc === accountId && /inbox/i.test(state.folder) && !state.query) {
      const sel = state.selected; loadMessages().then(() => { state.selected = sel; renderList(); });
    }
  });

  // Ordner aller Konten laden, erstes Postfach öffnen
  await Promise.all(state.accounts.map((a) => loadFolders(a.id)));
  const first = state.accounts.find((a) => Array.isArray(state.folders[a.id]));
  const inbox = first && state.folders[first.id].find((f) => f.specialUse === '\\Inbox');
  if (inbox) openFolder(first.id, inbox.path, inbox.name);
}
init();
