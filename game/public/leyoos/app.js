// Oberfläche von leyoOS. Alle Werte aus dem Netz gelten als feindlich: Sie kommen nur über
// textContent in die Seite, nie als HTML. Nichts wird von aussen geladen.
const $ = (id) => document.getElementById(id);
const FILTER = ['ohneVerwaltung', 'alle', 'arp', 'icmp', 'dhcp', 'dns', 'lldp'];
const TABS = ['schnittstellen', 'nachbarn', 'mitschnitt', 'messung', 'switch', 'router', 'sonde', 'geraet'];
const REITER = ['zustand', 'anschluesse', 'adressen', 'routen', 'firewall'];
const PUFFER = 2000;
const ALLE = '*';

let texte = {};
let sprache = 'de';
let sitzung = null;
let tab = 'schnittstellen';
let uhr = 0;
let lauf = 0;
let aktiv = true;
let vorher = null;
let letzteSs = null;
let zustand = null;
let rahmen = [];
let gewaehlt = null;
let sw = null;
let swEntwurf = null;
let swGeaendert = false;
let swFehler = null;
let swEnde = 0;
let swRunde = 0;
let swVorschlag;
let swFrist = 2;
let roEntwurf = null;
let roGeaendert = false;
let roReiter = null;
let zeitGeaendert = false;
let messung = null;
let zeitVersatz = null;
let soVorschlag;
let abfrageFehler = false;
let sfp = [];
let sfpRunde = 0;

const t = (k, werte = {}) => (texte[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => String(werte[n] ?? ''));
const gibt = (k) => Object.hasOwn(texte, k);

function el(name, eigenschaften = {}, ...kinder) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(eigenschaften)) {
    if (k === 'klasse') e.className = v;
    else if (k.startsWith('aria-') || k === 'tabindex') e.setAttribute(k, v);
    else e[k] = v;
  }
  e.append(...kinder);
  return e;
}

class ApiFehler extends Error {
  constructor(code, status, ort) {
    super(code);
    this.code = code;
    this.ort = typeof ort === 'string' ? ort : '';
    this.status = status;
  }
}

