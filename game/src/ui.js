import * as THREE from 'three';
import { CHANGES, DATENSCHUTZ, IMPRESSUM, LINKS, UEBER, VERSION } from './info.js';
import { LEVEL_COUNT } from './levels.js';
import { drawPlan, fitView, planModel, THEME } from './netplan.js';
import { formatTime } from './timer.js';
import { starsFor } from './levelcheck.js';
import { errorText } from './classroom.js';
import { CABLE_LABEL_MAX, LABEL_MAX } from './kern.js';
import { BADGES, BADGE_BY_ID, RANKS } from './awards.js';
import QUELLEN from './herkunft.json'; // erzeugt von scripts/herkunft-bot.mjs
import favicon from '../../vendor/leyonet/branding/favicon.svg?url';
import { logoEl } from './logo.js';
import { CODES, drawScope, scopeTrace } from './oszi.js'; // Plan v17 K6
import { ticketView } from './tickets.js';
import { hausplanView } from './hausplan-ui.js';
import { officeManifest, roomManifest } from './site.js';
import { ANLEITUNG, kaufliste } from './anleitung.js';
import { rich } from './menus.js';
import { el } from './dom.js';
import { coveragePlan } from './coverage.js'; // Plan v14 C6b
import { LeyoosSitzung } from './leyoos-adapter.js'; // leyoOS-Weboberflaeche im Notebook-Browser

// Bedienoberflaeche (Plan v2): Notebook-Fenster (Netzwerk / Terminal / Konsole), Shop + Inventar,
// Level-Menue, Bildschirm-Texturen der Notebooks. Alles spricht nur ueber Kern-Intents
// (docs/SCENARIO_API.md) - Ergebnisse (IP, Ping, CLI) kommen vom leyoNET-Kern.

// Styles: src/style.css (Designsystem)
const POWER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 3v8"/><path d="M6.3 7.2a8 8 0 1 0 11.4 0"/></svg>';

/** Sterne-Zeiten eines eigenen Levels: ★★★/★★/★ je nach Zeit, mit der Schwelle fuer den naechsten Stern */
function starsBox(sterne, ms) {
  const n = starsFor(sterne, ms);
  const next = n < 3 ? sterne[2 - n] : null;
  return el('div', { class: 'stars' }, el('b', { 'aria-label': `${n} von 3 Sternen` }, '★'.repeat(n) + '☆'.repeat(3 - n)),
    el('span', {}, n === 3 ? 'Alle drei Sterne!' : `${n + 1}. Stern: unter ${formatTime(next * 1000)}`));
}

export { el }; // Plan v14 C1: liegt in dom.js (ohne Three/Assets, auch in Node-Tests nutzbar)

/** Terminal-Baustein: Ausgabe + Eingabezeile mit Prompt, Verlauf (Pfeil hoch/runter). */
function terminal({ prompt = '> ', onLine, secret = () => false, onTab = null, title = 'Terminal' }) {
  const out = el('pre');
  const pr = el('span', {}, prompt);
  const input = el('input', { spellcheck: 'false', autocomplete: 'off' });
  const hist = [];
  let hi = 0;
  input.addEventListener('keydown', async (e) => {
    if (e.key !== 'Escape') e.stopPropagation(); // Tippen bewegt nicht die Figur; Esc schliesst das Fenster
    if (e.key === 'ArrowUp' && hist.length) { hi = Math.max(0, hi - 1); input.value = hist[hi]; e.preventDefault(); }
    if (e.key === 'ArrowDown') { hi = Math.min(hist.length, hi + 1); input.value = hist[hi] ?? ''; e.preventDefault(); }
    if (e.key === 'Tab') {
      e.preventDefault(); // Fokus bleibt in der Eingabe
      const done = onTab ? await onTab(input.value) : null;
      if (done) input.value = done;
      return;
    }
    if (e.key !== 'Enter') return;
    const line = input.value;
    input.value = '';
    const hidden = secret();
    print(`${pr.textContent}${hidden ? '' : line}`);
    if (line.trim() && !hidden) { hist.push(line); hi = hist.length; }
    await onLine(line);
  });
  function print(...lines) {
    out.textContent += `${lines.join('\n')}\n`;
    out.scrollTop = out.scrollHeight;
  }
  // Touch (iPad): Bildschirmtastatur hat weder Tab noch Pfeile
  const key = (label, k) => el('button', { onclick: (e) => { e.stopPropagation(); input.focus(); input.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); } }, label);
  const bar = el('div', { class: 'bar' }, el('i'), el('i'), el('i'), el('span', {}, title),
    el('div', { class: 'keys' }, key('Tab', 'Tab'), key('↑', 'ArrowUp'), key('↓', 'ArrowDown')));
  const root = el('div', { class: 'ui-term', onclick: () => input.focus() }, bar, out, el('div', { class: 'in' }, pr, input));
  return { root, print, input, setPrompt: (p) => { pr.textContent = p; input.type = secret() ? 'password' : 'text'; },
    clear: () => { out.textContent = ''; } };
}

/** Plan v16 T3: Rangliste eines Wettkampfs (Spiel und Admin-Board) */
export function raceTable(race) {
  const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  return el('ol', { class: 'race-list' }, ...race.teams.map((r) => el('li', { class: r.me ? 'me' : '' },
    el('b', {}, `${r.code}${r.me ? ' (ihr)' : ''}`), el('span', {}, r.names.join(', ')),
    el('span', { class: 'race-st' }, r.ms !== null ? `✓ ${mmss(r.ms)}${r.verified ? ' geprüft' : ''}` : `${r.done} von ${r.total || '?'}`))));
}

/** Plan v16 T2: eine Chat-Zeile (Text nur als Text, nie als HTML) */
/** leyoNET 1.23: Sicherheitsverfahren eines WLANs (IEEE 802.11-2020 §12) */
const WLAN_SEC = { open: 'offen', wpa2: 'WPA2-Personal', wpa3: 'WPA3-Personal (SAE)', 'wpa2-enterprise': 'WPA2-Enterprise (802.1X)', 'wpa3-enterprise': 'WPA3-Enterprise (802.1X)' };

export function chatLine(m, colors) {
  return el('div', { class: 'chat-line' }, el('b', { style: `color:${colors[m.color % colors.length]}` }, m.name),
    el('span', {}, m.ping ? `📍 ${m.text || 'Hier!'}` : m.text));
}

export class GameUI {
  /** kern(): aktueller Kern, state(): aktueller Kern-Zustand, level(): aktives Level, onClose(), onLevel(id) */
  constructor({ kern, state, level, levels, onOpen, onClose, onLevel, selected, onSelectItem, levelOpen = () => true, codeOpen = () => true, onLocked = () => {}, onHome = null, guide = null, settings, flash = null, versionBlock = () => null, onVersionBlock = null, featureBlock = () => null, featureOn = () => true }) {
    Object.assign(this, { kern, state, level, levels, onOpen, onClose, onLevel, selected, onSelectItem, levelOpen, codeOpen, onLocked, onHome, guide, settings, flash, versionBlock, onVersionBlock, featureBlock, featureOn });
    this.overlay = null;
    this.screens = new Map(); // GLB-Node -> { mesh, canvas, tex }
  }

  get open() { return !!this.overlay; }

  _show(win) {
    this.close(true);
    this.overlay = el('div', { class: 'ui-overlay', onmousedown: (e) => { if (e.target === this.overlay) this.close(); } }, win);
    document.body.append(this.overlay);
    this.onOpen?.();
  }

  close(silent = false) {
    if (!this.overlay) return;
    this.overlay.remove();
    this.overlay = null;
    this.openedBy = null; // Taste, die das Fenster geoeffnet hat (dieselbe schliesst es)
    this._renderPlan = null;
    this.chatRefresh = null;
    this.onceClosed?.();
    this.onceClosed = null;
    if (!silent) this.onClose?.();
  }

  _win(title, tabs, { icon = '•', sub = '', onBack = null, backLabel = 'Zurück' } = {}) {
    // Zurueck immer oben links im Kopf (nicht am Ende langer Seiten)
    const backBtn = onBack ? el('button', { class: 'ui-back', onclick: () => onBack(), title: backLabel }, '← ', el('span', {}, backLabel)) : '';
    const head = el('div', { class: 'ui-head' }, backBtn, el('div', { class: 'icon' }, icon === 'ly' ? el('img', { src: favicon, alt: '' }) : icon),
      el('div', {}, el('div', { class: 't' }, title), sub ? el('div', { class: 's' }, sub) : ''), el('span', { class: 'sp' }),
      el('button', { class: 'ui-close', onclick: () => this.close(), title: 'Schliessen (Esc)' }, '✕'));
    const bar = el('div', { class: 'ui-tabs' });
    const body = el('div', { class: 'ui-body' });
    const win = el('div', { class: 'ui-win' }, head, bar, body);
    let current = null;
    const select = (name) => {
      current = name;
      for (const b of bar.children) b.classList.toggle('on', b.dataset.tab === name);
      body.replaceChildren(tabs[name]());
      // Fokus erst nach dem ausloesenden Tastendruck (sonst landet z.B. das "e" von E im IP-Feld)
      // Touch: kein Auto-Fokus, sonst springt die Bildschirmtastatur auf
      if (!document.documentElement.classList.contains('touch')) requestAnimationFrame(() => setTimeout(() => body.querySelector('input:not([type=checkbox], [type=radio], [type=file])')?.focus(), 0));
    };
    for (const name of Object.keys(tabs)) {
      const b = el('button', { onclick: () => select(name) }, name);
      b.dataset.tab = name;
      bar.append(b);
    }
    if (Object.keys(tabs).length < 2) bar.style.display = 'none';
    return { win, select, current: () => current };
  }

  // ---------- Notebook ----------
  async openNotebook(nb, label = nb.toUpperCase()) {
    const kern = this.kern();
    const info = await kern.send({ action: 'device_info', device: nb });
    if (info.power === 'off') return this._bootScreen(nb, label);
    const tabs = {
      Netzwerk: () => this._netTab(nb, info),
      Terminal: () => this._termTab(nb),
      Browser: () => this._browserTab(nb),
      Konsole: () => this._consoleTab(nb),
      Sicherheit: () => this._secTab(nb, info),
    };
    if ((info.cas?.length || info.trusted?.length) && this.featureOn('sec.pki')) tabs.Zertifikate = () => this._trustTab(nb, info); // leyoNET 1.23: Trust Store
    if (info.wifi) tabs.WLAN = () => this._wifiTab(nb, info); // Plan v14 C6
    if ((info.bt || info.ble) && this.featureOn('net.bluetooth')) tabs.Bluetooth = () => this._btTab(nb, info); // leyoNET 1.24
    if (info.vpn?.avail && this.featureOn('net.vpn')) tabs.VPN = () => this._vpnTab(nb, info); // leyoNET 1.23: Remote-Access-VPN
    if (info.printers?.length) tabs.Drucken = () => this._printTab(nb, info); // Plan v17 K5
    // Plan v5 I/J: Helpdesk (Tickets), sobald es Tickets gibt oder das Level Betrieb hat; Monitoring nur im Betrieb
    const st = this.state();
    if (st?.betrieb || st?.tickets?.length) tabs.Tickets = () => this._opsTab('helpdesk'); // Plan v14 C1: Ticketsystem
    if (st?.betrieb) tabs.Monitoring = () => this._opsTab('monitoring');
    if (st?.haus && this.featureOn('infra.hausplan')) tabs.Hausplan = () => this._opsTab('hausplan'); // Plan v14 C3b
    // Plan v13 B4: Desktop-PC am Arbeitsplatz - gleiche Reiter, aber immer an (kein Herunterfahren)
    const pc = /^pc\d/.test(nb);
    const kind = pc ? 'Desktop-PC' : 'Notebook';
    const w = this._win(label, tabs, { icon: pc ? 'PC' : 'NB', sub: (info.ip || info.lease?.ip) ? `${kind} · ${info.ip || info.lease.ip}${info.dhcp ? ' (DHCP)' : ''}` : `${kind} · noch keine IP` });
    if (pc) { this._show(w.win); w.select('Netzwerk'); return; }
    // Herunterfahren
    const off = el('button', { class: 'pwr-btn', title: 'Herunterfahren', onclick: async () => {
      await this.kern().send({ action: 'power', device: nb, on: false });
      this.drawScreens();
      this._bootScreen(nb, label);
    } });
    off.innerHTML = POWER_SVG;
    w.win.querySelector('.ui-head .sp').after(off);
    this._show(w.win);
    w.select('Netzwerk');
  }

  // ---------- Server (Plan v5 D) ----------
  /** Server im Rack: Netzwerk (IP/Maske/Gateway), Webserver (Seiten), Load Balancer (Verteilung auf Webserver) */
  async openServer(srv) {
    const label = srv.toUpperCase();
    const info = await this.kern().send({ action: 'device_info', device: srv });
    if (info.type === 'reject') return;
    if (info.power === 'off') {
      const w = this._win(label, { Server: () => el('div', { class: 'boot' }, el('div', {}, el('div', { class: 't' }, `${label} hat keinen Strom`),
        el('div', { class: 's' }, 'Stromkabel von einer PDU-Steckdose (hinten im Rack) an das Netzteil PSU des Servers stecken.'))) }, { icon: 'SRV', sub: 'Server · aus' });
      this._show(w.win);
      w.select('Server');
      return;
    }
    const tabs = {
      Netzwerk: () => this._netTab(srv, info),
      Webserver: () => this._webTab(srv, info),
      ...(this.featureOn('sec.pki') ? { Zertifikate: () => this._certTab(srv, info) } : {}), // leyoNET 1.23: CA, HTTPS
      'Load Balancer': () => this._lbTab(srv, info),
      ...(this.featureOn('net.redundanz') ? { 'Reverse Proxy': () => this._proxyTab(srv, info) } : {}), // leyoNET 1.23
      Speicher: () => this._diskTab(srv, info),
      Dienste: () => this._svcTab(srv, info),
      DNS: () => this._dnsTab(srv, info),
      Telefonanlage: () => this._sipTab(srv, info), // Plan v14 C4
      Sicherung: () => this._backupTab(srv, info),
      Sicherheit: () => this._secTab(srv, info),
    };
    const w = this._win(label, tabs, { icon: 'SRV', sub: `Server · NIC1 ${info.ip || 'noch keine IP'}` });
    this._show(w.win);
    w.select('Netzwerk');
  }

  // ---------- Plan v14 C6: WLAN ----------
  /** Notebook: WLAN-Profil (SSID aus den Netzen in Reichweite, WPA2-Schluessel), Verbindung, Signal */
  _wifiTab(nb, info) {
    const w = info.wifi;
    const ssid = el('input', { value: w.ssid, placeholder: 'SSID', spellcheck: 'false', list: `nets-${nb}` });
    const pw = el('input', { type: 'password', placeholder: w.saved ? '(gespeichert – leer lassen = unverändert)' : 'WPA2/WPA3-Schlüssel (8–63 Zeichen, leer = offen)' });
    // leyoNET 1.23: Enterprise (802.1X) - eigene Anmeldung mit Benutzer und Passwort, geprueft beim RADIUS-Server
    const user = el('input', { value: w.user ?? '', placeholder: 'Benutzer (nur bei Enterprise)', spellcheck: 'false', autocomplete: 'off' });
    for (const i of [ssid, pw, user]) i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    const msg = el('div', { class: 'ui-msg' });
    const status = el('div', { class: 'lead' });
    const secOf = (name) => w.nets.find((n) => n.ssid === name)?.security ?? null;
    const userRow = el('label', { class: 'field' }, el('span', {}, 'Benutzer'), user);
    const syncUser = () => { const ent = /enterprise/.test(secOf(ssid.value.trim()) ?? '') || !!user.value; userRow.style.display = ent ? '' : 'none'; };
    ssid.addEventListener('input', syncUser);
    const show = (x) => {
      const ent = /enterprise/.test(x.security ?? '');
      status.textContent = x.ap ? `Verbunden mit «${x.ssid}» über ${x.ap.id.toUpperCase()} – Signal ${x.ap.signal} %${x.security ? ` · ${WLAN_SEC[x.security]}` : ''}`
        : x.why === 'radiusReject' ? `«${x.ssid}»: Der RADIUS-Server lehnt die Anmeldung ab (Access-Reject) – Benutzer oder Passwort stimmen nicht.`
        : x.wrongKey ? (ent ? `«${x.ssid}» ist ein Enterprise-WLAN: Benutzer und Passwort eingeben (802.1X).` : `«${x.ssid}»: Anmeldung abgelehnt – der Schlüssel stimmt nicht.`)
        : x.ssid ? `«${x.ssid}» nicht verbunden: kein Access Point in Reichweite strahlt es aus, falscher Schlüssel, oder ein Kabel steckt (Kabel hat Vorrang).` : 'WLAN aus.';
    };
    show(w);
    const go = async (on) => {
      const r = await this.kern().send({ action: 'wifi', device: nb, ssid: on ? ssid.value.trim() : '', user: on ? user.value.trim() : '',
        password: pw.value || (on && w.saved && ssid.value.trim() === w.ssid ? undefined : '') });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? 'Gespeichert.' : r.reason;
      if (r.wifi) show(r.wifi);
    };
    const field = (lab, input) => el('label', { class: 'field' }, el('span', {}, lab), input);
    syncUser();
    return el('div', { class: 'ui-form ops' }, status,
      el('h4', {}, 'Netze in Reichweite'),
      w.nets.length ? el('table', { class: 'mon' }, el('tbody', {}, ...w.nets.map((n) => el('tr', { style: 'cursor:pointer', onclick: () => { ssid.value = n.ssid; syncUser(); } },
        el('td', { class: 'mono' }, n.ssid), el('td', {}, n.security === 'open' ? '🔓 offen' : `🔒 ${WLAN_SEC[n.security] ?? n.security}`), el('td', {}, `${n.signal} %`)))))
        : el('div', { class: 'lead' }, 'Keine – hier strahlt kein Access Point (Strom per PoE? beim Controller? WLAN-Profil angelegt?).'),
      el('datalist', { id: `nets-${nb}` }, ...w.nets.map((n) => el('option', { value: n.ssid }))),
      field('SSID', ssid), userRow, field('Schlüssel / Passwort', pw),
      el('div', {}, el('button', { class: 'btn', onclick: () => go(true) }, 'Verbinden'), ' ', el('button', { class: 'btn', onclick: () => go(false) }, 'WLAN aus')), msg);
  }

  /** Access Point an der Decke: Strom (PoE), Beitritt beim Controller (CAPWAP), Netze */
  async openAp(ap) {
    const info = await this.kern().send({ action: 'device_info', device: ap });
    if (info.type === 'reject') return;
    const a = info.ap;
    const phase = { run: 'in Betrieb (Run)', join: 'Beitritt (Join)', configure: 'erhält Konfiguration', discovery: 'sucht den Controller (Discovery)', idle: 'ohne Adresse', down: 'Controller weg – arbeitet mit der letzten Konfiguration weiter' }[a.phase] ?? a.phase;
    const why = !a.poe.powered ? ({ noCable: 'Kein Kabel: Der Montagepunkt ist am Patchpanel nicht auf einen Switch gepatcht.', noSource: 'Das Kabel endet nicht an einem PoE-Switch.',
      portOff: 'Am Switch-Port ist PoE aus (power inline never) oder der Port ist shutdown.', classTooHigh: 'Der Switch liefert für Klasse 4 (30 W) zu wenig.', budget: 'Das PoE-Budget des Switches ist aufgebraucht.' }[a.poe.reason] ?? '') : '';
    const row = (k, v) => el('tr', {}, el('td', {}, k), el('td', {}, v));
    const tab = () => el('div', { class: 'ui-form ops' },
      el('div', { class: 'lead' }, 'Ein verwalteter Access Point holt seine Funknetze vom WLAN-Controller (CAPWAP, RFC 5415). Die Adresse des Controllers kennt er per DHCP-Option 43 (am DHCP-Pool: option 43 ip …) oder er findet ihn per Broadcast im selben Netz.'),
      el('table', { class: 'mon' }, el('tbody', {},
        row('Montagepunkt', a.mount ?? '–'),
        row('Strom (PoE Klasse 4)', a.poe.powered ? `${a.poe.watts} W von ${a.poe.source?.toUpperCase()}` : `kein Strom. ${why}`),
        row('Verwaltungsadresse', a.ip || '– (DHCP)'),
        row('Controller', a.controller ? a.controller.toUpperCase() : 'unbekannt'),
        row('Zustand', a.poe.powered ? phase : 'aus'),
        row('Funknetze (SSID)', a.ssids.length ? a.ssids.join(', ') : 'keine'))));
    const w = this._win(ap.toUpperCase(), { 'Access Point': tab }, { icon: 'AP', sub: `Access Point · ${a.joined ? 'beim Controller' : a.poe.powered ? 'ohne Controller' : 'ohne Strom'}` });
    this._show(w.win);
    w.select('Access Point');
  }

