// Plan v10 E1-E3: eigene Levels der Lehrpersonen. Reine Pruefung ohne Kern und ohne DOM: laeuft im Admin-Board (sofort beim
// Bearbeiten) und auf dem Server (vor dem Speichern, zusammen mit dem Probelauf im Kern: server-kern.js checkLevel).
import { LEVELS } from './levels.js';
import { DOSEN } from './site.js';

/** Eigene Level-IDs: X + 5 Zeichen (passt in das Server-Muster /^[A-Z][A-Z0-9]{0,7}$/, nie wie eingebaute L1..L26) */
export const CUSTOM_ID = /^X[A-Z0-9]{5}$/;
export const LIMITS = { title: 80, text: 2000, goals: 12, goalText: 160, bytes: 64 * 1024, budget: 1_000_000, perTeacher: 50, planSteps: 300, stars: 24 * 3600 };
/** Schritte, die ein Bauplan («fertig aufgebaut») enthalten darf: nur kaufen und einbauen */
export const PLAN_ACTIONS = new Set(['buy', 'install']);

/** Bauplan aus den Schritten eines Probelaufs: nur Kaeufe und Einbauten, Preis aus dem Katalog des Levels */
export function planFrom(intents, katalog) {
  const price = new Map((katalog ?? []).map((c) => [c.item, c.preis ?? 0]));
  const start = (intents ?? []).filter((i) => i && PLAN_ACTIONS.has(i.action));
  const preis = +start.filter((i) => i.action === 'buy').reduce((s, i) => s + (price.get(i.item) ?? 0) * Math.max(1, Math.floor(i.qty ?? 1)), 0).toFixed(2);
  return { start, preis };
}

/** Sterne fuer eine Zeit (ms): 3, 2, 1 oder 0 - sterne = [s3, s2, s1] in Sekunden */
export function starsFor(sterne, ms) {
  if (!Array.isArray(sterne) || !Number.isFinite(ms)) return null;
  const k = sterne.findIndex((s) => ms <= s * 1000);
  return k < 0 ? 0 : 3 - k;
}

