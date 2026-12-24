// Willkommen, Einstellungen, Hilfe, Spielstaende, Zugangscode (2026-11-24). Fenster im Stil von ui.js.
import { el } from './ui.js';
import { ACTIONS, QUALITY, assignable, qualities } from './settings.js';
import { FREI, HILFE, WILLKOMMEN } from './hilfe.js';
import { DOWNLOADS, LINKS, VERSION } from './info.js';
import { logoEl } from './logo.js';
import { saveDate } from './saves.js';
import { formatTime } from './timer.js';
import { DESKTOP, cleanServer, serverAddress, setServerAddress } from './desktop.js';
import { FEATURES, GROUPS, PROFILE_LEVELS, PROFILE_NAMES, fromFile, toFile } from './features.js';

const btn = (label, sub, fn, primary = false) => el('button', { class: `menu-btn ${primary ? 'primary' : ''}`, onclick: fn }, el('b', {}, label), el('span', {}, sub));

/** «Text mit {shop}» -> Text + Tastenkappen */
export function rich(settings, text) {
  const ids = new Set(ACTIONS.map((a) => a.id));
  return text.split(/(\{\w+\})/).map((t) => { const id = /^\{(\w+)\}$/.exec(t)?.[1]; return ids.has(id) ? el('kbd', {}, settings.key(id)) : t; });
}

/** Schalter mit Erklaerung */
function toggle(label, help, value, onChange) {
  const i = el('input', { type: 'checkbox' });
  i.checked = value;
  i.addEventListener('change', () => onChange(i.checked));
  return el('label', { class: 'opt' }, i, el('span', {}, el('b', {}, label), el('small', {}, ...[help].flat())));
}

// ---------- Desktop-App (User 2026-12-15): im Web ist der Buerotrakt gesperrt ----------
export function openDownload(ui, { onBack = null } = {}) {
  const tab = () => el('div', { class: 'ui-doc' },
    el('p', { class: 'lead' }, 'Den Bürotrakt gibt es in der Desktop-App.'),
    el('p', {}, 'Im Browser bleibt er zu, damit das Spiel schnell lädt und flüssig läuft. In der App kommen Grossraumbüro, Servicedesk, Telefonie, WLAN und die Levels dazu, die dort spielen. Sie ist kostenlos und läuft ohne Internet.'),
    el('div', { class: 'menu-grid' }, ...DOWNLOADS.map((d) => el('a', { class: 'menu-btn', href: d.url, target: '_blank', rel: 'noopener' }, el('b', {}, d.name), el('span', {}, d.text)))),
    el('p', { class: 'muted' }, 'Die Dateien liegen bei GitHub. Der Windows-Installer ist noch nicht signiert: Beim ersten Start warnt SmartScreen, dann «Weitere Informationen» und «Trotzdem ausführen» wählen.'),
    el('p', { class: 'muted' }, 'Spielst du in einer Klasse, frag zuerst deine Lehrperson. Deine Spielstände im Browser wandern nicht von selbst mit: vorher als Datei speichern und in der App öffnen.'));
  const w = ui._win('Desktop-App', { Herunterladen: tab }, { icon: '🚧', sub: 'Windows und Linux', onBack });
  ui._show(w.win);
  w.select('Herunterladen');
}