async function api(pfad, daten, hintergrund = false) {
  const kopf = {};
  if (daten !== undefined) kopf['Content-Type'] = 'application/json';
  if (sitzung) kopf['X-CSRF'] = sitzung.csrf;
  if (hintergrund) kopf['X-Hintergrund'] = '1';
  let r;
  try {
    r = await fetch(pfad, { method: daten === undefined ? 'GET' : 'POST', headers: kopf, body: daten === undefined ? undefined : JSON.stringify(daten), cache: 'no-store' });
  } catch {
    throw new ApiFehler('netz', 0);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiFehler(typeof j.code === 'string' ? j.code : 'intern', r.status, j.ort);
  return j;
}

const codeText = (code, ort = '') => (gibt(`fehler.${code}`) ? t(`fehler.${code}`, { ort }) : t('fehler.intern'));
const fehlerText = (e) => (e instanceof ApiFehler ? codeText(e.code, e.ort) : codeText('intern'));

function melden(e) {
  if (e instanceof ApiFehler && e.status === 401) abgemeldet(t('fehler.abgemeldet'));
  else $('appFehler').textContent = fehlerText(e);
}

const lokale = () => (sprache === 'de' ? 'de-CH' : 'en');
const ganz = (n) => new Intl.NumberFormat(lokale()).format(n);
function menge(n, einheiten, teiler) {
  let i = 0;
  while (n >= teiler && i < einheiten.length - 1) {
    n /= teiler;
    i++;
  }
  return `${new Intl.NumberFormat(lokale(), { maximumFractionDigits: i ? 1 : 0 }).format(n)} ${einheiten[i]}`;
}
const bytes = (n) => menge(n, ['B', 'KiB', 'MiB', 'GiB', 'TiB'], 1024);
const bitrate = (n) => menge(n, ['bit/s', 'kbit/s', 'Mbit/s', 'Gbit/s'], 1000);

const tempo = (mbit) => (mbit >= 1000 ? `${new Intl.NumberFormat(lokale()).format(mbit / 1000)} Gbit/s` : `${mbit} Mbit/s`);

/** Beschriftung am Gehäuse; den Kernel-Namen nur dazu, wenn er etwas anderes sagt. */
function anschluss(name) {
  const b = letzteSs?.liste.find((s) => s.name === name)?.beschriftung;
  return !b ? name : b.toLowerCase() === name.toLowerCase() ? b : `${b} (${name})`;
}

// --- Schnittstellen ---------------------------------------------------------------
function schnittstellenZeigen() {
  if (!letzteSs) return;
  const dt = vorher ? (letzteSs.zeit - vorher.zeit) / 1000 : 0;
  const zeilen = letzteSs.liste.map((s) => {
    const alt = vorher?.liste.find((v) => v.name === s.name);
    let rate = '–';
    if (alt && dt > 0) {
      const d = (k) => Math.max(0, s.zaehler[k] - alt.zaehler[k]) * 8 / dt;
      rate = `↓ ${bitrate(d('rxBytes'))}\n↑ ${bitrate(d('txBytes'))}`;
    }
    const z = s.zaehler;
    return el(
      'tr',
      {},
      el('td', { klasse: 'fest', textContent: anschluss(s.name) + (s.mgmt ? ` · ${t('ss.mgmt')}` : '') }),
      el('td', { textContent: t(`art.${s.art}`) }),
      el('td', {}, el('span', { klasse: `pill${s.zustand === 'up' ? ' ok' : ''}`, textContent: s.zustand })),
      el('td', { textContent: s.geschwindigkeit ? `${tempo(s.geschwindigkeit)}${s.duplex && s.duplex !== 'unknown' ? ` ${s.duplex}` : ''}` : '–' }),
      el('td', { klasse: 'fest', textContent: s.mac || '–' }),
      el('td', { klasse: 'zahl', textContent: s.mtu }),
      el('td', { klasse: 'fest', textContent: s.bridge ?? '–' }),
      el('td', { klasse: 'zahl', textContent: bytes(z.rxBytes) }),
      el('td', { klasse: 'zahl', textContent: bytes(z.txBytes) }),
      el('td', { klasse: 'zahl rate', textContent: rate }),
      el('td', { klasse: 'zahl', textContent: `${ganz(z.rxFehler + z.txFehler)} / ${ganz(z.rxVerworfen + z.txVerworfen)}` }),
    );
  });
  $('ssListe').replaceChildren(...zeilen);
  // Anschlüsse am Gehäuse als Patchfeld; ohne board.json die physischen Netzwerkkarten.
  const gehaeuse = letzteSs.liste.filter((s) => s.beschriftung);
  const felder = gehaeuse.length ? gehaeuse : letzteSs.liste.filter((s) => s.physisch && !s.intern);
  $('patch').hidden = !felder.length;
  $('patchfeld').replaceChildren(
    ...felder.map((s) =>
      el(
        'li',
        { klasse: s.traeger ? 'port ok' : 'port' },
        el('span', { klasse: s.traeger ? 'led ok' : 'led' }),
        el('strong', { textContent: s.beschriftung || s.name }),
        el('span', { klasse: 'muted small', textContent: !s.traeger ? t('so.keinKabel') : s.geschwindigkeit ? tempo(s.geschwindigkeit) : t('so.verbunden') }),
        el('span', { klasse: 'muted small', textContent: s.mgmt ? t('ss.mgmt') : (s.bridge ?? '') }),
      ),
    ),
  );
  $('ssFehlend').textContent = letzteSs.fehlend.length ? t('ss.fehlend', { liste: letzteSs.fehlend.join(', ') }) : '';

  const namen = letzteSs.liste.map((s) => s.name);
  const erste = letzteSs.liste.find((s) => s.physisch && s.zustand === 'up')?.name;
  for (const formular of ['steuerung', 'nbSuche']) {
    const wahl = $(formular).elements.schnittstelle;
    const werte = formular === 'nbSuche' ? [ALLE, ...namen] : namen;
    const texteNeu = werte.map((n) => (n === ALLE ? t('nb.alle') : anschluss(n)));
    if (texteNeu.join('/') === [...wahl.options].map((o) => o.textContent).join('/')) continue;
    const war = wahl.value;
    wahl.replaceChildren(...werte.map((n, i) => el('option', { value: n, textContent: texteNeu[i] })));
    wahl.value = werte.includes(war) ? war : formular === 'nbSuche' ? ALLE : (erste ?? namen[0] ?? '');
  }
  chipHinweis();
}

/** Moduldaten nur lesend; Texte darin stammen vom Hersteller des Moduls. */
function sfpZeigen() {
  $('sfp').hidden = !sfp.length;
  const zahl = (v, stellen) => new Intl.NumberFormat(lokale(), { minimumFractionDigits: stellen, maximumFractionDigits: stellen }).format(v);
  const mass = (m, was) => {
    if (!m) return el('td', { klasse: 'zahl', textContent: '–' });
    return el('td', { klasse: m.stufe === 'alarm' ? 'zahl fehler' : 'zahl', textContent: was + (m.stufe && m.stufe !== 'ok' ? ` (${t(`sfp.${m.stufe}`)})` : '') });
  };
  // Optische Leistung in dBm, bezogen auf 1 mW.
  const licht = (m, dunkel) => (dunkel || !m?.wert ? t('sfp.keinLicht') : `${zahl(10 * Math.log10(m.wert), 1)}\u00a0dBm`);
  const meter = (n) => (n >= 1000 ? `${ganz(n / 1000)}\u00a0km` : `${ganz(n)}\u00a0m`);
  $('sfpListe').replaceChildren(
    ...sfp.map((m) => {
      const wo = el('td', { klasse: 'fest', textContent: anschluss(m.anschluss) });
      if (m.status !== 'ok') return el('tr', {}, wo, el('td', { colSpan: 8, textContent: t(`sfp.status.${m.status}`) }));
      const w = m.messung;
      const name = [m.hersteller, m.typ, m.revision && `Rev. ${m.revision}`].filter(Boolean).join(' ') || '–';
      const weit = Object.entries(m.reichweite).map(([k, n]) => `${k === 'kabel' ? '' : `${k}\u00a0`}${meter(n)}`);
      if (m.wellenlaenge) weit.unshift(`${m.wellenlaenge}\u00a0nm`);
      return el(
        'tr',
        {},
        wo,
        el('td', { textContent: name + (m.geprueft ? '' : ` (${t('sfp.pruefsumme')})`) }),
        el('td', { textContent: [m.kabel && t(`sfp.kabel.${m.kabel}`), ...m.verfahren].filter(Boolean).join(', ') || '–' }),
        el('td', { textContent: weit.join(', ') || '–' }),
        ...(w
          ? [
              mass(w.temperatur, `${zahl(w.temperatur.wert, 1)}\u00a0°C`),
              mass(w.spannung, `${zahl(w.spannung.wert, 2)}\u00a0V`),
              mass(w.strom, `${zahl(w.strom.wert, 1)}\u00a0mA`),
              mass(w.senden, licht(w.senden) + (w.sendefehler ? `, ${t('sfp.sendefehler')}` : '')),
              mass(w.empfangen, licht(w.empfangen, w.keinSignal)),
            ]
          : [el('td', { colSpan: 5, textContent: t('sfp.ohneMessung') })]),
      );
    }),
  );
}

async function sfpHolen(hintergrund) {
  try {
    const neu = (await api('/api/sfp', undefined, hintergrund)).module;
    if (!sitzung) return;
    sfp = neu;
  } catch (e) {
    if (e.status === 401) throw e;
    // Den Ausfall von leyoos-netz meldet der Tab «Switch»; alte Messwerte sollen hier nicht stehen bleiben.
    sfp = [];
  }
  sfpZeigen();
}

/** Am Switch-Baustein sieht der Prozessor den Verkehr zwischen Anschlüssen derselben Bridge nicht. */
function chipHinweis() {
  const s = letzteSs?.liste.find((x) => x.name === $('steuerung').elements.schnittstelle.value);
  $('msChip').hidden = !(s?.chip && s.bridge);
}

// --- Switch -----------------------------------------------------------------------
const bereich = (liste) => {
  const l = [...liste].sort((a, b) => a - b);
  const aus = [];
  for (let i = 0; i < l.length; i++) {
    const von = l[i];
    while (l[i + 1] === l[i] + 1) i++;
    aus.push(von === l[i] ? `${von}` : `${von}-${l[i]}`);
  }
  return aus.join(', ');
};
/** «1, 10, 20-30» → Zahlen; null bei anderem Text. */
function bereichLesen(text) {
  const aus = new Set();
  for (const teil of text.split(',').map((x) => x.trim())) {
    const m = /^(\d{1,4})(?:\s*-\s*(\d{1,4}))?$/.exec(teil);
    if (!m) return null;
    for (let i = Number(m[1]); i <= Number(m[2] ?? m[1]); i++) aus.add(i);
  }
  return [...aus].sort((a, b) => a - b);
}

const istSonde = (rolle) => rolle?.format === 'leyoos-sonde';
const istRouter = (rolle) => rolle?.format === 'leyoos-router';
const switchVon = (rolle) => (rolle?.format === 'leyoos-switch' ? rolle : null);
const routerVon = (rolle) => (istRouter(rolle) ? rolle : null);
const fristWahl = (feld) => {
  const war = feld.value || '2';
  feld.replaceChildren(...[1, 2, 5, 10].map((n) => el('option', { value: n, textContent: t('sw.minuten', { n }) })));
  feld.value = war;
};

/** Konfiguration des Geräts ↔ Eingaben im Formular. */
function entwurfAus(k) {
  const name = new Map(k?.vlanNames.map((n) => [n.vlan, n.name]));
  return {
    stp: k?.stp ?? true,
    stpPriority: k?.stpPriority ?? 32768,
    vlans: [1, ...(k?.vlanDb ?? [])].map((id) => ({ id, name: name.get(id) ?? '' })),
    ports: Object.fromEntries(
      (sw?.anschluesse ?? []).map((n) => {
        const p = k?.interfaces.find((i) => i.name === n);
        return [n, { im: !!p, trunk: !!p?.trunk, vlan: p?.vlan ?? 1, erlaubt: p?.allowedVlans ? bereich(p.allowedVlans) : '', nativ: p?.nativeVlan ?? 1, guard: !!p?.bpduGuard, aus: !!p?.shutdown }];
      }),
    ),
  };
}
function konfigAus(e) {
  const interfaces = [];
  for (const [name, p] of Object.entries(e.ports)) {
    if (!p.im) continue;
    const i = { name };
    if (p.trunk) {
      i.trunk = true;
      if (p.erlaubt.trim()) {
        i.allowedVlans = bereichLesen(p.erlaubt);
        if (!i.allowedVlans) throw new ApiFehler('sw.bereich', 0, anschluss(name));
      }
      if (p.nativ !== 1) i.nativeVlan = p.nativ;
    } else if (p.vlan !== 1) i.vlan = p.vlan;
    if (p.guard) i.bpduGuard = true;
    if (p.aus) i.shutdown = true;
    interfaces.push(i);
  }
  return {
    format: 'leyoos-switch',
    version: 1,
    stp: e.stp,
    stpPriority: e.stpPriority,
    vlanDb: e.vlans.filter((v) => v.id !== 1).map((v) => v.id),
    vlanNames: e.vlans.filter((v) => v.name.trim()).map((v) => ({ vlan: v.id, name: v.name.trim() })),
    interfaces,
  };
}

function aendern(f, neuZeichnen = false) {
  f();
  swGeaendert = true;
  $('swOffen').hidden = false;
  if (neuZeichnen) entwurfZeigen();
}
function vlanDazu() {
  const feld = $('swForm').elements.vlanNeu;
  const id = Number(feld.value);
  if (!Number.isInteger(id) || id < 2 || id > 4094 || swEntwurf.vlans.some((v) => v.id === id)) return feld.focus();
  aendern(() => {
    swEntwurf.vlans.push({ id, name: '' });
    swEntwurf.vlans.sort((a, b) => a.id - b.id);
  }, true);
  feld.value = '';
  feld.focus();
}

function entwurfZeigen() {
  const e = swEntwurf;
  if (!e) return;
  const f = $('swForm').elements;
  f.stp.checked = e.stp;
  f.prioritaet.replaceChildren(...Array.from({ length: 16 }, (_, i) => el('option', { value: i * 4096, textContent: i * 4096 })));
  f.prioritaet.value = e.stpPriority;
  fristWahl(f.frist);
  $('swVlans').replaceChildren(
    ...e.vlans.map((v) => {
      const name = el('input', { value: v.name, maxLength: 32, 'aria-label': t('sw.nameVon', { vlan: v.id }) });
      name.addEventListener('input', () => aendern(() => (v.name = name.value)));
      const weg = el('button', { type: 'button', textContent: t('sw.entfernen'), 'aria-label': t('sw.entfernenVon', { vlan: v.id }), hidden: v.id === 1 });
      weg.addEventListener('click', () =>
        aendern(() => {
          e.vlans = e.vlans.filter((x) => x !== v);
          for (const p of Object.values(e.ports)) {
            if (p.vlan === v.id) p.vlan = 1;
            if (p.nativ === v.id) p.nativ = 1;
          }
        }, true),
      );
      return el('tr', {}, el('td', { klasse: 'zahl', textContent: v.id }), el('td', {}, name), el('td', {}, weg));
    }),
  );
  const vlanWahl = (wert, wenn, name) => {
    const w = el('select', { 'aria-label': name }, ...e.vlans.map((v) => el('option', { value: v.id, textContent: v.name ? `${v.id} (${v.name})` : v.id })));
    w.value = wert;
    w.addEventListener('change', () => aendern(() => wenn(Number(w.value))));
    return w;
  };
  $('swPorts').replaceChildren(
    ...Object.entries(e.ports).map(([n, p]) => {
      const wo = anschluss(n);
      const haken = (k, spalte, neu) => {
        const h = el('input', { type: 'checkbox', checked: p[k], 'aria-label': `${wo}: ${t(spalte)}` });
        h.addEventListener('change', () => aendern(() => (p[k] = h.checked), neu));
        return h;
      };
      const z = el('td', { klasse: 'zustand' });
      z.dataset.port = n;
      const zellen = [el('td', { klasse: 'fest', textContent: wo }), z, el('td', {}, haken('im', 'sw.imSwitch', true))];
      if (p.im) {
        const art = el('select', { 'aria-label': `${wo}: ${t('sw.art')}` }, ...['access', 'trunk'].map((a) => el('option', { value: a, textContent: t(`sw.${a}`) })));
        art.value = p.trunk ? 'trunk' : 'access';
        art.addEventListener('change', () => aendern(() => (p.trunk = art.value === 'trunk'), true));
        const erlaubt = el('input', { value: p.erlaubt, placeholder: t('sw.alle'), 'aria-label': `${wo}: ${t('sw.erlaubt')}` });
        erlaubt.addEventListener('input', () => aendern(() => (p.erlaubt = erlaubt.value)));
        zellen.push(
          el('td', {}, art),
          el('td', {}, p.trunk ? '–' : vlanWahl(p.vlan, (v) => (p.vlan = v), `${wo}: ${t('sw.accessVlan')}`)),
          el('td', {}, p.trunk ? erlaubt : '–'),
          el('td', {}, p.trunk ? vlanWahl(p.nativ, (v) => (p.nativ = v), `${wo}: ${t('sw.nativ')}`) : '–'),
          el('td', {}, haken('guard', 'sw.guard', false)),
          el('td', {}, haken('aus', 'sw.aus', false)),
        );
      } else zellen.push(...Array.from({ length: 6 }, () => el('td', { textContent: '–' })));
      return el('tr', {}, ...zellen);
    }),
  );
  portZustand();
}
function portZustand() {
  for (const z of $('swPorts').querySelectorAll('[data-port]')) {
    const s = sw?.ports[z.dataset.port];
    // Nur bei einer Änderung, sonst verliert der Knopf bei jeder Abfrage den Fokus.
    if (z.dataset.zustand === s + sprache) continue;
    z.dataset.zustand = s + sprache;
    z.textContent = !s ? '–' : gibt(`sw.port.${s}`) ? t(`sw.port.${s}`) : s;
    if (s !== 'guard') continue;
    const frei = el('button', { type: 'button', textContent: t('sw.freigeben'), 'aria-label': t('sw.freigebenVon', { wo: anschluss(z.dataset.port) }) });
    frei.addEventListener('click', () => switchAktion('freigeben', { anschluss: z.dataset.port }));
    z.append(' ', frei);
  }
}

function probeZeigen() {
  const p = sw?.probe;
  $('probe').hidden = !p;
  if (!p) return;
  const rest = Math.max(0, Math.ceil((swEnde - performance.now()) / 1000));
  $('probeText').textContent = t('sw.probeText', { wer: p.wer, rest: `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}` });
}
function switchZeigen() {
  $('rolle').textContent = t(istSonde(sw?.aktiv) ? 'app.rolleSonde' : istRouter(sw?.aktiv) ? 'app.rolleRouter' : sw?.aktiv ? 'app.rolleSwitch' : 'app.rolle');
  const geht = !!sw && !swFehler && sw.anschluesse.length > 0;
  $('swForm').hidden = !geht;
  $('swFeld').disabled = !!sw?.probe;
  $('swAufheben').disabled = !switchVon(sw?.aktiv);
  const teile = [];
  if (swFehler) teile.push(fehlerText(swFehler));
  else if (sw) {
    if (!sw.anschluesse.length) teile.push(t('sw.keine'));
    else teile.push(t(istSonde(sw.aktiv) ? 'sw.istSonde' : istRouter(sw.aktiv) ? 'sw.istRouter' : sw.aktiv ? 'sw.anAktiv' : 'sw.anAus'));
    if (sw.stpArt) teile.push(t('sw.stpLaeuft', { art: sw.stpArt.toUpperCase() }));
    if (sw.stoerung) teile.push(t('sw.stoerung', { grund: codeText(`sw.${sw.stoerung}`) }));
    if (!sw.probe && sw.letztes) teile.push(t(`sw.letztes.${sw.letztes}`));
  }
  $('swStatus').textContent = teile.join(' ');
  led('sw', switchVon(sw?.aktiv));
  $('swOffen').hidden = !swGeaendert || !!sw?.probe;
  portZustand();
  probeZeigen();
  sondeZeigen();
  routerZeigen();
  zeitZeigen();
  austauschZeigen();
}
function switchAufnehmen(neu) {
  const vorigeProbe = sw?.probe?.nummer;
  const vorherAktiv = JSON.stringify([sw?.aktiv, sw?.anschluesse]);
  sw = neu;
  zeitVersatz = sw.zeit.jetzt - Date.now();
  swFehler = null;
  if (sw.probe) swEnde = performance.now() + sw.probe.restMs;
  // Eingaben bleiben stehen, bis sie angewendet oder verworfen sind, auch nach einem Rücksetzen.
  const anders = JSON.stringify([sw.aktiv, sw.anschluesse]) !== vorherAktiv;
  if (!roEntwurf || (!roGeaendert && anders)) {
    roEntwurf = routerEntwurf(routerVon(sw.aktiv));
    routerEntwurfZeigen();
  }
  if (!swEntwurf || (!swGeaendert && anders)) {
    swEntwurf = entwurfAus(switchVon(sw.aktiv));
    entwurfZeigen();
  }
  if (vorigeProbe && !sw.probe && sw.letztes === 'bestaetigt') {
    if (switchVon(sw.aktiv)) swGeaendert = false;
    if (istRouter(sw.aktiv)) roGeaendert = false;
  }
  switchZeigen();
}
async function switchHolen(hintergrund = false) {
  try {
    switchAufnehmen(await api('/api/switch', undefined, hintergrund));
  } catch (e) {
    if (e instanceof ApiFehler && e.status !== 503) throw e;
    if (!(e instanceof ApiFehler)) throw e;
    swFehler = e;
    switchZeigen();
  }
}
async function switchAktion(was, daten) {
  $('appFehler').textContent = '';
  try {
    switchAufnehmen(await api(`/api/switch/${was}`, daten));
    await abfragen();
  } catch (e) {
    melden(e);
    if (sitzung) await switchHolen().catch(melden);
  }
}

/** Leuchtdiode neben der Zustandszeile: grün = Rolle aktiv, bernstein = Störung, grau = ruhend. */
const led = (id, an) => ($(`${id}Led`).className = `led${swFehler || sw?.stoerung ? ' warn' : an ? ' ok' : ''}`);

/** Ein Anschluss in Worten, für den Vergleich in der Vorschau. */
function portWorte(k, name) {
  const p = k?.interfaces.find((i) => i.name === name);
  if (!p) return t('sw.nichtDrin');
  const namen = new Map(k.vlanNames.map((n) => [n.vlan, n.name]));
  const vlan = (id) => (namen.has(id) ? `${id} (${namen.get(id)})` : `${id}`);
  const text = p.trunk ? t('sw.trunkWorte', { vlans: p.allowedVlans ? bereich(p.allowedVlans) || '–' : t('sw.alle'), nativ: vlan(p.nativeVlan ?? 1) }) : t('sw.accessWorte', { vlan: vlan(p.vlan ?? 1) });
  return [text, p.bpduGuard && t('sw.guard'), p.shutdown && t('sw.ausWorte')].filter(Boolean).join(', ');
}
function vorschauOeffnen(aufheben) {
  try {
    swVorschlag = aufheben ? null : konfigAus(swEntwurf);
    if (swVorschlag && !swVorschlag.interfaces.length) throw new ApiFehler('sw.leer', 0);
  } catch (e) {
    return melden(e);
  }
  $('appFehler').textContent = '';
  const alt = switchVon(sw.aktiv);
  const zeilen = sw.anschluesse.map((n) => [anschluss(n), portWorte(alt, n), portWorte(swVorschlag, n)]);
  const vlans = (k) => (k ? bereich([1, ...k.vlanDb]) : '–');
  const stp = (k) => (k ? (k.stp ? t('sw.stpAn', { prioritaet: k.stpPriority }) : t('sw.stpAus')) : '–');
  zeilen.push([t('sw.vlans'), vlans(alt), vlans(swVorschlag)], [t('sw.stp'), stp(alt), stp(swVorschlag)]);
  const warnungen = [];
  if (swVorschlag && istSonde(sw.aktiv)) warnungen.push(t('sw.ersetztSonde'));
  if (swVorschlag && istRouter(sw.aktiv)) warnungen.push(t('sw.ersetztRouter'));
  if (swVorschlag && !swVorschlag.stp) warnungen.push(t('sw.stpWarnung'));
  vorschauZeigen(zeilen, alt, warnungen, $('swForm').elements.frist.value);
}
/** Gemeinsame Vorschau von Switch und Router; `swVorschlag` ist die neue Konfiguration. */
function vorschauZeigen(zeilen, alt, warnungen, frist) {
  swFrist = Number(frist);
  const anders = zeilen.filter(([, a, b]) => a !== b);
  $('vorschauListe').replaceChildren(...anders.map(([wo, a, b]) => el('li', { textContent: t('sw.wechsel', { wo, alt: a, neu: b }) })));
  const gleich = JSON.stringify(alt) === JSON.stringify(swVorschlag);
  $('vorschauText').textContent = [t(gleich ? 'sw.gleich' : 'sw.vorschauText', { frist: t('sw.minuten', { n: frist }) }), ...warnungen].join(' ');
  $('vorschauJa').disabled = gleich;
  $('vorschau').showModal();
}


// --- Router -----------------------------------------------------------------------
/** Leere Zeilen je Liste; dieselben Namen wie in der Konfiguration. */
const RO_LEER = {
  subinterfaces: () => ({ parent: sw.anschluesse[0], vlan: '', ip: '', mask: '255.255.255.0' }),
  routes: () => ({ network: '', mask: '255.255.255.0', gateway: '', distance: '' }),
  portForwards: () => ({ protocol: 'tcp', port: '', to: '', toPort: '' }),
};
const RO_ZAHLEN = ['vlan', 'distance', 'port', 'toPort', 'leaseTime'];

/** IPv4-Adresse als Zahl, sonst null, und zurück. */
function ipZahl(v) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(v).trim());
  return m && m.slice(1).every((x) => Number(x) < 256) ? m.slice(1).reduce((a, x) => a * 256 + Number(x), 0) : null;
}
const ipText = (z) => [24, 16, 8, 0].map((n) => Math.floor(z / 2 ** n) % 256).join('.');
/** Erste und letzte Geräteadresse und Netz zu Adresse und Maske; null, solange sie nicht stimmen. */
function ipNetz(z) {
  const [ip, mask] = [ipZahl(z.ip), ipZahl(z.mask)];
  if (ip === null || mask === null) return null;
  const groesse = 2 ** 32 - mask;
  if (groesse < 4 || groesse > 2 ** 24 || Math.log2(groesse) % 1) return null;
  const netz = Math.floor(ip / groesse) * groesse;
  return { netz, von: netz + 1, bis: netz + groesse - 2 };
}
/** Adressverteilung eines Netzes im Entwurf: erste und letzte Adresse statt der Ausnahmen in der Konfiguration. */
function poolEntwurf(z, k) {
  const n = ipNetz(z);
  const p = n && k?.dhcpPools?.find((x) => ipZahl(x.network) === n.netz);
  if (!p) return { an: false, start: '', end: '', leaseTime: '1440', dns: '' };
  let { von, bis } = n;
  const mitte = [];
  const aus = (k.dhcpExcluded ?? []).map((a) => [ipZahl(a.start), ipZahl(a.end ?? a.start), a]).filter(([a]) => a >= n.von && a <= n.bis).sort((a, b) => a[0] - b[0]);
  for (const [a, b] of aus) if (a <= von) von = Math.max(von, b + 1);
  for (const [a, b] of [...aus].reverse()) if (b >= bis) bis = Math.min(bis, a - 1);
  for (const [a, , x] of aus) if (a > von && a <= bis) mitte.push(x);
  return { an: true, start: ipText(von), end: ipText(bis), leaseTime: String((p.leaseTime ?? 86400) / 60), dns: p.dns ?? '', name: p.name, gateway: p.gateway, mitte };
}
/** Innere Netze des Entwurfs. */
const roNetze = (e) =>
  [...Object.entries(e.ports).filter(([, p]) => !p.nat).map(([name, z]) => ({ name, wo: anschluss(name), z })), ...e.subinterfaces.map((z) => ({ name: `${z.parent}.${z.vlan}`, wo: `${anschluss(z.parent)}, VLAN ${z.vlan}`, z }))]
    .map((x) => ({ ...x, n: ipNetz(x.z) }))
    .filter((x) => x.n);

