// Admin-Board (Plan v4 F, Konzept Kap. 9): eigene Seite fuer Lehrpersonen. Spricht nur mit ./api/ (server/app.cjs).
// Anmeldung nur in diesem Tab (sessionStorage), nie localStorage oder Cookies. Alle Texte ueber textContent (kein innerHTML mit Daten).
import { qrMatrix, qrPath } from '../../vendor/leyonet/src/ui/qr.ts';
import { VERSION } from './info.js';
import { logoEl } from './logo.js';
import { statsPanel } from './admin-statistik.js';
import { verbundPanel } from './admin-verbund.js';
import { levelsView } from './admin-levels.js';
import { drawPlan, fitView, planModel, THEME } from './netplan.js';
import { formatTime } from './timer.js';
import { BADGE_BY_ID, rankFor, verbundXp, xpFrom } from './awards.js';
import { FEATURES, GROUPS, PROFILE_LEVELS, PROFILE_NAMES, enabledSet } from './features.js';
import './style.css';
import './admin.css';

const KEY = 'leyonet-dc.admin';
const app = document.getElementById('app');
let token = null;
try { token = sessionStorage.getItem(KEY); } catch { /* gesperrt */ }
let me = null;
let view = { name: 'klassen' };
let poll = null;

const ERR = { login: 'Bitte neu anmelden.', loginWrong: 'Anmeldung stimmt nicht.', locked: 'Zu viele Fehlversuche – in 15 Minuten wieder.', inviteUnknown: 'Diese Einladung gilt nicht (mehr).',
  codeWrong: 'Der Code stimmt nicht.', setupExpired: 'Zu lange gewartet – bitte neu beginnen.', exists: 'Gibt es schon.', tooMany: 'Zu viele Anfragen – kurz warten.', forbidden: 'Dafür fehlt die Berechtigung.',
  'invalid:password': 'Das Passwort braucht mindestens 12 Zeichen.', 'invalid:label': 'Bezeichnung: 1–30 Zeichen, z.B. INF22a.', 'invalid:until': 'Das Datum liegt in der Vergangenheit oder zu weit weg.',
  'invalid:user': 'Kürzel: 2–20 Kleinbuchstaben, Ziffern, Punkt oder Strich.', classUnknown: 'Diese Klasse gibt es nicht mehr.', noTask: 'Keine Aufgabe freigegeben.', noSolution: 'Fehlersuche braucht die Musterlösungen (loesungen.json) auf dem Server.', taskUnknown: 'Diese Aufgabe kennt der Server nicht – Server aktualisieren.', busy: 'Der Server ist ausgelastet – gleich nochmals versuchen.', offline: 'Der Server ist nicht erreichbar.' };
ERR.levelLocked = 'Dieses Level ist nicht freigegeben.'; ERR.levelUnknown = 'Dieses Level gibt es nicht (mehr).'; ERR['invalid:custom'] = 'Höchstens 20 eigene Levels je Klasse.';
ERR.attacksOff = 'Angriffe sind für diese Klasse ausgeschaltet (Einstellungen).';
// Plan v5 G: Angriffe aus dem leyoNET-Kern, je eine STRIDE-Kategorie (Texte wie im Spiel, embedded-kern.js ATTACKS)
const ATTACKS = [['arpSpoof', 'S', 'ARP-Spoofing'], ['dhcpRogue', 'T', 'Falscher DHCP-Server'], ['portScan', 'I', 'Portscan'], ['synFlood', 'D', 'SYN-Flood (DoS)'], ['sshGuess', 'E', 'SSH-Passwort raten']];
const attackName = (k) => ATTACKS.find((a) => a[0] === k)?.[2] ?? k;
const EFFECT = { effective: 'wirkt', blocked: 'abgewehrt', noTarget: 'kein Ziel' };
const attackSelect = () => el('select', { 'aria-label': 'Angriff' }, ATTACKS.map(([k, x, t]) => el('option', { value: k }, `${x} · ${t}`)));
// Plan v5 I: Stoerungen (das Spiel waehlt das Ziel im Aufbau der Person und meldet ein Ticket)
const FAULTS = [['any', 'Störung: zufällig'], ['cable', 'Kabel defekt'], ['power', 'Stromkabel herausgezogen'], ['shutdown', 'Port abgeschaltet'], ['vlan', 'Port im falschen VLAN (Büro)'], ['webOff', 'Webdienst gestoppt'],
  ['badusb', 'USB-Stick auf dem Tisch (BadUSB)'], ['fire', 'Brand an einem Gerät'], ['disk', 'Festplatte defekt (RAID)'],
  ['pdu_fail', 'Stromausfall einer PDU (nur Betrieb)'], ['blackout', 'Netzausfall, nur die USV hält (nur Betrieb)'], ['cooling_fail', 'Ein Kühler fällt aus (nur Betrieb, mit Kühlern)'],
  ['poe_phone', 'Telefon dunkel (PoE am Port aus)'], ['voice_qos', 'Gespräch abgehackt (QoS-Vertrauen weg)'], ['ap_down', 'WLAN in einem Raum weg (AP ohne PoE)'],
  ['guest_vlan', 'Gäste-WLAN im Büro-VLAN'], ['port_crc', 'Switch-Port defekt: CRC-Fehler'], ['port_duplex', 'Duplex-Konflikt an einem Port'],
  ['port_flap', 'Link flackert (Port defekt)']]; // Plan v17 K1
const faultSelect = () => el('select', { 'aria-label': 'Störung' }, FAULTS.map(([k, t]) => el('option', { value: k }, t)));
const errText = (e) => ERR[e.message] ?? `Fehler (${e.message})`;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}