// ---------- Willkommen ----------
export function openWelcome(ui, { settings, levels, open, openSettings, openHelp }) {
  const W = WILLKOMMEN;
  const hero = el('div', { class: 'menu-hero' }, logoEl({ intro: true }), el('p', {}, W.titel));
  const body = () => el('div', { class: 'ui-doc welcome' }, hero,
    el('p', { class: 'lead' }, W.lead), el('p', {}, W.text),
    el('div', { class: 'menu-grid' }, btn('Level wählen', 'loslegen', levels, true), btn('Spielstand öffnen', 'dort weiter, wo du aufgehört hast', open),
      btn('Einstellungen', 'Tasten, Grafik, Anzeige', openSettings), btn('Hilfe', 'kurze Anleitungen', openHelp),
      el('a', { class: 'menu-btn', href: LINKS.patreon, target: '_blank', rel: 'noopener' }, el('b', {}, 'Projekt unterstützen'), el('span', {}, 'patreon.com/leyonet – freiwillig'))),
    el('h3', {}, 'So geht es'), el('ol', {}, ...W.schritte.map((t) => el('li', {}, ...rich(settings, t)))),
    el('h3', {}, 'Tastenhinweise'),
    toggle('Tastenhinweise einblenden', rich(settings, W.hinweis), settings.hints, (v) => settings.set('hints', v)),
    el('p', { class: 'muted' }, W.touch),
    // dezent: Link ins Admin-Board fuer Lehrpersonen (Anmeldung dort mit Passwort + Authenticator-App)
    el('p', { class: 'welcome-foot' }, `leyoNET DC ${VERSION} · `,
      el('a', { href: './admin.html', target: '_blank', rel: 'noopener', title: 'Klassen verwalten, Ergebnisse ansehen (Anmeldung nötig)' }, 'Für Lehrpersonen: Admin-Board')));
  const w = ui._win('Willkommen', { Willkommen: body }, { icon: 'ly', sub: `${W.titel} · ${VERSION}` });
  ui._show(w.win);
  w.select('Willkommen');
}

// ---------- Hilfe ----------
export function openHelp(ui, settings, { onBack = null, tab = 'Start' } = {}) {
  const page = (blocks) => el('div', { class: 'ui-doc' }, ...blocks.map((b) => (b.h ? el('h3', {}, b.h) : el('p', {}, ...rich(settings, b.p)))));
  const keys = () => el('div', { class: 'ui-doc' }, keyTable(settings), el('p', {}, 'Fest belegt: Maus umsehen, Linksklick benutzen, rechte Maustaste zoomen, 1–9 und Mausrad Hand, Esc Menü (nochmals Esc: zurück ins Spiel), Alt+Shift+G CHF 1000 dazu.'));
  const w = ui._win('Hilfe', { ...Object.fromEntries(Object.entries(HILFE).map(([k, v]) => [k, () => page(v)])), Tasten: keys }, { icon: '?', sub: 'Kurze Anleitungen', onBack });
  ui._show(w.win);
  w.select(tab);
}
const keyTable = (settings) => el('table', {}, el('tbody', {}, ...ACTIONS.map((a) => el('tr', {}, el('td', {}, el('kbd', {}, settings.key(a.id))), el('td', {}, el('b', {}, a.label)), el('td', {}, a.help)))));