function routerEntwurf(k) {
  const mitPool = (z) => ({ ...z, pool: poolEntwurf(z, k) });
  return {
    ports: Object.fromEntries(
      (sw?.anschluesse ?? []).map((n) => {
        const p = k?.interfaces.find((i) => i.name === n);
        return [n, mitPool({ ip: p?.ip ?? '', mask: p?.mask ?? '255.255.255.0', nat: !!p?.nat, dhcp: !!p?.dhcp })];
      }),
    ),
    ...Object.fromEntries(Object.keys(RO_LEER).map((teil) => [teil, (k?.[teil] ?? []).map((z) => (teil === 'subinterfaces' ? mitPool(z) : { ...(teil === 'routes' ? { distance: '' } : {}), ...z }))])),
    dns: { an: !!k?.dns, forwarder: k?.dns?.forwarder ?? '', forwarder2: k?.dns?.forwarder2 ?? '' },
    firewall: { an: !!k?.firewall, defaultAction: k?.firewall?.defaultAction ?? 'deny', rules: (k?.firewall?.rules ?? []).map((x) => ({ ...x, src: x.src === 'any' ? '' : x.src, dst: x.dst === 'any' ? '' : x.dst, port: x.port ?? '', iface: x.iface ?? '' })) },
  };
}
function routerKonfig(e) {
  const zeile = (z) => Object.fromEntries(Object.entries(z).filter(([k, v]) => k !== 'pool' && (k !== 'distance' || String(v).trim() !== '')).map(([k, v]) => [k, RO_ZAHLEN.includes(k) ? Number(v) : String(v).trim()]));
  const mitVlan = new Set(e.subinterfaces.map((s) => s.parent));
  const dhcpPools = [];
  const dhcpExcluded = [];
  for (const { name, z, n } of roNetze(e)) {
    const p = z.pool;
    if (!p?.an) continue;
    const [von, bis] = [ipZahl(p.start), ipZahl(p.end)];
    if (von === null || bis === null || von < n.von || bis > n.bis || von > bis) throw new ApiFehler('sw.poolBereich', 0, `${p.start} – ${p.end}`);
    if (von > n.von) dhcpExcluded.push({ start: ipText(n.von), end: ipText(von - 1) });
    dhcpExcluded.push(...(p.mitte ?? []).filter((a) => ipZahl(a.start) > von && ipZahl(a.start) <= bis));
    if (bis < n.bis) dhcpExcluded.push({ start: ipText(bis + 1), end: ipText(n.bis) });
    dhcpPools.push({ name: p.name ?? name, network: ipText(n.netz), mask: z.mask.trim(), ...(p.gateway ? { gateway: p.gateway } : {}), ...(p.dns.trim() ? { dns: p.dns.trim() } : {}), leaseTime: Math.round(Number(p.leaseTime) * 60) });
  }
  const dns = Object.fromEntries(['forwarder', 'forwarder2'].map((k) => [k, e.dns[k].trim()]).filter(([, v]) => v));
  return {
    format: 'leyoos-router',
    version: 1,
    // Ohne Adresse gehört ein Anschluss nur dazu, wenn er VLANs trägt.
    interfaces: Object.entries(e.ports).filter(([n, p]) => p.ip.trim() || p.nat || mitVlan.has(n)).map(([name, p]) => ({ name, ...(p.nat && p.dhcp ? { nat: true, dhcp: true } : { ...(p.ip.trim() ? { ip: p.ip.trim(), mask: p.mask.trim() } : {}), ...(p.nat ? { nat: true } : {}) }) })),
    ...Object.fromEntries(Object.keys(RO_LEER).map((teil) => [teil, e[teil].map(zeile)])),
    ...(dhcpPools.length ? { dhcpPools } : {}),
    ...(dhcpExcluded.length ? { dhcpExcluded } : {}),
    ...(e.dns.an ? { dns } : {}),
    ...(e.firewall.an ? { firewall: { rules: e.firewall.rules.map(fwRegel), defaultAction: e.firewall.defaultAction } } : {}),
  };
}

// Firewall: Bereiche sind Adressen von `von` bis `bis`; «any» umfasst alles.
/** Eingabe für Quelle oder Ziel wie in der Konfiguration: leer = alle, ein Netz mit seiner Grundadresse. */
function fwAdresse(v) {
  const text = String(v).trim().toLowerCase();
  if (!text || text === 'any') return 'any';
  const m = /^([\d.]+)(?:\/(\d{1,2}))?$/.exec(text);
  const ip = m && ipZahl(m[1]);
  const bits = Number(m?.[2] ?? 32);
  // Unlesbares geht unverändert ans Gerät, es nennt dann die Regel.
  if (!m || ip === null || bits > 32) return text;
  const g = 2 ** (32 - bits);
  return !bits ? 'any' : bits === 32 ? ipText(ip) : `${ipText(Math.floor(ip / g) * g)}/${bits}`;
}
const fwRegel = (z) => ({ action: z.action, protocol: z.protocol, src: fwAdresse(z.src), dst: fwAdresse(z.dst), ...(String(z.port).trim() && ['tcp', 'udp'].includes(z.protocol) ? { port: Number(z.port) } : {}), ...(z.iface ? { iface: z.iface } : {}) });
function fwBereich(v) {
  if (v === 'any') return { von: 0, bis: 2 ** 32 - 1 };
  const [ip, bits] = v.split('/');
  const von = ipZahl(ip);
  return von === null ? null : { von, bis: von + 2 ** (32 - Number(bits ?? 32)) - 1 };
}
const fwDrin = (a, b) => !!a && !!b && a.von >= b.von && a.bis <= b.bis;
const fwBeruehrt = (a, b) => !!a && !!b && a.von <= b.bis && b.von <= a.bis;
/** Netze des Routers mit Namen, dazu jene hinter festen Routen; `aussen` = am Anschluss nach aussen. */
function fwNetze(k) {
  const netz = (ip, mask) => {
    const n = ipNetz({ ip, mask });
    return n && { von: n.netz, bis: n.bis + 1, text: fwAdresse(`${ip}/${32 - Math.log2(2 ** 32 - ipZahl(mask))}`) };
  };
  const l = [
    ...k.interfaces.map((p) => ({ name: p.name, wo: anschluss(p.name), aussen: !!p.nat, ...netz(p.ip, p.mask) })),
    ...k.subinterfaces.map((z) => ({ name: `${z.parent}.${z.vlan}`, wo: `${anschluss(z.parent)}, VLAN ${z.vlan}`, aussen: false, ...netz(z.ip, z.mask) })),
  ].filter((x) => x.text || (x.aussen && k.interfaces.some((p) => p.dhcp)));
  const hinter = k.routes.flatMap((w) => {
    const [basis, mask, gw] = [ipZahl(w.network), ipZahl(w.mask), ipZahl(w.gateway)];
    const n = l.find((x) => x.text && gw >= x.von && gw <= x.bis);
    return !n || basis === null || !mask ? [] : [{ name: n.name, wo: `${n.wo}: ${w.network}`, aussen: n.aussen, route: true, von: basis, bis: basis + 2 ** 32 - mask - 1, text: fwAdresse(`${w.network}/${32 - Math.log2(2 ** 32 - mask)}`) }];
  });
  return [...l, ...hinter.filter((x, i) => hinter.findIndex((y) => y.text === x.text) === i)];
}
/**
 * Was gilt für Verbindungen von einem Netz zu einem Ziel: 'allow', 'deny' oder 'teils'? `ziel` null = nach aussen, also
 * alles ausser den inneren Netzen. `was` engt auf Protokoll und Port ein.
 */