async function api(method, path, body) {
  let r;
  try {
    r = await fetch(`./api/${path}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'omit' });
  } catch { throw new Error('offline'); }
  if (r.ok && !/json/.test(r.headers.get('content-type') ?? '')) {
    const text = await r.text();
    if (/text\/csv/.test(r.headers.get('content-type') ?? '')) return text;
    throw new Error('offline'); // statische Seite ohne Server
  }
  const j = await r.json().catch(() => null);
  if (r.ok && j) return j;
  if (r.status === 401 && token) { setToken(null); start(); }
  throw new Error(j?.error ?? 'offline');
}
const get = (p) => api('GET', `admin/${p}`);
const post = (p, b = {}) => api('POST', `admin/${p}`, b);
function setToken(t) {
  token = t;
  me = t ? me : null;
  try { if (t) sessionStorage.setItem(KEY, t); else sessionStorage.removeItem(KEY); } catch { /* gesperrt */ }
}

// ---------- Bausteine ----------
const field = (label, attrs = {}) => {
  const input = el('input', { autocomplete: 'off', ...attrs });
  return { input, root: el('label', { class: 'field' }, el('span', {}, label), input) };
};
const button = (label, fn, cls = '') => el('button', { class: `btn ${cls}`, type: 'button', onclick: fn }, label);
/** Knopf, der erst beim zweiten Klick ausfuehrt */
function sure(label, question, fn, cls = 'secondary') {
  const b = button(label, () => {
    if (b.dataset.sure) { fn(); return; }
    b.dataset.sure = '1';
    b.textContent = question;
    setTimeout(() => { delete b.dataset.sure; b.textContent = label; }, 4000);
  }, cls);
  return b;
}
const msg = () => el('div', { class: 'ui-msg', role: 'status' });
const show = (m, text, ok = false) => { m.className = `ui-msg ${ok ? 'ok' : 'err'}`; m.textContent = text; };
const day = (d) => (d ? d.split('-').reverse().join('.') : '–');

function dialog(title, ...kids) {
  const close = () => { box.remove(); document.removeEventListener('keydown', esc); box.onclosed?.(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc);
  const box = el('div', { class: 'ui-overlay', onmousedown: (e) => { if (e.target === box) close(); } },
    el('div', { class: 'ui-win adm-dialog', role: 'dialog', 'aria-label': title }, el('div', { class: 'ui-head' }, el('div', { class: 't' }, title), el('span', { class: 'sp' }),
      el('button', { class: 'ui-close', title: 'Schliessen (Esc)', onclick: close }, '✕')), el('div', { class: 'ui-body' }, ...kids)));
  document.body.append(box);
  return { box, close };
}

// ---------- Anmeldung ----------
function brand() { return el('div', { class: 'adm-brand' }, logoEl({ size: 's' }), el('small', {}, 'Admin-Board')); }
function card(...kids) { clearInterval(poll); app.replaceChildren(el('main', { class: 'adm-login' }, brand(), ...kids)); }

function loginView(text = '') {
  const user = field('Kürzel', { autocomplete: 'username', autocapitalize: 'none' });
  const pw = field('Passwort', { type: 'password', autocomplete: 'current-password' });
  const code = field('Code aus der Authenticator-App (oder Wiederherstellungscode)', { autocomplete: 'one-time-code', inputmode: 'text' });
  const m = msg();
  if (text) show(m, text);
  const form = el('form', { class: 'ui-form', onsubmit: async (e) => {
    e.preventDefault();
    try {
      const r = await post('login', { user: user.input.value, password: pw.input.value, code: code.input.value });
      setToken(r.token);
      start();
    } catch (x) { show(m, errText(x)); code.input.value = ''; }
  } }, user.root, pw.root, code.root, el('div', { class: 'row' }, el('button', { class: 'btn' }, 'Anmelden'), button('Ich habe eine Einladung', () => activateView(), 'secondary')), m);
  card(el('h1', {}, 'Anmelden'), form);
  user.input.focus();
}

function activateView() {
  const inv = field('Einladung');
  const pw = field('Neues Passwort (mindestens 12 Zeichen)', { type: 'password', autocomplete: 'new-password' });
  const pw2 = field('Passwort wiederholen', { type: 'password', autocomplete: 'new-password' });
  const m = msg();
  const form = el('form', { class: 'ui-form', onsubmit: async (e) => {
    e.preventDefault();
    if (pw.input.value !== pw2.input.value) { show(m, 'Die Passwörter sind nicht gleich.'); return; }
    try { totpView(await post('activate', { invite: inv.input.value, password: pw.input.value })); } catch (x) { show(m, errText(x)); }
  } }, inv.root, pw.root, pw2.root, el('div', { class: 'row' }, el('button', { class: 'btn' }, 'Weiter'), button('Zurück', () => loginView(), 'secondary')), m);
  card(el('h1', {}, 'Zugang einrichten'), form);
  inv.input.focus();
}

function totpView(a) {
  const { d, size } = qrPath(qrMatrix(a.uri));
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('class', 'adm-qr');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'QR-Code für die Authenticator-App');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  const code = field('Sechsstelliger Code aus der App', { inputmode: 'numeric', autocomplete: 'one-time-code' });
  const m = msg();
  const form = el('form', { class: 'ui-form', onsubmit: async (e) => {
    e.preventDefault();
    try {
      const r = await post('confirm', { pending: a.pending, code: code.input.value });
      setToken(r.token);
      recoveryView(r.recovery);
    } catch (x) { show(m, errText(x)); }
  } }, el('p', {}, `Kürzel: ${a.user}. Scanne den Code mit einer Authenticator-App (z.B. Aegis, 2FAS, Google Authenticator) oder tippe den Schlüssel ein:`),
  svg, el('code', { class: 'adm-secret' }, a.secret.replace(/(.{4})/g, '$1 ').trim()), code.root, el('div', {}, el('button', { class: 'btn' }, 'Bestätigen')), m);
  card(el('h1', {}, 'Zwei-Faktor einrichten'), form);
  code.input.focus();
}

function recoveryView(list) {
  card(el('h1', {}, 'Wiederherstellungscodes'), el('p', {}, 'Handy verloren? Jeder Code ersetzt einmal den Code der App. Drucke sie aus oder lege sie in den Passwort-Manager – sie erscheinen nur jetzt.'),
    el('pre', { class: 'adm-codes' }, list.join('\n')), el('div', {}, button('Codes sind abgelegt', () => start())));
}

// ---------- Rahmen ----------
async function start() {
  clearInterval(poll);
  if (!token) { loginView(); return; }
  try { me = await get('me'); } catch (e) { if (!token) loginView(errText(e)); else loginView(errText(e)); return; }
  render();
}

function frame(content) {
  clearInterval(poll);
  const nav = (name, label) => el('button', { class: view.name === name || (name === 'klassen' && view.name === 'klasse') ? 'on' : '', onclick: () => { view = { name }; render(); } }, label);
  app.replaceChildren(el('header', { class: 'adm-top' }, brand(), el('nav', {}, nav('klassen', 'Klassen'), nav('levels', 'Eigene Levels'), nav('statistik', 'Statistik'), me.role === 'admin' ? nav('konten', 'Konten') : null, nav('protokoll', 'Protokoll'), nav('hilfe', 'Erste Schritte')),
    el('span', { class: 'sp' }), el('span', { class: 'muted' }, `${me.user} · ${me.role === 'admin' ? 'Admin' : 'Lehrperson'} · v${VERSION}`),
    button('Abmelden', async () => { try { await post('logout'); } catch { /* egal */ } setToken(null); loginView(); }, 'secondary')), el('main', { class: 'adm-main' }, content));
  return content;
}
function render() {
  ({ klassen: classesView, klasse: classView, konten: accountsView, protokoll: auditView, hilfe: helpView, statistik: statsView, levels: () => levelsView({ el, button, sure, msg, show, errText, get, post, frame, me, faults: FAULTS }) })[view.name]();
}
const loading = () => frame(el('p', { class: 'muted' }, 'Wird geladen …'));

// ---------- Klassen ----------
async function classesView() {
  loading();
  let list;
  try { list = (await get('classes')).classes; } catch (e) { frame(el('p', {}, errText(e))); return; }
  const label = field('Bezeichnung (z.B. INF22a – keine Namen)', { maxlength: '30' });
  const until = field('Semesterende', { type: 'date', value: semesterEnd() });
  const m = msg();
  const form = el('form', { class: 'adm-new', onsubmit: async (e) => {
    e.preventDefault();
    try { const c = await post('classes', { label: label.input.value.trim(), until: until.input.value }); view = { name: 'klasse', id: c.id }; render(); } catch (x) { show(m, errText(x)); }
  } }, label.root, until.root, el('button', { class: 'btn' }, 'Klasse eröffnen'));
  frame(el('div', {}, el('h1', {}, 'Klassen'), form, m,
    list.length ? el('table', { class: 'adm-table' }, el('thead', {}, el('tr', {}, ['Klasse', 'Code', 'Lernende', 'online', 'Zustand', 'Semesterende', me.role === 'admin' ? 'Lehrperson' : null].filter(Boolean).map((h) => el('th', {}, h)))),
      el('tbody', {}, list.map((c) => el('tr', { class: 'click', tabindex: '0', onclick: () => { view = { name: 'klasse', id: c.id }; render(); }, onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); } },
        el('td', {}, el('b', {}, c.label)), el('td', {}, el('code', {}, c.code)), el('td', {}, String(c.players)), el('td', {}, String(c.online)), el('td', {}, stateText(c)), el('td', {}, day(c.until)),
        me.role === 'admin' ? el('td', {}, c.owner) : null))))
      : el('p', { class: 'muted' }, 'Noch keine Klasse. Eröffne eine und gib den Klassencode weiter.')));
}
const stateText = (c) => (!c.open ? 'geschlossen' : c.settings.paused ? 'angehalten' : 'offen');
/** Vorschlag: naechstes Semesterende (31. Januar / 31. Juli) */
function semesterEnd(d = new Date()) {
  const y = d.getFullYear();
  const iso = d.toISOString().slice(5, 10);
  return iso <= '01-31' ? `${y}-01-31` : iso <= '07-31' ? `${y}-07-31` : `${y + 1}-01-31`;
}

async function classView() {
  const id = view.id;
  const table = el('div', {}, el('p', { class: 'muted' }, 'Wird geladen …'));
  const head = el('div');
  const m = msg();
  const panel = verbundPanel({ el, button, sure, get, post, show, msg, errText, dialog, tasks: me.verbund ?? [], modi: me.modi ?? [], solutions: !!me.solutions, fehlerArten: me.fehlerArten ?? [], fehlerMax: me.fehlerMax ?? 0, id });
  // Plan v16 T3: Wettkampf der Klasse - alle Teams auf einem Level gegeneinander, Rangliste live
  const raceList = el('div', { class: 'muted' }, 'Kein Wettkampf.');
  const raceLevel = el('select', {}, ...me.levels.filter((l) => l.goals).map((l) => el('option', { value: l.id }, l.title)));
  const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  const drawRace = (race) => {
    if (!race) { raceList.replaceChildren('Kein Wettkampf. Starten: Alle Teams der Klasse auf diesem Level (auch die, die danach öffnen) sehen eine gemeinsame Rangliste.'); return; }
    const lvTitle = me.levels.find((l) => l.id === race.level)?.title ?? race.level;
    raceList.replaceChildren(el('p', {}, `Läuft seit ${mmss(Date.now() - race.start)} · ${lvTitle} · ${race.teams.length} Teams`),
      race.teams.length ? el('ol', { class: 'race-list' }, ...race.teams.map((r) => el('li', {}, el('b', {}, r.code), el('span', {}, r.names.join(', ')),
        el('span', { class: 'race-st' }, r.ms !== null ? `✓ ${mmss(r.ms)}${r.verified ? ' (geprüft)' : ' (gemeldet)'}` : `${r.done} von ${r.total || '?'} Zielen`))))
        : el('p', { class: 'muted' }, 'Noch kein Team auf diesem Level. Die Lernenden öffnen im Spiel unter Esc → Team ein Team.'));
  };
  const race = async (action) => { try { drawRace((await post(`classes/${id}/race`, { action, ...(action === 'start' ? { level: raceLevel.value, ready: false } : {}) })).race); } catch (e) { show(m, errText(e)); } };
  const racePanel = el('details', { class: 'adm-set' }, el('summary', {}, 'Team gegen Team (Wettkampf)'),
    el('div', { class: 'row' }, raceLevel, button('Wettkampf starten', () => race('start')), button('Beenden', () => race('stop'), 'secondary')), raceList,
    el('p', { class: 'muted' }, '«gemeldet» zeigt das Spiel des Teams an; «geprüft» heisst: Der Server hat die Lösung nachgespielt.'));
  const root = frame(el('div', {}, head, m, panel, racePanel, table));
  const levels = me.levels.filter((l) => l.goals);
  let c = null;
  const act = async (fn, text) => { try { const r = await fn(); if (text) show(m, text, true); await load(true); return r; } catch (e) { show(m, errText(e)); return null; } };
  const settings = (s, text) => act(() => post(`classes/${id}/settings`, s), text);
  const load = async (full = false) => {
    try { c = await get(`classes/${id}`); } catch (e) { if (root.isConnected) show(m, errText(e)); return; }
    if (!root.isConnected) return;
    if (full) drawHead();
    drawTable();
    if (racePanel.open || full) race('status');
  };
  const drawHead = () => {
    const toggle = (key, label) => { const i = el('input', { type: 'checkbox', checked: c.settings[key], onchange: () => settings({ [key]: i.checked }, 'Gespeichert.') }); return el('label', { class: 'adm-check' }, i, label); };
    const timer = el('select', { onchange: () => settings({ timer: timer.value }, 'Gespeichert.') }, [['frei', 'Timer: frei wählbar'], ['ein', 'Timer: für alle ein'], ['aus', 'Timer: für alle aus']].map(([v, t]) => el('option', { value: v, selected: c.settings.timer === v }, t)));
    const trip = el('select', { title: 'Kabel, die im Gang auf dem Boden liegen: gelber Ring, Hinweis und Busse CHF 50 je Kabel. «Für alle ein» schaltet auch die Kabelphysik ein.', onchange: () => settings({ stolperfalle: trip.value }, 'Gespeichert.') },
      [['frei', 'Stolperfallen: frei wählbar'], ['ein', 'Stolperfallen: für alle ein'], ['aus', 'Stolperfallen: für alle aus']].map(([v, t]) => el('option', { value: v, selected: (c.settings.stolperfalle ?? 'frei') === v }, t)));
    const until = el('input', { type: 'date', value: c.until, onchange: () => settings({ until: until.value }, 'Gespeichert.') });
    const angriffe = el('select', { onchange: () => settings({ angriffe: angriffe.value }, 'Gespeichert.') }, [['auto', 'Angriffe: automatisch bei schnellem Abschluss + von mir'], ['lehrperson', 'Angriffe: nur von mir'], ['aus', 'Angriffe: aus']].map(([v, t]) => el('option', { value: v, selected: (c.settings.angriffe ?? 'auto') === v }, t)));
    const kind = attackSelect();
    const fkind = faultSelect();
    // Plan v14 C2: Funktionsprofil der Klasse (wie leyoNET): Vorgabe oder fest; «eigene» mit einzelnen Funktionen
    const fs = c.settings.features ?? null;
    const fprof = el('select', { title: 'Welche Funktionen des Spiels die Klasse sieht. Levels, die eine ausgeschaltete Funktion brauchen, sind gesperrt.',
      onchange: () => settings({ features: fprof.value === '' ? null : fprof.value === 'eigene'
        ? { profile: 'eigene', custom: Object.fromEntries(FEATURES.map((x) => [x.id, enabledSet(fs ?? {}).has(x.id)])), fest: !!fs?.fest } : { profile: Number(fprof.value), fest: !!fs?.fest } }, 'Gespeichert.') },
      [['', 'Funktionen: Lernende wählen selbst'], ...PROFILE_LEVELS.map((n) => [String(n), `Funktionen: Stufe ${n} – ${PROFILE_NAMES[n]}`]), ['eigene', 'Funktionen: eigene Auswahl']]
        .map(([v, t]) => el('option', { value: v, selected: String(fs?.profile ?? '') === v }, t)));
    const ffest = el('input', { type: 'checkbox', checked: !!fs?.fest, disabled: !fs, onchange: () => settings({ features: { ...fs, fest: ffest.checked } }, 'Gespeichert.') });
    const fon = enabledSet(fs ?? {});
    const fcustom = fs?.profile === 'eigene' ? el('details', { class: 'adm-feat' }, el('summary', {}, `Funktionen einzeln (${fon.size} von ${FEATURES.length} an)`),
      ...Object.entries(GROUPS).map(([g, name]) => el('div', { class: 'row' }, el('span', { class: 'muted' }, `${name}:`), ...FEATURES.filter((x) => x.group === g).map((x) => {
        const i = el('input', { type: 'checkbox', checked: fon.has(x.id), onchange: () => settings({ features: { ...fs, custom: { ...Object.fromEntries(FEATURES.map((y) => [y.id, fon.has(y.id)])), [x.id]: i.checked } } }, 'Gespeichert.') });
        return el('label', { class: 'adm-check', title: x.hint }, i, x.name);
      })))) : '';
    const featRow = el('div', {}, el('div', { class: 'row' }, fprof, el('label', { class: 'adm-check', title: 'Fest: Die Lernenden können das Profil nicht ändern, gesperrte Levels nimmt auch der Server nicht an.' }, ffest, 'fest (Lernende können es nicht ändern)')), fcustom);
    const open = new Set(c.settings.levels ?? me.levels.map((l) => l.id));
    // Plan v10 E2: eigene Levels freigeben (nur eigene, die gespeichert sind)
    const customRow = el('div', { class: 'row' });
    get('levels').then(({ levels: mine }) => {
      if (!mine.length) { customRow.replaceChildren(el('span', { class: 'muted' }, 'Eigene Levels: noch keine (Menü «Eigene Levels»).')); return; }
      const on = new Set(c.settings.custom ?? []);
      customRow.replaceChildren(el('span', { class: 'muted' }, 'Eigene Levels:'), ...mine.map((x) => {
        const i = el('input', { type: 'checkbox', checked: on.has(x.id), onchange: () => { if (i.checked) on.add(x.id); else on.delete(x.id); settings({ custom: [...on] }, 'Gespeichert. Die Lernenden sehen das Level im Level-Menü (nach dem nächsten Lebenszeichen).'); } });
        return el('label', { class: 'adm-check', title: x.id }, i, x.title);
      }));
    }).catch(() => {});
    const lv = me.levels.map((l) => { const i = el('input', { type: 'checkbox', checked: open.has(l.id), onchange: () => { if (i.checked) open.add(l.id); else open.delete(l.id); settings({ levels: open.size === me.levels.length ? null : [...open] }, 'Gespeichert.'); } }); return el('label', { class: 'adm-check', title: l.buero ? `${l.title} (nur Desktop-App)` : l.title }, i, l.buero ? `${l.id} (Desktop)` : l.id); });
    head.replaceChildren(el('div', { class: 'adm-head' }, el('div', {}, el('button', { class: 'adm-back', onclick: () => { view = { name: 'klassen' }; render(); } }, '← Klassen'), el('h1', {}, c.label),
      el('p', { class: 'muted' }, `${stateText(c)} · Daten werden am ${day(c.deleted)} gelöscht`)), el('div', { class: 'adm-code' }, el('small', {}, 'Klassencode'), el('b', {}, c.code))),
    el('div', { class: 'row' }, button('Klassenstart', () => act(() => post(`classes/${id}/preset`, { preset: 'start' }), 'Die Klasse ist offen.')),
      button('Zwischenstopp', () => act(() => post(`classes/${id}/preset`, { preset: 'stopp' }), 'Alle sind angehalten.'), 'secondary'),
      button('Schluss', () => act(() => post(`classes/${id}/preset`, { preset: 'schluss' }), 'Die Klasse ist geschlossen.'), 'secondary'),
      button('CSV herunterladen', async () => { try { save(`${c.label}.csv`, await get(`classes/${id}/csv`)); } catch (e) { show(m, errText(e)); } }, 'secondary'),
      sure('Klasse löschen', 'Wirklich alles löschen?', async () => { try { await post(`classes/${id}/delete`); view = { name: 'klassen' }; render(); } catch (e) { show(m, errText(e)); } })),
    el('details', { class: 'adm-set' }, el('summary', {}, 'Einstellungen'), el('div', { class: 'row' }, timer, trip, toggle('leaderboard', 'Rangliste für die Klasse (Pseudonyme)'), (() => { const i = el('input', { type: 'checkbox', checked: c.settings.chat !== false, onchange: () => settings({ chat: i.checked }, 'Gespeichert.') }); return el('label', { class: 'adm-check', title: 'Kurze Nachrichten und «Hier!»-Markierungen im eigenen Team. Nur im Speicher des Servers, weg, wenn das Team schliesst.' }, i, 'Team-Chat erlaubt'); })(), (() => { const i = el('input', { type: 'checkbox', checked: c.settings.teams !== false, onchange: () => settings({ teams: i.checked }, 'Gespeichert.') }); return el('label', { class: 'adm-check' }, i, 'Teams erlaubt (bis 4 im selben Rechenzentrum)'); })(), el('label', { class: 'adm-check' }, 'Semesterende ', until)),
      el('div', { class: 'row' }, el('span', { class: 'muted' }, 'Offene Levels:'), ...lv), customRow, el('div', { class: 'row' }, angriffe), featRow),
    // Plan v5 G: Angriff an alle, die gerade spielen
    (c.settings.angriffe ?? 'auto') === 'aus' ? '' : el('div', { class: 'row adm-attack' }, el('span', { class: 'muted' }, 'Angriff (STRIDE):'), kind,
      button('An alle online schicken', () => act(async () => { const r = await post(`classes/${id}/attack`, { kind: kind.value }); show(m, `${attackName(kind.value)} an ${r.count} Personen geschickt. Sie sehen ihn mit dem nächsten Lebenszeichen (bis 15 s).`, true); }), 'secondary'),
      button('Alle Angriffe beenden', () => act(() => post(`classes/${id}/attack`, { kind: null }), 'Angriffe beendet.'), 'secondary')),
    el('div', { class: 'row adm-attack' }, el('span', { class: 'muted' }, 'Störung (Ticket):'), fkind,
      button('An alle online schicken', () => act(async () => { const r = await post(`classes/${id}/fault`, { kind: fkind.value }); show(m, `Störung an ${r.count} Personen geschickt. Sie erscheint als Ticket im Helpdesk (bis 15 s).`, true); }), 'secondary')));
  };
  const goalText = (lv, g) => (g === 'fs' ? 'Fehlersuche üben' : me.levels.find((l) => l.id === lv)?.ziele?.find((z) => z.id === g)?.text ?? `Ziel ${g}`);
  const drawTable = () => {
    if (!c.table.length) { table.replaceChildren(el('p', {}, 'Noch niemand beigetreten. Im Spiel: Esc → Klasse → Code ', el('code', {}, c.code), ' eingeben.')); return; }
    // schnellste bestaetigte Zeit je Level: Heatmap von dort aus
    const keys = levels.flatMap((l) => (l.plan && c.table.some((p) => p.results[`${l.id}+`]) ? [l.id, `${l.id}+`] : [l.id]));
    const best = Object.fromEntries(keys.map((k) => [k, Math.min(...c.table.map((p) => p.results[k]?.best || Infinity))]));
    const cell = (p, k) => {
      const r = p.results[k];
      const now = p.online && p.level && `${p.level}${p.ready ? '+' : ''}` === k;
      const heat = r?.best ? Math.max(0.25, Math.min(1, best[k] / r.best)) : 0;
      const bs = (r?.badges ?? []).map((b) => BADGE_BY_ID.get(b)).filter(Boolean); // Plan v8
      return el('td', { class: `heat ${now ? 'now' : ''}`, style: r ? `--h:${heat.toFixed(2)}` : null,
        title: r ? `${r.count}× gelöst, zuletzt ${day(r.day)}${bs.length ? `\nAbzeichen: ${bs.map((b) => b.name).join(', ')}` : ''}` : null },
        now && p.total ? el('small', {}, `${p.done}/${p.total}`) : null, r ? (r.best ? formatTime(r.best) : '✓') : '',
        bs.length ? el('span', { class: 'adm-badges' }, bs.map((b) => b.icon).join('')) : null);
    };
    // Woran haengt die Klasse? Offenes Ziel der Personen, die gerade spielen (nur Live-Stand, wird nicht gespeichert)
    const stuck = new Map();
    for (const p of c.table) if (p.online && p.level && p.goal && !/^V\d$/.test(p.level)) {
      const k = `${p.level} ${p.goal}`, s = stuck.get(k) ?? { level: p.level, goal: p.goal, names: [], hints: 0 };
      s.names.push(p.name); s.hints += p.hints ?? 0; stuck.set(k, s);
    }
    const top = [...stuck.values()].sort((a, b) => b.names.length - a.names.length || b.hints - a.hints).slice(0, 5);
    table.replaceChildren(top.length ? el('div', { class: 'adm-stuck' }, el('h3', {}, 'Woran die Klasse gerade arbeitet'), el('ul', {}, top.map((s) => el('li', { title: s.names.join(', ') },
      el('b', {}, `${s.names.length} × ${s.level}`), ` ${goalText(s.level, s.goal)}`, s.hints ? el('span', { class: 'muted' }, ` · ${s.hints} ${s.hints === 1 ? 'Hinweis' : 'Hinweise'} geholt`) : '')))) : '',
    el('div', { class: 'adm-scroll' }, el('table', { class: 'adm-table' }, el('thead', {}, el('tr', {}, ['', 'Pseudonym', 'Rang', 'Status', 'Hinweise', 'Angriff', ...keys, 'zuletzt', ''].map((h) => el('th', {}, h)))),
      el('tbody', {}, c.table.map((p) => el('tr', { class: p.locked ? 'locked' : '' },
        el('td', {}, el('i', { class: `dot ${p.online ? 'on' : ''}`, title: p.online ? 'online' : 'nicht online' })), el('td', {}, el('b', {}, p.name)), rankCell(p),
        el('td', {}, p.locked ? 'gesperrt' : p.online ? (p.level ? `${p.level}${p.ready ? ' (fertig aufgebaut)' : ''}${p.since !== null ? ` · ${formatTime(p.since).replace(/\.\d$/, '')}` : ''}` : 'im Menü') : '–'),
        el('td', { title: p.online && p.level && p.goal ? `Offenes Ziel: ${goalText(p.level, p.goal)}` : null }, p.online && p.level && p.hints ? String(p.hints) : '–'),
        attackCell(p), ...keys.map((k) => cell(p, k)), el('td', {}, day(p.day)), el('td', {}, el('button', { class: 'adm-more', 'aria-label': `Aktionen für ${p.name}`, onclick: () => playerDialog(p) }, '⋯'))))))),
    el('p', { class: 'muted' }, `${c.table.filter((p) => p.online).length} von ${c.table.length} online. Zeiten sind vom Server geprüft; dunkler = näher an der Bestzeit. «+» = fertig aufgebaut gestartet. Die Zahl x/y zeigt den laufenden Versuch. Symbole = Abzeichen (Maus darüber: Namen).`));
  };
  /** Plan v8: Rang + XP (abgeleitet aus den vom Server geprueften Ergebnissen, Plan v9: mit Verbundaufgaben) */
  const rankCell = (p) => {
    const xp = xpFrom(p.results) + verbundXp(p.verbundResults);
    const n = [...Object.values(p.results), ...Object.values(p.verbundResults ?? {})].reduce((m, r) => m + (r.badges?.length ?? 0), 0);
    return el('td', { title: `${xp} XP · ${n} Abzeichen` }, rankFor(xp).name);
  };
  /** Angriff: geschickt und/oder laufend (Rueckmeldung des Spiels: wirkt / abgewehrt / kein Ziel; «Bonus» = automatisch) */
  const attackCell = (p) => {
    const s = p.attackState;
    if (!s && !p.attack) return el('td', {}, '');
    const k = s?.kind ?? p.attack;
    return el('td', { class: `adm-att ${s?.effect ?? 'wait'}`, title: s?.auto ? 'automatisch nach schnellem Abschluss' : 'von dir geschickt' },
      `${s?.auto ? 'Bonus · ' : ''}${attackName(k)} · ${s ? EFFECT[s.effect] : 'unterwegs …'}`);
  };
  const playerDialog = (p) => {
    const u = `classes/${id}/players/${p.id}`;
    const out = msg();
    const kind = attackSelect();
    const fkind = faultSelect();
    const run = async (action, text) => { try { const r = await post(u, { action }); show(out, r.code ? `Neuer Code: ${r.code} (gilt ab sofort, der alte nicht mehr)` : text, true); await load(); } catch (e) { show(out, errText(e)); } };
    const d = dialog(p.name, el('div', { class: 'row' }, button('Live zuschauen', () => { d.close(); observe(p); }), p.locked ? button('Freigeben', () => run('unlock', 'Freigegeben.'), 'secondary') : button('Sperren', () => run('lock', 'Gesperrt.'), 'secondary'),
      button('Lauf beenden', () => run('close', 'Der laufende Versuch zählt nicht mehr.'), 'secondary'), button('Neuer Code', () => run('code'), 'secondary'),
      sure('Löschen', 'Wirklich löschen?', async () => { await run('delete', 'Gelöscht.'); d.close(); })),
    ...((c.settings.angriffe ?? 'auto') === 'aus' ? [] : [el('div', { class: 'row' }, kind,
      button('Angriff schicken', async () => { try { await post(u, { action: 'attack', kind: kind.value }); show(out, `${attackName(kind.value)} geschickt.`, true); await load(); } catch (e) { show(out, errText(e)); } }, 'secondary'),
      ...(p.attack ? [button('Angriff beenden', async () => { try { await post(u, { action: 'attack', kind: null }); show(out, 'Beendet.', true); await load(); } catch (e) { show(out, errText(e)); } }, 'secondary')] : []))]),
    el('div', { class: 'row' }, fkind, button('Störung schicken', async () => { try { await post(u, { action: 'fault', kind: fkind.value }); show(out, 'Störung geschickt – sie kommt als Ticket ins Helpdesk.', true); } catch (e) { show(out, errText(e)); } }, 'secondary')),
    el('p', { class: 'muted' }, '«Neuer Code» hilft, wenn jemand den eigenen Code verloren hat. Beim Zuschauen sieht die Person einen Hinweis.'), out);
  };
  const observe = (p) => {
    const canvas = el('canvas');
    const info = el('p', { class: 'muted' }, 'Verbindung wird aufgebaut …');
    const d = dialog(`${p.name} · live`, info, el('div', { class: 'plan-box adm-plan' }, canvas));
    let on = true;
    d.box.onclosed = () => { on = false; };
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const tick = async () => {
      if (!on) return;
      try {
        const r = await post(`classes/${id}/players/${p.id}`, { action: 'observe' });
        info.textContent = !r.online ? 'Nicht online.' : r.plan ? `${r.level ?? ''} · ${r.done} von ${r.total} Zielen · Stand vor ${Math.round(r.age / 1000)} s` : 'Wartet auf den nächsten Stand (bis 15 s) …';
        if (r.plan) {
          const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio, 2);
          canvas.width = w * dpr;
          canvas.height = h * dpr;
          const g = canvas.getContext('2d');
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          const plan = planModel(r.plan);
          drawPlan(g, plan, fitView(plan, w, h), { w, h, theme: dark.matches ? THEME.dark : THEME.light, empty: 'Noch nichts gebaut.' });
        }
      } catch (e) { info.textContent = ERR[e.message] ? errText(e) : 'Der Stand lässt sich nicht anzeigen.'; }
      setTimeout(tick, 3000);
    };
    tick();
  };
  await load(true);
  poll = setInterval(() => { if (!document.hidden && root.isConnected) load(); }, 5000);
}
function save(name, text) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: name.replace(/[^\p{L}\p{N}._-]/gu, '_') });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- Konten ----------
async function accountsView() {
  loading();
  let list;
  try { list = (await get('accounts')).accounts; } catch (e) { frame(el('p', {}, errText(e))); return; }
  const user = field('Kürzel der Lehrperson (kein voller Name)', { maxlength: '20', autocapitalize: 'none' });
  const m = msg();
  const invite = (r) => dialog(`Einladung für ${r.user}`, el('p', {}, 'Gib die Einladung persönlich weiter. Sie gilt 7 Tage, einmal, und erscheint nur jetzt. Einrichten unter /admin.html → «Ich habe eine Einladung».'), el('p', { class: 'code-big' }, r.invite));
  const act = async (fn) => { try { const r = await fn(); await accountsView(); if (r.invite) invite(r); } catch (e) { show(m, errText(e)); } };
  frame(el('div', {}, el('h1', {}, 'Konten'), el('form', { class: 'adm-new', onsubmit: (e) => { e.preventDefault(); act(() => post('accounts', { user: user.input.value.trim().toLowerCase() })); } }, user.root, el('button', { class: 'btn' }, 'Konto anlegen')), m,
    el('table', { class: 'adm-table' }, el('thead', {}, el('tr', {}, ['Kürzel', 'Rolle', 'Zustand', 'Klassen', 'letzte Anmeldung', ''].map((h) => el('th', {}, h)))), el('tbody', {}, list.map((a) => el('tr', {}, el('td', {}, el('b', {}, a.user)),
      el('td', {}, a.role === 'admin' ? 'Admin' : 'Lehrperson'), el('td', {}, a.active ? 'aktiv' : `eingeladen bis ${day(a.inviteUntil)}`), el('td', {}, String(a.classes)), el('td', {}, day(a.last)),
      el('td', {}, a.role === 'admin' ? null : el('div', { class: 'row' }, sure('Zurücksetzen', 'Neu einladen?', () => act(() => post(`accounts/${a.id}/reset`))), sure('Löschen', 'Wirklich löschen?', () => act(() => post(`accounts/${a.id}/delete`)))))))))));
}

// ---------- Statistik ----------
async function statsView() {
  loading();
  const root = frame(el('div'));
  const load = async () => {
    try { const d = await get('stats'); if (root.isConnected) root.replaceChildren(statsPanel({ el, formatTime, day }, d)); } catch (e) { if (root.isConnected && !root.childElementCount) root.replaceChildren(el('p', {}, errText(e))); }
  };
  await load();
  poll = setInterval(() => { if (!document.hidden && root.isConnected && !root.contains(document.activeElement) && !root.querySelector('.st-col:hover')) load(); }, 30_000);
}

// ---------- Protokoll ----------
const ACTION = { login: 'Anmeldung', 'login.recovery': 'Anmeldung mit Wiederherstellungscode', 'account.activated': 'Zugang eingerichtet', 'account.create': 'Konto angelegt', 'account.reset': 'Konto zurückgesetzt', 'account.delete': 'Konto gelöscht',
  'class.create': 'Klasse eröffnet', 'class.settings': 'Klasse eingestellt', 'class.start': 'Klassenstart', 'class.stopp': 'Zwischenstopp', 'class.schluss': 'Schluss', 'class.delete': 'Klasse gelöscht', 'class.expired': 'Klasse abgelaufen, gelöscht', 'class.csv': 'CSV heruntergeladen',
  'player.lock': 'gesperrt', 'player.unlock': 'freigegeben', 'player.close': 'Lauf beendet', 'player.delete': 'Pseudonym gelöscht', 'player.code': 'neuer Code', 'player.observe': 'live zugeschaut', 'player.attack': 'Angriff geschickt', 'player.attackStop': 'Angriff beendet', 'class.attack': 'Angriff an alle', 'player.fault': 'Störung geschickt', 'class.teams': 'Teams', 'class.race': 'Wettkampf gestartet', 'class.raceStop': 'Wettkampf beendet', 'class.fault': 'Störung an alle', 'class.attackStop': 'Angriffe beendet', 'verbund.open': 'Verbundaufgabe freigegeben', 'verbund.close': 'Verbundaufgabe geschlossen', 'verbund.reopen': 'Verbundaufgabe wieder geöffnet', 'verbund.end': 'Verbundaufgabe beendet', 'verbund.abnahme': 'Verbund-Abnahme', 'admin.reset': 'Admin zurückgesetzt' };
async function auditView() {
  loading();
  try {
    const { audit } = await get('audit');
    frame(el('div', {}, el('h1', {}, 'Protokoll'), el('p', { class: 'muted' }, 'Wer hat wann was getan. Wird nach zwei Jahren gelöscht.'), el('table', { class: 'adm-table' }, el('thead', {}, el('tr', {}, ['Zeit', 'Konto', 'Aktion', 'Betrifft'].map((h) => el('th', {}, h)))),
      el('tbody', {}, audit.map((r) => el('tr', {}, el('td', {}, new Date(r.t).toLocaleString('de-CH')), el('td', {}, r.who), el('td', {}, ACTION[r.action] ?? r.action), el('td', {}, r.target)))))));
  } catch (e) { frame(el('p', {}, errText(e))); }
}

// ---------- Erste Schritte ----------
function helpView() {
  frame(el('div', { class: 'ui-doc' }, el('h1', {}, 'Erste Schritte'), el('ol', {}, ['Klasse eröffnen: nur eine Bezeichnung wie INF22a, dazu das Semesterende.', 'Den Klassencode an die Wand schreiben. Die Lernenden öffnen das Spiel: Esc → Klasse → Code eingeben.',
    'Jede Person bekommt ein Pseudonym und einen eigenen Code. Notiere auf Papier oder in deiner eigenen Liste, wer welches Pseudonym hat – der Server erfährt es nie.',
    'Klassenstart öffnet die Klasse, Zwischenstopp hält alle an, Schluss beendet die Lektion.', 'Die Tabelle zeigt geprüfte Zeiten. Über ⋯ kannst du live zuschauen, sperren, einen neuen Code geben oder löschen.'].map((t) => el('li', {}, t))),
  el('h3', {}, 'Verbundaufgaben'), el('ol', {}, ['In der Klasse eine der fünf Aufgaben (★ bis ★★★★★) freigeben. Wer den Klassencode eingegeben hat, sieht sie sofort im Spiel (Taste J).', 'Jeder Platz bekommt einen Standort mit eigenen Adressen; abgeschriebene Konfigurationen funktionieren nicht.',
    'Das Dashboard auf den Beamer legen: Der Server spielt jeden Standort nach und setzt den ganzen Verbund zusammen. Grün wird nur, was wirklich läuft.', '«Abnahme starten» prüft alle Anforderungen frisch und hält das Ergebnis fest (auch im CSV). Ein Klick auf einen Standort zeigt Ziele, Netzplan und Musterlösung.'].map((t) => el('li', {}, t))),
  el('h3', {}, 'Angriffe (STRIDE)'), el('p', {}, 'Über der Tabelle schickst du einen Angriff an alle, die gerade spielen, über ⋯ an eine Person: ARP-Spoofing (S), falscher DHCP-Server (T), Portscan (I), SYN-Flood (D), SSH-Passwort raten (E). Er läuft nur in der Simulation im Spiel und zählt nicht für die Ziele. Die Spalte «Angriff» zeigt, ob er wirkt oder abgewehrt ist. In den Einstellungen: «automatisch» greift zusätzlich an, wer ein Level in unter 10 Minuten schafft (Bonus); «nur von mir» schaltet das ab; «aus» schaltet alle Angriffe ab.'),
  el('h3', {}, 'Störungen (Tickets)'), el('p', {}, 'Eine Störung trifft den Aufbau der Person: ein Kabel wird defekt, ein Stromkabel rutscht heraus, ein Switch-Port wird abgeschaltet oder ein Webdienst stoppt. Sie kommt als Ticket ins Helpdesk am Notebook und schliesst sich, sobald der Fehler behoben ist. Im Level 12 (Betrieb) kommen Störungen auch von selbst, und laufende Dienste bringen Geld.'),
  el('h3', {}, 'Teams'), el('p', {}, 'Bis zu 4 Personen bauen im selben Rechenzentrum (Spiel: Esc → Team). Wer ein Team öffnet, bekommt einen Code; in der Klasse sehen die anderen offene Teams in einer Liste. Ein geschafftes Level zählt für alle im Team, aber ohne Bestzeit. In den Einstellungen lassen sich Teams pro Klasse ausschalten.'),
  el('h3', {}, 'Was geprüft ist'), el('p', {}, 'Ein Level zählt erst, wenn der Server die Spielschritte im selben Simulator nachgespielt hat; auch die Zeit misst der Server. Die Anzeige x/y des laufenden Versuchs meldet dagegen das Spiel selbst.'),
  el('h3', {}, 'Statistik'), el('p', {}, 'Zahlen zu Spielern, Levels und Verbundaufgaben deiner Klassen. Der Admin sieht zusätzlich Spielstarts und Summen des ganzen Servers. Wer ohne Klasse spielt, wird nur als Spielstart gezählt.'),
  el('h3', {}, 'Datenschutz'), el('p', {}, 'Keine Namen, keine E-Mail-Adressen, keine IP-Adressen. Trage auch in Bezeichnungen keine Personennamen ein. Alles wird drei Monate nach dem Semesterende gelöscht.'),
  el('p', { class: 'muted' }, `Du hast noch ${me.recovery} Wiederherstellungscodes.`)));
}

start();