// ---------- Einstellungen ----------
/** stats(): { fps, ms, width, height, calls } ; aaNow: Kantenglaettung dieser Sitzung */
export function openSettings(ui, settings, { onBack = null, stats, aaNow, vr = null, hdNow = false, timer = null, tripForce = null, tab = 'Tasten', features = null } = {}) {
  let capture = null; // laufende Tastenwahl
  const stop = () => { if (capture) { removeEventListener('keydown', capture, true); capture = null; } };
  const keysTab = () => {
    const box = el('div', { class: 'ui-doc' });
    const msg = el('div', { class: 'ui-msg', role: 'status' });
    const render = () => {
      stop();
      const groups = [...new Set(ACTIONS.map((a) => a.group))];
      box.replaceChildren(el('p', {}, 'Auf eine Taste klicken und die neue Taste drücken. Ist sie schon vergeben, tauschen die beiden Aktionen ihre Tasten. Esc bricht ab.'), msg,
        ...groups.flatMap((g) => [el('h3', {}, g), el('div', { class: 'keys-list' }, ...ACTIONS.filter((a) => a.group === g).map(row))]),
        el('p', { class: 'muted' }, 'Fest belegt: Linksklick benutzen, rechte Maustaste zoomen, 1–9 und Mausrad Hand, Esc Menü (nochmals Esc: zurück ins Spiel), Alt+Shift+G CHF 1000 dazu.'),
        el('div', { class: 'row' }, el('button', { class: 'btn secondary', onclick: () => { settings.resetKeys(); say('Alle Tasten stehen wieder auf Standard.'); render(); } }, 'Standard wiederherstellen')));
    };
    const say = (t, err = false) => { msg.className = `ui-msg ${err ? 'err' : 'ok'}`; msg.textContent = t; };
    const row = (a) => {
      const b = el('button', { class: 'key-btn', 'aria-label': `${a.label}: ${settings.key(a.id)}, ändern` }, settings.key(a.id));
      b.addEventListener('click', () => {
        if (capture) { render(); return; }
        b.textContent = 'Taste drücken …';
        b.classList.add('on');
        capture = (e) => {
          if (!box.isConnected) { stop(); return; }
          e.preventDefault();
          e.stopImmediatePropagation();
          if (e.repeat) return;
          if (e.code === 'Escape') { render(); return; }
          if (!assignable(e.code) || e.ctrlKey || e.altKey || e.metaKey) { say('Diese Taste geht nicht: Strg, Alt, Tab, F-Tasten und 1–9 sind vergeben.', true); return; }
          const r = settings.bind(a.id, e.code);
          say(r.swapped ? `${a.label}: ${settings.key(a.id)}. Getauscht mit «${r.swapped}».` : `${a.label}: ${settings.key(a.id)}`);
          render();
        };
        addEventListener('keydown', capture, true);
      });
      return el('div', { class: 'key-row' }, el('span', {}, el('b', {}, a.label), el('small', {}, a.help)), b);
    };
    render();
    return box;
  };
  const gfxTab = () => {
    stop();
    const live = el('div', { class: 'fps-live' });
    const note = el('div', { class: 'ui-msg' });
    const again = el('button', { type: 'button' }, 'Jetzt neu laden');
    again.addEventListener('click', () => location.reload());
    const draw = () => {
      const s = stats();
      live.replaceChildren(el('b', {}, `${Math.round(s.fps)} FPS`), el('span', {}, `${s.ms.toFixed(1)} ms je Bild · ${s.width} × ${s.height} Bildpunkte · ${s.calls} Zeichenaufrufe`));
      const need = QUALITY[settings.quality].aa !== aaNow;
      const hd = settings.quality === 'hd';
      again.hidden = hd === hdNow && !need;
      note.textContent = hd !== hdNow ? `Die ${hd ? 'HD-Grafik' : 'normale Grafik'} erscheint nach dem Neuladen. Vorher speichern!` : need ? `Die Kantenglättung wird beim nächsten Laden der Seite ${aaNow ? 'aus' : 'ein'}geschaltet, der Rest gilt sofort. Vorher speichern!` : '';
    };
    const opts = qualities().map(([k, q]) => {
      const i = el('input', { type: 'radio', name: 'quality', value: k });
      i.checked = settings.quality === k;
      i.addEventListener('change', () => { settings.set('quality', k); draw(); });
      return el('label', { class: 'opt' }, i, el('span', {}, el('b', {}, q.label), el('small', {}, q.help)));
    });
    draw();
    const t = setInterval(() => { if (live.isConnected) draw(); else clearInterval(t); }, 500);
    return el('div', { class: 'ui-doc' }, el('h3', {}, 'Jetzt gerade'), live,
      el('p', { class: 'muted' }, 'FPS = Bilder pro Sekunde. Ab 30 spielt es sich angenehm, 60 ist sehr flüssig.'),
      el('h3', {}, 'Qualität'), ...opts, note, again,
      ...(hdNow ? [toggle('Umgebungsverdeckung (HD)', 'Weiche Kontaktschatten in Ecken, unter Geräten, Kabeln und Möbeln (GTAO). Kostet auf schwachen Grafikkarten Bilder pro Sekunde – bei Ruckeln ausschalten.', settings.ssao, (v) => settings.set('ssao', v))] : []),
      toggle('Auflösung automatisch anpassen', 'Läuft das Spiel unter 48 FPS, zeichnet es etwas weniger Bildpunkte (höchstens bis 70 %). Die Menüs bleiben scharf.', settings.autoRes, (v) => settings.set('autoRes', v)),
      el('h3', {}, 'Anzeige'), toggle('FPS im Spiel anzeigen', 'Kleine Zahl unten links, auch während des Spielens.', settings.fps, (v) => settings.set('fps', v)),
      ...(tripForce === true
        ? [el('p', { class: 'muted' }, 'Kabelphysik: immer an – die Lehrperson hat Stolperfallen für alle eingeschaltet.')]
        : [toggle('Kabelphysik', 'Kabel hängen und liegen wie echte Kabel, auch übereinander. Ausgeschaltet lädt ein volles Rechenzentrum schneller (dann gibt es keine Stolperfallen).',
          settings.physics, (v) => settings.set('physics', v))]),
      ...(vr ? [vrBlock(ui, vr)] : []));
  };
  const viewTab = () => {
    stop();
    return el('div', { class: 'ui-doc' },
      toggle('Tastenhinweise einblenden', ['Die Leiste unten im Bild. Taste im Spiel: ', el('kbd', {}, settings.key('hints'))], settings.hints, (v) => settings.set('hints', v)),
      toggle('FPS im Spiel anzeigen', 'Bilder pro Sekunde, unten links.', settings.fps, (v) => settings.set('fps', v)),
      (() => {
        const out = el('span', { class: 'muted' }, settings.volume ? `${Math.round(settings.volume * 100)} %` : 'aus');
        const r = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(settings.volume), 'aria-label': 'Lautstärke' });
        r.addEventListener('input', () => { settings.set('volume', Number(r.value)); out.textContent = settings.volume ? `${Math.round(settings.volume * 100)} %` : 'aus'; });
        return el('label', { class: 'opt' }, el('span', {}, el('b', {}, 'Ton'), el('small', {}, 'Lüfter (lauter bei Last und Hitze), Stecker, Alarm, Zutritt. Ganz links = aus.')), r, out);
      })(),
      (() => {
        const opts = [[12, '12 Minuten'], [24, '24 Minuten'], [48, '48 Minuten'], [0, 'immer Tag']];
        const sel = el('select', { 'aria-label': 'Tageslänge draussen' }, ...opts.map(([v, t]) => el('option', { value: String(v), ...(settings.dayMinutes === v ? { selected: '' } : {}) }, t)));
        sel.addEventListener('change', () => settings.set('dayMinutes', Number(sel.value)));
        return el('label', { class: 'opt' }, el('span', {}, el('b', {}, 'Tag draussen'), el('small', {}, 'So lange dauert ein Tag vor der Glasfront, von Sonnenaufgang bis Nacht.')), sel);
      })(),
      ...(tripForce === null
        ? [toggle('Stolperfallen anzeigen', 'Gelber Ring, Hinweis und Busse (CHF 50 je Kabel), wenn ein Kabel im Gang auf dem Boden liegt.', settings.trip, (v) => settings.set('trip', v))]
        : [el('p', { class: 'muted' }, `Stolperfallen: von der Lehrperson für alle ${tripForce ? 'eingeschaltet' : 'ausgeschaltet'}.`)]),
      ...(timer && timer.force === null ? [toggle('Speedrun-Timer', ['Stoppt die Zeit bis zum letzten Ziel. Taste im Spiel: ', el('kbd', {}, settings.key('timer'))], timer.enabled, (v) => timer.toggle(v))] : []),
      el('p', { class: 'muted' }, 'Einstellungen bleiben in diesem Browser gespeichert, nicht auf dem Server.'));
  };
  // Plan v14 C2: Funktionsprofile wie in leyoNET (Stufe 1-5 oder eigene Auswahl); die Lehrperson kann es festlegen
  const featTab = () => {
    stop();
    const box = el('div', { class: 'ui-doc feat' });
    const msg = el('div', { class: 'ui-msg', role: 'status' });
    const render = () => {
      const eff = features.get();
      const cls = features.classSet();
      const cur = settings.features ?? (cls && !eff.fixed ? cls : { profile: 5 });
      const fixed = eff.fixed;
      const setProfile = (p) => { settings.set('features', p); render(); };
      const sel = el('select', { 'aria-label': 'Profil', ...(fixed ? { disabled: '' } : {}) },
        ...[...PROFILE_LEVELS, 'eigene'].map((v) => el('option', { value: String(v), ...(String(cur.profile) === String(v) ? { selected: '' } : {}) }, v === 'eigene' ? PROFILE_NAMES[v] : `Stufe ${v} – ${PROFILE_NAMES[v]}`)));
      sel.addEventListener('change', () => setProfile(sel.value === 'eigene'
        ? { profile: 'eigene', custom: Object.fromEntries(FEATURES.map((x) => [x.id, eff.on.has(x.id)])) } : { profile: Number(sel.value) }));
      const row = (x) => {
        const i = el('input', { type: 'checkbox', ...(fixed ? { disabled: '' } : {}) });
        i.checked = eff.on.has(x.id);
        i.addEventListener('change', () => setProfile({ profile: 'eigene', custom: { ...Object.fromEntries(FEATURES.map((y) => [y.id, eff.on.has(y.id)])), [x.id]: i.checked } }));
        return el('label', { class: 'opt' }, i, el('span', {}, el('b', {}, x.name, el('small', { class: 'lvl' }, ` ab Stufe ${x.level}`)), el('small', {}, x.hint)));
      };
      const file = el('input', { type: 'file', accept: '.json,application/json', hidden: '' });
      file.addEventListener('change', async () => {
        const fl = file.files?.[0];
        if (!fl) return;
        try { setProfile(fromFile(await fl.text())); say('Funktionsdatei geladen.'); } catch (e) { say(e.message.startsWith('invalid') ? 'Die Datei ist keine gültige Funktionsdatei.' : e.message, true); }
      });
      const save = () => {
        const a = el('a', { href: URL.createObjectURL(new Blob([toFile(fixed ? (cls ?? cur) : cur)], { type: 'application/json' })), download: 'leyonet-dc-funktionen.json' });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      };
      const off = FEATURES.filter((x) => !eff.on.has(x.id)).length;
      box.replaceChildren(
        el('p', {}, 'Hier schaltest du Funktionen des Spiels ein und aus – wie die Profile in leyoNET. Stufe 1 zeigt nur das Nötigste für den Einstieg, Stufe 5 alles. '
          + 'Levels, die eine ausgeschaltete Funktion brauchen, sind in der Level-Liste gesperrt; ausgeschaltete Störungen kommen nicht.'),
        fixed ? el('p', { class: 'ui-msg' }, 'Deine Lehrperson hat das Profil für die Klasse festgelegt – du kannst es hier nur ansehen.') : '',
        el('label', { class: 'opt' }, el('span', {}, el('b', {}, 'Profil'), el('small', {}, `${FEATURES.length - off} von ${FEATURES.length} Funktionen eingeschaltet`)), sel),
        msg,
        ...Object.entries(GROUPS).flatMap(([g, name]) => [el('h3', {}, name), ...FEATURES.filter((x) => x.group === g).map(row)]),
        el('div', { class: 'row' }, el('button', { class: 'btn secondary', onclick: save }, 'Als Datei speichern'),
          ...(fixed ? [] : [el('button', { class: 'btn secondary', onclick: () => file.click() }, 'Datei laden'),
            el('button', { class: 'btn secondary', onclick: () => { settings.set('features', null); say('Standard: alles eingeschaltet.'); render(); } }, 'Standard (alles an)')]), file),
        el('p', { class: 'muted' }, 'Die Datei kann man weitergeben (z. B. Lehrperson an die Klasse). Gespeichert wird nur in diesem Browser.'));
    };
    const say = (t, err = false) => { msg.className = `ui-msg ${err ? 'err' : 'ok'}`; msg.textContent = t; };
    render();
    return box;
  };
  // Plan v14 C8: Desktop-App - Server fuer Klasse, Team und Verbund (z. B. dc.leyonet.ch oder ein Schulserver)
  const serverTab = () => {
    stop();
    const msg = el('div', { class: 'ui-msg', role: 'status' });
    const inp = el('input', { type: 'text', 'aria-label': 'Server-Adresse', placeholder: 'dc.leyonet.ch', spellcheck: 'false', autocomplete: 'off' });
    inp.value = serverAddress().replace(/^https:\/\//, '');
    const apply = (v) => {
      const c = cleanServer(v);
      if (c === null) { msg.className = 'ui-msg err'; msg.textContent = 'Ungültige Adresse – z. B. dc.leyonet.ch (ohne TLS nur im Schulnetz, z. B. http://192.168.1.10:8787).'; return; }
      setServerAddress(c);
      msg.className = 'ui-msg ok';
      msg.textContent = c ? `Gespeichert: ${c} – die App startet neu.` : 'Ohne Server – die App startet neu.';
      setTimeout(() => location.reload(), 900);
    };
    return el('div', { class: 'ui-doc' },
      el('p', {}, 'Die Desktop-App läuft ohne Internet: alle Einzel-Levels, Sandbox und Level-Editor. Für Klasse, Team und Verbund braucht es einen Server – '
        + 'trage hier seine Adresse ein (z. B. dc.leyonet.ch oder den Server deiner Schule). Ohne Adresse bleiben diese Menüs grau.'),
      el('label', { class: 'opt' }, el('span', {}, el('b', {}, 'Server'), el('small', {}, serverAddress() || 'kein Server eingetragen')), inp),
      msg,
      el('div', { class: 'row' }, el('button', { class: 'btn', onclick: () => apply(inp.value) }, 'Speichern und neu starten'),
        el('button', { class: 'btn secondary', onclick: () => apply('') }, 'Ohne Server')));
  };
  const tabs = { Tasten: keysTab, Grafik: gfxTab, Anzeige: viewTab, ...(features ? { Funktionen: featTab } : {}), ...(DESKTOP ? { Server: serverTab } : {}) };
  const w = ui._win('Einstellungen', tabs, { icon: '⚙', sub: 'Tastenbelegung, Grafik, Anzeige, Funktionen', onBack });
  ui._show(w.win);
  ui.onceClosed = stop;
  w.select(tab);
}