function fwErgebnis(f, quelle, eingang, ziel, innen, was = null) {
  const bisher = new Set();
  for (const r of f.rules) {
    const [src, dst] = [fwBereich(r.src), fwBereich(r.dst)];
    if ((r.iface && r.iface !== eingang) || !fwBeruehrt(src, quelle)) continue;
    if (ziel ? !fwBeruehrt(dst, ziel) : innen.some((n) => fwDrin(dst, n))) continue;
    if (was && ((r.protocol !== 'any' && r.protocol !== was.protocol) || (r.port && r.port !== was.port))) continue;
    bisher.add(r.action);
    const ganzeArt = was ? true : r.protocol === 'any' && !r.port;
    if (ganzeArt && fwDrin(quelle, src) && (ziel ? fwDrin(ziel, dst) : r.dst === 'any')) return bisher.size > 1 ? 'teils' : r.action;
  }
  bisher.add(f.defaultAction);
  return bisher.size > 1 ? 'teils' : f.defaultAction;
}
const FW_ALLES = { von: 0, bis: 2 ** 32 - 1 };
/** Weiterleitungen, die nach den Regeln nicht (ganz) durchkommen. */
function fwOhneRegel(k) {
  const aussen = k.interfaces.find((p) => p.nat)?.name;
  return !k.firewall || !aussen ? [] : k.portForwards.filter((w) => ipZahl(w.to) !== null && fwErgebnis(k.firewall, FW_ALLES, aussen, fwBereich(w.to), [], { protocol: w.protocol, port: w.toPort }) === 'deny');
}
/** Regel in Worten; Netze des Routers mit Namen. */
function fwWorte(r, k) {
  const netze = fwNetze(k);
  const ort = (v) => (v === 'any' ? t('sw.alle') : (netze.find((n) => n.text === v && !n.route)?.wo ?? v));
  return [
    `${t(`fw.${r.action}`)}: ${t('fw.src')} ${ort(r.src)}`,
    `${t('fw.dst')} ${ort(r.dst)}`,
    r.protocol !== 'any' && `${r.protocol.toUpperCase()}${r.port ? ` ${t('fw.port')} ${r.port}` : ''}`,
    r.iface && t('fw.nurVon', { wo: ifaceText(r.iface) }),
  ].filter(Boolean).join(', ');
}
/** Welches Netz danach welches erreicht, je Netz eine Zeile. */
function fwErreicht(k) {
  const netze = fwNetze(k).filter((n) => !n.route);
  const innen = fwNetze(k).filter((n) => !n.aussen);
  const f = k.firewall ?? { rules: [], defaultAction: 'allow' };
  return netze.filter((n) => !n.aussen).map((n) => {
    const l = netze.filter((z) => z !== n).map((z) => [z.aussen ? t('fw.aussen') : z.wo, fwErgebnis(f, n, n.name, z.aussen ? null : z, innen)]);
    return [n.wo, l.filter(([, e]) => e !== 'deny').map(([wo, e]) => (e === 'teils' ? t('fw.teils', { wo }) : wo)).join('; ') || t('fw.nichts')];
  });
}
/** Regeln, die nichts bewirken: Nummern der verdeckten und jener ohne passendes Netz. */
function fwUnnuetz(k) {
  const l = k.firewall?.rules ?? [];
  const deckt = (a, b) => fwDrin(fwBereich(b.src), fwBereich(a.src)) && fwDrin(fwBereich(b.dst), fwBereich(a.dst)) && (!a.iface || a.iface === b.iface) && (a.protocol === 'any' || (a.protocol === b.protocol && (!a.port || a.port === b.port)));
  const netze = fwNetze(k);
  const aussen = sw.router?.aussen?.adresse && k.interfaces.some((p) => p.dhcp) ? fwBereich(fwAdresse(sw.router.aussen.adresse)) : null;
  const kennt = (v) => v === 'any' || [...netze, aussen].some((n) => n?.von !== undefined && fwBeruehrt(fwBereich(v), n));
  const privat = (v) => ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'].some((n) => fwDrin(fwBereich(v), fwBereich(n)));
  // Quellen aussen gibt es nur mit Weiterleitungen, Ziele aussen nur mit einem Anschluss nach aussen.
  const fremd = (v, moeglich) => !kennt(v) && (privat(v) || !moeglich);
  const nummern = (passt) => l.flatMap((b, i) => (passt(b, i) ? [i + 1] : []));
  return {
    verdeckt: nummern((b, i) => l.slice(0, i).some((a) => deckt(a, b))),
    fremd: nummern((b) => fremd(b.src, k.portForwards.length > 0) || fremd(b.dst, k.interfaces.some((p) => p.nat) || k.routes.some((w) => w.mask === '0.0.0.0'))),
  };
}
/** Erster Vorschlag: Jedes innere Netz darf nach aussen, aber in kein anderes; Weiterleitungen bleiben offen. */
function fwVorschlag(k) {
  const innen = fwNetze(k).filter((n) => !n.aussen);
  const aussen = k.interfaces.find((p) => p.nat)?.name;
  if (!aussen) return [];
  const leer = { action: 'allow', protocol: 'any', src: '', dst: '', port: '', iface: '' };
  return [...k.portForwards.map((w) => fwTor(w, aussen)), ...innen.map((n) => ({ ...leer, action: 'deny', dst: n.text })), ...innen.map((n) => ({ ...leer, src: n.text }))];
}
const fwTor = (w, aussen) => ({ action: 'allow', protocol: w.protocol, src: '', dst: String(w.to).trim(), port: w.toPort, iface: aussen });
const ifaceText = (n) => {
  const [, port, vlan] = /^(.*?)(?:\.(\d+))?$/.exec(n);
  return vlan ? `${anschluss(port)}, VLAN ${vlan}` : anschluss(n);
};
/** Entwurf ohne die Regeln als Konfiguration, soweit er schon stimmt; null, solange etwas fehlt. */
function fwEntwurf() {
  try {
    return routerKonfig({ ...roEntwurf, ports: Object.fromEntries(Object.entries(roEntwurf.ports).map(([n, p]) => [n, { ...p, pool: null }])), subinterfaces: roEntwurf.subinterfaces.map((z) => ({ ...z, pool: null })) });
  } catch {
    return null;
  }
}
/** Was sich mit jeder Eingabe ändern kann: Netze zur Auswahl und Weiterleitungen ohne Regel. */
function fwHinweise() {
  const k = fwEntwurf();
  if (!k) return;
  $('fwNetze').replaceChildren(...fwNetze(k).filter((n) => n.text).map((n) => el('option', { value: n.text, label: t('fw.netzAn', { wo: n.wo }) })));
  const ohne = fwOhneRegel(k);
  $('fwTore').hidden = !ohne.length;
  $('fwToreText').textContent = t('fw.torOhneRegel', { liste: ohne.map((w) => `${w.protocol.toUpperCase()} ${w.port}`).join(', ') });
}
function fwZeigen() {
  const f = roEntwurf.firewall;
  $('fwAn').checked = f.an;
  $('fwFelder').hidden = !f.an;
  $('fwStandard').value = f.defaultAction;
  $('fwTabelle').hidden = !f.rules.length;
  const eingaenge = [...Object.keys(roEntwurf.ports), ...roEntwurf.subinterfaces.filter((z) => String(z.vlan).trim()).map((z) => `${z.parent}.${z.vlan}`)];
  $('fwRegeln').replaceChildren(
    ...f.rules.map((z, i) => {
      const name = (was) => `${t('fw.regel', { n: i + 1 })}: ${was}`;
      const setzen = (k, w, art) => {
        w.setAttribute('aria-label', name(t(`fw.${k}`)));
        w.addEventListener(art, () => roAendern(() => (z[k] = w.value)));
        return w;
      };
      const wahl = (k, werte) => {
        const w = setzen(k, el('select', {}, ...werte.map(([value, textContent]) => el('option', { value, textContent }))), 'change');
        w.value = z[k];
        return w;
      };
      const feld = (k, mehr) => setzen(k, el('input', { value: z[k], autocomplete: 'off', spellcheck: false, placeholder: t('sw.alle'), ...mehr }), 'input');
      const ort = (k) => {
        const w = feld(k, { maxLength: 18, size: 14 });
        w.setAttribute('list', 'fwNetze');
        return w;
      };
      const port = feld('port', { maxLength: 5, size: 4, inputMode: 'numeric' });
      const protokoll = wahl('protocol', [['any', t('sw.alle')], ...['tcp', 'udp', 'icmp'].map((v) => [v, v.toUpperCase()])]);
      const portGeht = () => (port.disabled = !['tcp', 'udp'].includes(z.protocol));
      protokoll.addEventListener('change', portGeht);
      portGeht();
      // Auch ein Eingang, den es nicht mehr gibt, bleibt sichtbar, bis ihn jemand ändert.
      const ein = wahl('iface', [['', t('sw.alle')], ...[...new Set([...eingaenge, ...(z.iface ? [z.iface] : [])])].map((n) => [n, ifaceText(n)])]);
      const knopf = (zeichen, was, geht, tun, danach) => {
        const b = el('button', { type: 'button', textContent: zeichen, disabled: !geht, 'aria-label': name(was), title: was });
        b.addEventListener('click', () => {
          roAendern(tun, true);
          // Der Fokus geht mit der Regel; am Rand auf den anderen Pfeil, nach dem Entfernen auf die nächste Zeile.
          const knoepfe = [...($('fwRegeln').children[Math.min(danach, f.rules.length - 1)]?.querySelectorAll('button:enabled') ?? [])];
          (knoepfe.find((x) => x.textContent === zeichen) ?? knoepfe[0] ?? $('fwDazu')).focus();
        });
        return b;
      };
      const aktion = wahl('action', ['allow', 'deny'].map((v) => [v, t(`fw.${v}`)]));
      aktion.addEventListener('change', () => (aktion.closest('tr').className = `regel ${z.action}`));
      const tausch = (j) => () => ([f.rules[i], f.rules[j]] = [f.rules[j], f.rules[i]]);
      return el('tr', { klasse: `regel ${z.action}` }, el('td', { klasse: 'zahl', textContent: i + 1 }), ...[aktion, protokoll, ort('src'), ort('dst'), port, ein].map((x) => el('td', {}, x)),
        el('td', { klasse: 'knoepfe' }, knopf('\u2191', t('fw.hoch'), i > 0, tausch(i - 1), i - 1), knopf('\u2193', t('fw.runter'), i < f.rules.length - 1, tausch(i + 1), i + 1), knopf('\u2715', t('sw.entfernen'), true, () => f.rules.splice(i, 1), i)));
    }),
  );
  fwHinweise();
}