/** Ziel-Arten, die der Editor anbietet: Vorlage + kurze Erklaerung (alle pruefen der DC-Kern bzw. leyoNET core) */
export const GOAL_TYPES = {
  power: { label: 'Geräte haben Strom', vorlage: { typ: 'power', devices: ['sw1'] } },
  link: { label: 'Kabel zwischen zwei Ports', vorlage: { typ: 'link', a: 'sw1/01', b: 'srv1/01' } },
  redundant: { label: 'Zwei Netzteile an zwei PDUs', vorlage: { typ: 'redundant', devices: ['srv1'] } },
  core: { label: 'Netz-Prüfung (Ping, Webseite, DNS …)', vorlage: { typ: 'core', check: { type: 'ping', from: 'nb1', to: '192.168.1.80' } } },
  tickets: { label: 'Störungstickets gelöst', vorlage: { typ: 'tickets', min: 1 } },
  verdient: { label: 'Einnahmen im Betrieb (CHF)', vorlage: { typ: 'verdient', min: 500 } },
  temperatur: { label: 'Zuluft je Rack höchstens … °C', vorlage: { typ: 'temperatur', max: 27 } },
  einhausung: { label: 'Kaltgang eingehaust', vorlage: { typ: 'einhausung' } },
  strombudget: { label: 'PDUs höchstens …% belastet', vorlage: { typ: 'strombudget', max: 0.8 } },
  config_backup: { label: 'Konfiguration auf TFTP-Server', vorlage: { typ: 'config_backup', devices: ['sw1'] } },
  backup: { label: 'Server gesichert', vorlage: { typ: 'backup', devices: ['srv2'] } },
  ntp: { label: 'Uhr per NTP gestellt', vorlage: { typ: 'ntp', devices: ['sw1'] } },
  snmp: { label: 'Gerät per SNMP überwacht', vorlage: { typ: 'snmp', server: 'srv3', targets: ['192.168.1.2'] } },
  trap: { label: 'Gerät meldet per SNMP-Trap', vorlage: { typ: 'trap', server: 'srv3', devices: ['sw1'] } },
  etiketten: { label: 'Alle Geräte beschriftet', vorlage: { typ: 'etiketten' } },
  metrics: { label: 'Metrik-Server erreicht seine Ziele', vorlage: { typ: 'metrics', server: 'srv3', targets: ['192.168.1.80'] } }, // Plan v17 K3
  alarm: { label: 'Metrik-Alarm ausgelöst und behoben', vorlage: { typ: 'alarm', server: 'srv3' } },
  ble: { label: 'BLE-Sensor im Terminal gelesen', vorlage: { typ: 'ble', from: 'nb1', sensor: 'bs1' } }, // 2026-12-24
  vpn: { label: 'VPN-Einwahl von unterwegs steht', vorlage: { typ: 'vpn', device: 'nb2' } }, // leyoNET 1.23
  printed: { label: 'Druckauftrag kam beim Drucker an', vorlage: { typ: 'printed', printer: 'pr1', from: 'pc1' } }, // Plan v17 K5
  panel: { label: 'Raum-Display zeigt seine Seite', vorlage: { typ: 'panel', device: 'dp1' } },
  gemessen: { label: 'Mit dem Oszilloskop an defekten Ports gemessen', vorlage: { typ: 'gemessen', min: 1 } }, // Plan v17 K6
  abdeckung: { label: 'WLAN-Abdeckung im Büro (Anteil der Fläche)', vorlage: { typ: 'abdeckung', raeume: ['B', 'S', 'K'], min_signal: 40, anteil: 0.9 } },
};
/** Ziel-Arten der eingebauten Levels, die ein importiertes Level ebenfalls verwenden darf */
const KNOWN_TYPES = new Set([...Object.keys(GOAL_TYPES), ...LEVELS.flatMap((l) => (l.scenario.ziele ?? []).map((g) => g.typ))]);
const CHECK_TYPES = new Set(['ping', 'http', 'dnsRecord', 'connected', 'sameNetwork', 'configSaved', 'linkUp', 'noPing', 'defaultRoute', 'address', 'dhcpLease', 'hostVlan', 'trunk', 'gateway', 'inNetwork',
  'lldpNeighbor', 'slaOk', 'mirror', 'telemetrySubscribed', 'netconfEnabled', 'dot1x', 'faultFixed', 'call', 'dial', 'poePowered',
  // Plan v17: auch jede Netz-Pruefung eines eingebauten Levels (Vorlage im Editor: Telefon, VRRP, Failover, Angriffe ...)
  ...LEVELS.flatMap((l) => (l.scenario.ziele ?? []).filter((g) => g.typ === 'core' && g.check?.type).map((g) => g.check.type))]);

const BUILTIN = new Set(LEVELS.map((l) => l.id));
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** Neue ID fuer ein eigenes Level (zufaellig, nur Grossbuchstaben und Ziffern) */
export function newLevelId(rand = Math.random) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = 'X';
  for (let k = 0; k < 5; k++) s += A[Math.floor(rand() * A.length)];
  return s;
}

/** Neues eigenes Level aus einem eingebauten (tiefe Kopie, ohne Bauplan), Ziele behalten */
export function levelFrom(base, id = newLevelId()) {
  const b = base ? structuredClone(base) : { title: 'Neues Level', text: '', tags: [], scenario: { modus: 'katalog', budget: 2000, hardware_katalog: LEVELS[0].scenario.hardware_katalog, inventar: {}, ziele: [] } };
  return { id, title: (b.title ?? '').replace(/^Level \d+ - /, '').slice(0, LIMITS.title) || 'Neues Level', text: b.text ?? '', tags: ['Klasse', ...(b.tags ?? []).filter((t) => t !== 'Klasse')].slice(0, 6),
    custom: true, scenario: { ...b.scenario, id: `${id}-eigen` } };
}

/** Geraete-IDs, die ein Ziel nennt (fuer die Pruefung, ob es sie im Aufbau gibt) */
export function goalDevices(g) {
  const ids = [];
  const dev = (x) => { if (typeof x === 'string' && /^[a-z]{2,4}\d+(\/|$)/.test(x)) ids.push(x.split('/')[0]); };
  for (const k of ['a', 'b', 'device', 'server', 'from', 'to']) dev(g[k]);
  for (const x of g.devices ?? []) dev(x);
  if (isObj(g.check)) for (const k of ['from', 'to', 'device', 'a', 'b']) dev(g.check[k]);
  for (const x of g.check?.devices ?? []) dev(x);
  return [...new Set(ids)];
}