// ---------- Spielstaende ----------
/**
 * a: { current: { title, steps } | null (nichts zu speichern), why: Grund, canServer, list(), store() -> { text, err }, download(), openServer(id), openFile(file), remove(id), onBack }
 */
/** Plan v18: VR-Brille - Stand und Start (aus dem Klick heraus, der Browser verlangt eine Eingabe) */
function vrBlock(ui, vr) {
  const info = el('p', { class: 'muted' }, vr.statusText());
  const btn = el('button', { type: 'button', class: 'btn' }, 'VR starten');
  vr.supported.then(() => { info.textContent = vr.statusText(); btn.disabled = vr.status !== 'ja' && vr.status !== 'app'; });
  btn.addEventListener('click', () => {
    if (vr.status === 'ja') ui.close(true); // Fenster still zu (ohne Maus fangen): VR beginnt im Raum, nicht in den Einstellungen
    vr.start();
  });
  return el('div', {}, el('h3', {}, 'VR-Brille'), info, btn,
    el('p', { class: 'muted' }, 'In der Brille: linker Stick laufen, rechter Stick drehen, rechter Abzug benutzen, rechter Griff abbrechen, linker Abzug nächstes Teil, Y Menü. Fenster wie Terminal oder Shop erscheinen als Tafel vor dir: zielen und Abzug klickt, rechter Stick scrollt, Griff, B oder Y schliesst. In Textfeldern erscheint eine Tastatur; eine echte Tastatur am PC geht auch.'));
}