function roAendern(f, neuZeichnen = false) {
  f();
  roGeaendert = true;
  $('roOffen').hidden = $('roLeiste').hidden = false;
  fwHinweise();
  if (neuZeichnen) routerEntwurfZeigen();
}
function routerEntwurfZeigen() {
  const e = roEntwurf;
  if (!e) return;
  fristWahl($('roForm').elements.frist);
  const feld = (z, k, name) => {
    const f = el('input', { value: z[k], maxLength: 15, size: RO_ZAHLEN.includes(k) ? 6 : 15, inputMode: RO_ZAHLEN.includes(k) ? 'numeric' : 'text', autocomplete: 'off', spellcheck: false, 'aria-label': name });
    f.addEventListener('input', () => roAendern(() => (z[k] = f.value)));
    // Mit Adresse und Maske ändern sich die Netze, in denen sich Adressen verteilen lassen. Schon beim Tippen: Erst beim
    // Verlassen des Felds rückte der Knopf weg, auf den gerade jemand klickt.
    if (['ip', 'mask', 'vlan'].includes(k)) f.addEventListener('input', poolsZeigen);
    return f;
  };
  function poolsZeigen() {
    const netze = roNetze(e);
    $('roPoolTabelle').hidden = !netze.length;
    $('roPoolLeer').hidden = !!netze.length;
    $('roPools').replaceChildren(
      ...netze.map(({ wo, z, n }) => {
        const p = (z.pool ??= poolEntwurf(z, null));
        const drin = (v) => ipZahl(v) >= n.von && ipZahl(v) <= n.bis;
        if (!drin(p.start) || !drin(p.end)) {
          const gross = n.bis - n.netz > 200;
          p.start = ipText(gross ? n.netz + 100 : n.netz + Math.ceil((n.bis - n.netz + 2) / 2));
          p.end = ipText(gross ? n.netz + 199 : n.bis);
          delete p.gateway;
        }
        const an = el('input', { type: 'checkbox', checked: p.an, 'aria-label': `${wo}: ${t('ro.verteilen')}` });
        const felder = ['start', 'end', 'leaseTime', 'dns'].map((k) => {
          const f = feld(p, k, `${wo}: ${t(k === 'dns' ? 'ro.poolDns' : `ro.${k}`)}`);
          if (k === 'dns' && e.dns.an) f.placeholder = t('ro.poolDnsLeer');
          f.disabled = !p.an;
          return f;
        });
        an.addEventListener('change', () => roAendern(() => {
          p.an = an.checked;
          for (const f of felder) f.disabled = !p.an;
        }));
        return el('tr', {}, el('td', { klasse: 'fest', textContent: `${wo}: ${ipText(n.netz)}` }), ...[an, ...felder].map((x) => el('td', {}, x)));
      }),
    );
  }
  $('roPorts').replaceChildren(
    ...Object.entries(e.ports).map(([n, p]) => {
      const wo = anschluss(n);
      const nat = el('input', { type: 'checkbox', checked: p.nat, 'aria-label': `${wo}: ${t('ro.nat')}` });
      nat.addEventListener('change', () => roAendern(() => {
        // Höchstens ein Anschluss zeigt nach aussen.
        for (const x of Object.values(e.ports)) x.nat = false;
        p.nat = nat.checked;
      }, true));
      const dhcp = el('input', { type: 'checkbox', checked: p.nat && p.dhcp, disabled: !p.nat, 'aria-label': `${wo}: ${t('ro.dhcp')}` });
      dhcp.addEventListener('change', () => roAendern(() => (p.dhcp = dhcp.checked), true));
      const [ip, mask] = [feld(p, 'ip', `${wo}: ${t('ro.ip')}`), feld(p, 'mask', `${wo}: ${t('ro.mask')}`)];
      ip.disabled = mask.disabled = p.nat && p.dhcp;
      return el('tr', {}, el('td', { klasse: 'fest', textContent: wo }), el('td', {}, ip), el('td', {}, mask), el('td', {}, nat), el('td', {}, dhcp));
    }),
  );
  for (const teil of Object.keys(RO_LEER)) {
    $(`ro-${teil}`).replaceChildren(
      ...e[teil].map((z, i) => {
        const name = (k) => `${t(`ro.${teil}`)} ${i + 1}: ${t(`ro.${k}`)}`;
        const wahl = (k, werte, zeigen) => {
          const w = el('select', { 'aria-label': name(k) }, ...werte.map((v) => el('option', { value: v, textContent: zeigen(v) })));
          w.value = z[k];
          w.addEventListener('change', () => roAendern(() => (z[k] = w.value)));
          return w;
        };
        const weg = el('button', { type: 'button', textContent: t('sw.entfernen'), 'aria-label': `${t(`ro.${teil}`)} ${i + 1}: ${t('sw.entfernen')}` });
        weg.addEventListener('click', () => roAendern(() => e[teil].splice(i, 1), true));
        const zellen = Object.keys(RO_LEER[teil]()).map((k) => (k === 'parent' ? wahl(k, sw.anschluesse, anschluss) : k === 'protocol' ? wahl(k, ['tcp', 'udp'], (v) => v.toUpperCase()) : feld(z, k, name(k))));
        return el('tr', {}, ...[...zellen, weg].map((x) => el('td', {}, x)));
      }),
    );
    $(`ro-${teil}`).parentElement.hidden = !e[teil].length;
  }
  poolsZeigen();
  $('roDnsAn').checked = e.dns.an;
  $('roDnsFelder').hidden = !e.dns.an;
  for (const k of ['forwarder', 'forwarder2']) $('roForm').elements[k].value = e.dns[k];
  fwZeigen();
}
/** Konfiguration in Worten, eine Zeile je Sache. */
function routerWorte(k) {
  const m = new Map(sw.anschluesse.map((n) => [anschluss(n), t('ro.nicht')]));
  const netz = (z) => `${z.ip} / ${z.mask}`;
  for (const p of k?.interfaces ?? []) m.set(anschluss(p.name), (p.dhcp ? t('ro.dhcpWorte') : p.ip ? netz(p) : t('ro.nurVlans')) + (p.nat ? `, ${t('ro.natWorte')}` : ''));
  for (const s of k?.subinterfaces ?? []) m.set(`${anschluss(s.parent)}, VLAN ${s.vlan}`, netz(s));
  for (const r of k?.routes ?? []) m.set(`${t('ro.routes')} ${r.network} / ${r.mask}${r.distance ? ` (${t('ro.distance')} ${r.distance})` : ''}`, r.gateway);
  for (const w of k?.portForwards ?? []) m.set(`${t('ro.portForwards')} ${w.protocol.toUpperCase()} ${w.port}`, `${w.to}:${w.toPort}`);
  if (k)
    for (const { wo, z } of roNetze(routerEntwurf(k))) {
      const p = z.pool;
      if (p.an) m.set(`${t('ro.verteilen')}, ${wo}`, [`${p.start} – ${p.end}`, ...(p.mitte.length ? [t('ro.ohne', { liste: p.mitte.map((a) => (a.end ? `${a.start} – ${a.end}` : a.start)).join(', ') })] : []), dauer(p.leaseTime * 60), `DNS ${p.dns || (k.dns ? t('ro.poolDnsLeer') : '–')}`].join(', '));
    }
  if (k?.dns) m.set(t('ro.dns'), [k.dns.forwarder, k.dns.forwarder2].filter(Boolean).join(', ') || t('ro.dnsVonAussen'));
  if (k) {
    for (const [wo, erreicht] of fwErreicht(k)) m.set(t('fw.erreicht', { wo }), erreicht);
    for (const [i, r] of (k.firewall?.rules ?? []).entries()) m.set(t('fw.regel', { n: i + 1 }), fwWorte(r, k));
    m.set(t('fw.titel'), k.firewall ? t('fw.anWorte', { aktion: t(`fw.${k.firewall.defaultAction}`) }) : t('fw.aus'));
  }
  return m;
}
const dauer = (s) => [[Math.floor(s / 86400), 'd'], [Math.floor(s / 3600) % 24, 'h'], [Math.floor(s / 60) % 60, 'min']].filter(([n]) => n).slice(0, 2).map(([n, e]) => `${n} ${e}`).join(' ') || '< 1 min';
function routerVorschau(aufheben) {
  try {
    swVorschlag = aufheben ? null : routerKonfig(roEntwurf);
  } catch (e) {
    return melden(e);
  }
  if (swVorschlag && !swVorschlag.interfaces.length) return melden(new ApiFehler('sw.routerLeer', 0));
  const alt = routerVon(sw.aktiv);
  const [a, b] = [routerWorte(alt), routerWorte(swVorschlag)];
  const zeilen = [...new Set([...a.keys(), ...b.keys()])].map((k) => [k, a.get(k) ?? '–', b.get(k) ?? '–']);
  const warnungen = [];
  if (swVorschlag && sw.aktiv && !alt) warnungen.push(t(istSonde(sw.aktiv) ? 'sw.ersetztSonde' : 'ro.ersetztSwitch'));
  const pools = swVorschlag?.dhcpPools ?? [];
  if (swVorschlag && !alt) {
    const ohne = roNetze(roEntwurf).filter((x) => !x.z.pool?.an);
    if (ohne.length) warnungen.push(t('ro.ohneDhcp', { netze: ohne.map((x) => x.wo).join('; ') }));
  }
  if (pools.some((p) => !alt?.dhcpPools?.some((q) => q.network === p.network))) warnungen.push(t('ro.warnDhcp'));
  if (!swVorschlag?.dns && pools.some((p) => !p.dns)) warnungen.push(t('ro.warnOhneDns'));
  if (swVorschlag && !swVorschlag.firewall && !swVorschlag.interfaces.some((p) => p.nat)) warnungen.push(t('ro.ohneAussen'));
  if (swVorschlag?.firewall) {
    const { verdeckt, fremd } = fwUnnuetz(swVorschlag);
    const ohne = fwOhneRegel(swVorschlag);
    if (ohne.length) warnungen.push(t('fw.torOhneRegel', { liste: ohne.map((w) => `${w.protocol.toUpperCase()} ${w.port}`).join(', ') }));
    if (verdeckt.length) warnungen.push(t('fw.verdeckt', { liste: verdeckt.join(', ') }));
    if (fremd.length) warnungen.push(t('fw.fremd', { liste: fremd.join(', ') }));
  }
  $('appFehler').textContent = '';
  vorschauZeigen(zeilen, alt, warnungen, $('roForm').elements.frist.value);
}
/** Reiter im Router; ohne Wahl der Zustand, solange kein Router läuft die Anschlüsse. */
function reiterZeigen() {
  const geht = !$('roForm').hidden || !!sw?.probe;
  const offen = roReiter ?? (istRouter(sw?.aktiv) ? 'zustand' : 'anschluesse');
  $('roReiter').hidden = !geht;
  for (const n of REITER) {
    $(`ro-tab-${n}`).setAttribute('aria-selected', String(n === offen));
    $(`ro-tab-${n}`).tabIndex = n === offen ? 0 : -1;
    $(`ro-seite-${n}`).hidden = !geht || n !== offen;
  }
  $('roLeiste').hidden = offen === 'zustand' && !roGeaendert;
}
for (const n of REITER) {
  const waehle = (m) => {
    roReiter = m;
    reiterZeigen();
  };
  $(`ro-tab-${n}`).addEventListener('click', () => waehle(n));
  $(`ro-tab-${n}`).addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const m = REITER[(REITER.indexOf(n) + (e.key === 'ArrowRight' ? 1 : REITER.length - 1)) % REITER.length];
    waehle(m);
    $(`ro-tab-${m}`).focus();
  });
}
function routerZeigen() {
  const an = istRouter(sw?.aktiv);
  const geht = !!sw && !swFehler && sw.anschluesse.length > 0;
  $('roForm').hidden = !geht;
  $('roFeld').disabled = !!sw?.probe;
  $('roAufheben').disabled = !an;
  $('roAn').hidden = !an || !sw.router;
  const teile = [];
  if (swFehler) teile.push(fehlerText(swFehler));
  else if (sw) {
    teile.push(t(!geht ? 'ro.keine' : an ? 'ro.anAktiv' : istSonde(sw.aktiv) ? 'ro.istSonde' : sw.aktiv ? 'ro.istSwitch' : 'ro.anAus'));
    if (sw.stoerung) teile.push(t('sw.stoerung', { grund: codeText(`sw.${sw.stoerung}`) }));
    if (!sw.probe && sw.letztes) teile.push(t(`sw.letztes.${sw.letztes}`));
  }
  $('roStatus').textContent = teile.join(' ');
  led('ro', an);
  $('roLeer').hidden = an;
  $('roOffen').hidden = !roGeaendert || !!sw?.probe;
  reiterZeigen();
  if (!an || !sw.router) {
    $('roVergeben').hidden = $('fwStand').hidden = true;
    return;
  }
  const wo = ifaceText;
  // Führen mehrere Routen zum selben Netz, gilt die mit der kleinsten Distanz, deren Anschluss verbunden ist.
  const beste = new Map();
  for (const r of sw.router.routen) if (!r.ohneVerbindung) beste.set(r.ziel, Math.min(beste.get(r.ziel) ?? Infinity, r.metrik));
  $('roTabelle').replaceChildren(
    ...sw.router.routen.map((r) =>
      el(
        'tr',
        {},
        el('td', { klasse: 'fest', textContent: r.ziel }),
        el('td', { klasse: 'fest', textContent: r.ueber ?? t('ro.direkt') }),
        el('td', { klasse: 'fest', textContent: wo(r.anschluss) }),
        el('td', { klasse: 'zahl', textContent: r.ueber ? r.metrik : 0 }),
        el('td', { textContent: t(r.ohneVerbindung ? 'so.keinKabel' : r.metrik > beste.get(r.ziel) ? 'ro.reserve' : 'ro.gilt') }),
      ),
    ),
  );
  const { aussen, vergeben, dns } = sw.router;
  $('roAussen').textContent = !aussen
    ? ''
    : aussen.mangel
      ? t('ro.aussenMangel', { adresse: aussen.adresse, grund: codeText(`sw.${aussen.mangel.code}`, aussen.mangel.ort) })
      : aussen.adresse
        ? t('ro.aussenAdresse', { adresse: aussen.adresse, gateway: aussen.gateway ?? '–', rest: dauer(aussen.restS) })
        : t('ro.aussenKeine');
  $('roDnsStand').textContent = !dns ? '' : dns.length ? t('ro.dnsAktiv', { server: dns.join(', ') }) : t('ro.dnsKeiner');
  $('roVergeben').hidden = !sw.aktiv.dhcpPools;
  $('roVergebenLeer').hidden = vergeben.length > 0;
  $('roVergebenTabelle').hidden = !vergeben.length;
  $('roVergebenListe').replaceChildren(
    ...vergeben.map((v) => el('tr', {}, ...[v.ip, v.mac, v.name || '–', wo(v.anschluss), dauer(v.restS)].map((x) => el('td', { klasse: 'fest', textContent: x })))),
  );
  $('roGesperrt').textContent = t('ro.gesperrt', { aussen: ganz(sw.router.gesperrt.aussen), absender: ganz(sw.router.gesperrt.absender) });
  const [f, z] = [sw.aktiv.firewall, sw.router.firewall];
  $('fwStand').hidden = !f || !z;
  if (f && z)
    $('fwTreffer').replaceChildren(
      ...[...f.rules.map((x, i) => [i + 1, fwWorte(x, sw.aktiv), z.treffer[i], x.action]), ['–', `${t('fw.standard')}: ${t(`fw.${f.defaultAction}`)}`, z.standard, f.defaultAction]].map(([nr, text, n, was]) => el('tr', { klasse: `regel ${was}` }, el('td', { klasse: 'zahl', textContent: nr }), el('td', { textContent: text }), el('td', { klasse: 'zahl', textContent: ganz(n ?? 0) }))),
    );
}
for (const teil of Object.keys(RO_LEER)) {
  $(`ro-${teil}-dazu`).addEventListener('click', () => {
    roAendern(() => roEntwurf[teil].push(RO_LEER[teil]()), true);
    $(`ro-${teil}`).lastElementChild.querySelector('input, select').focus();
  });
}
$('fwAn').addEventListener('change', () => roAendern(() => {
  const f = roEntwurf.firewall;
  const k = fwEntwurf();
  f.an = $('fwAn').checked;
  if (f.an && !f.rules.length && k) f.rules = fwVorschlag(k);
}, true));
$('fwStandard').addEventListener('change', () => roAendern(() => (roEntwurf.firewall.defaultAction = $('fwStandard').value)));
$('fwDazu').addEventListener('click', () => {
  roAendern(() => roEntwurf.firewall.rules.push({ action: 'allow', protocol: 'any', src: '', dst: '', port: '', iface: '' }), true);
  $('fwRegeln').lastElementChild.querySelector('select').focus();
});
$('fwToreDazu').addEventListener('click', () => roAendern(() => {
  const k = fwEntwurf();
  roEntwurf.firewall.rules.unshift(...fwOhneRegel(k).map((w) => fwTor(w, k.interfaces.find((p) => p.nat).name)));
}, true));
$('roDnsAn').addEventListener('change', () => roAendern(() => (roEntwurf.dns.an = $('roDnsAn').checked), true));
for (const k of ['forwarder', 'forwarder2']) $('roForm').elements[k].addEventListener('input', (e) => roAendern(() => (roEntwurf.dns[k] = e.target.value)));
$('roForm').addEventListener('submit', (e) => {
  e.preventDefault();
  routerVorschau(false);
});
$('roVerwerfen').addEventListener('click', () => {
  roGeaendert = false;
  roEntwurf = routerEntwurf(routerVon(sw?.aktiv));
  routerEntwurfZeigen();
  routerZeigen();
});
$('roAufheben').addEventListener('click', () => routerVorschau(true));