/**
 * Aufbau und Ziele eines eigenen Levels pruefen (ohne Kern). -> { errors: [Text], warnings: [Text] }
 * errors verhindern das Speichern, warnings nur die Freigabe-Empfehlung.
 */
export function validateLevel(def) {
  const errors = [];
  const warnings = [];
  if (!isObj(def)) return { errors: ['Kein Level (JSON-Objekt erwartet).'], warnings };
  let size = 0;
  try { size = JSON.stringify(def).length; } catch { errors.push('Level lässt sich nicht speichern (JSON).'); }
  if (size > LIMITS.bytes) errors.push(`Level ist zu gross (${Math.round(size / 1024)} KB, höchstens 64 KB).`);
  if (!CUSTOM_ID.test(def.id ?? '')) errors.push('ID fehlt oder ist ungültig (X + 5 Zeichen).');
  if (BUILTIN.has(def.id)) errors.push('Die ID gehört einem eingebauten Level.');
  if (typeof def.title !== 'string' || !def.title.trim() || def.title.length > LIMITS.title) errors.push(`Titel: 1–${LIMITS.title} Zeichen.`);
  if (typeof def.text !== 'string' || def.text.length > LIMITS.text) errors.push(`Auftrag: höchstens ${LIMITS.text} Zeichen.`);
  if (!def.text?.trim()) warnings.push('Der Auftrag ist leer – die Lernenden wissen nicht, was zu tun ist.');
  const s = def.scenario;
  if (!isObj(s)) { errors.push('Szenario fehlt.'); return { errors, warnings }; }
  if (s.modus !== 'katalog') errors.push('Nur Levels mit Shop (modus katalog) sind möglich.');
  if (!(Number.isFinite(s.budget) && s.budget >= 0 && s.budget <= LIMITS.budget)) errors.push(`Budget: 0 bis ${LIMITS.budget} CHF.`);
  if (!Array.isArray(s.hardware_katalog) || !s.hardware_katalog.every((c) => isObj(c) && typeof c.item === 'string')) errors.push('Katalog fehlt oder ist ungültig.');
  if (s.verbund) errors.push('Verbundaufgaben lassen sich nicht als eigenes Level speichern.');
  for (const k of ['aufbau', 'kabel', 'konfig']) if (s[k] !== undefined && !Array.isArray(s[k])) errors.push(`${k} muss eine Liste sein.`);
  const goals = s.ziele;
  if (!Array.isArray(goals) || !goals.length) errors.push('Mindestens ein Ziel.');
  else {
    if (goals.length > LIMITS.goals) errors.push(`Höchstens ${LIMITS.goals} Ziele.`);
    const seen = new Set();
    goals.forEach((g, k) => {
      const n = `Ziel ${k + 1}`;
      if (!isObj(g)) { errors.push(`${n}: ungültig.`); return; }
      if (!/^[a-z0-9_]{1,12}$/i.test(g.id ?? '') || seen.has(g.id)) errors.push(`${n}: ID fehlt oder kommt doppelt vor.`);
      seen.add(g.id);
      if (!KNOWN_TYPES.has(g.typ)) errors.push(`${n}: unbekannte Ziel-Art «${g.typ}».`);
      if (typeof g.text !== 'string' || !g.text.trim() || g.text.length > LIMITS.goalText) errors.push(`${n}: Text 1–${LIMITS.goalText} Zeichen.`);
      if (g.typ === 'core' && (!isObj(g.check) || !CHECK_TYPES.has(g.check.type))) errors.push(`${n}: Netz-Prüfung «${g.check?.type ?? '?'}» wird nicht unterstützt.`);
      if (g.typ === 'core' && g.check?.type === 'http' && !/^https?:\/\/[^\s/]+\/\S*$/.test(g.check.url ?? '')) errors.push(`${n}: Adresse der Webseite, z. B. http://192.168.1.80/ oder https://…`);
    });
  }
  if (def.sterne !== undefined) {
    const t = def.sterne;
    if (!Array.isArray(t) || t.length !== 3 || !t.every((x) => Number.isInteger(x) && x > 0 && x <= LIMITS.stars) || !(t[0] < t[1] && t[1] < t[2])) {
      errors.push('Sterne-Zeiten: drei Zeiten, aufsteigend (3 Sterne am schnellsten), höchstens 24 Stunden.');
    }
  }
  if (def.bauplan !== undefined) {
    const p = def.bauplan;
    if (!isObj(p) || !Array.isArray(p.start) || !p.start.every((i) => isObj(i) && PLAN_ACTIONS.has(i.action))) errors.push('Bauplan: nur Schritte «kaufen» und «einbauen».');
    else if (!p.start.length || p.start.length > LIMITS.planSteps) errors.push(`Bauplan: 1 bis ${LIMITS.planSteps} Schritte.`);
    else if (!(Number.isFinite(p.preis) && p.preis >= 0)) errors.push('Bauplan: Preis fehlt.');
    else if (Number.isFinite(s.budget) && p.preis > s.budget) errors.push(`Bauplan: Der Aufbau kostet CHF ${p.preis}, mehr als das Budget (CHF ${s.budget}).`);
  }
  checkBuero(s, errors, warnings);
  // Katalog: kaufbare Geraete-Rollen
  if (Array.isArray(s.hardware_katalog) && s.budget > 0 && !s.hardware_katalog.some((c) => (c.preis ?? 0) <= s.budget)) warnings.push('Mit diesem Budget lässt sich nichts aus dem Katalog kaufen.');
  return { errors, warnings };
}