export function openSaves(ui, a) {
  const msg = el('div', { class: 'ui-msg', role: 'status' });
  const say = (t, err = false) => { msg.className = `ui-msg ${err ? 'err' : 'ok'}`; msg.textContent = t; };
  const list = el('div', { class: 'saves' });
  let busy = false;
  const run = async (fn) => { if (busy) return; busy = true; try { await fn(); } catch (e) { say(e.message, true); } finally { busy = false; } };
  const loadList = async () => {
    if (!a.canServer) { list.replaceChildren(el('p', { class: 'muted' }, 'Spielstände auf dem Server gibt es mit einer Klasse (Menü → Klasse). Ohne Klasse speicherst du als Datei.')); return; }
    list.replaceChildren(el('p', { class: 'muted' }, 'wird geladen …'));
    try { draw(await a.list()); } catch (e) { list.replaceChildren(el('p', { class: 'muted' }, e.message)); }
  };
  const draw = ({ saves, max }) => list.replaceChildren(el('p', { class: 'muted' }, `${saves.length} von ${max} belegt`), ...saves.map((s) => {
    let sure = false;
    const del = el('button', { class: 'btn secondary', onclick: () => { if (!sure) { sure = true; del.textContent = 'Wirklich löschen?'; return; } run(async () => { draw(await a.remove(s.id)); say('Spielstand gelöscht.'); }); } }, 'Löschen');
    return el('div', { class: 'save-row' }, el('span', {}, el('b', {}, a.title(s)), el('small', {}, `${saveDate(s.saved)} · ${s.steps} Schritte${s.ms ? ` · ${formatTime(s.ms)}` : ''}${s.elapsed === null ? ' · zählt nicht für die Klasse' : ''}`)),
      el('button', { class: 'btn', onclick: () => run(() => a.openServer(s.id)) }, 'Öffnen'), del);
  }));
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: '' });
  file.addEventListener('change', () => { const f = file.files[0]; file.value = ''; if (f) run(() => a.openFile(f)); });
  const saveBox = a.current ? [el('p', {}, `${a.current.title} · ${a.current.steps} Schritte`),
    el('div', { class: 'row' },
      el('button', { class: 'btn', onclick: () => run(async () => { const r = await a.store(); say(r.text, r.err); if (r.saves) draw(r); }) }, a.canServer ? 'Auf dem Server speichern' : 'Als Datei speichern'),
      ...(a.canServer ? [el('button', { class: 'btn secondary', onclick: () => run(async () => say(a.download())) }, 'Als Datei herunterladen')] : []))]
    : [el('p', { class: 'muted' }, a.why)];
  const body = () => el('div', { class: 'ui-doc' }, el('h3', {}, 'Speichern'), ...saveBox,
    ...(a.canServer ? [el('p', { class: 'muted' }, 'Ist der Spielstand zu gross oder der Server nicht erreichbar, wird er stattdessen heruntergeladen.')] : []), msg,
    el('h3', {}, 'Öffnen'), el('p', {}, 'Der aktuelle Stand wird dabei verlassen.'),
    el('div', { class: 'row' }, el('button', { class: 'btn secondary', onclick: () => file.click() }, 'Datei öffnen …'), file), list);
  const w = ui._win('Spielstand', { Spielstand: body }, { icon: 'SAV', sub: 'speichern und öffnen', onBack: a.onBack });
  ui._show(w.win);
  w.select('Spielstand');
  loadList();
}