// --- Gerät: Austausch mit leyoNET ------------------------------------------------------
/** Geöffnetes Projekt: { geraete, kabel }; die übrige Datei bleibt im Browser. */
let ausProjekt = null;
/** Antwort des Geräts zum gewählten Gerät. */
let ausGelesen = null;
let ausLauf = 0;
/** Stand, zu dem die Hinweise geholt sind. */
let ausStand = '';
const AUS_TYPEN = ['switch', 'router', 'firewall'];

const ausHinweis = (h) => el('li', { textContent: t(`aus.hin.${h.code}`, { ort: h.felder ? h.felder.map((f) => (gibt(`aus.feld.${f}`) ? t(`aus.feld.${f}`) : f)).join(', ') : (h.ort ?? '') }) });
const ausFehlerZeigen = (e) => {
  if (e instanceof ApiFehler && e.status === 401) return melden(e);
  $('ausFehler').textContent = fehlerText(e);
};
async function austauschZeigen() {
  const da = !swFehler && (switchVon(sw?.aktiv) || routerVon(sw?.aktiv));
  $('ausDatei').disabled = !da;
  $('ausOeffnen').disabled = !!swFehler || !sw?.anschluesse.length;
  ausKnopf();
  if (!da) {
    ausStand = '';
    $('ausStand').textContent = sw && !swFehler ? t('aus.leer') : '';
    $('ausFehlt').replaceChildren();
    return;
  }
  const stand = JSON.stringify([sprache, sw.aktiv, sw.stpArt]);
  if (tab !== 'geraet' || stand === ausStand) return;
  ausStand = stand;
  try {
    const { hinweise } = await api('/api/austausch', undefined, true);
    if (stand !== ausStand) return;
    $('ausStand').textContent = t(hinweise.length ? 'aus.fehlt' : 'aus.vollstaendig');
    $('ausFehlt').replaceChildren(...hinweise.map(ausHinweis));
  } catch (e) {
    if (stand !== ausStand) return;
    ausStand = '';
    $('ausStand').textContent = '';
    $('ausFehlt').replaceChildren();
    ausFehlerZeigen(e);
  }
}
function ausKnopf() {
  $('ausUebernehmen').disabled = !ausGelesen || !!ausGelesen.mangel || !!sw?.probe || (!$('ausSchutz').hidden && !$('ausVerstanden').checked);
}
function ausSchliessen() {
  ausLauf++;
  ausProjekt = ausGelesen = null;
  $('ausErgebnis').hidden = true;
  $('ausFehler').textContent = '';
  $('ausWahl').value = '';
}
async function ausOeffnen(datei) {
  ausSchliessen();
  const lauf = ausLauf;
  try {
    if (datei.size > 32 * 1024 * 1024) throw new ApiFehler('austauschGross', 0);
    let p;
    try {
      p = JSON.parse(await datei.text());
    } catch {
      throw new ApiFehler('austauschDatei', 0);
    }
    if (lauf !== ausLauf) return;
    if (p?.meta?.format !== 'netzwerk-simulator' || !Array.isArray(p.topology?.devices)) throw new ApiFehler('austauschDatei', 0);
    if (p.meta.version !== 1) throw new ApiFehler('austauschVersion', 0);
    const geraete = p.topology.devices.filter((g) => AUS_TYPEN.includes(g?.type));
    if (!geraete.length) throw new ApiFehler('austauschOhne', 0);
    const kabel = Array.isArray(p.topology.cables) ? p.topology.cables : [];
    ausProjekt = { geraete, kabel };
    $('ausGeraet').replaceChildren(...geraete.map((g, i) => el('option', { value: i, textContent: String(g.name ?? '').slice(0, 40) })));
    await ausLesen();
  } catch (e) {
    if (lauf === ausLauf) ausFehlerZeigen(e);
  }
}
/** Das Gerät übersetzen lassen; `wahl` ordnet die Anschlüsse von Hand zu. */
async function ausLesen(wahl) {
  const lauf = ++ausLauf;
  ausGelesen = null;
  ausKnopf();
  $('ausFehler').textContent = '';
  $('ausErgebnis').hidden = false;
  if (!wahl) $('ausTeile').hidden = true;
  const g = ausProjekt.geraete[$('ausGeraet').value];
  const kabel = ausProjekt.kabel.flatMap((c) => [c?.a, c?.b]).filter((x) => x?.device === g.id && Number.isInteger(x?.iface)).map((x) => x.iface);
  try {
    const daten = { geraet: g, kabel, wahl };
    if (JSON.stringify(daten).length > 400 * 1024) throw new ApiFehler('austauschGross', 0);
    const r = await api('/api/austausch/lesen', daten);
    if (lauf !== ausLauf) return;
    ausGelesen = r;
    ausErgebnis();
  } catch (e) {
    if (lauf !== ausLauf) return;
    $('ausTeile').hidden = true;
    ausFehlerZeigen(e);
  }
}
function ausErgebnis() {
  const r = ausGelesen;
  $('ausTeile').hidden = false;
  $('ausPorts').replaceChildren(
    ...r.anschluesse.map((a) => {
      const wo = [String(a.index + 1), a.text && `(${a.text})`, !a.benutzt && t('aus.unbenutzt')].filter(Boolean).join(' ');
      const wahl = el('select', { 'aria-label': `${t('aus.hier')}, ${wo}` }, el('option', { value: '', textContent: t('aus.keiner') }), ...sw.anschluesse.map((n) => el('option', { value: n, textContent: anschluss(n) })));
      wahl.value = a.ziel ?? '';
      wahl.id = `ausPort${a.index}`;
      wahl.addEventListener('change', async () => {
        // Jeder Anschluss nur einmal: Wer ihn schon hatte, bekommt den bisherigen.
        const neu = r.anschluesse.map((x) => (x === a ? wahl.value || null : wahl.value && x.ziel === wahl.value ? a.ziel : x.ziel));
        await ausLesen(neu);
        $(wahl.id)?.focus();
      });
      return el('tr', {}, el('td', { textContent: wo }), el('td', {}, wahl));
    }),
  );
  $('ausHinweise').replaceChildren(...r.hinweise.map(ausHinweis));
  $('ausAchtung').hidden = !r.hinweise.length;
  $('ausSchutz').hidden = !r.hinweise.some((h) => h.code === 'schutz');
  $('ausVerstanden').checked = false;
  $('ausFehler').textContent = r.mangel ? codeText(`sw.${r.mangel.code}`, r.mangel.ort) : '';
  ausKnopf();
}
$('ausDatei').addEventListener('click', () => el('a', { href: `/api/austausch/datei?sprache=${sprache}`, download: '' }).click());
$('ausOeffnen').addEventListener('click', () => $('ausWahl').click());
$('ausWahl').addEventListener('change', (e) => e.target.files[0] && ausOeffnen(e.target.files[0]));
$('ausGeraet').addEventListener('change', () => ausLesen());
$('ausVerstanden').addEventListener('change', ausKnopf);
$('ausUebernehmen').addEventListener('click', () => {
  const { konfig } = ausGelesen;
  const router = istRouter(konfig);
  if ((router ? roGeaendert : swGeaendert) && !confirm(t('aus.ersetzt'))) return;
  if (router) {
    roEntwurf = routerEntwurf(konfig);
    roGeaendert = true;
    roReiter = 'anschluesse';
    routerEntwurfZeigen();
  } else {
    swEntwurf = entwurfAus(konfig);
    swGeaendert = true;
    entwurfZeigen();
  }
  ausSchliessen();
  tabZeigen(router ? 'router' : 'switch');
  switchZeigen();
});

// --- Gerät: Uhrzeit ---------------------------------------------------------------
/** Uhr des Geräts, weitergezählt mit der Uhr des Browsers. */
function uhrZeigen() {
  if (tab !== 'geraet') return;
  if (zeitVersatz === null) return void ($('zeitUhr').textContent = '');
  const zeitpunkt = new Intl.DateTimeFormat(lokale(), { dateStyle: 'medium', timeStyle: 'medium' }).format(Date.now() + zeitVersatz);
  const s = Math.round(Math.abs(zeitVersatz) / 1000);
  // Einige Sekunden liegen am Weg der Abfrage und an der Uhr des Rechners.
  const unterschied = s < 5 ? t('zeit.gleich') : t(zeitVersatz > 0 ? 'zeit.vor' : 'zeit.nach', { dauer: s < 60 ? `${s} s` : dauer(s) });
  $('zeitUhr').textContent = `${t('zeit.uhr', { zeitpunkt })} ${unterschied}`;
}
function zeitZeigen() {
  uhrZeigen();
  const z = swFehler ? null : sw?.zeit;
  $('zeitForm').hidden = !z?.moeglich;
  const f = $('zeitForm').elements;
  if (z && !zeitGeaendert) [f.server.value, f.server2.value] = [z.server[0] ?? '', z.server[1] ?? ''];
  $('zeitStatus').textContent = swFehler
    ? fehlerText(swFehler)
    : !z
      ? ''
      : !z.moeglich
        ? t('zeit.grundsystem')
        : !z.server.length
          ? t('zeit.keiner')
          : !z.abgleich
            ? t('zeit.wartet', { server: z.server.join(', ') })
            : t('zeit.abgeglichen', { server: z.server.join(', '), vor: z.abgleich.vorS < 60 ? `${z.abgleich.vorS} s` : dauer(z.abgleich.vorS), ms: new Intl.NumberFormat(lokale(), { maximumFractionDigits: 1 }).format(Math.abs(z.abgleich.abweichungMs)) });
}
$('zeitForm').addEventListener('input', () => (zeitGeaendert = true));
$('zeitForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  $('appFehler').textContent = '';
  try {
    const neu = await api('/api/switch/zeit', { server: [f.server.value.trim(), f.server2.value.trim()].filter(Boolean) });
    zeitGeaendert = false;
    switchAufnehmen(neu);
  } catch (x) {
    melden(x);
  }
});