/** Plan v13 B3: Buerotrakt (scenario.buero) und Gebaeudeverkabelung (scenario.gebaeude: { panel, dosen }) pruefen */
export function checkBuero(s, errors = [], warnings = []) {
  if (s.buero !== undefined && typeof s.buero !== 'boolean') errors.push('Bürotrakt: buero ist ja oder nein.');
  if (s.elektriker !== undefined && typeof s.elektriker !== 'boolean') errors.push('Elektriker: ja oder nein.');
  if (s.elektriker && !s.buero) errors.push('Den Elektriker (Hausinstallationsplan) gibt es nur mit Bürotrakt.');
  for (const z of (s.ziele ?? []).filter((x) => x?.typ === 'abdeckung')) {
    if (!s.buero) errors.push('WLAN-Abdeckung gibt es nur mit Bürotrakt.');
    if (z.raeume !== undefined && (!Array.isArray(z.raeume) || z.raeume.some((r) => !/^[A-Z]$|^gang$/.test(r)))) errors.push('WLAN-Abdeckung: Räume als Liste von Buchstaben, z. B. ["B", "S"].');
    if (z.min_signal !== undefined && !(Number.isFinite(z.min_signal) && z.min_signal >= 15 && z.min_signal <= 100)) errors.push('WLAN-Abdeckung: Mindestsignal 15–100 %.');
    if (z.anteil !== undefined && !(Number.isFinite(z.anteil) && z.anteil > 0 && z.anteil <= 1)) errors.push('WLAN-Abdeckung: Anteil der Fläche zwischen 0 und 1 (z. B. 0.9).');
  }
  const g = s.gebaeude;
  if (g === undefined) return { errors, warnings };
  if (!s.buero) errors.push('Gebäudeverkabelung gibt es nur mit Bürotrakt (buero).');
  if (!isObj(g) || !/^pp\d{1,2}$/.test(g.panel ?? '')) { errors.push('Gebäudeverkabelung: Patchpanel fehlt (z. B. pp1).'); return { errors, warnings }; }
  if (g.dosen !== undefined) {
    if (!isObj(g.dosen)) { errors.push('Gebäudeverkabelung: Zuordnung Dose → Port fehlt.'); return { errors, warnings }; }
    const ports = new Map();
    for (const [dose, port] of Object.entries(g.dosen)) {
      if (!DOSEN.includes(dose)) errors.push(`Gebäudeverkabelung: Dose «${dose}» gibt es nicht.`);
      if (!Number.isInteger(port) || port < 1 || port > 24) errors.push(`Gebäudeverkabelung: Dose ${dose} braucht einen Port 1–24.`);
      else if (ports.has(port)) errors.push(`Gebäudeverkabelung: Port ${port} ist doppelt belegt (${ports.get(port)} und ${dose}).`);
      else ports.set(port, dose);
    }
    if (!ports.size) warnings.push('Gebäudeverkabelung: keine Dose ist mit dem Panel verbunden.');
  }
  const aufbau = s.aufbau ?? [];
  if (!aufbau.some((a) => /patchpanel/.test(a.vorlage ?? a.item ?? ''))) warnings.push(`Gebäudeverkabelung: im Aufbau steht kein Patchpanel – ${g.panel.toUpperCase()} muss im Rack eingebaut sein.`);
  return { errors, warnings };
}