// ---------- Zugangscode fuers freie Bauen ----------
export function openUnlock(ui, { unlock, title, onOk, onBack = null }) {
  const msg = el('div', { class: 'ui-msg', role: 'status' });
  const i = el('input', { autocomplete: 'off', spellcheck: 'false', maxlength: '80', type: 'password' });
  const b = el('button', { class: 'btn', onclick: async () => {
    b.disabled = true;
    msg.className = 'ui-msg';
    msg.textContent = 'wird geprüft …';
    const e = await unlock.enter(i.value);
    b.disabled = false;
    if (e) { msg.className = 'ui-msg err'; msg.textContent = e; return; }
    onOk();
  } }, 'Freischalten');
  i.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter' && !b.disabled) b.click(); });
  const body = () => el('div', { class: 'ui-doc' }, el('p', {}, FREI.text),
    el('div', { class: 'row' }, el('label', { class: 'field' }, el('span', {}, 'Zugangscode'), i), el('div', { style: 'align-self:end' }, b)), msg,
    el('h3', {}, 'Woher bekomme ich einen Code?'), el('p', {}, FREI.woher),
    el('div', { class: 'row' }, el('a', { class: 'btn secondary', href: LINKS.patreon, target: '_blank', rel: 'noopener' }, 'leyoNET auf Patreon')));
  const w = ui._win(FREI.titel, { Code: body }, { icon: '∞', sub: title, onBack });
  ui._show(w.win);
  w.select('Code');
}