// --- Messung ----------------------------------------------------------------------
function messungForm() {
  const f = $('meForm').elements;
  const art = f.art.value;
  for (const l of $('meForm').querySelectorAll('[data-art]')) l.hidden = l.dataset.art !== art;
  f.ziel.required = art === 'ziel';
  const router = istRouter(sw?.aktiv);
  $('meUeber').hidden = art !== 'ziel' || !router;
  if (!router) f.ueber.value = 'verwaltung';
  $('meHinweis').textContent = t(art === 'ziel' ? 'me.hinweisZiel' : 'me.hinweisPorts');
  const alle = sw?.anschluesse ?? [];
  ['von', 'nach'].forEach((k, i) => {
    if (alle.map(anschluss).join('/') === [...f[k].options].map((o) => o.textContent).join('/')) return;
    f[k].replaceChildren(...alle.map((n) => el('option', { value: n, textContent: anschluss(n) })));
    f[k].selectedIndex = Math.min(i, alle.length - 1);
  });
}
const laufzeit = (us) => (us === null ? '–' : `${new Intl.NumberFormat(lokale(), { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(us / 1000)} ms`);
function messungZeigen() {
  messungForm();
  const m = messung;
  const laeuft = m?.status === 'laeuft';
  $('meStart').disabled = laeuft;
  $('meStopp').disabled = !laeuft;
  const a = m?.auftrag;
  const was = !a ? '' : a.art === 'ziel' ? a.nach : `${anschluss(a.von)} – ${anschluss(a.nach)}`;
  $('meStatus').textContent = !a ? '' : m.status === 'fehler' ? t('ms.status.fehler', { fehler: codeText(m.fehler) }) : t(laeuft ? 'me.laeuft' : 'me.fertig', { was, wer: m.wer, abstand: ganz(a.abstand), groesse: ganz(a.groesse) });
  const da = !!m?.richtungen.some((r) => r.gesendet);
  $('meErgebnis').hidden = !da;
  if (!da) return;
  $('meListe').replaceChildren(
    ...m.richtungen.map((r, i) =>
      el(
        'tr',
        {},
        el('td', { klasse: 'fest', textContent: a.art === 'ziel' ? t('me.hinUndZurueck') : i ? `${anschluss(a.nach)} → ${anschluss(a.von)}` : `${anschluss(a.von)} → ${anschluss(a.nach)}` }),
        el('td', { klasse: 'zahl', textContent: ganz(r.gesendet) }),
        el('td', { klasse: 'zahl', textContent: `${ganz(r.verloren)} (${new Intl.NumberFormat(lokale(), { style: 'percent', maximumFractionDigits: 1 }).format(r.gesendet ? r.verloren / r.gesendet : 0)})${r.doppelt ? `, ${t('me.doppelt', { n: ganz(r.doppelt) })}` : ''}` }),
        ...[r.min, r.mittel, r.max, r.schwankung].map((v) => el('td', { klasse: 'zahl', textContent: laufzeit(v) })),
      ),
    ),
  );
}
$('meForm').addEventListener('change', messungForm);
$('meForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const zahlen = { anzahl: Number(f.anzahl.value), abstand: Number(f.abstand.value), groesse: Number(f.groesse.value) };
  if (f.art.value === 'ports' && !confirm(t('me.frage', { a: anschluss(f.von.value), b: anschluss(f.nach.value) }))) return;
  aktion('/api/messung/start', f.art.value === 'ziel' ? { art: 'ziel', ziel: f.ziel.value.trim(), ueber: f.ueber.value, ...zahlen } : { art: 'ports', von: f.von.value, nach: f.nach.value, ...zahlen });
});
$('meStopp').addEventListener('click', () => aktion('/api/messung/stopp'));

// --- Gerät: Werkszustand ----------------------------------------------------------
$('werk').addEventListener('click', () => {
  $('werkFehler').textContent = '';
  $('werkFrage').showModal();
});
$('werkNein').addEventListener('click', () => $('werkFrage').close());
$('werkFrage').addEventListener('close', () => $('werkForm').reset());
$('werkForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { passwort } = e.target.elements;
  $('werkJa').disabled = true;
  $('werkFehler').textContent = '';
  try {
    await api('/api/werkszustand', { passwort: passwort.value });
    abgemeldet(t('werk.fertig'));
  } catch (x) {
    $('werkFehler').textContent = fehlerText(x);
  }
  $('werkJa').disabled = false;
  passwort.value = '';
});

// --- Sonde ------------------------------------------------------------------------
function sondeZeigen() {
  const s = istSonde(sw?.aktiv) ? sw.aktiv : null;
  const geht = !!sw && !swFehler && sw.anschluesse.length > 1;
  const von = (n) => letzteSs?.liste.find((x) => x.name === n);
  $('soForm').hidden = !geht || !!s;
  $('soAn').hidden = !s;
  $('soEin').disabled = $('soAus').disabled = !!sw?.probe;
  const teile = [];
  if (swFehler) teile.push(fehlerText(swFehler));
  else if (sw) {
    if (s) teile.push(t('so.an', { a: anschluss(s.anschluesse[0]), b: anschluss(s.anschluesse[1]) }));
    else teile.push(t(!geht ? 'so.keine' : istRouter(sw.aktiv) ? 'so.istRouter' : sw.aktiv ? 'so.istSwitch' : 'so.ausWorte'));
    if (sw.stoerung) teile.push(t('sw.stoerung', { grund: codeText(`sw.${sw.stoerung}`) }));
  }
  $('soStatus').textContent = teile.join(' ');
  led('so', s);
  if (geht && !s) {
    ['a', 'b'].forEach((k, i) => {
      const w = $('soForm').elements[k];
      const namen = sw.anschluesse.map(anschluss);
      if (namen.join('/') === [...w.options].map((o) => o.textContent).join('/')) return;
      w.replaceChildren(...sw.anschluesse.map((n) => el('option', { value: n, textContent: anschluss(n) })));
      w.selectedIndex = i;
    });
  }
  if (!s) return;
  $('soListe').replaceChildren(
    ...sw.sonde.map((r) => {
      const x = von(r.von);
      const tempo = x?.geschwindigkeit ? `${ganz(x.geschwindigkeit)} Mbit/s` : t('so.verbunden');
      return el(
        'tr',
        {},
        el('td', { klasse: 'fest', textContent: `${anschluss(r.von)} → ${anschluss(r.nach)}` }),
        el('td', { textContent: x?.traeger ? tempo : t('so.keinKabel') }),
        el('td', { klasse: 'zahl', textContent: ganz(r.rahmen) }),
        el('td', { klasse: 'zahl', textContent: bytes(r.bytes) }),
        el('td', { klasse: 'zahl', textContent: ganz(r.verloren) }),
      );
    }),
  );
  const [a, b] = s.anschluesse.map(von);
  const warnung = !a?.traeger || !b?.traeger ? 'so.getrennt' : a.geschwindigkeit && b.geschwindigkeit && a.geschwindigkeit !== b.geschwindigkeit ? 'so.ungleich' : '';
  $('soWarnung').textContent = warnung && t(warnung);
}
function sondeFragen(aus) {
  const f = $('soForm').elements;
  if (!aus && f.a.value === f.b.value) return melden(new ApiFehler('sw.sondePaar', 0));
  soVorschlag = aus ? null : { format: 'leyoos-sonde', version: 1, anschluesse: [f.a.value, f.b.value] };
  $('appFehler').textContent = '';
  const [a, b] = (soVorschlag ?? sw.aktiv).anschluesse.map(anschluss);
  $('soFrageTitel').textContent = t(aus ? 'so.ausTitel' : 'so.einTitel', { a, b });
  $('soFrageText').textContent = aus ? '' : t(sw.aktiv ? 'so.einStattSwitch' : 'so.einText');
  $('soFrageWarnung').textContent = t(aus ? 'so.ausWarnung' : 'so.einWarnung');
  $('soFrage').showModal();
}
function sondeAnwenden() {
  $('soFrage').close();
  // Löst die Sonde einen Switch oder Router ab, gilt sie auf Probe wie jede andere Änderung.
  if (sw.aktiv && !istSonde(sw.aktiv)) switchAktion('probe', { konfig: soVorschlag, frist: 120 });
  else switchAktion('sonde', { konfig: soVorschlag });
}
$('soForm').addEventListener('submit', (e) => {
  e.preventDefault();
  sondeFragen(false);
});
$('soAus').addEventListener('click', () => sondeFragen(true));
$('soFrageJa').addEventListener('click', sondeAnwenden);
$('soFrageNein').addEventListener('click', () => $('soFrage').close());
$('soMitschnitt').addEventListener('click', () => {
  // Nur vorwählen: Gestartet wird er mit der üblichen Rückfrage.
  $('steuerung').elements.schnittstelle.value = sw.aktiv.anschluesse[0];
  chipHinweis();
  tabZeigen('mitschnitt');
});

// --- Nachbarn (aus den LLDP-Rahmen des Mitschnitts) ---------------------------------
function nachbarnZeigen() {
  const alle = new Map();
  for (const r of rahmen) {
    const n = r.z.nachbar;
    if (!n) continue;
    const k = JSON.stringify([r.schnittstelle, n.chassis, n.port]);
    alle.delete(k);
    if (n.ttl > 0) alle.set(k, r);
  }
  const jetzt = (letzteSs?.zeit ?? 0) * 1000;
  const rang = (r) => letzteSs?.liste.findIndex((s) => s.name === r.schnittstelle) ?? 0;
  $('nbListe').replaceChildren(
    ...[...alle.values()].sort((a, b) => rang(a) - rang(b)).map((r) => {
      const n = r.z.nachbar;
      const bis = r.zeitUs + n.ttl * 1_000_000;
      return el(
        'tr',
        { klasse: bis < jetzt ? 'leise' : '' },
        el('td', { klasse: 'fest', textContent: anschluss(r.schnittstelle) }),
        el('td', { textContent: n.name || '–', title: n.text }),
        el('td', { klasse: 'fest', textContent: n.chassis }),
        el('td', { textContent: n.portText && n.portText !== n.port ? `${n.port} (${n.portText})` : n.port }),
        el('td', { textContent: n.faehigkeiten.map((f) => t(`lldp.f.${f}`)).join(', ') || '–' }),
        el('td', { klasse: 'fest', textContent: n.adressen.join(', ') || '–' }),
        el('td', { klasse: 'fest', textContent: zeit(r.zeitUs).slice(0, 8) }),
        el('td', { klasse: 'fest', textContent: zeit(bis).slice(0, 8) }),
      );
    }),
  );
  $('nbStatus').textContent = `${alle.size ? '' : `${t('nb.leer')} `}${$('msStatus').textContent}`;
}

// --- Mitschnitt -------------------------------------------------------------------
function infoText(info) {
  const werte = { ...info.werte };
  if (info.schluessel === 'info.icmp') werte.typ = gibt(`icmp.${werte.typ}`) ? t(`icmp.${werte.typ}`) : t('info.typ', { typ: werte.typ });
  return t(info.schluessel, werte);
}

function zeit(us) {
  const d = new Date(Math.floor(us / 1000));
  const zwei = (n) => String(n).padStart(2, '0');
  return `${zwei(d.getHours())}:${zwei(d.getMinutes())}:${zwei(d.getSeconds())}.${String(us % 1_000_000).padStart(6, '0')}`;
}