  // ---------- Router / Firewall (leyoNET 1.23) ----------
  /** Weboberflaeche des Routers: Uebersicht (Schnittstellen, Routen) und VPN-Einwahl. Alles Weitere bleibt an der Konsole. */
  async openRouter(rt) {
    const info = await this.kern().send({ action: 'device_info', device: rt });
    if (info.type === 'reject' || !info.router) return;
    const r = info.router;
    const label = rt.toUpperCase();
    const kind = r.kind === 'firewall' ? 'Firewall' : 'Router';
    if (!r.on) {
      const w = this._win(label, { [kind]: () => el('div', { class: 'boot' }, el('div', {}, el('div', { class: 't' }, `${label} hat keinen Strom`),
        el('div', { class: 's' }, 'Stromkabel von einer PDU-Steckdose (hinten im Rack) an das Netzteil PSU stecken.'))) }, { icon: kind === 'Firewall' ? 'FW' : 'RT', sub: `${kind} · aus` });
      this._show(w.win);
      w.select(kind);
      return;
    }
    const overview = () => el('div', { class: 'ui-form ops' },
      el('div', { class: 'lead' }, `Weboberfläche von ${r.hostname}. Adressen, Routen, NAT und Regeln stellst du an der Konsole ein (Konsolkabel oder KVM) – hier siehst du den Stand und richtest die VPN-Einwahl ein.`),
      el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Port', 'Schnittstelle', 'Adresse', 'Kabel'].map((h) => el('th', {}, h)))),
        el('tbody', {}, ...r.ifaces.map((x) => el('tr', {}, el('td', {}, x.port), el('td', {}, x.name), el('td', {}, x.ip ? `${x.ip} / ${x.mask}` : '–'), el('td', {}, x.cable ? '✓' : '–'))))),
      el('h4', {}, 'Statische Routen'),
      r.routes.length ? el('table', { class: 'mon' }, el('tbody', {}, ...r.routes.map((x) => el('tr', {}, el('td', {}, `${x.network} / ${x.mask}`), el('td', {}, `→ ${x.gateway}`)))))
        : el('p', { class: 'muted' }, 'keine'));
    const tabs = { Übersicht: overview, ...(this.featureOn('net.vpn') ? { 'VPN-Einwahl': () => this._raTab(rt, r) } : {}) };
    const pub = r.ifaces.find((x) => x.ip && x.cable)?.ip;
    const w = this._win(label, tabs, { icon: kind === 'Firewall' ? 'FW' : 'RT', sub: `${kind} · ${pub ?? 'noch keine Adresse'}` });
    this._show(w.win);
    w.select('Übersicht');
  }

  /** Remote-Access-VPN (IKEv2/EAP): Adressbereich fuer die Clients, geschuetztes Netz, Zugaenge; eingewaehlte Clients */
  _raTab(rt, r) {
    const v = r.vpn ?? { name: 'Mitarbeiter', pool: '', network: '', users: [] };
    const users = v.users.map((u) => ({ ...u }));
    const msg = el('div', { class: 'ui-msg' });
    const field = (attrs) => { const i = el('input', { spellcheck: 'false', ...attrs }); i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); return i; };
    const name = field({ value: v.name, size: 18 });
    const pool = field({ value: v.pool, size: 18, placeholder: '10.0.9.0/24' });
    const net = field({ value: v.network, size: 18, placeholder: '192.168.1.0/24' });
    const body = el('tbody');
    const draw = () => body.replaceChildren(...users.map((u, k) => el('tr', {},
      el('td', {}, field({ value: u.user, size: 14, placeholder: 'mika', oninput: (e) => { u.user = e.target.value; } })),
      el('td', {}, field({ value: u.pass, size: 14, placeholder: 'Passwort', oninput: (e) => { u.pass = e.target.value; } })),
      el('td', {}, el('button', { class: 'btn secondary', onclick: () => { users.splice(k, 1); draw(); } }, '✕')))));
    draw();
    const send = async (vpn) => {
      const res = await this.kern().send({ action: 'router_vpn', device: rt, vpn });
      msg.className = `ui-msg ${res.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = res.type === 'ack' ? (vpn ? `Gespeichert. Clients wählen sich bei der öffentlichen Adresse von ${rt.toUpperCase()} ein und bekommen eine Adresse aus ${vpn.pool}.` : 'VPN-Einwahl aus.') : res.reason;
    };
    const row = (k, inp, hint) => el('label', { class: 'field' }, el('span', {}, k), inp, hint ? el('small', { class: 'muted' }, hint) : '');
    return el('div', { class: 'ui-form' },
      el('div', { class: 'lead' }, 'VPN-Einwahl (IKEv2 mit Benutzer und Passwort): Mitarbeitende verbinden sich von unterwegs über das Internet. Ihr Gerät bekommt eine Adresse aus dem Bereich '
        + 'und erreicht durch den verschlüsselten Tunnel das geschützte Netz – sonst nichts.'),
      row('Name', name), row('Adressbereich für Clients', pool, 'eigenes Netz, das es sonst nirgends gibt'), row('Geschütztes Netz', net, 'das Firmennetz hinter dem Router'),
      el('h4', {}, 'Zugänge'),
      el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Benutzer', 'Passwort', ''].map((h) => el('th', {}, h)))), body),
      el('div', {}, el('button', { class: 'btn secondary', onclick: () => { if (users.length < 16) { users.push({ user: '', pass: '' }); draw(); } } }, '+ Zugang'), ' ',
        el('button', { class: 'btn', onclick: () => send({ name: name.value, pool: pool.value, network: net.value, users: users.filter((u) => u.user || u.pass) }) }, 'Speichern'), ' ',
        el('button', { class: 'btn secondary', onclick: () => send(null) }, 'Einwahl aus')),
      msg,
      el('h4', {}, 'Eingewählt'),
      r.clients.length ? el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Benutzer', 'Adresse im Tunnel', 'von (öffentlich)'].map((h) => el('th', {}, h)))),
        el('tbody', {}, ...r.clients.map((c) => el('tr', {}, el('td', {}, c.user), el('td', {}, c.address), el('td', {}, c.peer)))))
        : el('p', { class: 'muted' }, 'niemand (Fenster neu öffnen, um den Stand zu sehen)'));
  }

  /** VPN-Client am Notebook: Gateway, Benutzer, Passwort; Zustand des Tunnels */
  _vpnTab(nb, info) {
    const c = info.vpn.client ?? { name: 'Firma', gateway: '', user: '', pass: '' };
    const field = (attrs) => { const i = el('input', { spellcheck: 'false', ...attrs }); i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); return i; };
    const gw = field({ value: c.gateway, size: 18, placeholder: '203.0.113.2' });
    const user = field({ value: c.user, size: 18, autocomplete: 'off' });
    const pass = field({ value: c.pass, size: 18, type: 'password', autocomplete: 'off' });
    const state = el('div', { class: 'ui-msg' });
    const show = (st, client) => {
      if (!client) { state.className = 'ui-msg'; state.textContent = 'Nicht verbunden.'; return; }
      const ok = st?.status === 'up';
      state.className = `ui-msg ${ok ? 'ok' : 'err'}`;
      state.textContent = ok ? `🔒 Verbunden – Adresse im Tunnel ${st.address}, erreichbar: ${st.network}.`
        : st?.error === 'authFailed' ? 'Abgewiesen: Benutzer oder Passwort falsch.'
          : st?.error === 'noAnswer' ? `Keine Antwort von ${client.gateway}: Ist das die öffentliche Adresse des Routers, ist dort die Einwahl eingerichtet und der Weg übers Internet frei?`
            : 'Verbindung wird aufgebaut …';
    };
    show(info.vpn.state, info.vpn.client);
    const apply = async (vpn) => {
      const r = await this.kern().send({ action: 'vpn_client', device: nb, vpn });
      if (r.type !== 'ack') { state.className = 'ui-msg err'; state.textContent = r.reason; return; }
      const i = await this.kern().send({ action: 'device_info', device: nb });
      show(i.vpn?.state, i.vpn?.client);
    };
    return el('div', { class: 'ui-form' },
      el('div', { class: 'lead' }, 'VPN-Verbindung ins Firmennetz (IKEv2): Das Notebook meldet sich mit Benutzer und Passwort beim Router der Firma an und schickt danach alles fürs Firmennetz verschlüsselt durch den Tunnel.'),
      el('label', { class: 'field' }, el('span', {}, 'Gateway (öffentliche Adresse des Routers)'), gw),
      el('label', { class: 'field' }, el('span', {}, 'Benutzer'), user),
      el('label', { class: 'field' }, el('span', {}, 'Passwort'), pass),
      el('div', {}, el('button', { class: 'btn', onclick: () => apply({ name: c.name || 'Firma', gateway: gw.value, user: user.value, pass: pass.value }) }, 'Verbinden'), ' ',
        el('button', { class: 'btn secondary', onclick: () => apply(null) }, 'Trennen')),
      state);
  }

  /** WLAN-Controller im Rack: Verwaltungsadresse, WLANs (Profile), Access Points, Clients */
  async openWlc(wc) {
    const info = await this.kern().send({ action: 'device_info', device: wc });
    if (info.type === 'reject') return;
    const label = wc.toUpperCase();
    if (info.power === 'off') {
      const w = this._win(label, { Controller: () => el('div', { class: 'boot' }, el('div', {}, el('div', { class: 't' }, `${label} hat keinen Strom`),
        el('div', { class: 's' }, 'Stromkabel von einer PDU-Steckdose an das Netzteil PSU stecken.'))) }, { icon: 'WLC', sub: 'WLAN-Controller · aus' });
      this._show(w.win);
      w.select('Controller');
      return;
    }
    const tabs = { Netzwerk: () => this._netTab(wc, info), WLANs: () => this._wlcProfiles(wc, info), 'Access Points': () => this._wlcAps(info), Clients: () => this._wlcClients(info),
      Abdeckung: () => this._coverageTab() }; // Plan v14 C6b: Grundriss mit Funkabdeckung
    const w = this._win(label, tabs, { icon: 'WLC', sub: `WLAN-Controller · MGMT ${info.ip || 'noch keine IP'} · ${info.wlc.aps.filter((a) => a.phase === 'run').length} APs` });
    this._show(w.win);
    w.select(info.ip ? 'WLANs' : 'Netzwerk');
  }

  _wlcProfiles(wc, info) {
    const rows = (info.wlc.config.profiles ?? []).map((p) => ({ ...p }));
    const msg = el('div', { class: 'ui-msg' });
    const body = el('tbody');
    const inp = (p, k, attrs = {}) => {
      const i = el('input', { value: p[k] ?? '', spellcheck: 'false', ...attrs, oninput: (e) => { p[k] = attrs.type === 'number' ? Number(e.target.value) : e.target.value; } });
      i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
      return i;
    };
    const draw = () => body.replaceChildren(...rows.map((p, k) => {
      const band = el('select', { onchange: (e) => { p.band = e.target.value; } }, ...['both', '5', '2.4'].map((b) => el('option', { value: b, ...(p.band === b ? { selected: '' } : {}) }, b === 'both' ? '2.4 + 5 GHz' : `${b} GHz`)));
      // leyoNET 1.23: Sicherheitsverfahren; Enterprise braucht statt Schluessel die Adresse des RADIUS-Servers
      p.security ??= p.password ? 'wpa2' : 'open';
      const ent = /enterprise/.test(p.security);
      const sec = el('select', { onchange: (e) => { p.security = e.target.value; if (/enterprise/.test(p.security)) p.password = ''; else if (p.security === 'open') { p.password = ''; p.radius = ''; } else p.radius = ''; draw(); } },
        ...Object.entries(WLAN_SEC).map(([v, t]) => el('option', { value: v }, t)));
      sec.value = p.security;
      const key = p.security === 'open' ? el('span', { class: 'muted' }, '–') : ent ? inp(p, 'radius', { size: 12, placeholder: 'RADIUS-IP' }) : inp(p, 'password', { type: 'password', size: 10, placeholder: '8–63 Zeichen' });
      const guest = el('input', { type: 'checkbox', title: 'Gäste-Isolation: Clients erreichen nur das Gateway, nicht einander', ...(p.guest ? { checked: '' } : {}), onchange: (e) => { p.guest = e.target.checked; } });
      return el('tr', {}, el('td', {}, String(p.id)), el('td', {}, inp(p, 'name', { size: 8 })), el('td', {}, inp(p, 'ssid', { size: 14 })),
        el('td', {}, sec), el('td', {}, key), el('td', {}, inp(p, 'vlan', { type: 'number', min: 1, max: 4094, style: 'width:4.5em' })),
        el('td', {}, band), el('td', {}, guest), el('td', {}, el('button', { class: 'btn', onclick: () => { rows.splice(k, 1); draw(); } }, '✕')));
    }));
    draw();
    const add = el('button', { class: 'btn', onclick: () => {
      const id = [...Array(16).keys()].map((x) => x + 1).find((x) => !rows.some((p) => p.id === x));
      if (!id) return;
      rows.push({ id, name: `WLAN${id}`, ssid: '', password: '', security: 'wpa2', vlan: 1, band: 'both' });
      draw();
    } }, '+ WLAN');
    const save = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'wlc_config', device: wc, profiles: rows.map((p) => ({ ...p, password: p.password || undefined, radius: p.radius || undefined })), groups: info.wlc.config.groups ?? [], aps: info.wlc.config.aps ?? [] });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? 'Übernommen – die Access Points strahlen die WLANs aus.' : r.reason;
    } }, 'Übernehmen');
    return el('div', { class: 'ui-form ops' },
      el('div', { class: 'lead' }, 'Jedes WLAN (Profil) hat eine SSID, ein Sicherheitsverfahren und ein VLAN: In dieses VLAN schaltet der Access Point den Verkehr seiner Clients (der Switch-Port zum AP muss es als Trunk führen, VLAN 1 geht ungetaggt). '
        + 'Personal (WPA2/WPA3): ein gemeinsamer Schlüssel. Enterprise: Jede Person meldet sich mit eigenem Benutzer an, geprüft vom RADIUS-Server (Server → Sicherheit → RADIUS). Gäste: Clients sehen einander nicht.'),
      el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['ID', 'Profil', 'SSID', 'Sicherheit', 'Schlüssel / RADIUS', 'VLAN', 'Band', 'Gäste', ''].map((h) => el('th', {}, h)))), body),
      el('div', {}, add, ' ', save), msg);
  }

  /** Plan v14 C6b: Grundriss des Bueros mit Funkabdeckung, Access Points und Clients (aktualisiert sich, solange offen) */
  _coverageTab() {
    const wrap = el('div', { class: 'ui-form ops' });
    const pic = el('div', { style: 'overflow:auto;max-width:100%' });
    const legend = el('div', { class: 'lead' }, 'Grün gut · gelb mittel · orange schwach · rot kein Empfang. Blau = Access Point (grau ohne Strom), ',
      'grün = Notebook, rosa = dein Handy; gestrichelt: mit welchem AP ein Client verbunden ist. Wände dämpfen das Signal.');
    const draw = async () => {
      if (!wrap.isConnected && wrap.dataset.drawn) { clearInterval(timer); return; }
      const r = await this.kern().send({ action: 'wifi_aps' });
      if (r.type !== 'ack') return;
      const c = coveragePlan(officeManifest.office?.rooms ?? {}, r.aps, r.clients ?? []);
      c.style.maxWidth = '100%';
      pic.replaceChildren(c);
      wrap.dataset.drawn = '1';
    };
    const timer = setInterval(draw, 1500);
    draw();
    wrap.append(legend, pic);
    return wrap;
  }

  /** Plan v14 C6b: Smartphone - WLAN (mit Roaming), Abdeckung, Tickets, Browser */
  async openHandy() {
    const info = await this.kern().send({ action: 'device_info', device: 'hd1' });
    if (info.type === 'reject' || !info.wifi) return;
    const st = this.state();
    const tabs = { WLAN: () => this._handyWifi(info), Abdeckung: () => this._coverageTab(), ...(info.bt && this.featureOn('net.bluetooth') ? { Bluetooth: () => this._btTab('hd1', info) } : {}) };
    if (st?.tickets?.length || st?.betrieb) tabs.Tickets = () => this._opsTab('helpdesk');
    tabs.Browser = () => this._browserTab('hd1');
    const w = this._win('Handy', tabs, { icon: 'TEL', sub: info.wifi.ap ? `WLAN «${info.wifi.ssid}» · ${info.wifi.ap.id.toUpperCase()} · ${info.wifi.ap.signal} %` : 'kein WLAN' });
    this._show(w.win);
    w.select(st?.tickets?.some((t) => t.solved === null) ? 'Tickets' : 'WLAN');
  }

  _handyWifi(info) {
    const box = this._wifiTab('hd1', info);
    const roam = info.wifi.roam ?? [];
    box.append(el('h4', {}, 'Roaming (Wechsel zwischen Access Points)'),
      roam.length ? el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['#', 'von', 'zu', 'Signal', 'Raum'].map((h) => el('th', {}, h)))),
        el('tbody', {}, ...roam.slice().reverse().map((x) => el('tr', {}, el('td', {}, String(x.n)), el('td', { class: 'mono' }, x.from.toUpperCase()),
          el('td', { class: 'mono' }, x.to.toUpperCase()), el('td', {}, `${x.signal} %`), el('td', {}, x.room)))))
      : el('div', { class: 'lead' }, 'Noch kein Wechsel. Geh mit dem Handy durchs Büro: Es bleibt beim bisherigen Access Point, bis das Signal unter 35 % fällt oder ein anderer deutlich (12 Punkte) stärker ist.'));
    return box;
  }

  _wlcAps(info) {
    const aps = info.wlc.aps;
    const ph = { run: 'Run', join: 'Join', configure: 'Configure', discovery: 'Discovery', idle: '–', down: 'weg' };
    return el('div', { class: 'ui-form ops' },
      aps.length ? el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['AP', 'Adresse', 'Zustand', 'Gruppe', 'WLANs', 'Clients'].map((h) => el('th', {}, h)))),
        el('tbody', {}, ...aps.map((a) => el('tr', {}, el('td', { class: 'mono' }, (a.dc ?? a.name).toUpperCase()), el('td', { class: 'mono' }, a.ip ?? '–'),
          el('td', {}, el('span', { class: `pill ${a.phase === 'run' ? 'up' : 'down'}` }, ph[a.phase] ?? a.phase)), el('td', {}, a.group), el('td', {}, a.ssids.join(', ') || '–'), el('td', {}, String(a.clients))))))
        : el('div', { class: 'lead' }, 'Noch kein Access Point beigetreten. Der AP braucht Strom (PoE), eine Adresse (DHCP) und die Adresse des Controllers (DHCP-Option 43 oder gleiches Netz).'));
  }

  _wlcClients(info) {
    const cl = info.wlc.clients;
    return el('div', { class: 'ui-form ops' },
      cl.length ? el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Gerät', 'MAC', 'Adresse', 'AP', 'SSID', 'VLAN'].map((h) => el('th', {}, h)))),
        el('tbody', {}, ...cl.map((c) => el('tr', {}, el('td', { class: 'mono' }, (c.dc ?? c.name ?? '?').toUpperCase()), el('td', { class: 'mono' }, c.mac), el('td', { class: 'mono' }, c.ip ?? '–'),
          el('td', { class: 'mono' }, (c.apDc ?? c.ap).toUpperCase()), el('td', {}, c.ssid), el('td', {}, String(c.vlan))))))
        : el('div', { class: 'lead' }, 'Keine Clients im WLAN.'));
  }

  /** Plan v14 C4: Telefonanlage (SIP-Registrar und -Proxy) auf dem Server */
  _sipTab(srv, info) {
    const on = el('input', { type: 'checkbox', ...(info.sipServer ? { checked: '' } : {}) });
    const msg = el('div', { class: 'ui-msg' });
    const regs = info.sipRegistrations ?? [];
    const save = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'server_sip', device: srv, enabled: on.checked });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? (on.checked ? 'Telefonanlage läuft – Telefone melden sich an, sobald ihre Anlage auf diese Adresse zeigt.' : 'Telefonanlage aus.') : r.reason;
    } }, 'Übernehmen');
    return el('div', { class: 'ui-form ops' },
      el('div', { class: 'lead' }, 'SIP-Telefonanlage (RFC 3261): Telefone melden ihre Rufnummer hier an (REGISTER), Anrufe laufen über die Anlage, die Sprache (RTP) direkt von Telefon zu Telefon.'),
      el('label', { class: 'check' }, on, el('span', {}, `Telefonanlage auf ${srv.toUpperCase()} (${info.ip || 'noch keine IP'})`)),
      el('div', {}, save), msg,
      el('h4', {}, `Angemeldete Telefone (${regs.length})`),
      regs.length ? el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, el('th', {}, 'Nummer'), el('th', {}, 'Adresse'))),
        el('tbody', {}, ...regs.map((x) => el('tr', {}, el('td', { class: 'mono' }, x.number), el('td', { class: 'mono' }, x.address)))))
        : el('div', { class: 'lead' }, 'Noch kein Telefon angemeldet.'),
      ...(info.sipServer ? this._trunkBox(srv, info) : []));
  }

  /** Plan v17 K7: SIP-Trunk zum Provider (Konto, Durchwahl) und Waehlplan «nach aussen» */
  _trunkBox(srv, info) {
    const t = info.pbx?.trunk ?? {};
    const stop = (i) => { i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); return i; };
    const f = (v, ph, type = 'text') => stop(el('input', { value: v ?? '', placeholder: ph, type, spellcheck: 'false' }));
    const prov = f(t.provider, 'Adresse des SIP-Providers'), user = f(t.user, 'Benutzer'), pw = f(t.password, 'Passwort', 'password'), ddi = f(t.ddi, 'Durchwahl-Präfix, z. B. 0805');
    const plan = f((info.pbx?.dialPlan ?? []).filter((r) => r.action === 'trunk').map((r) => r.pattern).join(' ') || '0.', 'Muster nach aussen, z. B. 0.');
    const msg = el('div', { class: 'ui-msg' });
    const st = info.sipTrunk;
    const state = !t.provider ? 'Kein Trunk eingerichtet: Anrufe bleiben in der Anlage.' : st === 'registered' ? 'Trunk angemeldet – Anrufe nach aussen und von aussen gehen.'
      : st === 'failed' ? 'Anmeldung beim Provider abgelehnt (Benutzer oder Passwort falsch?).' : 'Trunk meldet sich an … (Provider erreichbar? Standardroute, NAT?)';
    const save = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'server_pbx', device: srv, trunk: prov.value.trim() ? { provider: prov.value, user: user.value, password: pw.value, ddi: ddi.value } : null,
        dialPlan: plan.value.split(/\s+/).filter(Boolean).map((pattern) => ({ pattern, action: 'trunk' })) });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? 'Gespeichert – Zustand nach erneutem Öffnen.' : r.reason;
    } }, 'Trunk speichern');
    return [el('h4', {}, 'SIP-Trunk zum Provider'),
      el('div', { class: 'lead' }, 'Über den Trunk telefoniert die Anlage nach aussen: Sie meldet sich mit Benutzer und Passwort beim Provider an (Digest), Anrufe auf Nummern aus dem Wählplan gehen dorthin. Von aussen ist Nebenstelle 201 unter Durchwahl + 201 erreichbar.'),
      el('label', { class: 'field' }, el('span', {}, 'Provider'), prov), el('label', { class: 'field' }, el('span', {}, 'Benutzer'), user), el('label', { class: 'field' }, el('span', {}, 'Passwort'), pw),
      el('label', { class: 'field' }, el('span', {}, 'Durchwahl'), ddi), el('label', { class: 'field' }, el('span', {}, 'Wählplan'), plan),
      el('div', { class: `ui-msg ${st === 'registered' ? 'ok' : t.provider ? 'err' : ''}` }, state), el('div', {}, save), msg];
  }

  /** Plan v14 C4: IP-Telefon - Strom (PoE), Rufnummer und Anlage, Waehlen; Reiter Netzwerk wie am PC */
  async openPhone(ph, name = null) {
    const info = await this.kern().send({ action: 'device_info', device: ph });
    if (info.type === 'reject') return;
    const p = info.phone ?? {};
    const label = name ?? ph.toUpperCase(); // Plan v17 K7: Telefon hinter einer Dose (dose:pp1/11) mit Namen
    if (!p.poe?.powered) {
      const why = { noCable: 'Kein Kabel am Netzwerkanschluss des Telefons.', noSource: 'Das Kabel endet nicht an einem PoE-Switch (normaler Switch, Patchpanel ohne Weiterführung?).',
        portOff: 'Am Switch-Port ist PoE ausgeschaltet (power inline never) oder der Port ist shutdown.', classTooHigh: 'Der Switch liefert für diese PoE-Klasse zu wenig.',
        budget: 'Das PoE-Budget des Switches ist aufgebraucht – Ports mit weniger wichtigen Geräten abschalten (power inline never) oder einen grösseren PoE-Switch nehmen.' }[p.poe?.reason] ?? '';
      const dose = ph.startsWith('dose:') ? ph.slice(5) : null; // Plan v17 K7: Telefon hinter einer Wanddose
      const why2 = dose && ['noCable', 'noSource'].includes(p.poe?.reason)
        ? `Das Telefon steckt in Dose ${Number(dose.split('/')[1])}. Im Rack fehlt die Verbindung: Port ${dose.split('/')[1]} des Patchpanels ${dose.split('/')[0].toUpperCase()} mit einem Port des PoE-Switches verbinden.` : why;
      const w = this._win(label, { Telefon: () => el('div', { class: 'boot' }, el('div', {}, el('div', { class: 't' }, `${label}: Display dunkel – kein Strom`),
        el('div', { class: 's' }, `Ein IP-Telefon hat kein Netzteil: Es bekommt den Strom über das Netzwerkkabel (PoE, IEEE 802.3at) vom Switch. ${why2} Am Switch zeigt «show power inline» die Ports und das Budget.`))) },
      { icon: 'TEL', sub: 'IP-Telefon · ohne Strom' });
      this._show(w.win);
      w.select('Telefon');
      return;
    }
    const tabs = { Telefon: () => this._phoneTab(ph, info), Netzwerk: () => this._netTab(ph, info) };
    const w = this._win(label, tabs, { icon: 'TEL', sub: `IP-Telefon · PoE Klasse ${p.poeClass}, ${p.poe.watts} W von ${p.poe.source?.toUpperCase() ?? '?'}` });
    this._show(w.win);
    w.select('Telefon');
  }

  /** Plan v17 K6: Oszilloskop am Port - Zeitverlauf, Augendiagramm, Leitungscode waehlbar */
  async openScope(ref) {
    const r = await this.kern().send({ action: 'scope', port: ref });
    if (r.type !== 'ack') return;
    const sc = r.scope;
    let code = 'mlt3';
    const canvas = el('canvas', { width: 760, height: 430, class: 'scope-canvas', style: 'width:100%;border-radius:8px;display:block' });
    const notes = el('div', { class: 'lead' });
    const draw = () => {
      const t = scopeTrace(sc, { code });
      drawScope(canvas, t, { title: ref.toUpperCase() });
      notes.replaceChildren(...t.notes.map((n) => el('p', {}, n)));
    };
    const sel = el('select', { onchange: () => { code = sel.value; draw(); } }, ...Object.entries(CODES).map(([k, v]) => el('option', { value: k }, v)));
    const info = sc.cable ? `${sc.near.device.toUpperCase()} ↔ ${sc.far.device.toUpperCase()} · ${sc.metres ? `${sc.metres} m Leitung` : 'Länge unbekannt'} · Link ${sc.up ? 'oben' : 'unten'}` : 'kein Kabel';
    const w = this._win('Oszilloskop', { Signal: () => { const f = el('div', { class: 'ui-form' }, el('div', { class: 'lead' }, `Tastkopf an ${ref.toUpperCase()}: ${info}`),
      el('label', { class: 'field' }, el('span', {}, 'Leitungscode'), sel), canvas, notes); draw(); return f; } }, { icon: 'OSZ', sub: `Messung an ${ref.toUpperCase()}` });
    this._show(w.win);
    w.select('Signal');
  }

  /** Plan v17 K5: Drucker, Tablet, Raum-Display - eigene Reiter + Netzwerk (+ WLAN bei Tablet/Display) */
  async openEndpoint(id) {
    const info = await this.kern().send({ action: 'device_info', device: id });
    if (info.type === 'reject') return;
    const kind = id.slice(0, 2);
    if (kind === 'bs') { // 2026-12-24: BLE-Sensor - nur Funk, keine IP
      const w = this._win(id.toUpperCase(), { Sensor: () => this._sensorTab(id, info) }, { icon: 'BLE', sub: `BLE-Sensor · ${info.ble?.on ? (info.ble.peer ? `verbunden mit ${info.ble.peer.toUpperCase()}` : 'sendet (Advertising)') : 'BLE aus'}` });
      this._show(w.win);
      w.select('Sensor');
      return;
    }
    const ip = info.ip || info.lease?.ip || '';
    const tabs = {};
    if (kind === 'pr') tabs.Drucker = () => this._printerTab(id, info);
    if (kind === 'dp') tabs.Anzeige = () => this._panelTab(id, info);
    if (kind === 'tb' && info.wifi) tabs.WLAN = () => this._wifiTab(id, info);
    tabs.Netzwerk = () => this._netTab(id, info);
    if (kind === 'tb') { tabs.Browser = () => this._browserTab(id); if (info.printers?.length) tabs.Drucken = () => this._printTab(id, info); }
    if ((info.bt || info.ble) && kind !== 'dp' && this.featureOn('net.bluetooth')) tabs.Bluetooth = () => this._btTab(id, info); // leyoNET 1.24
    const name = { pr: 'Multifunktionsdrucker', tb: 'Tablet', dp: 'Raum-Display' }[kind];
    const w = this._win(id.toUpperCase(), tabs, { icon: { pr: 'DR', tb: 'TAB', dp: 'RD' }[kind], sub: `${name} · ${ip ? `${ip}${info.dhcp ? ' (DHCP)' : ''}` : 'noch keine IP'}` });
    this._show(w.win);
    w.select(Object.keys(tabs)[0]);
  }

  /** 2026-12-24: BLE-Sensor - Messwerte, BLE ein/aus, verbundene Zentrale */
  _sensorTab(id, info) {
    const b = info.ble ?? {};
    const msg = el('div', { class: 'ui-msg' });
    const on = el('input', { type: 'checkbox', ...(b.on ? { checked: '' } : {}), onchange: async () => {
      const r = await this.kern().send({ action: 'sensor_cfg', device: id, on: on.checked });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? (on.checked ? 'Sendet wieder (Advertising).' : 'BLE aus – der Sensor ist unsichtbar, eine bestehende Verbindung bricht ab.') : r.reason;
      this.drawScreens?.();
    } });
    const row = (k, v) => el('tr', {}, el('td', {}, k), el('td', {}, v));
    return el('div', { class: 'ui-form ops' },
      el('div', { class: 'lead' }, 'Temperatursensor mit Bluetooth Low Energy (BLE): sendet sparsam seine Kennung (Advertising), eine Zentrale (Notebook, PC, Tablet) verbindet sich ohne Pairing und liest die Werte über GATT. Er hält genau eine Verbindung, Reichweite wenige Meter, Batterie für Jahre.'),
      el('label', { class: 'check' }, on, el('span', {}, 'BLE eingeschaltet')),
      el('table', { class: 'mon' }, el('tbody', {}, row('Temperatur', b.temperature ?? '–'), row('Batterie', b.battery ?? '–'),
        row('Verbunden mit', b.peer ? `${b.peer.toUpperCase()}${b.up ? '' : ' (Verbindung unterbrochen)'}` : '– (wartet auf eine Zentrale)'))),
      msg);
  }

  _printerTab(id, info) {
    const jobs = info.printer?.jobs ?? [];
    return el('div', { class: 'ui-form' },
      el('div', { class: 'lead' }, 'Netzwerkdrucker: Rechner schicken Druckaufträge an seine IP-Adresse (bei DHCP am besten eine feste Zuweisung am DHCP-Server, sonst ändert sich die Adresse). Das Kabel geht zur Datendose am Druckerplatz.'),
      jobs.length ? el('table', { class: 'ui-table' }, el('tr', {}, el('th', {}, 'Nr.'), el('th', {}, 'von'), el('th', {}, 'Dokument')),
        ...jobs.slice().reverse().map((j) => el('tr', {}, el('td', {}, String(j.n)), el('td', {}, `${j.from.toUpperCase()}${j.via === 'bluetooth' ? ' (Bluetooth)' : ''}`), el('td', {}, j.doc))))
        : el('div', { class: 'lead' }, 'Noch keine Druckaufträge angekommen.'));
  }

  /** leyoNET 1.24: Bluetooth - ein/aus, Geraete in der Naehe, koppeln mit PIN, Datei senden; der Drucker zeigt seine PIN */
  _btTab(id, info) {
    const box = el('div', { class: 'ui-form ops' });
    const msg = el('div', { class: 'ui-msg' });
    const say = (ok, text) => { msg.className = `ui-msg ${ok ? 'ok' : 'err'}`; msg.textContent = text; };
    const NAME = { notebook: 'Notebook', pc: 'PC', smartphone: 'Tablet/Handy', printer: 'Drucker' };
    const render = () => {
      const b = info.bt ?? { on: false, near: [] };
      const on = el('input', { type: 'checkbox', ...(b.on ? { checked: '' } : {}), onchange: async () => {
        const r = await this.kern().send({ action: 'bt', device: id, on: on.checked });
        if (r.type === 'ack') info.bt = r.bt; else say(false, r.reason);
        render();
      } });
      const rows = b.near.map((x) => {
        const pin = el('input', { size: 6, maxlength: 6, placeholder: 'PIN', inputmode: 'numeric', value: x.type === 'printer' ? '' : '0000' });
        pin.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
        const act = async (payload, ok) => {
          const r = await this.kern().send({ device: id, peer: x.id, ...payload });
          if (r.type === 'reject') { say(false, r.reason); return; }
          if (r.bt) info.bt = r.bt;
          if (r.ok === false) say(false, r.reason); else say(true, ok);
          render();
        };
        const state = x.up ? `verbunden · Signal ${x.signal} %` : x.paired ? (x.why === 'outOfRange' ? 'gekoppelt, ausser Reichweite' : x.why === 'btOff' ? 'gekoppelt, Bluetooth aus' : 'gekoppelt') : x.on ? `in der Nähe · Signal ${x.signal} %` : 'aus';
        return el('tr', {}, el('td', { class: 'mono' }, x.id.toUpperCase()), el('td', {}, NAME[x.type] ?? x.type), el('td', {}, state),
          el('td', {}, ...(x.paired ? [
            ...(x.type !== 'printer' ? [el('button', { class: 'btn secondary', onclick: () => act({ action: 'bt_send' }, `Datei an ${x.id.toUpperCase()} gesendet (OBEX Push).`) }, 'Datei senden'), ' '] : []),
            el('button', { class: 'btn secondary', onclick: () => act({ action: 'bt_pair', unpair: true }, 'Entkoppelt.') }, 'Entkoppeln')]
            : [pin, ' ', el('button', { class: 'btn', onclick: () => act({ action: 'bt_pair', pin: pin.value }, `Mit ${x.id.toUpperCase()} gekoppelt.`) }, 'Koppeln')])));
      });
      // 2026-12-24: BLE-Sensoren in Reichweite (eigener Funk, ohne Pairing)
      const ble = info.ble;
      const bleRows = (ble?.near ?? []).map((x) => {
        const act = async (on) => {
          const r = await this.kern().send({ action: 'ble', device: id, sensor: x.id, on });
          if (r.type === 'reject') { say(false, r.reason); return; }
          info.ble = r.ble;
          say(true, on ? `Mit ${x.id.toUpperCase()} verbunden. Lesen im Terminal: ble read ${x.id.toUpperCase()}` : 'Getrennt.');
          render();
        };
        const state = x.connected ? (x.up ? `verbunden · Signal ${x.signal} %` : x.why === 'outOfRange' ? 'verbunden, ausser Reichweite' : 'verbunden, Sensor sendet nicht')
          : x.busy ? 'mit einem anderen Gerät verbunden' : `sendet · Signal ${x.signal} %`;
        return el('tr', {}, el('td', { class: 'mono' }, x.id.toUpperCase()), el('td', {}, 'BLE-Sensor'), el('td', {}, state),
          el('td', {}, x.connected ? el('button', { class: 'btn secondary', onclick: () => act(false) }, 'Trennen')
            : el('button', { class: 'btn', ...(x.busy ? { disabled: '' } : {}), onclick: () => act(true) }, 'Verbinden')));
      });
      box.replaceChildren(
        ...(info.bt ? [] : [el('div', { class: 'lead' }, 'Bluetooth Low Energy (BLE).')]),
        el('div', { class: 'lead' }, 'Bluetooth verbindet zwei Geräte direkt, ohne Netz und ohne IP-Adresse – Reichweite etwa 7 m. Vor dem ersten Mal koppeln (Pairing) mit derselben PIN auf beiden Seiten.'),
        el('label', { class: 'check' }, on, el('span', {}, 'Bluetooth eingeschaltet')),
        ...(b.pin ? [el('div', { class: 'bt-pin' }, 'Display: PIN ', el('b', {}, b.on ? b.pin : '––––'))] : []),
        ...(b.on ? [el('h4', {}, 'Geräte'), rows.length ? el('table', { class: 'mon' }, el('tbody', {}, ...rows))
          : el('div', { class: 'lead' }, 'Kein Gerät mit eingeschaltetem Bluetooth in Reichweite.')] : []),
        ...(ble ? [el('h4', {}, 'Sensoren (Bluetooth Low Energy)'), bleRows.length ? el('table', { class: 'mon' }, el('tbody', {}, ...bleRows))
          : el('div', { class: 'lead' }, 'Kein BLE-Sensor in Reichweite, der sendet. BLE braucht kein Pairing: Verbinden genügt.')] : []),
        msg);
    };
    render();
    return box;
  }

  _printTab(dev, info) {
    const sel = el('select', {}, ...info.printers.map((p) => el('option', { value: p }, p.toUpperCase())));
    const via = el('select', {}, el('option', { value: 'net' }, 'Netzwerk (IP)'), el('option', { value: 'bluetooth' }, 'Bluetooth (gekoppelt)')); // leyoNET 1.24
    if (info.bt?.near?.some((x) => x.type === 'printer' && x.paired) && !info.ip) via.value = 'bluetooth';
    const doc = el('input', { value: 'Testseite', maxlength: 40 });
    doc.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    const msg = el('div', { class: 'ui-msg' });
    const go = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'print', device: dev, printer: sel.value, doc: doc.value, ...(via.value === 'bluetooth' ? { via: 'bluetooth' } : {}) });
      msg.className = `ui-msg ${r.type === 'ack' && r.ok ? 'ok' : 'err'}`;
      msg.textContent = r.type !== 'ack' ? r.reason : r.ok ? `Gedruckt – der Auftrag ist bei ${sel.value.toUpperCase()} (${r.ip}) angekommen.` : r.reason;
      this.drawScreens();
    } }, 'Drucken');
    return el('div', { class: 'ui-form' }, el('div', { class: 'lead' }, 'Dokument an einen Drucker schicken – übers Netz an seine IP-Adresse oder direkt per Bluetooth (vorher koppeln).'),
      el('label', { class: 'field' }, el('span', {}, 'Drucker'), sel), el('label', { class: 'field' }, el('span', {}, 'Weg'), via), el('label', { class: 'field' }, el('span', {}, 'Dokument'), doc), el('div', {}, go), msg);
  }

  _panelTab(id, info) {
    const p = info.panel ?? {};
    const url = el('input', { value: p.url ?? '', placeholder: 'z. B. 192.168.10.80/raum', spellcheck: 'false' });
    url.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    const msg = el('div', { class: `ui-msg ${p.url ? (p.ok ? 'ok' : 'err') : ''}` }, p.url ? (p.ok ? 'Die Seite wird angezeigt.' : `Seite lädt nicht${p.reason ? ` (${p.reason})` : ''} – Adresse, Kabel, IP und Webserver prüfen.`) : '');
    const save = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'panel_url', device: id, url: url.value });
      const q = r.panel ?? {};
      msg.className = `ui-msg ${r.type === 'ack' && q.ok ? 'ok' : 'err'}`;
      msg.textContent = r.type !== 'ack' ? r.reason : !q.url ? 'Keine Seite eingestellt.' : q.ok ? 'Die Seite wird angezeigt.' : `Seite lädt nicht${q.reason ? ` (${q.reason})` : ''}.`;
      this.drawScreens();
    } }, 'Übernehmen');
    return el('div', { class: 'ui-form' }, el('div', { class: 'lead' }, 'Das Raum-Display zeigt die Belegung des Besprechungsraums. Es holt dazu eine Seite vom Intranet-Webserver – wie ein Browser, nur fest eingestellt.'),
      el('label', { class: 'field' }, el('span', {}, 'Seite'), url), el('div', {}, save), msg);
  }

  /** Plan v17 K5: Bildschirme von Drucker (Adresse, Auftraege), Tablet (Startbildschirm), Raum-Display (Belegung) */
  _drawEndpoint(s, i) {
    const g = s.canvas.getContext('2d');
    const W = s.canvas.width, H = s.canvas.height;
    const kind = s.id.slice(0, 2);
    const ip = i.dhcp ? i.lease?.ip ?? 'DHCP …' : i.ip || 'keine IP';
    const mono = (px, b = '') => `${b}${px}px 'Courier New', 'Liberation Mono', monospace`;
    if (kind === 'pr') {
      g.fillStyle = '#eef2f5'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#2b5d8a'; g.fillRect(0, 0, W, 64);
      g.fillStyle = '#ffffff'; g.font = mono(34, '700 '); g.fillText('Bereit', 22, 44);
      g.fillStyle = '#1b2733'; g.font = mono(30); g.fillText(`IP ${ip}`, 22, 120);
      const n = i.printer?.jobs?.length ?? 0;
      g.fillText(n ? `${n} Auftrag${n > 1 ? 'e' : ''} gedruckt` : 'Keine Aufträge', 22, 175);
      const last = i.printer?.jobs?.at(-1);
      if (last) { g.font = mono(24); g.fillText(`zuletzt: ${last.doc} (${last.from.toUpperCase()})`.slice(0, 34), 22, 225); }
    } else if (kind === 'bs') { // 2026-12-24: BLE-Sensor - LCD mit Temperatur und Funk-Symbol
      const b = i.ble ?? {};
      g.fillStyle = b.on ? '#c9d6c3' : '#3a3f3a'; g.fillRect(0, 0, W, H);
      if (b.on) {
        g.fillStyle = '#1d2a1d'; g.font = mono(Math.round(H * 0.42), '700 '); g.fillText((b.temperature ?? '').replace(' °C', '°'), W * 0.06, H * 0.62);
        g.font = mono(Math.round(H * 0.16)); g.fillText(b.peer ? `BLE ⇄ ${b.peer.toUpperCase()}` : 'BLE ·)))', W * 0.06, H * 0.88);
      }
    } else if (kind === 'dp') {
      const p = i.panel ?? {};
      const ok = !!p.ok;
      g.fillStyle = ok ? '#0f5132' : '#2a2d33'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff'; g.font = mono(30, '700 '); g.fillText('Besprechung', 24, 52);
      g.font = mono(60, '700 '); g.fillText(ok ? 'FREI' : p.url ? 'KEINE DATEN' : '---', 24, 150);
      g.font = mono(24); g.fillText(ok ? 'nächste Buchung 14:00' : p.url ? 'Server nicht erreichbar' : 'keine Seite eingestellt', 24, 200);
      g.fillText(ip, 24, 270);
    } else {
      const bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#1d3557'); bg.addColorStop(1, '#457b9d');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff'; g.font = mono(64, '700 '); g.fillText('09:41', 24, 90);
      g.font = mono(26);
      g.fillText(i.wifi?.ap ? `WLAN ${i.wifi.ssid}` : 'kein WLAN', 24, 150);
      g.fillText(ip, 24, 195);
    }
    s.tex.needsUpdate = true;
  }

  _phoneTab(ph, info) {
    const p = info.phone ?? {};
    const f = (name, value, ph0) => el('input', { name, value: value ?? '', placeholder: ph0, inputmode: 'numeric' });
    const number = f('number', p.voip?.number, '201');
    const server = f('server', p.voip?.server, '192.168.20.5 (leer = nur direkt per IP)');
    const marking = el('input', { type: 'checkbox', ...(p.voip?.marking === false ? {} : { checked: '' }) });
    const dial = f('dial', '', 'Nummer oder IP-Adresse');
    const last = el('input', { type: 'checkbox' });
    const msg = el('div', { class: 'ui-msg' });
    const out = el('div', { class: 'phone-call' });
    const show = (c) => {
      if (!c) { out.replaceChildren(); return; }
      const st = c.stats;
      const ok = c.phase === 'ended' && st?.received > 0;
      const why = { 404: 'Nummer unbekannt (404) – bei der Anlage nicht angemeldet', 486: 'besetzt (486)', timeout: 'keine Antwort (Zeitüberschreitung)',
        noServer: 'keine Telefonanlage eingetragen', noAddress: 'keine IP-Adresse', noPower: 'kein Strom' }[c.reason] ?? c.reason ?? 'fehlgeschlagen';
      const q = { good: 'gut', fair: 'mittel', poor: 'schlecht' }[st?.quality] ?? '–';
      out.replaceChildren(el('h4', {}, `Letzter Anruf an ${c.target}${c.last ? ' (mit Last im Netz)' : ''}`),
        ok ? el('table', { class: 'mon' }, el('tbody', {},
          el('tr', {}, el('td', {}, 'Qualität'), el('td', {}, el('span', { class: `pill ${st.quality === 'good' ? 'up' : st.quality === 'poor' ? 'down' : ''}` }, q))),
          el('tr', {}, el('td', {}, 'Pakete (RTP)'), el('td', {}, `${st.received} von ${st.sent} angekommen, ${st.loss} % Verlust`)),
          el('tr', {}, el('td', {}, 'Laufzeit / Jitter'), el('td', {}, `${st.delay} ms / ${st.jitter} ms`))))
          : el('div', { class: 'lead neg' }, `Kein Gespräch: ${why}.`));
    };
    show(p.call);
    for (const i of [number, server, dial]) i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter' && i === dial) call.click(); });
    const save = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'phone_voip', device: ph, number: number.value.trim(), server: server.value.trim(), marking: marking.checked });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? 'Gespeichert – das Telefon meldet sich bei der Anlage an.' : r.reason;
    } }, 'Übernehmen');
    const call = el('button', { class: 'btn', onclick: async () => {
      out.replaceChildren(el('div', { class: 'lead' }, 'Es klingelt …'));
      const r = await this.kern().send({ action: 'phone_call', device: ph, target: dial.value.trim(), last: last.checked });
      if (r.type === 'reject') { out.replaceChildren(el('div', { class: 'lead neg' }, r.reason)); return; }
      show(r.call);
    } }, 'Anrufen (5 s)');
    const field = (lab, input) => el('label', { class: 'field' }, el('span', {}, lab), input);
    const st = this.state() ?? {};
    return el('div', { class: 'ui-form ops' },
      el('div', { class: 'lead' }, p.registered ? `Angemeldet als ${p.voip?.number} bei ${p.voip?.server}.` : p.voip?.server ? `Nicht angemeldet bei ${p.voip.server} – läuft dort die Telefonanlage? Hat das Telefon eine IP-Adresse?` : 'Keine Telefonanlage eingetragen: Anrufe nur direkt an eine IP-Adresse.'),
      field('Rufnummer', number), field('Telefonanlage (IP)', server),
      el('label', { class: 'check' }, marking, el('span', {}, 'Sprache mit DSCP EF (46) markieren, Signalisierung CS5 (für QoS)')),
      el('div', {}, save), msg,
      el('h4', {}, 'Wählen'), field('Ziel', dial),
      ...(st.lastLoad ? [el('label', { class: 'check' }, last, el('span', {}, `Während des Anrufs läuft ein grosser Download (${st.lastLoad})`))] : []),
      el('div', {}, call), out);
  }

  _webTab(srv, info) {
    const files = info.web?.files ?? [];
    const on = el('input', { type: 'checkbox', ...(info.web ? { checked: '' } : {}) });
    const page = files.find((f) => f.path === '/index.html') ?? files[0];
    const path = el('input', { value: page?.path ?? '/index.html', spellcheck: 'false' });
    const text = el('textarea', { class: 'web-src', spellcheck: 'false', rows: 7 });
    text.value = page?.content ?? `<h1>Willkommen auf ${srv.toUpperCase()}</h1>\n<p>Diese Seite liefert der Webserver im Rack.</p>`;
    const msg = el('div', { class: 'ui-msg' });
    for (const i of [path, text]) i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    const save = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'server_web', device: srv, enabled: on.checked, file: on.checked ? { path: path.value, content: text.value } : null });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? (on.checked ? `Gespeichert. Im Browser eines Notebooks: http://${info.ip || '<IP des Servers>'}${path.value.trim() === '/index.html' ? '/' : path.value.trim()}` : 'Webserver ausgeschaltet.') : r.reason;
      info.web = on.checked ? { files: [{ path: path.value, content: text.value }] } : null;
    } }, 'Speichern');
    const field = (label, input) => el('label', { class: 'field' }, el('span', {}, label), input);
    return el('div', { class: 'ui-form wide' },
      el('div', { class: 'lead' }, 'Webserver (HTTP, Port 80). Die Seite schreibst du in HTML; Skripte laufen im Browser des Notebooks nicht.'),
      el('label', { class: 'check' }, on, el('span', {}, 'Webserver eingeschaltet')),
      ...(files.length > 1 ? [el('div', { class: 'lead' }, `Weitere Seiten: ${files.filter((f) => f !== page).map((f) => f.path).join(', ')}`)] : []),
      field('Pfad', path), field('Inhalt (HTML)', text), el('div', {}, save), msg);
  }

  /** leyoNET 1.23: Zertifizierungsstelle (CA) und Server-Zertifikat fuer HTTPS */
  _certTab(srv, info) {
    const box = el('div', { class: 'ui-form wide' });
    const msg = el('div', { class: 'ui-msg' });
    const say = (r, ok) => { msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`; msg.textContent = r.type === 'ack' ? ok : r.reason; };
    const reload = async () => { Object.assign(info, await this.kern().send({ action: 'device_info', device: srv })); render(); };
    const field = (label, input) => el('label', { class: 'field' }, el('span', {}, label), input);
    const render = () => {
      const ca = info.ca;
      const caOn = el('input', { type: 'checkbox', ...(ca ? { checked: '' } : {}), onchange: async () => { say(await this.kern().send({ action: 'server_ca', device: srv, on: caOn.checked }),
        caOn.checked ? 'Zertifizierungsstelle eingeschaltet: Die Wurzel (Root CA) ist erstellt.' : 'Zertifizierungsstelle aus.'); await reload(); } });
      const subject = el('input', { value: info.ip || '', spellcheck: 'false', placeholder: 'Name oder IP, wie im Browser: z.B. 10.0.0.10 oder www.firma.example' });
      const days = el('input', { type: 'number', min: 1, max: 3650, value: 365 });
      const target = el('select', {}, ...(info.servers ?? [srv]).map((x) => el('option', { value: x }, x.toUpperCase())));
      target.value = srv;
      for (const i of [subject, days]) i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
      const issue = el('button', { class: 'btn', onclick: async () => {
        say(await this.kern().send({ action: 'server_cert', device: srv, subject: subject.value, days: Number(days.value), install: target.value }),
          `Zertifikat für «${subject.value.trim()}» ausgestellt und auf ${target.value.toUpperCase()} installiert. Der Webserver antwortet jetzt auch auf https:// (Port 443).`);
        await reload();
      } }, 'Ausstellen und installieren');
      const cert = info.serverCert;
      box.replaceChildren(
        el('div', { class: 'lead' }, 'HTTPS: Der Webserver zeigt dem Browser ein Zertifikat. Der Browser prüft Name, Gültigkeit und ob er der ausstellenden Zertifizierungsstelle (CA) vertraut. '
          + 'Danach erscheint im Browser das Schloss 🔒, sonst eine Warnung.'),
        el('h4', {}, 'Zertifikat dieses Servers'),
        el('p', {}, cert ? `«${cert.subject}», ausgestellt von ${cert.issuer}, gültig bis ${cert.until} (Nr. ${cert.serial}).` : 'Kein Zertifikat installiert: Der Webserver spricht nur http (Port 80).'),
        el('h4', {}, 'Zertifizierungsstelle (CA)'),
        el('label', { class: 'check' }, caOn, el('span', {}, ca ? `Eingeschaltet – Wurzel «${ca.root}», gültig bis ${ca.until}` : 'Dieser Server ist eine Zertifizierungsstelle')),
        ...(ca ? [
          el('div', { class: 'row' }, field('Name (Subject)', subject), field('Gültig (Tage)', days), field('Installieren auf', target)), el('div', {}, issue),
          ...(ca.issued.length ? [el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, el('th', {}, 'Nr.'), el('th', {}, 'Name'), el('th', {}, 'gültig bis'), el('th', {}, ''))),
            el('tbody', {}, ...ca.issued.map((c) => el('tr', {}, el('td', {}, c.serial), el('td', {}, c.subject), el('td', {}, c.until),
              el('td', {}, el('button', { class: 'btn secondary', onclick: async () => { say(await this.kern().send({ action: 'cert_revoke', device: srv, serial: c.serial, revoked: !c.revoked }),
                c.revoked ? 'Widerruf aufgehoben.' : 'Widerrufen: Browser, die per OCSP nachfragen, lehnen es ab.'); await reload(); } }, c.revoked ? 'Widerruf aufheben' : 'Widerrufen'))))))] : []),
          el('p', { class: 'muted' }, 'Damit die Notebooks dem Zertifikat vertrauen: im Notebook unter «Zertifikate» diese CA als vertrauenswürdig eintragen.'),
        ] : []), msg);
    };
    render();
    return box;
  }

  /** leyoNET 1.23: Trust Store eines Rechners - welchen Zertifizierungsstellen der Browser vertraut */
  _trustTab(nb, info) {
    const box = el('div', { class: 'ui-form wide' });
    const msg = el('div', { class: 'ui-msg' });
    const render = () => {
      const roots = new Map((info.cas ?? []).map((c) => [c.root, c]));
      for (const t of info.trusted ?? []) if (!roots.has(t)) roots.set(t, { id: null, root: t });
      box.replaceChildren(el('div', { class: 'lead' }, 'Vertrauenswürdige Zertifizierungsstellen (Trust Store). Nur Zertifikate dieser CAs zeigt der Browser mit Schloss 🔒 an.'),
        ...[...roots.values()].map((c) => {
          const i = el('input', { type: 'checkbox', ...(info.trusted?.includes(c.root) ? { checked: '' } : {}), ...(c.id ? {} : { disabled: '' }), onchange: async () => {
            const r = await this.kern().send({ action: 'ca_trust', device: nb, ca: c.id, trust: i.checked });
            msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
            msg.textContent = r.type === 'ack' ? (i.checked ? `${c.root} ist jetzt vertrauenswürdig.` : `${c.root} nicht mehr vertrauenswürdig.`) : r.reason;
            if (r.type === 'ack') info.trusted = i.checked ? [...(info.trusted ?? []), c.root] : (info.trusted ?? []).filter((x) => x !== c.root);
          } });
          return el('label', { class: 'check' }, i, el('span', {}, `${c.root}${c.id ? ` (auf ${c.id.toUpperCase()})` : ''}`));
        }), msg);
    };
    render();
    return box;
  }

  /** leyoNET 1.23: Reverse Proxy - Regeln (Host, Pfad-Praefix -> Webserver); mit Zertifikat auch https (TLS endet am Proxy) */
  _proxyTab(srv, info) {
    const rows = (info.proxy?.rules ?? []).map((x) => ({ ...x }));
    const body = el('tbody');
    const msg = el('div', { class: 'ui-msg' });
    const inp = (r, k, attrs) => {
      const i = el('input', { value: r[k] ?? '', spellcheck: 'false', ...attrs, oninput: (e) => { r[k] = e.target.value; } });
      i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
      return i;
    };
    const draw = () => body.replaceChildren(...rows.map((r, k) => el('tr', {}, el('td', {}, inp(r, 'host', { size: 16, placeholder: '(jeder Host)' })),
      el('td', {}, inp(r, 'path', { size: 10, placeholder: '/shop' })), el('td', {}, inp(r, 'backend', { size: 13, placeholder: '192.168.1.81' })),
      el('td', {}, el('button', { class: 'btn secondary', onclick: () => { rows.splice(k, 1); draw(); } }, '✕')))));
    draw();
    const add = el('button', { class: 'btn secondary', onclick: () => { if (rows.length < 16) { rows.push({ host: '', path: '', backend: '' }); draw(); } } }, '+ Regel');
    const save = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'server_proxy', device: srv, rules: rows.filter((x) => x.host || x.path || x.backend) });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? (rows.length ? `Gespeichert. Der Proxy nimmt Anfragen auf http://${info.ip || '<IP>'}/ an${info.serverCert ? ' (und https, Zertifikat installiert)' : ''}.` : 'Reverse Proxy aus.') : r.reason;
    } }, 'Speichern');
    return el('div', { class: 'ui-form wide' },
      el('div', { class: 'lead' }, 'Reverse Proxy (Schicht 7): ein Eingang für mehrere Webserver. Jede Anfrage geht an die erste passende Regel – nach Host (Name in der Adresse) '
        + 'und Pfad-Anfang (z.B. /shop passt auf /shop.html). Mit einem Zertifikat auf diesem Server spricht er auch https: TLS endet hier, dahinter reicht http.'),
      el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Host', 'Pfad beginnt mit', 'Ziel (Webserver)', ''].map((h) => el('th', {}, h)))), body),
      el('div', {}, add, ' ', save), msg);
  }

  _lbTab(srv, info) {
    const lb = info.lb;
    const on = el('input', { type: 'checkbox', ...(lb ? { checked: '' } : {}) });
    const port = el('input', { value: String(lb?.port ?? 80), inputmode: 'numeric' });
    const method = el('select', {}, ...[['roundRobin', 'Round Robin – der Reihe nach'], ['leastConn', 'Least Connections – wer am wenigsten zu tun hat'],
      ['sourceHash', 'Source Hash – gleicher Client, gleicher Server']].map(([v, t]) => el('option', { value: v, ...((lb?.method ?? 'roundRobin') === v ? { selected: '' } : {}) }, t)));
    const backends = el('textarea', { rows: 5, spellcheck: 'false', placeholder: '192.168.1.81\n192.168.1.82' });
    backends.value = (lb?.backends ?? []).map((b) => b.ip).join('\n');
    const msg = el('div', { class: 'ui-msg' });
    for (const i of [port, backends]) i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    const save = el('button', { class: 'btn', onclick: async () => {
      const config = on.checked ? { port: Number(port.value), method: method.value,
        backends: backends.value.split(/[\s,;]+/).filter(Boolean).map((ip) => ({ ip })) } : null;
      const r = await this.kern().send({ action: 'server_lb', device: srv, config });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? (on.checked ? `Gespeichert. Anfragen an ${info.ip || 'diesen Server'}:${port.value} gehen jetzt an ${config.backends.length} Webserver.` : 'Load Balancer ausgeschaltet.') : r.reason;
      info.lb = config;
    } }, 'Speichern');
    const field = (label, input) => el('label', { class: 'field' }, el('span', {}, label), input);
    return el('div', { class: 'ui-form' },
      el('div', { class: 'lead' }, 'Der Load Balancer nimmt Verbindungen an seiner eigenen Adresse an und verteilt sie auf mehrere Webserver (Backends). '
        + 'Fällt einer aus, merkt er das am Health Check (alle 2 s) und schickt nichts mehr hin.'),
      el('label', { class: 'check' }, on, el('span', {}, 'Load Balancer eingeschaltet')),
      field('Port', port), field('Verfahren', method), field('Webserver (eine IP pro Zeile)', backends), el('div', {}, save), msg);
  }

  /** Notebook ist aus: Einschaltknopf, kurzer Start, dann der Desktop. */
  _bootScreen(nb, label) {
    const box = el('div', { class: 'boot' });
    const idle = () => {
      const btn = el('button', { class: 'pwr', title: 'Einschalten', onclick: start });
      btn.innerHTML = POWER_SVG;
      box.replaceChildren(el('div', {}, btn, el('div', { class: 't' }, `${label} ist ausgeschaltet`),
        el('div', { class: 's' }, 'Einschaltknopf drücken (oder Enter)')));
      setTimeout(() => btn.focus(), 0);
    };
    const start = async () => {
      box.replaceChildren(el('div', {}, el('div', { class: 'spin' }), el('div', { class: 't' }, 'leyoOS wird gestartet …')));
      const r = await this.kern().send({ action: 'power', device: nb, on: true });
      if (r.type !== 'ack') { box.replaceChildren(el('div', { class: 's' }, r.reason)); return; }
      this.drawScreens();
      setTimeout(() => { if (this.overlay?.contains(box)) this.openNotebook(nb, label); }, 900);
    };
    idle();
    const w = this._win(label, { Start: () => box }, { icon: 'NB', sub: 'Notebook · aus' });
    this._show(w.win);
    w.select('Start');
  }

  _netTab(nb, info) {
    const f = (name, value, ph) => el('input', { name, value: value ?? '', placeholder: ph });
    const ip = f('ip', info.ip, '192.168.1.10');
    const mask = f('mask', info.mask || '255.255.255.0', '255.255.255.0');
    const gw = f('gw', info.gateway, '(leer = keins)');
    const dns = f('dns', info.dns, '(leer = keiner)'); // Plan v10 N2
    const msg = el('div', { class: 'ui-msg' });
    // Plan v5 F: Notebooks koennen die Adresse per DHCP beziehen
    const isNb = /^(nb|ph|pr|tb|dp)\d/.test(nb); // Plan v14 C4: Telefone beziehen die Adresse meist per DHCP (v17 K5: auch Drucker, Tablet, Raum-Display)
    const dhcp = el('input', { type: 'checkbox', ...(info.dhcp ? { checked: '' } : {}) });
    const leaseInfo = el('div', { class: 'lead' });
    const sync = () => {
      for (const i of [ip, mask, gw, dns]) { i.disabled = dhcp.checked; i.closest('label')?.toggleAttribute('hidden', dhcp.checked); }
      leaseInfo.textContent = !dhcp.checked ? '' : info.lease ? `Vom DHCP-Server: ${info.lease.ip} / ${info.lease.mask}, Gateway ${info.lease.gateway || '–'}`
        : 'Noch keine Adresse vom DHCP-Server (Pool eingerichtet? Kabel gesteckt?)';
    };
    dhcp.addEventListener('change', sync);
    const apply = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send(dhcp.checked ? { action: 'set_ip', device: nb, dhcp: true }
        : { action: 'set_ip', device: nb, ip: ip.value.trim(), mask: mask.value.trim(), gateway: gw.value.trim(), dns: dns.value.trim() });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? 'Gespeichert.' : r.reason;
      if (r.type !== 'ack') return;
      info.dhcp = dhcp.checked;
      if (dhcp.checked) {
        const now = await this.kern().send({ action: 'device_info', device: nb });
        info.lease = now.lease ?? null;
        sync();
      } else { info.ip = ip.value.trim(); info.mask = mask.value.trim(); info.gateway = gw.value.trim(); info.dns = dns.value.trim(); }
    } }, 'Übernehmen');
    for (const i of [ip, mask, gw, dns]) {
      i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') apply.click(); });
    }
    const field = (label, input) => el('label', { class: 'field' }, el('span', {}, label), input);
    const form = el('div', { class: 'ui-form' },
      el('div', { class: 'lead' }, `${nb.startsWith('srv') ? 'NIC1' : 'Netzwerkadapter «Ethernet»'} · Internetprotokoll Version 4 (TCP/IPv4)`),
      ...(isNb ? [el('label', { class: 'check' }, dhcp, el('span', {}, 'IP-Adresse automatisch beziehen (DHCP)')), leaseInfo] : []),
      field('IPv4-Adresse', ip), field('Subnetzmaske', mask), field('Standardgateway', gw), field('Bevorzugter DNS-Server', dns),
      el('div', {}, apply), msg);
    sync();
    if (info.ipv6) form.append(this._net6(nb, info)); // Plan v10 N3
    if (info.dot1x) form.append(this._dot1x(nb, info)); // Plan v17 K4
    return form;
  }

  /** Plan v17 K4: 802.1X-Anmeldung (Supplicant) am Endgeraet und Zustand des Switch-Ports */
  _dot1x(dev, info) {
    const stop = (i) => { i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); return i; };
    const user = stop(el('input', { value: info.dot1x.user ?? '', placeholder: 'Benutzer, z. B. b2' }));
    const pass = stop(el('input', { type: 'password', placeholder: info.dot1x.user ? '(unverändert)' : 'Passwort' }));
    const msg = el('div', { class: 'ui-msg' });
    const p = info.dot1x.port;
    const state = !p ? '' : !p.protected ? 'Der Switch-Port verlangt keine Anmeldung (kein 802.1X).'
      : p.authorized ? `Angemeldet – der Switch hat den Port freigeschaltet${p.vlan ? ` (VLAN ${p.vlan})` : ''}.` : 'Nicht angemeldet – der Switch lässt nur die Anmeldung (EAPOL) durch.';
    const save = el('button', { class: 'btn', onclick: async () => {
      if (user.value.trim() && !pass.value && !info.dot1x.user) { msg.className = 'ui-msg err'; msg.textContent = 'Passwort fehlt.'; return; }
      const r = await this.kern().send({ action: 'dot1x_login', device: dev, user: user.value, pass: pass.value });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? (user.value.trim() ? 'Gespeichert – das Gerät meldet sich beim nächsten Verbinden an.' : 'Anmeldung entfernt.') : r.reason;
    } }, 'Anmeldung speichern');
    return el('div', { class: 'ui-form' }, el('div', { class: 'lead' }, 'Portzugang 802.1X (Anmeldung am Netzwerk)'),
      el('label', { class: 'field' }, el('span', {}, 'Benutzer'), user), el('label', { class: 'field' }, el('span', {}, 'Passwort'), pass),
      ...(state ? [el('div', { class: 'lead' }, state)] : []), el('div', {}, save), msg);
  }

  /** Plan v17 K4: RADIUS-Server (802.1X) - Geheimnis und Benutzer «name:passwort[:vlan]», eine Zeile je Benutzer */
  _radiusBox(dev, info) {
    const r0 = info.radius;
    const stop = (i) => { i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); return i; };
    const secret = stop(el('input', { value: r0?.secret ?? '', placeholder: 'Gemeinsames Geheimnis mit den Switches' }));
    const users = stop(el('textarea', { rows: 4, placeholder: 'b1:Passwort\nb2:Passwort\ngast:willkommen:30   (VLAN optional)' }));
    users.value = (r0?.users ?? []).map((u) => `${u.user}:${u.pass}${u.vlan ? `:${u.vlan}` : ''}`).join('\n');
    const msg = el('div', { class: 'ui-msg' });
    const save = el('button', { class: 'btn', onclick: async () => {
      const list = users.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [user, pass, vlan] = l.split(':'); return { user, pass, ...(vlan ? { vlan: Number(vlan) } : {}) }; });
      const r = await this.kern().send({ action: 'radius_server', device: dev, secret: secret.value, users: list });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? (secret.value.trim() ? `RADIUS-Server läuft (${list.length} Benutzer).` : 'RADIUS-Server ausgeschaltet.') : r.reason;
    } }, 'RADIUS speichern');
    return [el('div', { class: 'lead' }, 'RADIUS-Server (802.1X): prüft die Anmeldungen, die die Switches weiterreichen (UDP 1812). Am Switch: radius-server host <diese IP> key <Geheimnis>. '
      + 'Auch ein Enterprise-WLAN (WPA2/WPA3-Enterprise) fragt hier nach: Am WLAN-Controller beim Profil diese IP als RADIUS-Server eintragen.'),
      el('label', { class: 'field' }, el('span', {}, 'Geheimnis'), secret), el('label', { class: 'field' }, el('span', {}, 'Benutzer'), users), el('div', {}, save), msg];
  }

  /** Plan v10 N3: Internetprotokoll Version 6 - automatisch (SLAAC/DHCPv6) oder fest */
  _net6(dev, info) {
    const v6 = info.ipv6;
    const f = (value, ph) => { const i = el('input', { value: value ?? '', placeholder: ph }); i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); return i; };
    const addr = f(v6.address, '2001:db8:10::80/64');
    const gw = f(v6.gateway, '2001:db8:10::1');
    const dns = f(v6.dns, '(leer = keiner)');
    const auto = el('input', { type: 'checkbox', ...(v6.auto ? { checked: '' } : {}) });
    const msg = el('div', { class: 'ui-msg' });
    const learned = el('div', { class: 'lead' });
    const field = (label, input) => el('label', { class: 'field' }, el('span', {}, label), input);
    const fields = [field('IPv6-Adresse/Präfix', addr), field('Standardgateway', gw), field('Bevorzugter DNS-Server', dns)];
    const sync = () => {
      for (const x of fields) x.toggleAttribute('hidden', auto.checked);
      learned.textContent = !auto.checked ? '' : v6.learned?.length ? `Automatisch bezogen: ${v6.learned.join(', ')}${v6.router ? ` · Router ${v6.router}` : ''}`
        : 'Noch keine Adresse – kündigt ein Router sein Netz an (ipv6 address auf der Router-Schnittstelle)?';
    };
    auto.addEventListener('change', sync);
    const apply = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send(auto.checked ? { action: 'set_ip6', device: dev, auto: true }
        : { action: 'set_ip6', device: dev, auto: false, address: addr.value.trim(), gateway: gw.value.trim(), dns: dns.value.trim() });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? 'Gespeichert.' : r.reason;
      if (r.type === 'ack') { const now = await this.kern().send({ action: 'device_info', device: dev }); Object.assign(v6, now.ipv6 ?? {}); sync(); }
    } }, 'IPv6 übernehmen');
    sync();
    return el('div', { class: 'ui-form' }, el('div', { class: 'lead' }, 'Internetprotokoll Version 6 (TCP/IPv6)'),
      el('label', { class: 'check' }, auto, el('span', {}, 'IPv6-Adresse automatisch beziehen (SLAAC / DHCPv6)')), learned, ...fields, el('div', {}, apply), msg);
  }

  /** Plan v5 H: RAID 1 des Servers - Disk 1 + 2 (Einschub 1 + 2 vorne), defekte im laufenden Betrieb tauschen (Hot-Swap) */
  _diskTab(srv, info) {
    const box = el('div', { class: 'ui-form wide' });
    const render = () => {
      const disks = info.disks ?? ['ok', 'ok'];
      const have = this.state()?.inventory?.['disk-2tb'] ?? 0;
      const msg = el('div', { class: 'ui-msg' });
      const lost = !disks.includes('ok');
      box.replaceChildren(
        el('div', { class: 'lead' }, 'RAID 1 (Spiegel): Beide Festplatten enthalten dieselben Daten. Fällt eine aus, läuft der Server weiter – bis die zweite auch ausfällt. Die LEDs der Einschübe 1 und 2 vorne zeigen den Zustand (grün ok, gelb defekt).'),
        el('div', { class: `raid ${lost ? 'lost' : disks.includes('defekt') ? 'degraded' : 'ok'}` },
          el('b', {}, lost ? 'RAID ausgefallen – Daten verloren' : disks.includes('defekt') ? 'RAID degradiert – kein Schutz mehr' : 'RAID in Ordnung')),
        ...disks.map((d, k) => el('div', { class: `disk-row ${d}` }, el('span', {}, `Einschub ${k + 1} · Festplatte 2 TB`), el('span', { class: 'st' }, d === 'ok' ? 'ok' : 'defekt'),
          d === 'defekt' ? el('button', { class: 'btn', ...(have ? {} : { disabled: '' }), onclick: async () => {
            const r = await this.kern().send({ action: 'disk_replace', device: srv, slot: k });
            if (r.type === 'ack') { disks[k] = 'ok'; info.disks = disks; render(); return; }
            msg.className = 'ui-msg err';
            msg.textContent = r.reason;
          } }, have ? 'Tauschen (Hot-Swap)' : 'Keine Ersatz-Disk – Shop (B)') : '')),
        ...(lost ? [el('div', { class: 'lead' }, 'Nach dem Tausch beider Disks ist der Server leer: Webserver und Load Balancer neu einrichten. Darum gibt es Backups.')] : []),
        msg);
    };
    render();
    return box;
  }

  /** Plan v5 H: gefundener USB-Stick - einstecken (BadUSB) oder melden */
  /**
   * Plan v9: Etikett anbringen bzw. umschreiben. lb: { device, node, current, fresh, suggest } (main.labelHover)
   * oder Kabelfahne { kind: 'cable', port, current, fresh, suggest } (main.cableLabelHover)
   */
  openLabel(lb) {
    const cable = lb.kind === 'cable';
    const max = cable ? CABLE_LABEL_MAX : LABEL_MAX;
    const what = cable ? 'Kabelfahne' : 'Etikett';
    const msg = el('div', { class: 'ui-msg' });
    const input = el('input', { type: 'text', maxlength: String(max), value: lb.suggest, spellcheck: 'false', 'aria-label': `Text auf der ${what}` });
    const save = async () => {
      const r = await this.kern().send(cable ? { action: 'cable_label', port: lb.port, text: input.value } : { action: 'label', device: lb.device, text: input.value });
      if (r.type !== 'ack') { msg.className = 'ui-msg err'; msg.textContent = r.reason; return; }
      this.close();
      toast(`Beschriftet: «${input.value.trim()}»`, 'ok', 2400);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
    const box = el('div', { class: 'ui-win done-box', style: 'height:auto' },
      el('h2', {}, `${what} ${lb.fresh ? 'anbringen' : 'umschreiben'}`),
      el('p', {}, lb.fresh ? (cable ? `Eine Kabelfahne aus dem Inventar kommt an beide Enden des Kabels an ${lb.port.toUpperCase()}. Was soll draufstehen?`
        : `Ein Etikett aus dem Inventar kommt auf ${lb.device.toUpperCase()}. Was soll draufstehen?`)
        : `Neuer Text auf derselben ${cable ? 'Kabelfahne' : 'Etikette'} – kostet nichts.`),
      el('label', { class: 'field' }, input),
      el('p', { class: 'muted' }, `Bis ${max} Zeichen: Buchstaben, Ziffern, Leerzeichen und . _ - / :${cable ? ' – üblich: beide Enden, z. B. SW1/07-PP1/07' : ''}`),
      el('div', { class: 'actions' },
        el('button', { class: 'btn', onclick: save }, lb.fresh ? 'Anbringen' : 'Speichern'),
        el('button', { class: 'btn secondary', onclick: () => this.close() }, 'Abbrechen')),
      msg);
    this._show(box);
    if (!document.documentElement.classList.contains('touch')) requestAnimationFrame(() => setTimeout(() => { input.focus(); input.select(); }, 0));
  }

  openUsb() {
    const st = this.state() ?? {};
    const nbs = (st.power ? Object.entries(st.power).filter(([id, p]) => id.startsWith('nb') && p === 'on').map(([id]) => id) : []);
    const msg = el('div', { class: 'ui-msg' });
    const act = async (intent, text) => {
      const r = await this.kern().send(intent);
      if (r.type !== 'ack') { msg.className = 'ui-msg err'; msg.textContent = r.reason; return; }
      this.close();
      toast(text, intent.action === 'usb_report' ? 'ok' : 'err', 6000);
    };
    const box = el('div', { class: 'ui-win done-box', style: 'height:auto' },
      el('h2', {}, 'USB-Stick gefunden'),
      el('p', {}, 'Schwarzer Stick, Etikett: «Lohnliste 2026 – vertraulich». Er lag einfach auf dem Tisch.'),
      el('div', { class: 'actions' },
        el('button', { class: 'btn', onclick: () => act({ action: 'usb_report' }, 'Gemeldet: Die IT-Sicherheit untersucht den Stick in einer abgeschotteten Umgebung. Gut gemacht!') }, 'Der IT-Sicherheit melden'),
        ...nbs.map((nb) => el('button', { class: 'btn secondary', onclick: () => act({ action: 'usb_plug', device: nb }, `Der Stick tippt auf ${nb.toUpperCase()} in Sekunden Befehle …`) }, `In ${nb.toUpperCase()} einstecken`)),
        el('button', { class: 'btn secondary', onclick: () => this.close() }, 'Liegen lassen')),
      msg);
    this._show(box);
  }

  /** Zutritt (2026-12-08): Badge-Leser an der Tuer - Badges und Rechte je Zone, Zutrittsprotokoll */
  openAccess() {
    const box = (kind) => {
      const b = el('div', { class: 'ui-form wide' });
      b.render = () => {
        const st = this.state() ?? {};
        const z = st.zutritt;
        if (!z) { b.replaceChildren(el('div', { class: 'lead' }, 'Kein Zutrittssystem in diesem Level.')); return; }
        const racks = (st.placed ?? []).filter((p) => p.vorlage === 'kit_rack').map((p) => p.node).sort();
        const zones = ['raum', ...racks];
        const zname = (x) => (x === 'raum' ? 'Raum' : x.replace('rack_', 'Rack '));
        const msg = el('div', { class: 'ui-msg' });
        const send = async (intent) => {
          const r = await this.kern().send(intent);
          if (r.type !== 'ack') { msg.className = 'ui-msg err'; msg.textContent = r.reason; }
        };
        if (kind === 'badges') {
          const rows = z.badges.map((bd) => {
            const own = bd.id === 'B-001';
            const cells = zones.map((zn) => {
              const i = el('input', { type: 'checkbox', 'aria-label': `${bd.name}: ${zname(zn)}` });
              i.checked = (bd.zones ?? []).includes(zn); // el() setzt Attribute auch fuer false - darum als Eigenschaft
              i.disabled = own || !bd.active;
              i.addEventListener('change', () => send({ action: 'badge_set', badge: bd.id, zones: zones.filter((x) => (x === zn ? i.checked : (bd.zones ?? []).includes(x))) }));
              return el('td', { class: 'c' }, i);
            });
            const act = own ? el('span', { class: 'muted' }, 'eigener Badge')
              : el('button', { class: `btn ${bd.active ? 'secondary' : ''}`, onclick: () => send({ action: 'badge_set', badge: bd.id, active: !bd.active }) }, bd.active ? 'Sperren' : 'Entsperren');
            return el('tr', { class: bd.active ? '' : 'off' }, el('td', { class: 'mono' }, bd.id), el('td', {}, bd.name), ...cells, el('td', {}, act));
          });
          b.replaceChildren(el('div', { class: 'lead' }, 'Wer darf wohin? Nur so viel Zutritt wie nötig (Least Privilege). Gesperrte Badges öffnen nichts mehr.'),
            el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, el('th', {}, 'Badge'), el('th', {}, 'Person'), ...zones.map((x) => el('th', {}, zname(x))), el('th', {}, ''))), el('tbody', {}, ...rows)), msg);
          return;
        }
        const log = [...(z.log ?? [])].reverse();
        const who = (id) => z.badges.find((x) => x.id === id)?.name ?? 'unbekannt';
        b.replaceChildren(el('div', { class: 'lead' }, log.length ? 'Jede Benutzung eines Badges wird hier festgehalten (neueste oben).' : 'Noch keine Einträge.'),
          ...(log.length ? [el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Zeit', 'Badge', 'Person', 'Ort', 'Ergebnis'].map((h) => el('th', {}, h)))),
            el('tbody', {}, ...log.map((e) => el('tr', { class: e.time === '02:14' ? 'warn' : '' }, el('td', { class: 'mono' }, e.time), el('td', { class: 'mono' }, e.badge), el('td', {}, who(e.badge)), el('td', {}, zname(e.zone)),
              el('td', {}, el('span', { class: `pill ${e.ok ? 'up' : 'down'}` }, e.ok ? 'geöffnet' : 'abgelehnt'))))))] : []));
      };
      b.render();
      this._access = b;
      return b;
    };
    const w = this._win('Zutrittssystem', { Badges: () => box('badges'), Protokoll: () => box('log') }, { icon: 'ID', sub: 'Badge-Leser an der Raumtür' });
    this._show(w.win);
    w.select('Badges');
  }

  /** Plan v14 C1: Ticketsystem als eigenes Fenster (Servicedesk-PC, Ticket-Bildschirm, Menue) */
  openTickets() {
    const w = this._win('Ticketsystem', { Tickets: () => this._opsTab('helpdesk') }, { icon: 'TK', sub: 'Servicedesk · Meldungen der Mitarbeitenden und des Monitorings' });
    this._show(w.win);
    w.select('Tickets');
  }

  /** Plan v14 C3b: Hausinstallationsplan als eigenes Fenster (Taste P, Notebook-Reiter) */
  openHausplan() {
    const w = this._win('Hausinstallationsplan', { Plan: () => this._opsTab('hausplan') }, { icon: 'HI', sub: 'Datendosen und AP-Montagepunkte planen · Elektriker beauftragen · Messprotokoll' });
    this._show(w.win);
    w.select('Plan');
  }

  /** Helpdesk (Tickets) und Monitoring (Kundendienste, Einnahmen) - zeichnet sich bei jeder Aenderung neu */
  _opsTab(kind) {
    if (kind === 'hausplan') {
      const v = hausplanView({ state: this.state, send: (i) => this.kern().send(i), flash: (t, ms, k) => this.flash?.(t, ms, k),
        geo: { corridor: roomManifest.corridor, office: officeManifest.office } });
      this._ops = v;
      return v;
    }
    if (kind === 'helpdesk') { // Plan v14 C1: Ticketsystem statt Liste
      const v = ticketView({ state: this.state, send: (i) => this.kern().send(i), flash: (t, ms, k) => this.flash?.(t, ms, k) });
      this._ops = v;
      return v;
    }
    const box = el('div', { class: 'ui-form wide ops' });
    box.render = () => {
      const st = this.state() ?? {};
      const b = st.betrieb;
      if (!b) { box.replaceChildren(el('div', { class: 'lead' }, 'Kein Betrieb in diesem Level.')); return; }
      const total = b.income - b.penalty + b.bonus;
      box.replaceChildren(
        el('div', { class: 'lead' }, `Kundendienste, geprüft alle ${b.takt_s} s vom Notebook aus. Läuft ein Dienst, gibt es Geld; fällt er länger als 2 Takte aus, kostet es die halbe Einnahme als SLA-Strafe.`),
        el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Dienst', 'Adresse', 'Status', 'CHF/Takt', 'Verfügbarkeit'].map((h) => el('th', {}, h)))),
          el('tbody', {}, ...b.services.map((x) => el('tr', {},
            el('td', {}, x.name), el('td', { class: 'mono' }, x.url.replace(/^http:\/\//, '')),
            el('td', {}, el('span', { class: `pill ${x.up === null ? '' : x.up ? 'up' : 'down'}` }, x.up === null ? 'wartet' : x.up ? 'läuft' : `aus (${x.down})`)),
            el('td', {}, String(x.chf)), el('td', {}, b.ticks ? `${Math.round((100 * x.upTicks) / b.ticks)} %` : '–'))))),
        el('div', { class: 'mon-sum' }, ...[['Einnahmen', b.income], ['Prämien', b.bonus], ['SLA-Strafen', -b.penalty], ['Total', total]].map(([k, v]) =>
          el('div', {}, el('small', {}, k), el('b', { class: v < 0 ? 'neg' : '' }, `CHF ${Math.round(v)}`)))),
        ...this._powerRows(st.pduLoad),
        ...this._thermalRows(st.thermal),
        el('div', { class: 'lead' }, `${b.ticks} Takte. Lernziel: Redundanz lohnt sich – die Shop AG läuft über den Load Balancer auf zwei Servern.`));
    };
    box.render();
    this._ops = box;
    return box;
  }

  /** Plan v10 B2: Last je PDU (nur belegte) */
  _powerRows(pl) {
    const rows = Object.entries(pl ?? {}).filter(([, x]) => x.kw > 0 || x.tripped);
    if (!rows.length) return [];
    const head = el('thead', {}, el('tr', {}, ...['PDU', 'Last', 'Budget', 'Zustand'].map((h) => el('th', {}, h))));
    return [el('div', { class: 'lead' }, 'Strom: Jede PDU hat eine 16-A-Sicherung (3.7 kW). Über 80 % wird es eng – bei A/B-Speisung muss eine Seite im Notfall alles tragen.'),
      el('table', { class: 'mon' }, head, el('tbody', {}, ...rows.map(([id, x]) => el('tr', {}, el('td', {}, id.toUpperCase()), el('td', {}, `${x.kw.toFixed(2)} kW`),
        el('td', {}, `${x.pct} % von ${x.limit} kW`), el('td', {}, el('span', { class: `pill ${!x.tripped && x.pct <= 80 ? 'up' : 'down'}` }, x.tripped ? 'ausgelöst' : x.pct <= 80 ? 'gut' : 'zu hoch'))))))];
  }

  /** Plan v10 B1: Temperaturen je Rack (nur mit Waermelast oder Kuehlern) */
  _thermalRows(th) {
    if (!th || (!th.loadKw && !Object.keys(th.coolers ?? {}).length)) return [];
    const word = { ok: 'gut', warm: 'zu warm', heiss: 'heiss', kritisch: 'kritisch' };
    const pill = (ok, text) => el('span', { class: `pill ${ok ? 'up' : 'down'}` }, text);
    const rackRows = Object.entries(th.racks).filter(([, r]) => r.kw > 0).map(([n, r]) => el('tr', {},
      el('td', {}, n.replace('rack_', 'Rack ')), el('td', {}, `${r.kw} kW`), el('td', {}, `${r.t.toFixed(1)} °C`),
      el('td', {}, pill(r.state === 'ok', (th.overheated ?? []).includes(n) ? 'abgeschaltet' : word[r.state]))));
    const coolerRows = Object.entries(th.coolers ?? {}).map(([id, on]) => el('tr', {},
      el('td', {}, `Kühler ${id.toUpperCase()}`), el('td', {}, '6 kW'), el('td', {}, '–'), el('td', {}, pill(on, on ? 'läuft' : 'aus'))));
    const head = el('thead', {}, el('tr', {}, ...['Rack', 'Last', 'Zuluft', 'Zustand'].map((h) => el('th', {}, h))));
    const lead = `Kühlung: Last ${th.loadKw} kW, wirksame Kühlleistung ${th.coolKw} kW`
      + `${th.contained ? ' (Kaltgang eingehaust)' : ' – ohne Einhausung wirken nur 70 %'}. Zuluft bis 27 °C ist gut.`;
    return [el('div', { class: 'lead' }, lead), el('table', { class: 'mon' }, head, el('tbody', {}, ...rackRows, ...coolerRows))];
  }

  /** Plan v10 N6: Ueberwachung per SNMP - Community, Geraete-Adressen, Ergebnis der Abfragen */
  _snmpBox(dev, info) {
    const m = info.snmpManager;
    const stop = (i) => { i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); return i; };
    const community = stop(el('input', { value: m?.community ?? '', placeholder: 'Community, z. B. rzmon' }));
    const targets = stop(el('input', { value: (m?.targets ?? []).join(', '), placeholder: 'Adressen, z. B. 192.168.1.2' }));
    const msg = el('div', { class: 'ui-msg' });
    const save = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'snmp_manager', device: dev, community: community.value, targets: targets.value.split(/[\s,;]+/).filter(Boolean) });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? 'Gespeichert – die erste Abfrage läuft nach wenigen Sekunden.' : r.reason;
    } }, 'Überwachung speichern');
    const word = { ok: 'antwortet', waiting: 'wartet', timeout: 'keine Antwort', unreachable: 'nicht erreichbar' };
    const rows = (m?.devices ?? []).map((x) => el('tr', {}, el('td', { class: 'mono' }, x.target), el('td', {}, x.name || '–'),
      el('td', {}, el('span', { class: `pill ${x.status === 'ok' ? 'up' : 'down'}` }, word[x.status] ?? x.status)),
      el('td', {}, x.ifs ? `${x.up} von ${x.ifs} Ports aktiv` : '–'), el('td', {}, x.uptime === null ? '–' : `${Math.round(x.uptime / 100)} s`)));
    return [el('div', { class: 'lead' }, 'Überwachung (SNMP): Dieser Server fragt die Geräte regelmässig ab (UDP 161) und nimmt Traps an (UDP 162). Am Gerät: snmp-server community <Community> ro.'),
      el('div', { class: 'row' }, community, targets, save), msg,
      ...(rows.length ? [el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Adresse', 'Name', 'Status', 'Ports', 'Laufzeit'].map((h) => el('th', {}, h)))), el('tbody', {}, ...rows))] : [])];
  }

  /** Plan v17 K3: Metrik-Server (Ziele + Alarm), Zustand der Ziele, aktive Alarme, Telemetrie und Top-Talker */
  _nmsBox(dev, info) {
    const m = info.metricsServer;
    const nms = info.nms ?? { targets: [], alerts: [], telemetry: [], flows: [] };
    const stop = (i) => { i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); return i; };
    const targets = stop(el('input', { value: (m?.targets ?? []).join(', '), placeholder: 'Ziele, z. B. 192.168.1.80, 192.168.1.81' }));
    const alarm = el('input', { type: 'checkbox', ...(m?.rules?.some((r) => r.metric === 'up') ? { checked: '' } : {}) });
    const msg = el('div', { class: 'ui-msg' });
    const save = el('button', { class: 'btn', onclick: async () => {
      const r = await this.kern().send({ action: 'metrics_server', device: dev, targets: targets.value.split(/[\s,;]+/).filter(Boolean), alarm: alarm.checked });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? (targets.value.trim() ? 'Gespeichert – die erste Abfrage läuft nach 15 Sekunden.' : 'Metrik-Server ausgeschaltet.') : r.reason;
    } }, 'Metrik-Server speichern');
    const fmtB = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : b >= 1e3 ? `${(b / 1e3).toFixed(1)} kB` : `${b} B`);
    const table = (head, rows) => el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))), el('tbody', {}, ...rows));
    return [el('div', { class: 'lead' }, 'Kennzahlen (Pull): Dieser Server holt alle 15 Sekunden /metrics von den Zielen und löst Alarme aus. Die Überwachung erscheint auch auf dem Wandbildschirm.'),
      el('div', { class: 'row' }, targets, save), el('label', { class: 'check' }, alarm, el('span', {}, 'Alarm «Ziel nicht erreichbar»', el('small', { class: 'hint' }, 'kritisch, sobald eine Abfrage scheitert (up < 1)'))), msg,
      ...(nms.targets.length ? [table(['Ziel', 'Status'], nms.targets.map((x) => el('tr', {}, el('td', { class: 'mono' }, x.address), el('td', {}, el('span', { class: `pill ${x.up ? 'up' : 'down'}` }, x.up ? 'erreichbar' : 'keine Antwort')))))] : []),
      ...(nms.alerts.length ? [table(['Alarm', 'Ziel', 'Stufe'], nms.alerts.map((a) => el('tr', {}, el('td', {}, a.rule), el('td', { class: 'mono' }, a.target), el('td', {}, el('span', { class: `pill ${a.state === 'firing' ? 'down' : ''}` }, a.state === 'firing' ? a.severity : 'wartet')))))] : []),
      ...(nms.telemetry.length ? [el('div', { class: 'lead' }, 'Telemetrie (Push):'), table(['Gerät', 'von', 'Werte'], nms.telemetry.map((x) => el('tr', {}, el('td', {}, x.target), el('td', { class: 'mono' }, x.from),
        el('td', { class: 'mono' }, x.samples.map((v) => `${v.path.replace(/^\/interfaces\/interface\[name=([^\]]+)\]\/state\/counters\//, '$1 ')} = ${v.value}`).join(' · ')))))] : []),
      ...(nms.flows.length ? [el('div', { class: 'lead' }, 'Flussanalyse – Top-Talker:'), table(['Quelle', 'Ziel', 'Port', 'Menge', 'Exporter'], nms.flows.map((x) => el('tr', {}, el('td', { class: 'mono' }, x.src), el('td', { class: 'mono' }, x.dst),
        el('td', {}, String(x.dstPort)), el('td', {}, fmtB(x.bytes)), el('td', { class: 'mono' }, x.exporter))))] : [])];
  }

  /** Plan v10 N5: Datensicherung - Sicherungsserver, jetzt sichern, Sicherung zurueckholen */
  _backupTab(dev, info) {
    const box = el('div', { class: 'ui-form wide' });
    const msg = el('div', { class: 'ui-msg' });
    const send = async (x, ok) => {
      msg.className = 'ui-msg';
      msg.textContent = 'Läuft …';
      const r = await this.kern().send({ device: dev, ...x });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? ok : r.reason;
      if (r.type === 'ack') { Object.assign(info, await this.kern().send({ action: 'device_info', device: dev })); render(); }
    };
    const render = () => {
      const server = el('input', { value: info.backupJob?.server ?? '', placeholder: '192.168.1.82' });
      server.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
      const list = info.backups ?? [];
      box.replaceChildren(
        el('div', { class: 'lead' }, 'Gesichert werden die Dienste dieses Servers (Webseiten, DNS-Zone, Load Balancer, DHCP) – auf einen anderen Rechner mit eingeschaltetem «Sicherungsserver» (Reiter Dienste). Der Job sichert jede Stunde; «Jetzt sichern» sofort.'),
        el('label', { class: 'field' }, el('span', {}, 'Sicherungsserver (IP-Adresse)'), server),
        el('div', { class: 'row' }, el('button', { class: 'btn', onclick: () => send({ action: 'backup_job', server: server.value }, 'Sicherungsjob gespeichert.') }, 'Job speichern'),
          el('button', { class: 'btn secondary', onclick: () => send({ action: 'backup_now' }, 'Gesichert.') }, 'Jetzt sichern')),
        el('div', { class: 'lead' }, list.length ? `Sicherungen von ${dev.toUpperCase()} (${list.length}):` : 'Noch keine Sicherung vorhanden.'),
        ...(list.length ? [el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Sicherung', 'auf', 'Grösse', ''].map((h) => el('th', {}, h)))),
          el('tbody', {}, ...list.map((b) => el('tr', {}, el('td', { class: 'mono' }, b.name), el('td', {}, b.server.toUpperCase()), el('td', {}, `${b.bytes} B`),
            el('td', {}, el('button', { class: 'btn secondary', onclick: () => send({ action: 'backup_restore', name: b.name }, 'Wiederhergestellt.') }, 'zurückholen'))))))] : []),
        msg);
    };
    render();
    return box;
  }

  /** Plan v10 N2: DNS-Server - einschalten, Eintraege (A, AAAA, CNAME), Weiterleitung zum Provider */
  _dnsTab(dev, info) {
    const box = el('div', { class: 'ui-form wide' });
    const msg = el('div', { class: 'ui-msg' });
    const send = async (x) => {
      const r = await this.kern().send({ action: 'server_dns', device: dev, ...x });
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? 'Gespeichert.' : r.reason;
      if (r.type === 'ack') { const now = await this.kern().send({ action: 'device_info', device: dev }); info.dnsServer = now.dnsServer; render(); }
      return r;
    };
    const stop = (i) => { i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); return i; };
    const render = () => {
      const d = info.dnsServer;
      const on = el('input', { type: 'checkbox', ...(d ? { checked: '' } : {}) });
      on.addEventListener('change', () => send({ enabled: on.checked }));
      const name = stop(el('input', { placeholder: 'shop.firma.test' }));
      const type = el('select', {}, ...['A', 'AAAA', 'CNAME'].map((t) => el('option', { value: t }, t)));
      const value = stop(el('input', { placeholder: '192.168.1.80' }));
      const fwd = stop(el('input', { value: d?.forwarder ?? '', placeholder: '198.51.100.53' }));
      box.replaceChildren(
        el('div', { class: 'lead' }, 'DNS übersetzt Namen in Adressen. Die Notebooks tragen diesen Server als DNS-Server ein; Namen, die er nicht kennt, fragt er bei der Weiterleitung nach.'),
        el('label', { class: 'check' }, on, el('span', {}, 'DNS-Server', el('small', { class: 'hint' }, 'beantwortet Anfragen auf UDP 53'))),
        ...(d ? [
          el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Name', 'Typ', 'Wert', ''].map((h) => el('th', {}, h)))),
            el('tbody', {}, ...d.records.map((x, k) => el('tr', {}, el('td', { class: 'mono' }, x.name), el('td', {}, x.type), el('td', { class: 'mono' }, x.value),
              el('td', {}, el('button', { class: 'btn secondary', onclick: () => send({ remove: k }) }, 'löschen')))))),
          el('div', { class: 'row' }, name, type, value, el('button', { class: 'btn', onclick: () => send({ add: { name: name.value, type: type.value, value: value.value } }) }, 'Eintrag hinzufügen')),
          el('label', { class: 'field' }, el('span', {}, 'Weiterleitung (Forwarder)'), fwd),
          el('div', {}, el('button', { class: 'btn', onclick: () => send({ forwarder: fwd.value }) }, 'Weiterleitung speichern')),
          // leyoNET 1.23: verschluesseltes DNS - braucht ein Server-Zertifikat (Reiter «Zertifikate»), dem die Clients vertrauen
          ...(this.featureOn('sec.pki') ? [el('h4', {}, 'Verschlüsseltes DNS'),
          ...[['doh', 'DNS over HTTPS (DoH)', 'TCP 443 – sieht aus wie normaler Webverkehr'], ['dot', 'DNS over TLS (DoT)', 'TCP 853']].map(([k, lab, hint]) => {
            const c = el('input', { type: 'checkbox', ...(d[k] ? { checked: '' } : {}) });
            c.addEventListener('change', () => send({ encrypted: k, on: c.checked }));
            return el('label', { class: 'check' }, c, el('span', {}, lab, el('small', { class: 'hint' }, hint)));
          }),
          el('p', { class: 'muted' }, 'Ohne Verschlüsselung sieht jeder im Netz, welche Namen gefragt werden. Für DoH/DoT braucht der Server ein Zertifikat (Reiter «Zertifikate»), dem die Notebooks vertrauen. Test im Terminal: doh <Server-IP> <Name>.')] : [])] : []),
        msg);
    };
    render();
    return box;
  }

  /** Plan v10 B4: Dienste am Server (TFTP, Zeitserver, Sicherungsserver) und abgelegte Dateien */
  _svcTab(dev, info) {
    const svc = info.services ?? {};
    const msg = el('div', { class: 'ui-msg' });
    const box = (key, label, hint) => {
      const c = el('input', { type: 'checkbox', ...(svc[key] ? { checked: '' } : {}) });
      c.addEventListener('change', async () => {
        const r = await this.kern().send({ action: 'host_service', device: dev, service: key, on: c.checked });
        msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
        msg.textContent = r.type === 'ack' ? `${label}: ${c.checked ? 'ein' : 'aus'}` : r.reason;
        if (r.type === 'ack') svc[key] = c.checked; else c.checked = !c.checked;
      });
      return el('label', { class: 'check' }, c, el('span', {}, label, el('small', { class: 'hint' }, hint)));
    };
    const files = info.files ?? [];
    const view = el('pre', { class: 'br-src', style: 'max-height:220px;overflow:auto;display:none' });
    return el('div', { class: 'ui-form wide' },
      el('div', { class: 'lead' }, `Netzdienste auf ${dev.toUpperCase()} (${info.ip || 'noch keine IP'}).`),
      box('tftpServer', 'TFTP-Server', 'nimmt Konfigurationen von Switches und Routern an (UDP 69): copy running-config tftp://<diese IP>/<Datei>'),
      box('ntpServer', 'Zeitserver (NTP)', 'gibt Geräten die Uhrzeit (UDP 123) – Protokolle bekommen richtige Zeitstempel'),
      box('backupServer', 'Sicherungsserver', 'nimmt Sicherungen von anderen Rechnern an'),
      // Plan v17 K3: Netzueberwachung (leyoNET 1.22)
      box('metricsExporter', 'Kennzahlen anbieten', 'stellt Messwerte unter /metrics bereit (HTTP, Port 9100) – ein Metrik-Server holt sie ab'),
      box('telemetryCollector', 'Telemetrie-Collector', 'nimmt Streaming-Telemetrie von Routern an (Port 57400) – am Router: telemetry destination <diese IP> tls'),
      box('flowCollector', 'Flussanalyse', 'nimmt Flussdaten an (IPFIX 4739, NetFlow 2055) und zeigt die Top-Talker – am Router: ip flow-export destination <diese IP>'),
      msg,
      ...this._snmpBox(dev, info),
      ...this._nmsBox(dev, info),
      ...this._radiusBox(dev, info),
      el('div', { class: 'lead' }, files.length ? `Abgelegte Dateien (${files.length}):` : 'Noch keine Dateien abgelegt.'),
      ...(files.length ? [el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Datei', 'Art', 'von', 'Grösse', ''].map((h) => el('th', {}, h)))),
        el('tbody', {}, ...files.map((f) => el('tr', {}, el('td', { class: 'mono' }, f.name), el('td', {}, f.kind === 'config' ? 'Konfiguration' : 'Sicherung'),
          el('td', { class: 'mono' }, f.from || '–'), el('td', {}, `${f.bytes} B`),
          el('td', {}, el('button', { class: 'btn secondary', onclick: () => { view.style.display = ''; view.textContent = f.content; } }, 'anzeigen')))))), view] : []));
  }

  /** Sicherheit (Plan v5 F): Abwehr ein-/ausschalten, Warnungen des Waechters, beim Syslog-Server die empfangenen Meldungen */
  _secTab(dev, info) {
    const isSrv = dev.startsWith('srv');
    const p = info.protect ?? {};
    const msg = el('div', { class: 'ui-msg' });
    const box = (key, label, hint) => {
      const c = el('input', { type: 'checkbox', ...(p[key] ? { checked: '' } : {}) });
      c.addEventListener('change', async () => {
        const r = await this.kern().send({ action: 'host_protect', device: dev, key, on: c.checked });
        msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
        msg.textContent = r.type === 'ack' ? `${label}: ${c.checked ? 'ein' : 'aus'}` : r.reason;
        if (r.type === 'ack') p[key] = c.checked; else c.checked = !c.checked;
      });
      return el('label', { class: 'check' }, c, el('span', {}, label, el('small', { class: 'hint' }, hint)));
    };
    const alerts = info.alerts ?? [];
    const log = info.syslog ?? [];
    return el('div', { class: 'ui-form wide' },
      el('div', { class: 'lead' }, 'Abwehr auf diesem Rechner. Ob sie wirkt, zeigt ein Angriff (Level-Ziele oder die Lehrperson).'),
      box('arpGuard', 'ARP-Wächter', 'merkt sich die MAC-Adresse des Gateways und weist gefälschte ARP-Angaben ab (Spoofing)'),
      box('synCookies', 'SYN-Cookies', 'der Webserver merkt sich halb offene Verbindungen nicht mehr, ein SYN-Flood läuft ins Leere (DoS)'),
      ...(isSrv ? [box('syslogServer', 'Syslog-Server', 'nimmt Meldungen von Switches und Routern an (UDP 514): Angriffe werden nachweisbar')] : []),
      // Plan v5 H: nach BadUSB - Notebook neu aufsetzen (Hintertuer weg, Netzwerk danach neu einrichten)
      ...(info.compromised ? [el('div', { class: 'raid lost' }, el('b', {}, 'Kompromittiert: Ein USB-Stick hat Befehle getippt (BadUSB).'),
        el('button', { class: 'btn', onclick: async () => {
          const r = await this.kern().send({ action: 'host_reset', device: dev });
          msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
          msg.textContent = r.type === 'ack' ? 'Neu aufgesetzt. Jetzt im Reiter Netzwerk neu einrichten.' : r.reason;
          if (r.type === 'ack') info.compromised = false;
        } }, 'Neu aufsetzen'))] : []),
      msg,
      el('div', { class: 'lead' }, alerts.length ? 'Warnungen des Wächters:' : 'Keine Warnungen.'),
      ...(alerts.length ? [el('ul', { class: 'sec-list' }, ...alerts.slice().reverse().map((a) => el('li', { class: 'err' }, a.text)))] : []),
      ...(isSrv && p.syslogServer ? [el('div', { class: 'lead' }, log.length ? 'Empfangene Syslog-Meldungen:' : 'Noch keine Syslog-Meldungen (am Router/Switch: logging host <IP dieses Servers>).'),
        ...(log.length ? [el('ul', { class: 'sec-list mono' }, ...log.slice().reverse().map((m) => el('li', {}, `${m.host} ${m.msgid}: ${m.text}`)))] : [])] : []));
  }

  /** Browser (Plan v5 C): Seite in der leyoNET-Simulation abrufen (DNS, TCP, HTTP) und anzeigen.
   *  Die Seite laeuft ohne Skripte (iframe sandbox, gleicher Ursprung nur fuers Abfangen der Links),
   *  eine CSP blockt alles von aussen - Bilder kommen als data:-URL aus der Simulation. */
  /** leyoOS-Oberflaeche eines Geraets im Rahmen; Anfragen beantwortet leyoos-adapter.js (eine Sitzung je Rahmen) */
  _leyoosFrame(device, name) {
    const frame = el('iframe', { class: 'br-leyoos', title: `leyoOS ${name}`, src: `${import.meta.env.BASE_URL}leyoos/index.html` });
    frame.style.cssText = 'width:100%;height:100%;border:0;background:#fff';
    const sitzung = new LeyoosSitzung(this.kern, device, { basis: import.meta.env.BASE_URL });
    const hoeren = async (e) => {
      if (!frame.isConnected) { window.removeEventListener('message', hoeren); return; }
      if (e.source !== frame.contentWindow || e.origin !== location.origin || e.data?.typ !== 'leyoos') return;
      const { status, daten } = await sitzung.anfrage(e.data);
      frame.contentWindow?.postMessage({ typ: 'leyoos-antwort', id: e.data.id, status, daten }, location.origin);
    };
    window.addEventListener('message', hoeren);
    return frame;
  }

  _browserTab(nb) {
    this._browser ??= new Map();
    const mem = this._browser.get(nb) ?? { url: 'http://', back: [] };
    this._browser.set(nb, mem);
    const addr = el('input', { class: 'addr', value: mem.url, spellcheck: 'false', autocomplete: 'off', placeholder: 'Adresse, z.B. 192.168.1.80' });
    const lock = el('span', { class: 'br-lock', title: '' }); // leyoNET 1.23: Schloss (https gueltig) oder Warnung
    const steps = el('ol', { class: 'br-steps', 'aria-live': 'polite' });
    const page = el('div', { class: 'br-page' }, el('p', { class: 'br-empty' }, 'Adresse eingeben, z.B. 192.168.1.80 – darunter siehst du, was im Netz passiert (DNS, TCP, HTTP).'));
    let view = 'page';
    let last = null;
    const viewBtn = el('button', { class: 'btn secondary', onclick: () => { view = view === 'page' ? 'source' : 'page'; viewBtn.textContent = view === 'page' ? 'Quelltext' : 'Seite'; render(); } }, 'Quelltext');
    const backBtn = el('button', { class: 'btn secondary', title: 'Zurück', onclick: () => { const u = mem.back.pop(); if (u) load(u, false); } }, '←');
    const render = () => {
      const r = last;
      if (!r) return;
      backBtn.disabled = !mem.back.length;
      const https = /^https:/i.test(r.url ?? '');
      lock.textContent = r.secure ? '🔒' : https ? '⚠️' : 'ⓘ';
      lock.className = `br-lock ${r.secure ? 'ok' : https ? 'warn' : ''}`;
      lock.title = r.secure && r.cert ? `Sicher: Zertifikat für ${r.cert.subject}, ausgestellt von ${r.cert.issuer}, gültig bis ${r.cert.until}`
        : https ? 'Nicht sicher: Das Zertifikat wurde nicht akzeptiert (siehe Schritte unten).' : 'Nicht verschlüsselt (http)';
      const bad = !r.ok ? (r.failAt >= 0 ? r.failAt : (r.steps?.length ?? 0) - 1) : -1;
      steps.replaceChildren(...(r.steps ?? []).map((t, i) => el('li', { class: i === bad ? 'err' : '' }, t)));
      if (view === 'source') { page.replaceChildren(el('pre', { class: 'br-src' }, r.source || 'Noch keine Antwort erhalten.')); return; }
      if (r.dataUrl) { page.replaceChildren(el('div', { class: 'br-img' }, el('img', { src: r.dataUrl, alt: r.url }))); return; }
      if (r.status == null) { page.replaceChildren(el('div', { class: 'br-fail' }, el('b', {}, 'Seite nicht erreichbar'), el('span', {}, r.why ?? (r.steps ?? []).at(-1) ?? r.reason ?? ''))); return; }
      const frame = el('iframe', { sandbox: 'allow-same-origin', title: `Seite ${r.url}` });
      frame.srcdoc = '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">'
        + '<style>body{font:15px/1.5 system-ui,sans-serif;margin:16px;color:#111;background:#fff}</style>' + withImages(r);
      frame.addEventListener('load', () => {
        frame.contentDocument?.addEventListener('click', (e) => {
          const a = e.target?.closest?.('a[href]');
          if (!a) return;
          e.preventDefault();
          try { load(new URL(a.getAttribute('href'), r.url).href); } catch { /* ungueltiger Link */ }
        });
      });
      page.replaceChildren(frame);
    };
    /** <img src="bild.png"> durch die von der Simulation nachgeladenen Bilder ersetzen (nicht geladene bleiben leer) */
    const withImages = (r) => r.body.replace(/(<img\b[^>]*\bsrc\s*=\s*)(["'])([^"']+)\2/gi, (m, head, q, src) => {
      if (/^data:/i.test(src)) return m;
      let path = '';
      try { path = new URL(src, r.url).pathname; } catch { return `${head}${q}${q}`; }
      return `${head}${q}${r.images?.[path] ?? ''}${q}`;
    });
    const load = async (url, push = true) => {
      url = url.trim();
      if (!url || url === 'http://') return;
      if (push && last?.url && last.url !== url) mem.back.push(last.url);
      addr.value = url;
      steps.replaceChildren(el('li', { class: 'muted' }, 'lädt …'));
      // leyoOS (User 2026-12-29): Verwaltungsadresse eines Switches/Routers -> echte leyoOS-Oberflaeche, wenn erreichbar
      const ly = await this.kern().send({ action: 'leyoos_ziel', from: nb, url });
      if (ly.type === 'ack' && (ly.device || ly.host)) {
        last = null;
        mem.url = addr.value = `https://${ly.host}/`;
        lock.textContent = ly.device ? '⚠️' : 'ⓘ';
        lock.className = `br-lock ${ly.device ? 'warn' : ''}`;
        lock.title = ly.device ? 'Selbst signiertes Zertifikat (ab Werk). In echt: Fingerabdruck mit der Gerätekonsole vergleichen.' : '';
        steps.replaceChildren(...(ly.steps ?? []).map((t, i, a) => el('li', { class: !ly.device && i === a.length - 1 ? 'err' : '' }, t)));
        page.closest('.ui-win')?.classList.toggle('wide', !!ly.device); // leyoOS braucht Platz (Seitenleiste + Tabellen)
        page.replaceChildren(ly.device ? this._leyoosFrame(ly.device, ly.hostname)
          : el('div', { class: 'br-fail' }, el('b', {}, 'Seite nicht erreichbar'), el('span', {}, (ly.steps ?? []).at(-1) ?? '')));
        return;
      }
      const r = await this.kern().send({ action: 'host_http', device: nb, url });
      if (r.type === 'reject') { last = { url, ok: false, status: null, steps: [r.reason] }; render(); return; }
      last = r;
      mem.url = addr.value = r.url ?? url;
      render();
    };
    addr.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') load(addr.value); });
    const go = el('button', { class: 'btn', onclick: () => load(addr.value) }, 'Laden');
    if (mem.url && mem.url !== 'http://') setTimeout(() => load(mem.url, false), 0);
    return el('div', { class: 'ui-browser' }, el('div', { class: 'br-bar' }, backBtn, lock, addr, go, viewBtn), steps, page);
  }

  _termTab(nb) {
    let ssh = null; // { session, prompt } nach erfolgreichem ssh
    let pending = null; // { user, target } wartet auf Passwort
    const t = terminal({
      prompt: 'C:\\> ',
      secret: () => !!pending,
      onTab: async (line) => (ssh ? (await this.kern().send({ action: 'console_complete', session: ssh.session, line })).line : null),
      onLine: async (raw) => {
        const kern = this.kern();
        const line = raw.trim();
        if (pending) {
          const p = pending;
          pending = null;
          const r = await kern.send({ action: 'ssh', from: nb, target: p.target, user: p.user, password: raw });
          if (r.type === 'reject') { t.print(r.reason); t.setPrompt('C:\\> '); return; }
          ssh = { session: r.session };
          if (r.lines.length) t.print(...r.lines);
          t.setPrompt(`${r.prompt} `);
          return;
        }
        if (ssh) {
          const r = await kern.send({ action: 'console', session: ssh.session, line: raw });
          if (r.lines?.length) t.print(...r.lines);
          if (r.close || r.type === 'reject') { ssh = null; t.print('Verbindung getrennt.'); t.setPrompt('C:\\> '); }
          else t.setPrompt(`${r.prompt} `);
          return;
        }
        const [cmd, ...args] = line.split(/\s+/);
        if (!cmd) return;
        if (cmd === 'help' || cmd === '?') {
          t.print('Befehle: ipconfig | ping <adresse> | curl <url> | nslookup <name> [server] | doh <server> <name> | dot <server> <name> | ble list | ble read <sensor> | ssh <benutzer>@<adresse> | cls',
            'Webseiten ansehen: Reiter «Browser». doh/dot fragen den DNS-Server verschlüsselt (HTTPS bzw. TLS) – der Server braucht ein Zertifikat, dem dieses Gerät vertraut.');
        } else if (cmd === 'cls' || cmd === 'clear') {
          t.clear();
        } else if (cmd === 'ipconfig') {
          const i = await kern.send({ action: 'device_info', device: nb });
          t.print('Ethernet-Adapter Ethernet:', `   IPv4-Adresse  . . . . . : ${i.ip || '(keine)'}`,
            `   Subnetzmaske  . . . . . : ${i.mask || '(keine)'}`, `   Standardgateway . . . . : ${i.gateway || ''}`);
        } else if (cmd === 'ping') {
          if (!args[0]) { t.print('Syntax: ping <adresse>'); return; }
          const r = await kern.send({ action: 'host_ping', device: nb, target: args[0] });
          t.print(...(r.lines ?? [r.reason]));
        } else if (cmd === 'curl') {
          if (!args[0]) { t.print('Syntax: curl http://<adresse>/'); return; }
          const r = await kern.send({ action: 'host_http', device: nb, url: args[0] });
          t.print(...(r.lines ?? [r.reason]));
        } else if (cmd === 'nslookup' || cmd === 'doh' || cmd === 'dot' || cmd === 'ble') { // leyoNET 1.23, BLE-Sensor
          const r = await kern.send({ action: cmd === 'ble' ? 'host_ble' : 'host_cmd', device: nb, line });
          t.print(...(r.lines ?? [r.reason]));
        } else if (cmd === 'ssh') {
          const m = /^([^@\s]+)@(\S+)$/.exec(args[0] ?? '');
          if (!m) { t.print('Syntax: ssh <benutzer>@<adresse>'); return; }
          pending = { user: m[1], target: m[2] };
          t.setPrompt(`${m[1]}@${m[2]}'s password: `);
        } else {
          t.print(`"${cmd}" ist nicht als Befehl bekannt. (help)`);
        }
      },
    });
    t.print('leyoNET-DC Notebook – Eingabeaufforderung. «help» zeigt die Befehle.');
    return t.root;
  }

  _consoleTab(nb) {
    const wrap = el('div', { style: 'height:100%' });
    (async () => {
      const kern = this.kern();
      const info = await kern.send({ action: 'device_info', device: nb });
      if (!info.console) {
        wrap.append(el('div', { class: 'ui-msg err' }, 'Kein Konsolkabel eingesteckt. Konsolkabel (Shop) von der USB-Buchse '
          + 'links am Notebook an den CON-Port eines Switches stecken.'));
        return;
      }
      const r = await kern.send({ action: 'console_open', device: info.console, from: nb });
      if (r.type === 'reject') { wrap.append(el('div', { class: 'ui-msg err' }, r.reason)); return; }
      const session = r.session;
      const t = terminal({
        prompt: `${r.prompt} `,
        title: `Konsole → ${info.console} · 9600 8N1`,
        onTab: async (line) => (await this.kern().send({ action: 'console_complete', session, line })).line,
        onLine: async (line) => {
          const o = await this.kern().send({ action: 'console', session, line });
          if (o.type === 'reject') { t.print(o.reason); return; }
          if (o.lines.length) t.print(...o.lines);
          if (o.close) { t.print('[Sitzung beendet]'); t.input.disabled = true; } else t.setPrompt(`${o.prompt} `);
        },
      });
      t.print(`Konsole ${info.console} (9600 8N1) - leyoNET-Befehlszeile. "?" zeigt die moeglichen Befehle, Tab ergaenzt.`, ...r.lines);
      wrap.append(t.root);
      setTimeout(() => t.input.focus(), 0);
    })();
    return wrap;
  }

  // ---------- KVM / Rack-Konsole ----------
  /** KVM-Schublade: ein Reiter pro Netzgeraet im Rack, jeweils dessen leyoNET-Konsole. */
  openKvm(kvm, devices) {
    const tabs = {};
    for (const d of devices) {
      const label = { sw: 'Switch', cs: 'Core-Switch', rt: 'Router', fw: 'Firewall', wc: 'WLAN-Controller' }[d.id.slice(0, 2)] ?? d.id;
      tabs[`${label} ${d.id}`] = () => this._kvmTab(kvm, d.id);
    }
    const w = this._win('Rack-Konsole', tabs, { icon: 'KVM', sub: `${kvm.toUpperCase()} · Konsolserver für alle Netzgeräte im Rack` });
    this._show(w.win);
    w.select(Object.keys(tabs)[0]);
  }

  _kvmTab(kvm, device) {
    const wrap = el('div', { style: 'height:100%' });
    (async () => {
      const r = await this.kern().send({ action: 'console_open', device, from: kvm });
      if (r.type === 'reject') { wrap.append(el('div', { class: 'ui-msg err' }, r.reason)); return; }
      const session = r.session;
      const t = terminal({
        prompt: `${r.prompt} `,
        title: `${kvm.toUpperCase()} → ${device}`,
        onTab: async (line) => (await this.kern().send({ action: 'console_complete', session, line })).line,
        onLine: async (line) => {
          const o = await this.kern().send({ action: 'console', session, line });
          if (o.type === 'reject') { t.print(o.reason); return; }
          if (o.lines.length) t.print(...o.lines);
          if (o.close) { t.print('[Sitzung beendet]'); t.input.disabled = true; } else t.setPrompt(`${o.prompt} `);
        },
      });
      t.print(`KVM ${kvm} -> ${device} - leyoNET-Befehlszeile. "?" zeigt die Befehle, Tab ergaenzt.`, ...r.lines);
      wrap.append(t.root);
      setTimeout(() => t.input.focus(), 0);
    })();
    return wrap;
  }

  // ---------- Shop / Inventar ----------
  /** tab: 'Shop' (Taste B) oder 'Inventar' (Taste I) - beide Tabs im selben Fenster. */
  openShop(tab = 'Shop') {
    const w = this._win('Material', { Inventar: () => this._invTab(), Shop: () => this._shopTab() },
      { icon: 'CHF', sub: 'Inventar: Artikel anklicken = in die Hand nehmen und weiterspielen · Shop: kaufen' });
    w.win.classList.add('shop'); // Hotbar bleibt darueber anklickbar
    this._show(w.win);
    w.select(tab);
  }

  /** Inventar: eigener Bestand als Karten; Klick waehlt den Artikel fuer das naechste Kabel/Modul
   *  (wie Hotbar 1-9). "Auto" = passendes Kabel automatisch. */
  _invTab() {
    const box = el('div');
    const render = () => {
      const st = this.state() ?? {};
      const sel = this.selected?.() ?? null;
      const have = (this.level().scenario.hardware_katalog ?? []).filter((c) => (st.inventory?.[c.item] ?? 0) > 0);
      // Auswahl gilt sofort: Fenster zu, zurueck ins Spiel (Artikel ist in der Hand)
      const pick = (item) => { this.onSelectItem?.(item); this.close(); };
      const auto = el('div', { class: `card pick ${sel === null ? 'on' : ''}`, onclick: () => pick(null) },
        el('span', { class: 'stock' }, sel === null ? 'in der Hand' : 'Taste 1'),
        el('div', { class: 'art auto' }, 'AUTO'), el('div', { class: 'name' }, 'Automatisch'),
        el('div', { class: 'meta' }, 'kürzestes passendes Kabel aus dem Inventar'));
      const cards = have.map((c, i) => {
        const on = sel === c.item;
        const meta = c.typ === 'rack' || c.typ === 'kuehler' ? 'auf einen Rack-Platz' : c.typ === 'einhausung' ? 'über den Kaltgang' : c.typ === 'geraet' ? `${c.he ?? 1} HE · ins Rack`
        : c.typ === 'notebook' ? 'auf den Tisch' : c.typ === 'sfp' ? `${c.modul} · für SFP-Einschübe` : c.typ === 'werkzeug' ? 'E auf ein brennendes Gerät' : c.typ === 'messgeraet' ? 'E auf einen Port: messen' : c.typ === 'etikett' ? 'E auf ein Gerät: beschriften' : c.typ === 'kabeletikett' ? 'E auf einen gesteckten Port: Kabel beschriften' : c.typ === 'ersatzteil' ? 'Server → Speicher → tauschen' : `${c.laenge} m · ${c.farbe_name}`;
        return el('div', { class: `card pick ${on ? 'on' : ''}`, onclick: () => pick(c.item), title: 'Anklicken: in die Hand nehmen' },
          el('span', { class: 'stock' }, on ? 'in der Hand' : `${st.inventory[c.item]}×`),
          this._art(c), el('div', { class: 'name' }, c.name),
          el('div', { class: 'meta' }, `${meta}${i < 8 ? ` · Taste ${i + 2}` : ''}`));
      });
      const empty = have.length ? '' : el('div', { class: 'ui-msg' }, 'Inventar leer – im Tab „Shop“ kaufen.');
      box.replaceChildren(el('div', { class: 'shop-grid' }, auto, ...cards), empty);
    };
    render();
    this._renderInv = render;
    return box;
  }

  /** Kleines Bild je Artikeltyp (eigene SVGs) */
  _art(c) {
    const col = c.farbe ?? '#8a8f96';
    const svg = {
      patchkabel: `<svg width="120" height="44" viewBox="0 0 120 44"><path d="M8 22 C 40 -6, 80 50, 112 22" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round"/><rect x="0" y="16" width="14" height="12" rx="2" fill="#d8dde3"/><rect x="106" y="16" width="14" height="12" rx="2" fill="#d8dde3"/></svg>`,
      glasfaser: `<svg width="120" height="44" viewBox="0 0 120 44"><path d="M10 18 C 40 -4, 80 44, 110 18" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round"/><path d="M10 26 C 40 4, 80 52, 110 26" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round"/><rect x="0" y="14" width="13" height="16" rx="3" fill="#e9eef2"/><rect x="107" y="14" width="13" height="16" rx="3" fill="#e9eef2"/></svg>`,
      konsolkabel: `<svg width="120" height="44" viewBox="0 0 120 44"><path d="M14 22 C 44 2, 76 42, 106 22" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round"/><rect x="0" y="15" width="16" height="14" rx="3" fill="#3a4654"/><rect x="104" y="16" width="14" height="12" rx="2" fill="#d8dde3"/></svg>`,
      stromkabel: `<svg width="120" height="44" viewBox="0 0 120 44"><path d="M14 22 C 44 0, 76 44, 106 22" fill="none" stroke="#2b2e33" stroke-width="6" stroke-linecap="round"/><rect x="0" y="13" width="17" height="18" rx="3" fill="#15171a"/><rect x="103" y="14" width="17" height="16" rx="2" fill="#15171a"/><rect x="3" y="18" width="2" height="8" fill="#8b96a2"/><rect x="8" y="18" width="2" height="8" fill="#8b96a2"/></svg>`,
      rack: `<svg width="60" height="56" viewBox="0 0 60 56"><rect x="12" y="2" width="36" height="52" rx="2" fill="#3a3f46"/><rect x="16" y="6" width="28" height="44" fill="#15181c"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="18" y="${9 + k * 7}" width="24" height="4" rx="1" fill="#2a2f36"/>`).join('')}</svg>`,
      geraet: `<svg width="130" height="44" viewBox="0 0 130 44"><rect x="4" y="12" width="122" height="20" rx="2" fill="#23272d"/><rect x="4" y="12" width="6" height="20" fill="#3a3f46"/><rect x="120" y="12" width="6" height="20" fill="#3a3f46"/>${Array.from({ length: 12 }, (_, k) => `<rect x="${22 + k * 7}" y="16" width="5" height="5" fill="#0b0c0e"/><rect x="${22 + k * 7}" y="24" width="5" height="5" fill="#0b0c0e"/>`).join('')}<rect x="108" y="18" width="6" height="3" rx="1" fill="${col}"/></svg>`,
      notebook: `<svg width="110" height="50" viewBox="0 0 110 50"><rect x="24" y="4" width="62" height="36" rx="3" fill="#3b4048"/><rect x="28" y="8" width="54" height="28" fill="#0f3b57"/><path d="M14 42 h82 l-6 6 h-70 z" fill="#4a4f58"/></svg>`,
      sfp: `<svg width="90" height="44" viewBox="0 0 90 44"><rect x="10" y="12" width="62" height="20" rx="2" fill="#b9c2cc"/><rect x="66" y="10" width="16" height="24" rx="3" fill="${col}"/><rect x="16" y="18" width="30" height="3" fill="#8b96a2"/></svg>`,
      werkzeug: `<svg width="60" height="56" viewBox="0 0 60 56"><rect x="22" y="12" width="16" height="40" rx="6" fill="${col}"/><rect x="22" y="40" width="16" height="3" fill="#8d96a0"/><rect x="27" y="5" width="6" height="8" fill="#b9c2cc"/><rect x="18" y="3" width="18" height="3" rx="1" fill="#2b2e33"/><path d="M33 8 C 46 10, 48 24, 44 30" fill="none" stroke="#2b2e33" stroke-width="2.5"/><path d="M41 30 l8 14 h-10 z" fill="#2b2e33"/></svg>`,
      kabeletikett: `<svg width="90" height="44" viewBox="0 0 90 44"><path d="M4 30 H86" stroke="#2f6fd6" stroke-width="5" stroke-linecap="round"/><rect x="24" y="6" width="42" height="18" rx="2" fill="#f5f3e6" stroke="#c9ccd2"/><path d="M40 24 v6" stroke="#c9ccd2" stroke-width="3"/><text x="45" y="19" font-family="monospace" font-weight="bold" font-size="9" text-anchor="middle" fill="#111">SW1/07</text></svg>`,
      etikett: `<svg width="90" height="44" viewBox="0 0 90 44"><rect x="8" y="12" width="74" height="20" rx="2" fill="#f2f1ea" stroke="#c9ccd2"/><text x="45" y="27" font-family="monospace" font-weight="bold" font-size="13" text-anchor="middle" fill="#111">SW1</text></svg>`,
      kuehler: `<svg width="50" height="56" viewBox="0 0 50 56"><rect x="10" y="2" width="30" height="52" rx="2" fill="#2b2e33"/><rect x="15" y="6" width="20" height="9" fill="#081016"/><text x="25" y="13.5" font-family="monospace" font-size="7" text-anchor="middle" fill="#3ddc84">22.4</text><g fill="#11161b">${Array.from({ length: 8 }, (_, k) => `<rect x="14" y="${20 + k * 4}" width="22" height="2"/>`).join('')}</g></svg>`,
      einhausung: `<svg width="90" height="50" viewBox="0 0 90 50"><rect x="6" y="6" width="78" height="5" fill="#b9c2cc"/><rect x="6" y="6" width="4" height="40" fill="#b9c2cc"/><rect x="80" y="6" width="4" height="40" fill="#b9c2cc"/><rect x="11" y="12" width="33" height="34" fill="#cfe3ee" stroke="#9fb4c4"/><rect x="46" y="12" width="33" height="34" fill="#cfe3ee" stroke="#9fb4c4"/></svg>`,
      ersatzteil: `<svg width="90" height="44" viewBox="0 0 90 44"><rect x="10" y="8" width="70" height="28" rx="3" fill="#8d96a0"/><rect x="14" y="12" width="44" height="20" rx="2" fill="#c9ced6"/><circle cx="68" cy="22" r="6" fill="#6b7480"/><rect x="62" y="30" width="14" height="3" fill="#2b2e33"/></svg>`,
    }[c.typ] ?? '';
    const art = el('div', { class: 'art' });
    art.innerHTML = svg;
    return art;
  }

  _shopTab() {
    const box = el('div');
    const FILTER = { Alle: () => true, Hardware: (c) => ['rack', 'geraet', 'notebook', 'kuehler', 'einhausung', 'endgeraet'].includes(c.typ), Kupfer: (c) => c.typ === 'patchkabel', Glasfaser: (c) => c.typ === 'glasfaser',
      Module: (c) => c.typ === 'sfp', Konsole: (c) => c.typ === 'konsolkabel', Strom: (c) => c.typ === 'stromkabel',
      Sicherheit: (c) => ['werkzeug', 'ersatzteil', 'messgeraet'].includes(c.typ), Zubehör: (c) => ['etikett', 'kabeletikett'].includes(c.typ) };
    let filter = 'Alle';
    const render = () => {
      const st = this.state() ?? {};
      const cat = (this.level().scenario.hardware_katalog ?? []).filter(FILTER[filter]);
      const filters = Object.keys(FILTER).map((f) => el('button', { class: `filter ${f === filter ? 'on' : ''}`,
        onclick: () => { filter = f; render(); } }, f));
      const m = this._shopMsg;
      const msg = el('div', { class: `ui-msg ${m ? (m.ok ? 'ok' : 'err') : ''}` }, m?.text ?? '');
      const cards = cat.map((c) => {
        const have = st.inventory?.[c.item] ?? 0;
        const btn = el('button', { class: 'btn', onclick: async () => {
          const r = await this.kern().send({ action: 'buy', item: c.item, qty: 1 });
          this._shopMsg = { ok: r.type === 'ack', text: r.type === 'ack' ? `${c.name} gekauft.` : r.reason };
          setTimeout(render, 0);
        } }, 'Kaufen');
        if (!st.unlimited && (c.preis ?? 0) > (st.budget ?? 0)) btn.disabled = true;
        const meta = c.typ === 'rack' ? '42 HE · 2 PDUs · auf einen Rack-Platz'
          : c.typ === 'kuehler' ? '6 kW Kühlleistung · auf einen Rack-Platz · braucht Strom (hinten IN)'
          : c.typ === 'einhausung' ? 'Türen + Dach über dem Kaltgang: kalte und warme Luft mischen sich nicht'
          : c.typ === 'geraet' ? `${c.he ?? 1} HE · ins Rack` : c.typ === 'notebook' ? 'auf einen Platz am Tisch'
          : c.typ === 'endgeraet' ? { kit_printer: 'Büro: auf den Druckerplatz, Kabel zur Datendose', kit_tablet: 'Büro: auf den Besprechungstisch, verbindet sich per WLAN', kit_roompanel: 'Büro: an die Wand im Besprechungsraum, Kabel zur Datendose' }[c.vorlage]
          : c.typ === 'sfp' ? `${c.modul} · für SFP-Einschübe` : c.typ === 'werkzeug' ? 'CO₂ löscht ohne Rückstände – nie Wasser oder Pulver an Elektronik'
          : c.typ === 'etikett' ? 'Ein Etikett je Gerät: zeigt, welches Gerät welches ist'
          : c.typ === 'kabeletikett' ? 'Fahne an beiden Kabelenden: wohin führt dieses Kabel?'
          : c.typ === 'messgeraet' ? 'In die Hand nehmen, E auf einen Port: Signal, Augendiagramm, Leitungslänge'
          : c.typ === 'ersatzteil' ? 'Ersatz für eine defekte Disk im RAID (Server → Speicher)' : `${c.laenge} m · ${c.farbe_name}`
          + (c.klasse === 'console' ? ' · USB ↔ RJ45' : c.klasse === 'sfp' ? ' · LC-Duplex' : c.klasse === 'power' ? ' · PDU → Netzteil' : ' · RJ45');
        return el('div', { class: 'card' }, el('span', { class: `stock ${have ? '' : 'zero'}` }, `${have}× im Inventar`),
          this._art(c), el('div', { class: 'name' }, c.name), el('div', { class: 'meta' }, meta),
          el('div', { class: 'row' }, el('span', { class: 'price' }, `CHF ${c.preis.toFixed(2)}`), btn));
      });
      // Filter, Budget und Meldung bleiben beim Scrollen oben stehen (.shop-top ist sticky)
      box.replaceChildren(
        el('div', { class: 'shop-top' }, ...filters,
          el('div', { class: 'shop-budget' }, 'Budget', el('b', {}, st.unlimited ? '∞ unbeschränkt' : `CHF ${(st.budget ?? 0).toFixed(2)}`)), msg),
        el('div', { class: 'shop-grid' }, ...cards));
    };
    render();
    this._renderShop = render;
    return box;
  }

  /** Nach jedem Kern-Zustand aufrufen: Shop aktualisieren, Notebook-Displays neu zeichnen. */
  refresh() {
    if (this.overlay?.querySelector('.card.pick')) this._renderInv?.();
    else if (this.overlay && this._renderShop && this.overlay.querySelector('.shop-grid')) this._renderShop();
    this._renderPlan?.();
    if (this._guide?.isConnected) this._guide.render();
    if (this._ops?.isConnected) this._ops.render(); // Helpdesk / Monitoring live
    if (this._access?.isConnected) this._access.render(); // Zutritt live
    this.drawScreens();
  }

  // ---------- Anleitung zum Level (User 2026-12-15): Schritte, Kaufliste, Hinweise ----------
  _kauftabelle(rows) {
    const sum = rows.reduce((n, r) => n + r.need * r.preis, 0);
    return el('table', { class: 'kaufliste' }, el('thead', {}, el('tr', {}, ...['', 'Artikel', 'Stück', 'Preis'].map((h) => el('th', {}, h)))),
      el('tbody', {}, ...rows.map((r) => el('tr', { class: r.have >= r.need ? 'done' : '' }, el('td', {}, r.have >= r.need ? '✓' : '○'), el('td', {}, r.name),
        el('td', {}, `${r.have} / ${r.need}`), el('td', {}, `CHF ${(r.need * r.preis).toFixed(2)}`))),
      el('tr', {}, el('td', {}), el('td', {}, el('b', {}, 'Zusammen')), el('td', {}), el('td', {}, el('b', {}, `CHF ${sum.toFixed(2)}`)))));
  }

  openGuide(tab = null) {
    const live = (draw) => () => { const box = el('div', { class: 'ui-doc guide' }); box.render = () => box.replaceChildren(...draw()); box.render(); this._guide = box; return box; };
    const t = (text) => rich(this.settings, text);
    const lv = this.level();
    const a = ANLEITUNG[lv.id];
    const tabs = {
      Anleitung: live(() => {
        const g = this.guide();
        if (!a) return [el('p', {}, this.settings.legacy(lv.text)), ...(lv.verbund ? [el('p', { class: 'muted' }, ...t('Adressen und Vorgehen stehen auf dem Auftragsblatt ({verbund}).'))] : [])];
        const k = g.schritte.indexOf(false);
        return [el('p', { class: 'lead' }, a.idee), el('ol', { class: 'steps' }, ...a.schritte.map((s, i) => el('li', { class: g.schritte[i] ? 'done' : i === k ? 'now' : '' }, ...t(s.t), ...(s.cli ? [el('pre', {}, s.cli.join('\n'))] : [])))),
          el('p', { class: 'merke' }, el('b', {}, 'Merke: '), a.merke)];
      }),
      Kaufliste: live(() => {
        const { kauf } = this.guide();
        if (!kauf.length) return [el('p', {}, 'Für dieses Level gibt es keine feste Kaufliste: Das meiste steht schon, oder du entscheidest selbst.')];
        const ok = kauf.every((r) => r.have >= r.need);
        return [el('p', {}, ok ? 'Alles gekauft.' : 'Das brauchst du mindestens. Ein längeres Kabel derselben Art zählt auch.'), this._kauftabelle(kauf),
          ...(lv.verbund ? [el('p', { class: 'muted' }, 'Dazu kommen Patch- und Stromkabel und ein Konsolkabel.')] : []),
          el('div', { class: 'row' }, el('button', { class: 'btn', onclick: () => { this.openShop('Shop'); } }, 'Shop öffnen'))];
      }),
      Hinweise: live(() => {
        const g = this.guide();
        if (!g.hinweis) return [el('p', {}, lv.scenario.ziele?.length ? 'Alle Ziele sind erreicht.' : 'Freies Bauen: hier gibt es keine Ziele und keine Hinweise.')];
        if (!g.hinweiseAn) return [el('p', {}, 'Hinweise sind im Funktionsprofil ausgeschaltet.')];
        const { ziel, texte, n } = g.hinweis;
        return [el('p', {}, 'Nächstes Ziel: ', el('b', {}, ziel.text)), el('ol', {}, ...texte.slice(0, n).map((x) => el('li', {}, ...t(x)))),
          n < texte.length ? el('div', { class: 'row' }, el('button', { class: 'btn', onclick: () => { g.mehr(); this._guide.render(); } }, n ? 'Noch ein Hinweis' : 'Hinweis zeigen'))
            : el('p', { class: 'muted' }, ...t('Mehr Hinweise gibt es zu diesem Ziel nicht. Der Netzplan ({plan}) zeigt, was wirklich verbunden ist.'))];
      }),
    };
    const w = this._win(lv.title.replace(/^Level \d+ - /, ''), tabs, { icon: lv.id.replace(/^L/, '').slice(0, 2), sub: 'Anleitung, Kaufliste und Hinweise' });
    this._show(w.win);
    w.select(tab ?? 'Anleitung');
  }

  // ---------- Netzplan (Plan v4 C) ----------
  openPlan() {
    const canvas = el('canvas');
    const dark = matchMedia('(prefers-color-scheme: dark)');
    let power = false;
    let view = null; // null = alles zeigen (passt sich an), sonst Zoom/Pan des Spielers
    const fit = el('button', { class: 'btn secondary', onclick: () => { view = null; render(); } }, 'Alles zeigen');
    const pw = el('button', { class: 'btn secondary', onclick: () => { power = !power; pw.textContent = power ? 'Strom ausblenden' : 'Strom einblenden'; view = null; render(); } }, 'Strom einblenden');
    const t0 = () => (dark.matches ? THEME.dark : THEME.light);
    const legend = el('div', { class: 'plan-legend' }, ...[['Kupfer', 'cable'], ['Glasfaser', 'fiber'], ['Konsole', 'console'], ['Trunk', 'trunk'], ['Strom', 'power']]
      .map(([n, k]) => el('span', {}, el('i', { style: `border-color:${t0()[k]}` }), n)));
    const size = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });
    const current = () => { const { w, h } = size(); return view ?? fitView(planModel(this.state(), { power }), w, h); };
    const render = () => {
      const { w, h } = size();
      if (!w) return;
      const dpr = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
      const g = canvas.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const plan = planModel(this.state(), { power });
      drawPlan(g, plan, view ?? fitView(plan, w, h), { w, h, theme: t0(), empty: this.settings.legacy('Noch nichts gebaut. Im Shop (B) kaufen und einbauen, der Plan zeichnet mit.') });
    };
    const zoom = (f, mx, my) => {
      const v = current();
      const { w, h } = size();
      const s = Math.min(4, Math.max(0.1, v.s * f));
      // Punkt unter dem Zeiger bleibt stehen
      view = { s, x: v.x + (mx - w / 2) * (1 / v.s - 1 / s), y: v.y + (my - h / 2) * (1 / v.s - 1 / s) };
      render();
    };
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
    const pts = new Map();
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); });
    canvas.addEventListener('pointermove', (e) => {
      const old = pts.get(e.pointerId);
      if (!old) return;
      const others = [...pts].filter(([id]) => id !== e.pointerId).map(([, q]) => q);
      pts.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (others.length) { // zwei Finger: zoomen
        const [ox, oy] = others[0];
        const d0 = Math.hypot(old[0] - ox, old[1] - oy), d1 = Math.hypot(e.offsetX - ox, e.offsetY - oy);
        if (d0 > 4) zoom(d1 / d0, (ox + e.offsetX) / 2, (oy + e.offsetY) / 2);
        return;
      }
      const v = current();
      view = { s: v.s, x: v.x - (e.offsetX - old[0]) / v.s, y: v.y - (e.offsetY - old[1]) / v.s };
      render();
    });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => pts.delete(e.pointerId));
    const box = el('div', { class: 'plan-box' }, canvas, el('div', { class: 'plan-tools' }, fit, pw), legend);
    const w = this._win('Netzplan', { Plan: () => box }, { icon: 'NP', sub: `${this.level()?.title ?? ''} · Rad: zoomen · ziehen: verschieben · Esc: zurück` });
    w.win.classList.add('wide');
    this._show(w.win);
    w.select('Plan');
    this._renderPlan = render;
    requestAnimationFrame(render);
  }

  // ---------- Tischdose (Plan v4 D): auf welches Patchpanel ist sie aufgelegt? ----------
  openDeskOutlet(td) {
    const box = el('div', { class: 'ui-doc' });
    const msg = el('div', { class: 'ui-msg' });
    const act = async (intent, text) => {
      const r = await this.kern().send(intent);
      msg.className = `ui-msg ${r.type === 'ack' ? 'ok' : 'err'}`;
      msg.textContent = r.type === 'ack' ? text : r.reason;
      setTimeout(render, 0);
    };
    const render = () => {
      const st = this.state() ?? {};
      const cur = (st.trunks ?? []).find((t) => t.a === td);
      const rackName = (pp) => (pp.rack ?? '').replace('rack_', 'Rack ').replace('bench_1', 'Pult');
      const pps = (st.devices ?? []).filter((d) => d.id.startsWith('pp'));
      if (cur) {
        const pp = pps.find((d) => d.id === cur.b);
        box.replaceChildren(el('h3', {}, `Aufgelegt auf ${cur.b.toUpperCase()} (${rackName(pp ?? {})})`),
          el('p', {}, `Port 1–8 der Tischdose sind fest mit Port ${cur.first}–${cur.first + 7} des Patchpanels verbunden. Im Rack patchst du diese Ports auf den Switch.`),
          el('div', { class: 'row' }, el('button', { class: 'btn secondary', onclick: () => act({ action: 'desk_unpatch', device: td }, 'Leitung gelöst.') }, 'Leitung lösen')), msg);
        return;
      }
      const rows = pps.map((pp) => el('tr', {}, el('td', {}, el('b', {}, pp.id.toUpperCase())), el('td', {}, rackName(pp)),
        ...[1, 9, 17].map((first) => {
          const why = this.kern().deskPatchBlock?.(pp, first) ?? null;
          const b = el('button', { class: 'btn', title: why ?? 'auflegen', onclick: () => act({ action: 'desk_patch', device: td, pp: pp.id, first },
            `Aufgelegt: Tischdose 1–8 ↔ ${pp.id.toUpperCase()} Port ${first}–${first + 7}.`) }, `${first}–${first + 7}`);
          if (why) b.disabled = true;
          return el('td', {}, b, why ? el('div', { class: 'why' }, why) : '');
        })));
      box.replaceChildren(el('p', {}, 'Die 8 Ports der Tischdose gehen durch die Säule und über die Gitterrinnen ins Rack. Wähle das Patchpanel und den Port-Block.'),
        rows.length ? el('table', {}, el('thead', {}, el('tr', {}, ...['Patchpanel', 'Rack', 'Block', 'Block', 'Block'].map((h) => el('th', {}, h)))), el('tbody', {}, ...rows))
          : el('p', {}, this.settings.legacy('Noch kein Patchpanel eingebaut. Kaufe im Shop (B) eines und baue es in ein Rack ein.')), msg);
    };
    const w = this._win('Tischdose', { Dose: () => box }, { icon: 'TD', sub: '8 × RJ45 am Pult' });
    this._show(w.win);
    w.select('Dose');
    render();
  }

  // ---------- Team (Plan v6) ----------
  /** t: { team, open(), join(code), leave(), list(), canList(), level() } aus main.js */
  _teamTab(t) {
    const box = el('div', { class: 'ui-doc team-tab' });
    const msg = el('div', { class: 'ui-msg' });
    const say = (text, ok = false) => { msg.className = `ui-msg ${ok ? 'ok' : 'err'}`; msg.textContent = text ?? ''; };
    const render = async () => {
      const tm = t.team;
      if (tm.active) {
        box.replaceChildren(el('h3', {}, 'Im Team'),
          el('div', { class: 'team-code' }, el('small', {}, 'Team-Code für die anderen'), el('b', {}, tm.me.code)),
          el('p', {}, `${t.level()?.title ?? tm.me.level} · bis zu 4 Personen. Alle bauen am selben Rechenzentrum; was du tust, sehen die anderen sofort.`),
          el('ul', { class: 'team-list' }, ...tm.members.map((m) => el('li', {}, el('i', { style: `background:${['#1f6fd1', '#e0812a', '#2e9b46', '#b03ab8'][m.color % 4]}` }),
            `${m.name}${m.me ? ' (du)' : ''}${m.host ? ' · führt Takt und Störungen' : ''}${m.online ? '' : ' · offline'}`))),
          el('div', { class: 'row' }, el('button', { class: 'btn secondary', onclick: async () => { await t.leave(); render(); } }, 'Team verlassen')),
          ...this._versus(t, tm, say, render), msg);
        return;
      }
      const code = el('input', { placeholder: 'Team-Code, z.B. K7MP2Q', maxlength: 8, autocomplete: 'off', spellcheck: 'false', style: 'text-transform:uppercase' });
      code.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') joinBtn.click(); });
      const joinBtn = el('button', { class: 'btn', onclick: async () => { say('Beitreten …', true); const e = await t.join(code.value.trim()); if (e) say(e); else this.close(); } }, 'Beitreten');
      const lv = t.level();
      const openBtn = el('button', { class: 'btn', onclick: async () => { const e = await t.open(); if (e) say(e); else render(); } }, 'Team öffnen');
      if (!lv || lv.verbund) openBtn.disabled = true;
      const listBox = el('div');
      box.replaceChildren(el('h3', {}, 'Zusammen bauen'),
        el('p', {}, 'Bis zu 4 Personen arbeiten im selben Rechenzentrum: Wer ein Team öffnet, bekommt einen Code; die anderen geben ihn ein. Die Ziele gelten für alle. In einer Klasse zählt das Level, aber ohne Bestzeit.'),
        el('div', { class: 'row' }, openBtn, el('span', { class: 'muted' }, lv ? `mit dem aktuellen Level: ${lv.title}` : 'zuerst ein Level starten')),
        el('h3', {}, 'Einem Team beitreten'), el('div', { class: 'row' }, code, joinBtn), listBox, msg);
      if (t.canList()) {
        try {
          const list = await t.list();
          listBox.replaceChildren(el('p', { class: 'muted' }, list.length ? 'Offene Teams in deiner Klasse:' : 'In deiner Klasse ist gerade kein Team offen.'),
            ...list.map((x) => el('div', { class: 'row' }, el('span', {}, `${x.code} · ${x.level}${x.ready ? '+' : ''} · ${x.names.join(', ')}`),
              el('button', { class: 'btn secondary', ...(x.full ? { disabled: '' } : {}), onclick: async () => { const e = await t.join(x.code); if (e) say(e); else this.close(); } }, x.full ? 'voll' : 'Beitreten'))));
        } catch { /* ohne Server */ }
      }
    };
    render();
    return box;
  }

  /** Plan v16 T3: Team gegen Team - Rangliste und Herausfordern (nur wer fuehrt) */
  _versus(t, tm, say, render) {
    const out = [el('h3', {}, 'Team gegen Team')];
    if (tm.race) {
      out.push(el('p', {}, tm.race.teacher ? 'Wettkampf der Klasse: alle Teams bauen dasselbe Level. Es zählt, wer zuerst alle Ziele hat.'
        : 'Wettkampf: Es zählt, wer zuerst alle Ziele hat.'), raceTable(tm.race));
    } else out.push(el('p', {}, 'Fordert ein anderes Team heraus, das dasselbe Level spielt: Beide sehen dann, wer vorne liegt.'));
    if (tm.host) {
      const code = el('input', { placeholder: 'Code des anderen Teams', maxlength: 8, autocomplete: 'off', spellcheck: 'false', style: 'text-transform:uppercase' });
      const go = el('button', { class: 'btn secondary', onclick: async () => { const e = await t.team.versus(code.value); if (e) say(e); else render(); } }, 'Herausfordern');
      code.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') go.click(); });
      out.push(el('div', { class: 'row' }, code, go));
    }
    return out;
  }

  // ---------- Team-Chat (Plan v16 T2) ----------
  /** c: { team, send(text) -> Fehler|null, here() -> Fehler|null, colors } aus main.js */
  openChat(c) {
    const list = el('div', { class: 'chat-list' });
    const msg = el('div', { class: 'ui-msg' });
    const fill = () => {
      list.replaceChildren(...(c.team.chat.length ? c.team.chat.slice(-30).map((m) => chatLine(m, c.colors))
        : [el('p', { class: 'muted' }, 'Noch keine Nachrichten. Was du schreibst, sehen alle im Team.')]));
      list.scrollTop = list.scrollHeight;
    };
    const input = el('input', { class: 'chat-in', maxlength: 200, autocomplete: 'off', spellcheck: 'true', placeholder: c.team.chatOn ? 'Nachricht ans Team …' : 'Der Team-Chat ist ausgeschaltet.' });
    if (!c.team.chatOn) input.disabled = true;
    const send = (text) => { const e = c.send(text); if (e) { msg.className = 'ui-msg err'; msg.textContent = e; return; } this.close(); };
    input.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); if (input.value.trim()) send(input.value); else this.close(); } });
    const quick = (label, text) => el('button', { class: 'btn secondary', ...(c.team.chatOn ? {} : { disabled: '' }), onclick: () => send(text) }, label);
    const here = el('button', { class: 'btn', ...(c.team.chatOn ? {} : { disabled: '' }), title: 'Markiert die Stelle, auf die du schaust, für alle im Team', onclick: () => { const e = c.here(); if (e) { msg.className = 'ui-msg err'; msg.textContent = e; } else this.close(); } }, '📍 Hier!');
    const w = this._win('Team-Chat', {
      Chat: () => el('div', { class: 'ui-doc chat-tab' }, list,
        el('div', { class: 'row' }, input, el('button', { class: 'btn', ...(c.team.chatOn ? {} : { disabled: '' }), onclick: () => input.value.trim() && send(input.value) }, 'Senden')),
        el('div', { class: 'row' }, here, quick('Hilfe?', 'Kann mir jemand helfen?'), quick('Komme!', 'Bin unterwegs.'), quick('Erledigt', 'Erledigt.'), quick('Danke', 'Danke!')),
        el('p', { class: 'muted' }, 'Nur dein Team sieht die Nachrichten. Sie bleiben nur, solange das Team offen ist, und werden nicht gespeichert.'), msg),
    }, { icon: '💬', sub: `Team ${c.team.me?.code ?? ''}` });
    this._show(w.win);
    w.select('Chat');
    fill();
    this.chatRefresh = fill;
    setTimeout(() => input.focus(), 0);
  }

  // ---------- Esc-Menue (Plan v4) ----------
  /** actions: { resume, levels, plan } */
  openMenu(actions = {}) {
    const doc = (blocks) => el('div', { class: 'ui-doc' }, ...blocks.map((b) => (b.h ? el('h3', {}, b.h) : el('p', {}, b.p))));
    const ext = (label, href, cls = 'btn secondary') => el('a', { class: cls, href, target: '_blank', rel: 'noopener' }, label);
    const link = (label, sub, href) => {
      const a = ext('', href, 'menu-btn');
      a.append(el('b', {}, label), el('span', {}, sub));
      return a;
    };
    const tabs = {
      Spiel: () => {
        const btn = (label, sub, fn, primary = false) => el('button', { class: `menu-btn ${primary ? 'primary' : ''}`, onclick: fn },
          el('b', {}, label), el('span', {}, sub));
        const lv = this.level();
        const timerBtn = () => {
          const b = btn('', '', () => { actions.timer.toggle(); label(); });
          const label = () => { b.firstChild.textContent = `Speedrun-Timer: ${actions.timer.enabled ? 'ein' : 'aus'}`; b.lastChild.textContent = this.settings.legacy('stoppt die Zeit bis zum letzten Ziel (Taste T)'); b.setAttribute('aria-pressed', actions.timer.enabled); };
          label();
          return b;
        };
        const vb = actions.verbund?.();
        return el('div', { class: 'menu-grid' },
          btn('Weiterspielen', lv ? lv.title : 'zurück ins Rechenzentrum', () => { this.close(); actions.resume?.(); }, true),
          ...(vb ? [btn(`Verbundaufgabe ${'★'.repeat(vb.sterne)}`, this.settings.legacy(`${vb.titel} · Auftragsblatt (J)`), () => actions.openVerbund(), lv?.verbund !== true)] : []),
          btn('Level wählen', `Levels 1–${LEVEL_COUNT}, freies Bauen, Demo-Rechenzentrum`, () => actions.levels?.()),
          ...(actions.restart && lv ? [btn('Level neu starten', 'alles zurück auf Anfang', () => { this.close(); actions.restart(); })] : []),
          btn('Spielstand speichern', actions.saveHint, () => actions.saves()),
          btn('Spielstand öffnen', 'vom Server oder aus einer Datei', () => actions.saves()),
          ...(actions.timer ? [timerBtn()] : []),
          ...(actions.profile ? [btn('Profil', (() => { const p = actions.profile(); return `${p.rank.name} · ${p.xp} XP · Abzeichen und Zertifikate`; })(), () => w.select('Profil'))] : []),
          btn('Einstellungen', 'Tasten, Grafik, Anzeige', () => actions.settings()),
          ...(lv ? [btn('Anleitung zum Level', 'Schritte, Kaufliste und Hinweise', () => this.openGuide())] : []),
          btn('Hilfe', 'kurze Anleitungen', () => actions.help()),
          btn('Netzplan', 'Geräte und Verbindungen als Plan', () => actions.plan?.()),
          ...(actions.team ? [btn('Team', actions.team.team.active ? `Team ${actions.team.team.me.code} · ${actions.team.team.members.length} von 4` : 'zu zweit bis zu viert im selben Rechenzentrum', () => w.select('Team'))] : []),
          btn('Klasse', actions.classroom?.joined ? `${actions.classroom.me.name} · ${actions.classroom.me.label}` : 'mit einem Klassencode beitreten', () => w.select('Klasse')),
          btn('Admin-Board', 'für Lehrpersonen: Klassen, Statistik, live zuschauen', () => w.select('Admin')),
          link('Unterstützen', 'patreon.com/leyonet – freiwillig, leyoNET bleibt kostenlos', LINKS.patreon),
          ...(actions.quit ? [btn('Spiel beenden', 'Desktop-App schliessen', () => actions.quit())] : []));
      },
      Über: () => {
        const d = doc(UEBER);
        d.append(el('div', { class: 'row' }, ext('vonam.ch', LINKS.entwickler, 'btn'), ext('leyonet.ch', LINKS.projekt),
          ext('Auf Patreon unterstützen', LINKS.patreon), ext('Quelltext', LINKS.quelltext)));
        return d;
      },
      Quellen: () => {
        const table = (head, rows) => el('table', {}, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))),
          el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c) => el('td', {}, c))))));
        return el('div', { class: 'ui-doc' }, el('h3', {}, 'Software und Modelle'),
          table(['Bestandteil', 'Zweck', 'Herkunft', 'Lizenz'], QUELLEN.software.map((r) => [r.was, r.zweck, r.quelle, r.lizenz])),
          el('h3', {}, `Texturen: ${QUELLEN.texturen.quelle.replace('https://', '')} (${QUELLEN.texturen.lizenz})`),
          table(['Set', 'Verwendet für'], QUELLEN.texturen.sets.map((r) => [r.id, r.zweck])),
          el('p', {}, 'Geprüft und erzeugt vom Herkunfts-Bot (scripts/herkunft-bot.mjs).'),
          el('div', { class: 'row' }, ext('Lizenztexte', './lizenzen.txt')));
      },
      ...(actions.profile ? { Profil: () => this._profileTab(actions.profile(), actions.certificate) } : {}),
      Klasse: () => this._classTab(actions.classroom),
      ...(actions.team ? { Team: () => this._teamTab(actions.team) } : {}),
      Admin: () => el('div', { class: 'ui-doc' }, el('h3', {}, 'Admin-Board'),
        el('p', {}, actions.classroom?.server ? 'Für Lehrpersonen: Klassen eröffnen, Fortschritt und Zeiten sehen, live zuschauen, anhalten und freigeben. Anmeldung mit Passwort und Authenticator-App.'
          : 'Das Admin-Board braucht den leyoNET-DC-Server. Auf dieser Seite läuft er nicht.'),
        ...(actions.classroom?.server ? [el('div', { class: 'row' }, ext('Admin-Board öffnen', './admin.html', 'btn'))] : []),
        el('p', {}, `Geschaffte Levels in diesem Browser: ${loadWon().size} von ${this.levels.filter((l) => !l.sandbox).length}`),
        ...(actions.startzustand ? [el('h3', {}, 'Eigenes Level'), el('p', {}, 'Den Aufbau, der gerade im Rechenzentrum steht, für ein eigenes Level merken – als Startzustand oder, aus einem Probelauf, als Bauplan «fertig aufgebaut» (Admin-Board, Levels).'),
          el('div', { class: 'row' }, el('button', { class: 'btn secondary', onclick: (e) => { const t = actions.startzustand(); e.currentTarget.after(el('span', { class: 'ui-msg ok' }, t)); } }, 'Aufbau als Startzustand merken'))] : [])),
      Version: () => el('div', { class: 'ui-doc' }, el('h3', {}, `leyoNET DC ${VERSION}`),
        ...CHANGES.map((c) => el('div', { class: 'ver' }, el('div', { class: 'ver-head' }, el('b', {}, c.v), el('span', {}, c.date)),
          el('ul', {}, ...c.items.map((t) => el('li', {}, t)))))),
      Impressum: () => doc(IMPRESSUM),
      Datenschutz: () => doc(DATENSCHUTZ),
    };
    const w = this._win('Menü', tabs, { icon: 'ly', sub: `leyoNET DC ${VERSION} · Esc: weiterspielen` });
    this._show(w.win);
    w.select('Spiel');
  }

  /** Desktop-App: Rueckfrage vor dem Beenden mit ungespeichertem Stand. o: { steps, save(), quit(), back() } */
  openQuit(o) {
    const w = this._win('Spiel beenden', {
      Beenden: () => el('div', { class: 'ui-doc' },
        el('h3', {}, 'Ungespeicherter Stand'),
        el('p', {}, o.steps === 1 ? 'Seit dem letzten Speichern hast du einen Schritt gemacht. Beim Beenden geht er verloren.'
          : `Seit dem letzten Speichern hast du ${o.steps} Schritte gemacht. Beim Beenden gehen sie verloren.`),
        el('div', { class: 'row' },
          el('button', { class: 'btn', onclick: () => o.save() }, 'Zuerst speichern'),
          el('button', { class: 'btn secondary', onclick: () => o.quit() }, 'Ohne Speichern beenden'),
          el('button', { class: 'btn secondary', onclick: () => o.back() }, 'Zurück'))),
    }, { icon: 'ly', sub: 'leyoNET DC', onBack: () => o.back(), backLabel: 'Menü' });
    this._show(w.win);
    w.select('Beenden');
  }

  // ---------- Level-Menue ----------
  openLevels() {
    const won = loadWon();
    const grid = el('div', { class: 'level-grid' });
    this.levels.forEach((l, k) => {
      const card = el('button', { class: `level ${won.has(l.id) ? 'won' : ''}`, onclick: () => this.chooseStart(l), ...(this.levelOpen(l.id) ? this.versionBlock(l) ? { title: this.versionBlock(l) } : this.featureBlock(l) ? { disabled: '', title: this.versionBlock(l) ?? this.featureBlock(l) } : {} : { disabled: '', title: 'für deine Klasse noch nicht offen' }) },
        el('div', { class: 'top' }, el('div', { class: 'num' }, won.has(l.id) ? '✓' : String(k + 1)),
          el('div', { class: 'title' }, l.title.replace(/^Level \d+ - /, ''))),
        el('div', { class: 'desc' }, this.settings.legacy(l.text)),
        el('div', { class: 'tags' }, ...(this.codeOpen(l) ? [] : [el('span', { class: 'lock' }, '🔒 mit Zugangscode')]), ...(this.versionBlock(l) ? [el('span', { class: 'lock' }, '🚧 im Bau · nur Desktop-App')] : this.featureBlock(l) ? [el('span', { class: 'lock' }, '⊘ im Profil aus')] : []), ...(l.tags ?? []).map((t) => el('span', {}, t))));
      grid.append(card);
    });
    const hero = el('div', { class: 'menu-hero' }, logoEl(), el('p', {}, 'Serverraum bauen, verkabeln und konfigurieren – mit dem leyoNET-Simulationskern.'));
    const w = this._win('Level wählen', { Level: () => el('div', {}, hero, grid) }, { icon: 'DC', onBack: this.onHome ? () => this.onHome() : null, backLabel: 'Startbildschirm', sub: `${won.size} von ${this.levels.filter((l) => !l.sandbox).length} geschafft · freies Bauen + Demo-RZ unten` });
    this._show(w.win);
    w.select('Level');
  }

  /** Plan v4 E: selbst aufbauen oder mit gestelltem Aufbau starten (nur Levels mit Bauplan) */
  chooseStart(level) {
    if (!this.levelOpen(level.id)) { toast('Dieses Level ist für deine Klasse noch nicht offen.', 'err'); return; }
    if (this.versionBlock(level)) { if (this.onVersionBlock) this.onVersionBlock(); else toast(this.versionBlock(level), 'err'); return; }
    if (this.featureBlock(level)) { toast(`${this.featureBlock(level)} (Einstellungen → Funktionen).`, 'err'); return; }
    if (!this.codeOpen(level)) { this.onLocked(level); return; }
    const go = (ready) => { this.close(); this.onLevel(level.id, ready); };
    if (!level.bauplan) { go(false); return; }
    const btn = (label, sub, ready, primary) => el('button', { class: `menu-btn ${primary ? 'primary' : ''}`, onclick: () => go(ready) }, el('b', {}, label), el('span', {}, sub));
    const num = level.id.replace(/^L/, '');
    const w = this._win(level.title.replace(/^Level \d+ - /, ''), { Start: () => el('div', { class: 'ui-doc' }, el('p', {}, this.settings.legacy(level.text)),
      ...(ANLEITUNG[level.id] ? [el('p', { class: 'muted' }, ...rich(this.settings, 'Schritt für Schritt: {guide} öffnet im Level die Anleitung mit Kaufliste und Hinweisen.'))] : []),
      el('div', { class: 'menu-grid' },
        btn('Selbst aufbauen', 'Leerer Raum: einkaufen, einbauen, verkabeln', false, true),
        btn('Fertig aufgebaut', 'Geräte stehen schon, Kabel liegen im Inventar', true, false)),
      ...(kaufliste(level).length ? [el('details', {}, el('summary', {}, 'Kaufliste ansehen'), this._kauftabelle(kaufliste(level)))] : [])) },
      { icon: num, sub: 'Wie möchtest du starten?', onBack: () => this.openLevels(), backLabel: 'Level wählen' });
    this._show(w.win);
    w.select('Start');
    w.win.style.height = 'auto';
  }

  /** Urteil des Servers (Klasse): Zeit bestaetigt, Bestzeit, Rangliste */
  _verdict(promise) {
    const box = el('div', { class: 'verdict' }, 'Der Server prüft dein Ergebnis …');
    promise.then((r) => {
      if (!r) { box.remove(); return; }
      box.className = `verdict ${r.error ? 'err' : 'ok'}`;
      box.replaceChildren(r.error ?? `Vom Server bestätigt: ${formatTime(r.ms)}${r.resumed ? ' – aus einem Spielstand, ohne Bestzeit' : r.record ? ' – deine Bestzeit' : `, deine Bestzeit ${formatTime(r.best)}`}`);
      if (r.top?.length) box.after(el('ol', {}, ...r.top.map((t) => el('li', {}, `${t.name} · ${formatTime(t.ms)}`))));
      // Plan v8: Abzeichen vom Server (Nachspiel); XP/Rang rechnet main.js nach dem Auffrischen (r.profile)
      if (!r.error && r.awards) Promise.resolve(r.profile?.()).then((p) => box.after(awardsBox({ badges: r.awards, fresh: r.fresh ?? [], ...(p ?? {}) })));
    });
    return box;
  }

  /**
   * Plan v8: Zertifikat als Druckansicht (Browser: Drucken -> «Als PDF speichern»). Ohne Popup, ohne fremde Quellen.
   * c: { level, ready, result: { count, badges, best?, day? }, name (Pseudonym) | null, confirmed }
   * Ohne Klasse: Name nur hier eintippen - er wird gedruckt, nirgends gespeichert oder gesendet.
   */
  openCertificate(c) {
    document.getElementById('cert')?.remove();
    const day = c.result.day ? new Date(`${c.result.day}T12:00:00`) : new Date();
    const date = day.toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric' });
    const nameEl = c.name ? el('div', { class: 'cert-name' }, c.name)
      : el('input', { class: 'cert-name', placeholder: 'Name eintippen (wird nur gedruckt, nicht gespeichert)', maxlength: 60, 'aria-label': 'Name auf dem Zertifikat' });
    const badges = (c.result.badges ?? []).map((b) => BADGE_BY_ID.get(b)).filter(Boolean);
    const close = () => { sheet.remove(); removeEventListener('keydown', esc, true); };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    addEventListener('keydown', esc, true);
    const sheet = el('div', { id: 'cert' },
      el('div', { class: 'cert-tools' }, el('button', { class: 'btn', onclick: () => { document.activeElement?.blur(); print(); } }, 'Drucken / als PDF speichern'),
        el('button', { class: 'btn secondary', onclick: close }, 'Schliessen')),
      el('div', { class: 'cert-page' },
        el('div', { class: 'cert-brand' }, logoEl({ size: 's' }), el('span', {}, 'Datacenter-Simulator')),
        el('div', { class: 'cert-title' }, 'Zertifikat'),
        el('p', {}, 'Hiermit wird bestätigt, dass'), nameEl,
        el('p', {}, `das Level ${c.ready ? '(fertig aufgebaut) ' : ''}erfolgreich abgeschlossen hat:`),
        el('div', { class: 'cert-level' }, c.level.title.replace(/^Level (\d+) - /, 'Level $1 – ')),
        el('div', { class: 'cert-tags' }, ...(c.level.tags ?? []).map((t) => el('span', {}, t))),
        badges.length ? el('div', { class: 'cert-badges' }, el('b', {}, 'Abzeichen'), ...badges.map((b) => el('div', {}, `${b.icon} ${b.name} – ${b.text}`))) : '',
        el('div', { class: 'cert-foot' },
          el('div', {}, el('b', {}, date), el('span', {}, c.result.best ? `Bestzeit ${formatTime(c.result.best)}` : '')),
          el('div', {}, el('span', {}, c.confirmed ? 'Vom Klassen-Server bestätigt: Der Lauf wurde im leyoNET-Simulationskern nachgespielt.'
            : 'Ohne Klasse gespielt: Ergebnis aus diesem Browser, nicht vom Server bestätigt.')))));
    document.body.append(sheet);
    (c.name ? sheet.querySelector('.cert-tools .btn') : nameEl).focus();
  }

  /** Plan v8: Reiter «Profil» - Rang, XP, Abzeichen je Level, Zertifikate. p: { xp, rank, results, source } */
  _profileTab(p, certificate = null) {
    const r = p.rank;
    const bar = el('div', { class: 'xp-bar' }, el('div', { style: `width:${Math.round(r.progress * 100)}%` }));
    const head = el('div', { class: 'profile-head' }, el('div', { class: 'rank-badge' }, String(r.index + 1)),
      el('div', {}, el('b', {}, r.name), el('span', {}, r.next ? `${p.xp} XP – noch ${r.next.xp - p.xp} bis «${r.next.name}»` : `${p.xp} XP – höchster Rang`), bar));
    const chips = (key) => {
      const res = p.results[key];
      if (!(res?.count > 0)) return el('td', { class: 'muted' }, '–');
      return el('td', {}, ...(res.badges ?? []).map((b) => BADGE_BY_ID.get(b)).filter(Boolean).map((b) => el('span', { class: 'chip', title: `${b.name}: ${b.text}` }, b.icon)),
        ...(certificate ? [el('button', { class: 'link', title: 'Zertifikat drucken oder als PDF speichern', onclick: () => certificate(key) }, 'Zertifikat')] : []));
    };
    const levels = this.levels.filter((l) => /^L\d+$/.test(l.id));
    const table = el('table', { class: 'profile-table' }, el('thead', {}, el('tr', {}, el('th', {}, 'Level'), el('th', {}, 'selbst aufgebaut'), el('th', {}, 'fertig aufgebaut'))),
      el('tbody', {}, ...levels.map((l) => el('tr', {}, el('td', {}, l.title.replace(/ - .*/, '')), chips(l.id), chips(`${l.id}+`)))));
    const legend = el('ul', { class: 'badge-legend' }, ...BADGES.map((b) => el('li', {}, el('span', { class: 'chip' }, b.icon), el('b', {}, b.name), ` – ${b.text}`)));
    // Plan v9: Verbundaufgaben (nur in der Klasse, Abnahme durch die Lehrperson)
    const vb = Object.entries(p.verbund ?? {}).sort(([a], [b]) => a.localeCompare(b));
    const vbTable = vb.length ? [el('h3', {}, 'Verbundaufgaben'), el('table', { class: 'profile-table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Aufgabe'), el('th', {}, 'Stand'), el('th', {}, 'Abzeichen'))),
      el('tbody', {}, ...vb.map(([id, r]) => el('tr', {}, el('td', {}, `${id} ${'★'.repeat(r.sterne ?? 1)}`),
        el('td', {}, r.passed || r.ever ? 'abgenommen' : 'noch nicht bestanden'),
        el('td', {}, ...(r.badges ?? []).map((b) => BADGE_BY_ID.get(b)).filter(Boolean).map((b) => el('span', { class: 'chip', title: `${b.name}: ${b.text}` }, b.icon)))))))] : [];
    return el('div', { class: 'ui-doc' }, head, table, ...vbTable,
      el('p', { class: 'muted' }, `${p.source}. Je Level gibt es XP beim ersten Mal und für jedes neue Abzeichen (25 XP), je bestandene Verbundaufgabe 150 XP pro Stern. Ränge: ${RANKS.map((x) => x.name).join(' → ')}.`),
      el('h3', {}, 'Abzeichen'), legend);
  }

  /** Reiter «Klasse» im Menue */
  _classTab(c) {
    const box = el('div', { class: 'ui-doc' });
    const msg = el('div', { class: 'ui-msg' });
    const fail = (e) => { msg.className = 'ui-msg err'; msg.textContent = errorText(e.message); };
    const p = (t) => el('p', {}, t);
    const codeField = (label, btn, fn) => {
      const i = el('input', { autocomplete: 'off', spellcheck: 'false', maxlength: '14', style: 'text-transform:uppercase' });
      const b = el('button', { class: 'btn', onclick: () => fn(i.value).then(render, fail) }, btn);
      i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') b.click(); });
      return el('div', { class: 'row' }, el('label', { class: 'field' }, el('span', {}, label), i), el('div', { style: 'align-self:end' }, b));
    };
    const render = () => {
      msg.textContent = '';
      if (!c?.server) { box.replaceChildren(el('h3', {}, 'Klasse'), p('Hier läuft kein Klassen-Server. Du spielst für dich, dein Fortschritt bleibt auf diesem Gerät.')); return; }
      if (!c.joined) {
        box.replaceChildren(el('h3', {}, 'Klasse beitreten'),
          p('Du bekommst ein zufälliges Pseudonym – bitte keinen Namen eingeben. Gespeichert werden Pseudonym, geschaffte Levels und Zeiten; deine Lehrperson sieht sie, dazu dein offenes Ziel und die Zahl deiner Hinweise, und kann live zuschauen (das Spiel zeigt es dann an).'),
          codeField('Klassencode', 'Beitreten', (v) => c.join(v)), el('h3', {}, 'Auf einem anderen Gerät weiterspielen'), codeField('Dein eigener Code', 'Weiterspielen', (v) => c.resume(v)), msg);
        return;
      }
      let sure = false;
      const del = el('button', { class: 'btn secondary', onclick: () => {
        if (!sure) { sure = true; del.textContent = 'Wirklich alles löschen?'; return; }
        c.leave().then(render, fail);
      } }, 'Klasse verlassen und Daten löschen');
      const res = Object.entries(c.info.results ?? {});
      const top = c.info.leaderboard ?? {};
      box.replaceChildren(el('h3', {}, `${c.me.name} · ${c.me.label}`), p('Sag deiner Lehrperson dein Pseudonym. Mit deinem eigenen Code spielst du auf einem anderen Gerät weiter:'),
        el('p', { class: 'code-big' }, c.me.code),
        ...(res.length ? [el('h3', {}, 'Vom Server bestätigt'), el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Level'), el('th', {}, 'Bestzeit'), el('th', {}, 'Anzahl'))),
          el('tbody', {}, ...res.sort().map(([k, r]) => el('tr', {}, el('td', {}, k.endsWith('+') ? `${k.slice(0, -1)} (fertig aufgebaut)` : k), el('td', {}, r.best ? formatTime(r.best) : '–'), el('td', {}, String(r.count))))))] : []),
        ...Object.keys(top).sort().flatMap((k) => [el('h3', {}, `Rangliste ${k}`), el('ol', {}, ...top[k].map((t) => el('li', {}, `${t.name} · ${formatTime(t.ms)}`)))]),
        el('div', { class: 'row' }, el('button', { class: 'btn secondary', onclick: () => { c.signOut(); render(); } }, 'Auf diesem Gerät abmelden'), del), msg);
    };
    render();
    if (c?.joined) c.refresh().then(render);
    return box;
  }

  // ---------- Verbundsaufgabe ----------
  /** Freigegeben: beginnen oder weiterbauen. start(fresh) -> Promise<Fehlertext|null> */
  openVerbundStart(v, start) {
    const msg = el('div', { class: 'ui-msg' });
    const go = async (fresh) => { const e = await start(fresh); if (e) { msg.className = 'ui-msg err'; msg.textContent = e; } };
    let sure = false;
    const again = el('button', { class: 'btn secondary', onclick: () => { if (!sure) { sure = true; again.textContent = 'Wirklich alles verwerfen?'; return; } go(true); } }, 'Neu beginnen');
    const w = this._win('Verbundaufgabe', { Start: () => el('div', { class: 'ui-doc vb' }, el('div', { class: 'vb-stars', 'aria-label': `${v.sterne} Sterne` }, '★'.repeat(v.sterne), el('span', {}, '★'.repeat(5 - v.sterne))), el('h2', {}, v.titel),
      el('p', {}, `Deine Klasse baut gemeinsam einen Verbund aus Rechenzentren. Du baust einen Standort, schliesst ihn an und die Lehrperson nimmt ihn ab. Richtzeit ${v.dauer} Minuten.`),
      ...(v.modus === 'fertig' ? [el('p', {}, el('b', {}, 'Fertig aufgebaut: '), 'Die Geräte stehen schon im Rack, du verkabelst und konfigurierst.')] : v.modus === 'fehler' ? [el('p', {}, el('b', {}, 'Fehlersuche: '), 'Der Standort ist fertig gebaut, aber es stecken Fehler darin. Finde und behebe sie.')] : []),
      el('p', {}, v.running ? 'Du hast schon begonnen – dein Stand liegt auf dem Server.' : 'Dein aktuelles Level wird verlassen.'),
      el('div', { class: 'row' }, el('button', { class: 'btn', onclick: () => go(false) }, v.running ? 'Weiterbauen' : 'Beginnen'), ...(v.running ? [again] : [])), msg) }, { icon: 'ly', sub: v.seat ? `Platz ${v.seat}` : 'freigegeben von deiner Lehrperson' });
    this._show(w.win);
    w.select('Start');
    w.win.style.height = 'auto';
  }

  /** Auftragsblatt + Ziele. check() -> Promise<{ goals, level, partner }> (Test auf dem Server) */
  openAuftrag(level, { check, result = null, partner = null }) {
    const b = level.blatt;
    const tabs = {
      Auftrag: () => el('div', { class: 'ui-doc vb' }, el('div', { class: 'vb-stars' }, '★'.repeat(b.sterne), el('span', {}, '★'.repeat(5 - b.sterne))), el('h2', {}, b.titel), el('p', {}, b.story),
        el('h3', {}, `Deine Adressen – Standort ${b.ort}`), el('table', { class: 'vb-blatt' }, el('tbody', {}, ...b.zeilen.map(([k, v]) => el('tr', {}, el('th', {}, k), el('td', {}, el('code', {}, v)))))),
        el('p', { class: 'muted' }, 'Diese Werte gelten nur für deinen Platz – die Konfiguration von nebenan funktioniert hier nicht.'),
        el('h3', {}, 'Vorgehen'), el('ol', {}, ...b.schritte.map((t) => el('li', {}, t))), el('p', {}, el('b', {}, 'Material: '), b.bedarf),
        el('p', {}, el('b', {}, 'Partner: '), `Platz ${b.partner}. ${partner ? 'Sein Standort ist am Netz und antwortet selbst.' : 'Solange sein Standort nicht steht, antwortet der Referenz-Standort der Zentrale.'}`)),
      Ziele: () => {
        const list = el('div', { class: 'vb-goals' });
        const msg = el('div', { class: 'ui-msg' });
        const draw = (goals, server) => list.replaceChildren(...level.scenario.ziele.map((z) => {
          const g = goals.find((x) => x.id === z.id);
          return el('div', { class: `vb-goal ${g?.done ? 'done' : ''}` }, el('i', {}, g?.done ? '✓' : ''), el('span', {}, z.text, ...(z.gemeinsam ? [el('em', {}, 'gemeinsam')] : [])), el('small', {}, server ? 'Server' : ''));
        }));
        draw(this.state()?.goals ?? [], false);
        const btn = el('button', { class: 'btn', onclick: async () => {
          btn.disabled = true;
          msg.className = 'ui-msg';
          msg.textContent = 'Der Server spielt deinen Standort nach …';
          try {
            const r = await check();
            draw(r.goals, true);
            const n = r.goals.filter((g) => g.done).length;
            msg.className = `ui-msg ${n === r.goals.length ? 'ok' : ''}`;
            msg.textContent = `${n} von ${r.goals.length} Zielen vom Server bestätigt.`;
          } catch (e) { msg.className = 'ui-msg err'; msg.textContent = errorText(e.message); }
          setTimeout(() => { btn.disabled = false; }, 8000);
        } }, 'Vom Server prüfen lassen');
        return el('div', { class: 'ui-doc vb' }, ...(result ? [el('div', { class: `vb-result ${result.passed ? 'ok' : ''}` }, el('b', {}, result.passed ? 'Abnahme bestanden' : 'Abnahme: noch nicht alles erfüllt'), el('span', {}, `${result.done} von ${result.total} Zielen`))] : []), list, el('div', { class: 'row' }, btn), msg);
      },
    };
    const w = this._win(`Verbund · ${b.ort}`, tabs, { icon: 'ly', sub: `Platz ${b.seat} · ${'★'.repeat(b.sterne)}` });
    this._show(w.win);
    w.select('Auftrag');
  }

  showAbnahme(v, level) {
    const r = v.result;
    const open = (level?.scenario.ziele ?? []).filter((z) => r.missing.includes(z.id));
    const box = el('div', { class: 'ui-win done-box', style: 'height:auto' }, ...(r.passed ? [el('div', { class: 'check' })] : []), el('h2', {}, r.passed ? 'Abnahme bestanden!' : 'Abnahme: noch offen'),
      el('p', {}, `${'★'.repeat(v.sterne)} ${v.titel}: ${r.done} von ${r.total} Zielen`), ...(open.length ? [el('ul', { class: 'vb-open' }, ...open.map((z) => el('li', {}, z.text)))] : []),
      el('div', { class: 'actions' }, el('button', { class: 'btn', onclick: () => this.close() }, r.passed ? 'Schliessen' : 'Weiterbauen')));
    this._show(box);
  }

  /** "Level geschafft"-Dialog */
  /** awards (Plan v8): { badges, fresh, xp, before, after } allein; in der Klasse kommt es mit dem Urteil des Servers */
  showDone(level, next, run = null, verdict = null, bonus = null, awards = null, grade = null, ueben = null) {
    markWon(level.id);
    const box = el('div', { class: 'ui-win done-box', style: 'height:auto' },
      el('div', { class: 'check' }), el('h2', {}, 'Level geschafft!'), el('p', {}, level.title),
      run ? el('div', { class: 'time' }, el('b', {}, formatTime(run.ms)), el('span', {}, run.record ? (run.best === null ? 'erste Bestzeit!' : `neue Bestzeit! bisher ${formatTime(run.best)}`) : run.best === null ? 'aus einem Spielstand, ohne Bestzeit' : `Bestzeit ${formatTime(run.best)}`)) : '',
      ...(verdict ? [this._verdict(verdict)] : []),
      ...(run && level.sterne ? [starsBox(level.sterne, run.ms)] : []),
      ...(grade ? [gradeBox(grade)] : []),
      ...(awards ? [awardsBox(awards)] : []),
      // Plan v5 G: schnell fertig -> Bonus-Angriff auf das eben gebaute Rechenzentrum
      ...(bonus ? [el('div', { class: 'bonus-attack' }, el('b', {}, `Bonus: Dein Rechenzentrum wird angegriffen – ${bonus.name} (STRIDE ${bonus.stride})`),
        el('span', {}, `Das ging schnell! Bleib im Level und wehre den Angriff ab. Tipp: ${bonus.defense}.`))] : []),
      el('div', { class: 'actions' },
        el('button', { class: `btn ${bonus ? '' : 'secondary'}`, onclick: () => this.close() }, bonus ? 'Angriff abwehren' : 'Weiterspielen'),
        ueben ? el('button', { class: 'btn secondary', title: 'Dein fertiger Aufbau mit zufälligen Fehlern, ohne Wertung', onclick: ueben }, 'Fehlersuche üben') : '',
        next ? el('button', { class: 'btn', onclick: () => this.chooseStart(next) }, `Weiter: ${next.title.replace(/^Level \d+ - /, '')}`)
          : el('button', { class: 'btn', onclick: () => this.openLevels() }, 'Level-Übersicht')));
    this._show(box);
  }

  /** Uebung «Fehlersuche» geschafft: ohne Wertung, gleich nochmals mit neuen Fehlern */
  showUebungDone(level, n, hints, again) {
    this._show(el('div', { class: 'ui-win done-box', style: 'height:auto' }, el('div', { class: 'check' }), el('h2', {}, 'Alle Fehler behoben!'), el('p', {}, level.title),
      el('p', {}, `${n} Fehler gefunden, ${hints === 0 ? 'ganz ohne Hinweis' : hints === 1 ? 'mit einem Hinweis' : `mit ${hints} Hinweisen`}.`),
      el('div', { class: 'actions' }, el('button', { class: 'btn secondary', onclick: () => this.openLevels() }, 'Level-Übersicht'), el('button', { class: 'btn', onclick: again }, 'Neue Fehler'))));
  }

  // ---------- Notebook-Displays im Raum ----------
  attachScreens(screenMeshes, nodeToId) {
    for (const mesh of screenMeshes) {
      if (mesh.userData.leyonet_overlay !== 'screen') continue; // KVM-Hotspot: unsichtbar, kein Display
      const node = mesh.name.replace(/_screen$/, '');
      // Export verwirft die UV-Map (Material screen_dark hat keine Textur) -> sonst sampelt die
      // Canvas nur Pixel (0,0) = schwarz. Planar aus dem Deckel-Lokalraum: x = Breite, y = Hoehe.
      const g = mesh.geometry;
      if (!g.attributes.uv) {
        g.computeBoundingBox();
        const { min, max } = g.boundingBox;
        const pos = g.attributes.position;
        const uv = new Float32Array(pos.count * 2);
        // Plan v14 C4: liegende Displays (Telefone) - Hoehe der Anzeige entlang -z (oben = vom Nutzer weg)
        const flat = max.y - min.y < 0.3 * (max.z - min.z);
        for (let k = 0; k < pos.count; k++) {
          uv[2 * k] = (pos.getX(k) - min.x) / (max.x - min.x || 1);
          uv[2 * k + 1] = flat ? (max.z - pos.getZ(k)) / (max.z - min.z || 1) : (pos.getY(k) - min.y) / (max.y - min.y || 1);
        }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      }
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 310;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      mesh.material = new THREE.MeshBasicMaterial({ map: tex });
      this.screens.set(node, { mesh, canvas, tex, id: nodeToId(node) });
    }
    this.drawScreens();
  }

  /** Plan v14 C4: Display des IP-Telefons - Nummer, Anmeldung, Adresse */
  _drawPhone(s, i) {
    const g = s.canvas.getContext('2d');
    const W = s.canvas.width, H = s.canvas.height;
    const p = i.phone ?? {};
    g.fillStyle = '#b9d3c6';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#1d2a24';
    g.font = "700 46px 'Courier New', 'Liberation Mono', monospace";
    g.fillText(p.voip?.number ? `☎ ${p.voip.number}` : '☎ ---', 24, 70);
    g.font = "30px 'Courier New', 'Liberation Mono', monospace";
    g.fillText(p.registered ? 'Angemeldet' : p.voip?.server ? 'Registriere ...' : 'Keine Anlage', 24, 130);
    const ip = i.dhcp ? i.lease?.ip ?? 'DHCP ...' : i.ip || 'keine IP';
    g.fillText(ip, 24, 180);
    const c = p.call;
    if (c) g.fillText(c.phase === 'ended' && c.stats?.received ? `Letzter: ${c.target} ok` : `Letzter: ${c.target} --`, 24, 230);
    g.fillRect(0, H - 50, W, 2);
    g.font = "26px 'Courier New', 'Liberation Mono', monospace";
    g.fillText(`${i.phone?.poe?.watts ?? 0} W PoE`, 24, H - 16);
    s.tex.needsUpdate = true;
  }

  async drawScreens() {
    const kern = this.kern?.();
    if (!kern) return;
    for (const s of this.screens.values()) {
      if (!s.id) continue;
      const i = await kern.send({ action: 'device_info', device: s.id });
      const g = s.canvas.getContext('2d');
      const W = s.canvas.width, H = s.canvas.height;
      if (s.id.startsWith('ph') && i.power !== 'off') { this._drawPhone(s, i); continue; } // Plan v14 C4
      if (/^(pr|tb|dp|bs)\d/.test(s.id) && i.power !== 'off') { this._drawEndpoint(s, i); continue; } // Plan v17 K5, BLE-Sensor
      if (i.power === 'off') {
        // aus: schwarzes Panel mit leichtem Glanz
        const off = g.createLinearGradient(0, 0, W, H);
        off.addColorStop(0, '#0c0e11'); off.addColorStop(0.45, '#050607'); off.addColorStop(1, '#020203');
        g.fillStyle = off;
        g.fillRect(0, 0, W, H);
        s.tex.needsUpdate = true;
        continue;
      }
      // Desktop: Hintergrund, Fenster "Netzwerk", Taskleiste
      const bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#f5f7fa'); bg.addColorStop(1, '#e3e9f0');
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#cfd6df';
      for (let y = 9; y < H; y += 18) for (let x = 9; x < W; x += 18) g.fillRect(x, y, 2, 2);
      const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
      rr(24, 22, 330, 216, 12); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = '#d3d9e1'; g.lineWidth = 2; g.stroke();
      rr(24, 22, 330, 36, [12, 12, 0, 0]); g.fillStyle = '#000000'; g.fill();
      g.fillStyle = '#ffffff'; g.font = "700 20px 'Courier New', 'Liberation Mono', monospace";
      g.fillText(`${s.id.toUpperCase()} · Netzwerk`, 40, 47);
      g.font = '20px ui-monospace, monospace';
      g.fillStyle = '#55606f'; g.fillText('IPv4', 40, 92); g.fillText('Maske', 40, 128); g.fillText('Gateway', 40, 164);
      g.fillStyle = '#18212c';
      // DHCP: bezogene Adresse (Plan v13 B4 - Arbeitsplaetze im Buero), sonst die feste
      const a = i.dhcp ? { ip: i.lease?.ip || 'DHCP …', mask: i.lease?.mask, gateway: i.lease?.gateway } : i;
      g.fillText(a.ip || '—', 140, 92); g.fillText(a.mask || '—', 140, 128); g.fillText(a.gateway || '—', 140, 164);
      g.fillStyle = i.console ? '#16a34a' : '#8a8f98';
      g.beginPath(); g.arc(46, 202, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#18212c'; g.font = '17px system-ui, sans-serif';
      g.fillText(i.console ? `Konsole → ${i.console}` : 'keine Konsole', 60, 208);
      g.fillStyle = '#000000'; g.fillRect(0, H - 34, W, 34);
      g.fillStyle = '#ffffff'; rr(12, H - 27, 20, 20, 5); g.fill();
      g.fillStyle = '#c7d2de'; g.font = '16px system-ui, sans-serif';
      const now = new Date();
      g.fillText(now.toTimeString().slice(0, 5), W - 58, H - 11);
      g.fillStyle = '#cfd6df'; g.fillText(`${this.settings.key('use')}: benutzen`, 44, H - 11);
      s.tex.needsUpdate = true;
    }
  }
}

// geschaffte Level nur im Browser dieses Spielers (kein Konto, keine Personendaten)
/** Plan v8: Abzeichen eines geschafften Laufs + XP/Rang (awards: { badges, fresh, xp?, before?, after? }) */
/** Plan v10 B3: Note der Kabelordnung mit den fuenf Kriterien und den ersten Maengeln */
function gradeBox(g) {
  const cls = g.note >= 5.5 ? 'good' : g.note >= 4 ? 'ok' : 'bad';
  return el('div', { class: `grade ${cls}` },
    el('div', { class: 'gh' }, el('b', {}, `Kabelordnung: Note ${g.note.toFixed(1)}`), el('span', {}, `${g.punkte} von 100 Punkten`)),
    el('ul', {}, ...g.teile.map((t) => el('li', { class: t.wert >= 1 ? 'ok' : 'miss', title: t.hint },
      `${t.wert >= 1 ? '✓' : '✗'} ${t.name}${t.n ? ` (${t.ok}/${t.n})` : ''}`))),
    ...(g.fehler.length ? [el('small', {}, g.fehler.slice(0, 4).join(' · '))] : []));
}

function awardsBox({ badges = [], fresh = [], xp = null, before = null, after = null }) {
  const isNew = new Set(fresh);
  const list = badges.map((b) => BADGE_BY_ID.get(b)).filter(Boolean);
  const up = before && after && after.rank.index > before.rank.index;
  return el('div', { class: 'awards' },
    list.length ? el('div', { class: 'chips' }, ...list.map((b) => el('span', { class: `chip ${isNew.has(b.id) ? 'new' : ''}`, title: b.text }, `${b.icon} ${b.name}${isNew.has(b.id) ? ' – neu!' : ''}`)))
      : el('span', { class: 'muted' }, 'Keine Abzeichen in diesem Lauf – im Profil steht, wofür es welche gibt.'),
    ...(after ? [el('div', { class: 'xp-line' }, up ? el('b', {}, `Neuer Rang: ${after.rank.name}!`) : el('span', {}, `Rang: ${after.rank.name}`),
      el('span', {}, ` · ${after.xp} XP${xp ? ` (+${xp})` : ''}`))] : []));
}

function loadWon() {
  try { return new Set(JSON.parse(localStorage.getItem('leyonet-dc.won') ?? '[]')); } catch { return new Set(); }
}
function markWon(id) {
  try { const w = loadWon(); w.add(id); localStorage.setItem('leyonet-dc.won', JSON.stringify([...w])); } catch { /* privat */ }
}

/** Kurzmeldung oben (statt Textzeile im Prompt) */
export function toast(text, kind = '', ms = 2600) {
  const host = document.getElementById('toasts');
  if (!host || !text) return;
  const t = el('div', { class: `toast glass ${kind}` }, text);
  host.append(t);
  while (host.children.length > 3) host.firstChild.remove();
  setTimeout(() => t.remove(), ms);
}