function zeile(r) {
  const tr = el(
    'tr',
    { tabindex: '0', 'aria-selected': String(gewaehlt?.nr === r.nr) },
    el('td', { klasse: 'zahl', textContent: r.nr }),
    el('td', { klasse: 'fest', textContent: zeit(r.zeitUs) }),
    el('td', { klasse: 'fest', textContent: anschluss(r.schnittstelle) }),
    el('td', { klasse: 'fest', textContent: r.z.quelle }),
    el('td', { klasse: 'fest', textContent: r.z.ziel }),
    el('td', { klasse: `proto proto-${r.z.protokoll.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, textContent: r.z.protokoll }),
    el('td', { klasse: 'zahl', textContent: r.laenge }),
    el('td', { textContent: infoText(r.z.info) }),
  );
  tr.dataset.nr = r.nr;
  return tr;
}

function waehlen(tr) {
  const r = rahmen.find((x) => x.nr === Number(tr?.dataset.nr));
  if (!r) return;
  gewaehlt = r;
  for (const z of $('msListe').children) z.setAttribute('aria-selected', String(z === tr));
  detailZeigen();
}

function hexAnsicht(hex) {
  const box = el('div', { klasse: 'hex fest rollen' });
  const zellen = [];
  const anzahl = hex.length / 2;
  for (let i = 0; i < anzahl; i += 16) {
    box.append(`${i.toString(16).padStart(4, '0')}  `);
    const ascii = [];
    for (let j = i; j < i + 16; j++) {
      if (j < anzahl) {
        const b = hex.slice(j * 2, j * 2 + 2);
        const n = parseInt(b, 16);
        const a = el('span', { textContent: b });
        const c = el('span', { textContent: n > 32 && n < 127 ? String.fromCharCode(n) : '.' });
        zellen.push([a, c]);
        ascii.push(c);
        box.append(a, ' ');
      } else box.append('   ');
    }
    box.append(' ', ...ascii, '\n');
  }
  return { box, zellen };
}

function detailZeigen() {
  const ziel = $('detail');
  if (!gewaehlt) {
    ziel.replaceChildren(el('p', { klasse: 'leise', textContent: t('detail.leer') }));
    return;
  }
  const r = gewaehlt;
  const { box, zellen } = hexAnsicht(r.hex);
  const erklaerung = el('p', { klasse: 'erklaerung leise', role: 'status' });
  const baum = el('div');
  const markieren = (knopf, s, f) => {
    for (const k of baum.querySelectorAll('.feld')) k.setAttribute('aria-pressed', String(k === knopf));
    const von = f.bitStart === undefined ? 0 : Math.floor(f.bitStart / 8);
    const bis = f.bitStart === undefined ? 0 : Math.ceil((f.bitStart + f.bits) / 8);
    zellen.forEach((z, i) => z.forEach((e) => e.classList.toggle('an', i >= von && i < bis)));
    const k = `fmt.${s.format}.${f.id}`;
    erklaerung.textContent = gibt(k) ? t(k) : '';
    knopf.after(erklaerung);
  };
  for (const s of r.z.schichten) {
    const d = el('details', { open: true, klasse: `osi-${s.osi}` }, el('summary', { textContent: `${s.osi} · ${s.protokoll} (${s.normen.join(', ')})` }));
    for (const f of s.felder) {
      const wert = f.wert ?? (f.phy ? t('detail.nichtImMitschnitt') : t('detail.optional'));
      const da = f.bitStart !== undefined;
      const knopf = el(
        'button',
        { type: 'button', klasse: `feld${da ? '' : ' leise'}`, 'aria-pressed': 'false' },
        el('span', { textContent: gibt(`fmt.f.${f.id}`) ? t(`fmt.f.${f.id}`) : f.id }),
        el('span', { klasse: 'wert fest', textContent: f.phy ? t('detail.nichtImMitschnitt') : wert }),
      );
      knopf.addEventListener('click', () => markieren(knopf, s, f));
      d.append(knopf);
    }
    baum.append(d);
  }
  const teile = [el('h3', { textContent: t('detail.titel', { nr: r.nr }) })];
  if (r.z.gekuerzt) teile.push(el('p', { textContent: t('detail.gekuerzt', { erfasst: r.hex.length / 2, laenge: r.laenge }) }));
  teile.push(el('p', { klasse: 'leise', textContent: t('detail.fcs') }), baum, box);
  ziel.replaceChildren(...teile);
}

function statusZeigen() {
  if (!zustand) return;
  const laeuft = zustand.status === 'laeuft';
  const werte = {
    schnittstelle: zustand.schnittstellen.map(anschluss).join(', '),
    wer: zustand.gestartetVon,
    anzahl: ganz(zustand.anzahl),
    fehler: codeText(zustand.fehler),
  };
  $('msStatus').textContent = t(`ms.status.${zustand.status}`, werte) + (zustand.verworfen ? ` ${t('ms.verworfenAlt', { n: ganz(zustand.verworfen) })}` : '');
  if (zustand.status !== 'fehler') for (const a of zustand.ausfaelle) $('msStatus').textContent += ` ${t('ms.ausfall', { schnittstelle: anschluss(a.schnittstelle), fehler: codeText(a.fehler) })}`;
  $('banner').hidden = !laeuft;
  $('bannerText').textContent = laeuft ? t('ms.banner', werte) : '';
  $('start').disabled = $('nbStart').disabled = laeuft;
  $('stopp').disabled = !laeuft;
  $('verwerfen').disabled = zustand.status === 'aus';
  $('msDatei').disabled = !zustand.anzahl;
  nachbarnZeigen();
}

function listeLeeren() {
  rahmen = [];
  gewaehlt = null;
  $('msListe').replaceChildren();
  detailZeigen();
}

function aufnehmen(antwort) {
  if (antwort.zustand.status === 'aus' || antwort.zustand.beginn !== zustand?.beginn) listeLeeren();
  zustand = antwort.zustand;
  const letzte = rahmen.at(-1)?.nr ?? 0;
  const neu = antwort.rahmen.filter((r) => r.nr > letzte);
  if (neu.length) {
    const box = $('rahmen');
    const unten = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    rahmen.push(...neu);
    $('msListe').append(...neu.map(zeile));
    const zuviel = rahmen.length - PUFFER;
    if (zuviel > 0) {
      rahmen.splice(0, zuviel);
      for (let i = 0; i < zuviel; i++) $('msListe').firstElementChild.remove();
    }
    if (unten) box.scrollTop = box.scrollHeight;
  }
  statusZeigen();
  return neu.length;
}

// --- Abfrage ----------------------------------------------------------------------
async function abfragen() {
  clearTimeout(uhr);
  const dieser = ++lauf;
  // Nur echte Bedienung verlängert die Sitzung; sonst greift die Leerlaufsperre des Geräts.
  const hintergrund = !aktiv;
  aktiv = false;
  let warten = 2000;
  try {
    const [ss, ms] = await Promise.all([api('/api/schnittstellen', undefined, hintergrund), api(`/api/mitschnitt?ab=${rahmen.at(-1)?.nr ?? 0}`, undefined, hintergrund)]);
    if (dieser !== lauf || !sitzung) return;
    vorher = letzteSs;
    letzteSs = ss;
    schnittstellenZeigen();
    if (aufnehmen(ms) >= 500) warten = 50;
    // Meldungen zu einer Eingabe bleiben stehen, bis die Person etwas anderes tut.
    if (abfrageFehler) $('appFehler').textContent = '';
    abfrageFehler = false;
    // Der Bus zum Modul ist langsam: nur alle 6 Sekunden und nur, wenn es jemand sieht.
    if (tab === 'schnittstellen' && sfpRunde++ % 3 === 0) {
      await sfpHolen(hintergrund);
      if (dieser !== lauf || !sitzung) return;
    }
    if (tab === 'messung') {
      messung = await api('/api/messung', undefined, hintergrund);
      if (dieser !== lauf || !sitzung) return;
      messungZeigen();
      if (messung.status === 'laeuft') warten = 1000;
    }
    // leyoos-netz fragt dafür den Kernel: oft nur, wenn es jemand sieht.
    if (tab === 'switch' || tab === 'router' || tab === 'sonde' || tab === 'geraet' || tab === 'messung' || sw?.probe || swRunde++ % 5 === 0) {
      await switchHolen(hintergrund);
      if (dieser !== lauf || !sitzung) return;
    }
  } catch (e) {
    if (dieser !== lauf) return;
    melden(e);
    abfrageFehler = true;
    if (!sitzung) return;
  }
  uhr = setTimeout(abfragen, warten);
}

async function aktion(pfad, daten = {}) {
  $('appFehler').textContent = '';
  try {
    await api(pfad, daten);
    await abfragen();
  } catch (e) {
    melden(e);
  }
}

// --- Rahmen der Seite ---------------------------------------------------------------
function abgemeldet(meldung = '') {
  sitzung = null;
  lauf++;
  clearTimeout(uhr);
  vorher = letzteSs = zustand = messung = sw = swEntwurf = roEntwurf = swFehler = null;
  swGeaendert = roGeaendert = zeitGeaendert = false;
  roReiter = null;
  zeitVersatz = null;
  swRunde = sfpRunde = 0;
  sfp = [];
  sfpZeigen();
  ausStand = '';
  ausSchliessen();
  for (const d of ['vorschau', 'soFrage', 'werkFrage', 'hilfe']) $(d).close();
  switchZeigen();
  listeLeeren();
  $('ssListe').replaceChildren();
  $('nbListe').replaceChildren();
  $('banner').hidden = true;
  $('app').hidden = true;
  $('wer').textContent = '';
  $('anmeldeSeite').hidden = false;
  $('anmeldeFehler').textContent = meldung;
}

async function angemeldet() {
  sitzung = await api('/api/sitzung');
  $('anmeldeSeite').hidden = true;
  $('app').hidden = false;
  $('wer').textContent = sitzung.name;
  rahmenTexte();
  abfragen();
}

function rahmenTexte() {
  if (sitzung) $('version').textContent = `leyoOS ${sitzung.version} · ${t('app.kern', { version: sitzung.kern.leyonet, commit: sitzung.kern.commit })}`;
}

function tabZeigen(name) {
  tab = name;
  $('appFehler').textContent = '';
  for (const n of TABS) {
    if (n === name) $(`tab-${n}`).setAttribute('aria-current', 'page');
    else $(`tab-${n}`).removeAttribute('aria-current');
    $(`seite-${n}`).hidden = n !== name;
  }
  if (name === 'messung' && sitzung) abfragen();
  else if ((name === 'switch' || name === 'router' || name === 'sonde' || name === 'geraet') && sitzung) switchHolen().catch(melden);
}

async function spracheSetzen(s) {
  const neu = await api(`/api/texte?sprache=${s}`);
  texte = neu;
  sprache = s;
  document.documentElement.lang = s;
  try {
    localStorage.setItem('leyoos.sprache', s);
  } catch {}
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  $('navigation').setAttribute('aria-label', t('gruppe.bereiche'));
  $('promiskFeld').title = t('ms.promiskHinweis');
  const filter = $('steuerung').elements.filter;
  const war = filter.value || FILTER[0];
  filter.replaceChildren(...FILTER.map((f) => el('option', { value: f, textContent: t(`filter.${f}`) })));
  filter.value = war;
  $('anmeldeFehler').textContent = '';
  rahmenTexte();
  schnittstellenZeigen();
  sfpZeigen();
  $('msListe').replaceChildren(...rahmen.map(zeile));
  detailZeigen();
  statusZeigen();
  if (ausGelesen) ausErgebnis();
  switchZeigen();
  entwurfZeigen();
  routerEntwurfZeigen();
  messungZeigen();
}

function hilfe() {
  if ($('hilfe').open) return;
  $('hilfeText').textContent = sitzung ? t(`hilfe.${tab}`) : t('anmeldung.hinweis');
  $('hilfe').showModal();
}

for (const art of ['pointerdown', 'keydown']) document.addEventListener(art, () => (aktiv = true));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'F1') return;
  e.preventDefault();
  hilfe();
});
$('hilfeKnopf').addEventListener('click', hilfe);
for (const k of ['sprache', 'spracheVorher']) $(k).addEventListener('click', () => spracheSetzen(sprache === 'de' ? 'en' : 'de').catch(melden));
for (const n of TABS) $(`tab-${n}`).addEventListener('click', () => tabZeigen(n));
$('msListe').addEventListener('click', (e) => waehlen(e.target.closest('tr')));
$('msListe').addEventListener('keydown', (e) => {
  const tr = e.target.closest('tr');
  if (e.key === 'Enter' || e.key === ' ') waehlen(tr);
  else if (e.key === 'ArrowDown') tr.nextElementSibling?.focus();
  else if (e.key === 'ArrowUp') tr.previousElementSibling?.focus();
  else return;
  e.preventDefault();
});
$('anmeldung').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const daten = { name: f.name.value, passwort: f.passwort.value };
  f.passwort.value = '';
  try {
    await api('/api/anmelden', daten);
    $('anmeldeFehler').textContent = '';
    await angemeldet();
  } catch (x) {
    $('anmeldeFehler').textContent = fehlerText(x);
  }
});
$('abmelden').addEventListener('click', async () => {
  try {
    await api('/api/abmelden', {});
    abgemeldet();
  } catch (e) {
    melden(e);
  }
});
$('steuerung').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const schnittstelle = f.schnittstelle.value;
  if (!confirm(t('ms.bestaetigen', { schnittstelle: anschluss(schnittstelle) }))) return;
  aktion('/api/mitschnitt/start', { schnittstelle, filter: f.filter.value, dauer: Number(f.dauer.value), snaplen: Number(f.snaplen.value), promisk: f.promisk.checked });
});
$('nbSuche').addEventListener('submit', (e) => {
  e.preventDefault();
  const schnittstelle = e.target.elements.schnittstelle.value;
  if (!confirm(schnittstelle === ALLE ? t('nb.bestaetigenAlle') : t('nb.bestaetigen', { schnittstelle: anschluss(schnittstelle) }))) return;
  aktion('/api/mitschnitt/start', { schnittstelle, filter: 'lldp', dauer: 120 });
});
$('steuerung').elements.schnittstelle.addEventListener('change', chipHinweis);
$('swForm').addEventListener('submit', (e) => {
  e.preventDefault();
  vorschauOeffnen(false);
});
$('swVlanDazu').addEventListener('click', vlanDazu);
$('swForm').elements.vlanNeu.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  vlanDazu();
});
$('swForm').elements.stp.addEventListener('change', (e) => aendern(() => (swEntwurf.stp = e.target.checked)));
$('swForm').elements.prioritaet.addEventListener('change', (e) => aendern(() => (swEntwurf.stpPriority = Number(e.target.value))));
$('swVerwerfen').addEventListener('click', () => {
  swGeaendert = false;
  swEntwurf = entwurfAus(switchVon(sw?.aktiv));
  entwurfZeigen();
  switchZeigen();
});
$('swAufheben').addEventListener('click', () => vorschauOeffnen(true));
$('vorschauNein').addEventListener('click', () => $('vorschau').close());
$('vorschauJa').addEventListener('click', async () => {
  $('vorschau').close();
  await switchAktion('probe', { konfig: swVorschlag, frist: swFrist * 60 });
});
$('probeJa').addEventListener('click', () => switchAktion('bestaetigen', { nummer: sw?.probe?.nummer }));
$('probeNein').addEventListener('click', () => switchAktion('zuruecksetzen', { nummer: sw?.probe?.nummer }));
setInterval(probeZeigen, 1000);
setInterval(uhrZeigen, 1000);
$('stopp').addEventListener('click', () => aktion('/api/mitschnitt/stopp'));
$('msDatei').addEventListener('click', () => {
  if (confirm(t('ms.dateiFrage', { n: ganz(zustand.anzahl) }))) el('a', { href: '/api/mitschnitt/datei', download: '' }).click();
});
$('verwerfen').addEventListener('click', () => aktion('/api/mitschnitt/verwerfen'));

let gemerkt = null;
try {
  gemerkt = localStorage.getItem('leyoos.sprache');
} catch {}
tabZeigen('schnittstellen');
await spracheSetzen(gemerkt === 'en' || gemerkt === 'de' ? gemerkt : navigator.language.startsWith('de') ? 'de' : 'en');
try {
  await angemeldet();
} catch (e) {
  abgemeldet(e.status === 401 ? '' : fehlerText(e));
}
