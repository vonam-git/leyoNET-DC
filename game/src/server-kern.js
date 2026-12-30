// Nachspielen auf dem Server (Plan v4 F, Konzept Kap. 9: «Client sendet Absichten, nie Ergebnisse»): dieselben Levels, derselbe
// EmbeddedKern. Wird mit esbuild zu server/kern.cjs gebuendelt (npm run build:server) und laeuft dort in einem Worker.
import { levelMissing } from './features.js';
import { EmbeddedKern } from './embedded-kern.js';
import * as core from '../../vendor/leyonet/src/core/index.ts';
import { LEVELS, readyScenario } from './levels.js';
import { HUB_IP, MODI, TASK_LIST, auftragsblatt, partnerSeat, seatPlan, taskById, taskGoals, verbundLevel, verbundTopology } from './verbund.js';
import { createLoesungen } from './loesungen.js';
import { siteManifest } from './site.js';

const manifest = siteManifest(); // Plan v13 B3: Serverraum + Buerotrakt (gleiche Plaetze wie im Spiel)
import kit from '../../assets/out/kit.kit.json';
import { awardsFor } from './awards.js';
import { goalDevices, levelFrom, validateLevel } from './levelcheck.js';
import { roleOf } from './kern.js';

/** Absichten, die am Zustand nichts aendern, gehoeren nicht ins Protokoll (auch im Spiel: classroom.js). */
// Plan v14 C6: wifi_aps (Heatmap) lesen; C6b: handy_move = Standort des Handys (nur lokal, nicht im Spielstand, aendert keine Ziele)
// scope (Oszilloskop) wird nachgespielt: Ziel «gemessen» (Plan v17 K6, Level 41)
export const READ_ONLY = new Set(['device_info', 'console_complete', 'wifi_aps', 'handy_move', 'nms_status', 'host_cmd', 'leyoos_stand', 'leyoos_anmelden', 'leyoos_ziel']);
export const LEVEL_LIST = LEVELS.map((l) => ({ id: l.id, title: l.title, goals: l.scenario.ziele?.length ?? 0, ziele: (l.scenario.ziele ?? []).map((z) => ({ id: z.id, text: z.text })), plan: !!l.bauplan, buero: !!l.scenario.buero, features: levelMissing(l, new Set()) })); // Plan v14 C2: gebrauchte Funktionen
export { FEATURES, cleanProfile, enabledSet } from './features.js';

/** Protokoll eines Levels nachspielen -> { done, total } nach dem Urteil des Kerns. */
export async function replay({ level, ready = false, intents, ms = null, resumed = false, team = false, custom = null }) {
  // Plan v10 E2: eigenes Level der Lehrperson - das Szenario kommt vom Server (gespeichert), nie vom Spiel
  const lv = custom && custom.id === level ? custom : LEVELS.find((l) => l.id === level);
  if (!lv || !lv.scenario.ziele?.length) throw new Error('levelUnknown');
  const kern = new EmbeddedKern({ manifest, scenario: ready ? readyScenario(lv) : lv.scenario, kit });
  await kern.send({ action: 'hello' });
  kern.quiet = true; // Ziele und Konsolen-Simulation (ping, show) erst am Schluss bzw. gar nicht
  for (const i of intents) {
    if (!i || typeof i !== 'object' || typeof i.action !== 'string' || i.action === 'hello' || i.action === 'cash' || READ_ONLY.has(i.action)) continue; // cash: zaehlt in der Klasse nicht
    try { await kern.send(i); } catch { /* ungueltige Absicht: zaehlt nicht */ }
  }
  kern.quiet = false;
  const goals = kern.goals();
  // Plan v5 J: Betriebstakte kommen vom Spiel im Takt - so lange muss der Lauf mindestens gedauert haben
  const minMs = kern.betrieb ? Math.max(0, kern.betrieb.ticks - 2) * lv.scenario.betrieb.takt_s * 1000 : 0;
  // Plan v8: Abzeichen aus dem nachgespielten Endzustand (Zeit/Team/Spielstand weiss nur der Server)
  const awards = awardsFor(kern, { ms, resumed, team });
  return { done: goals.filter((g) => g.done).length, total: goals.length, minMs, awards };
}

/**
 * Plan v10 E3: eigenes Level pruefen - Form (levelcheck.js), dann im Kern aufbauen: startet es, gibt es die Geraete der Ziele
 * (oder lassen sie sich kaufen), reicht das Budget, ist nicht schon alles erfuellt? -> { errors, warnings, info }
 */
export async function checkLevel(def) {
  const { errors, warnings } = validateLevel(def);
  if (errors.length) return { errors, warnings, info: null };
  let kern;
  try {
    kern = new EmbeddedKern({ manifest, scenario: def.scenario, kit });
    kern.quiet = true;
    await kern.send({ action: 'hello' });
  } catch (e) { return { errors: [`Der Aufbau lässt sich nicht starten (${String(e?.message ?? e).slice(0, 120)}).`], warnings, info: null }; }
  if (kern.startRejects) warnings.push(`${kern.startRejects} Schritte des Startzustands lehnt der Kern ab (z. B. Artikel nicht im Katalog) – mit «Testen» ansehen.`);
  const have = new Set([...kern.manifest.json.devices.map((d) => d.id), ...kern.coreId.keys()]);
  const shop = new Map(); // Rolle -> guenstigster Preis (ein Rack bringt seine PDUs mit)
  for (const c of def.scenario.hardware_katalog) {
    const tpl = c.vorlage ? kern.kit.get(c.vorlage) : null;
    for (const t of tpl ? [tpl, ...(tpl.parts ?? [])] : []) {
      const role = roleOf(t.type);
      if (role && (!shop.has(role) || shop.get(role) > (c.preis ?? 0))) shop.set(role, c.preis ?? 0);
    }
  }
  const need = new Map(); // fehlende Geraete je Rolle (hoechste Nummer zaehlt: sw3 -> 3 Switches, wenn keiner da ist)
  for (const g of def.scenario.ziele) {
    for (const id of goalDevices(g)) {
      if (have.has(id)) continue;
      const role = id.replace(/\d+$/, '');
      if (!shop.has(role)) { errors.push(`Ziel «${g.text}»: ${id.toUpperCase()} gibt es im Aufbau nicht und der Katalog verkauft so ein Gerät nicht.`); continue; }
      const n = Number(id.slice(role.length)) - [...have].filter((x) => x.replace(/\d+$/, '') === role).length;
      need.set(role, Math.max(need.get(role) ?? 0, n));
    }
  }
  // Vorschau (2026-12-08): was beim Start steht - und mit Bauplan («fertig aufgebaut»)
  let ready = null;
  if (def.bauplan) {
    try {
      const k2 = new EmbeddedKern({ manifest, scenario: readyScenario({ ...def, custom: true }), kit });
      k2.quiet = true;
      await k2.send({ action: 'hello' });
      if (k2.startRejects) warnings.push(`${k2.startRejects} Schritte des Bauplans lehnt der Kern ab – mit «Testen» und «Fertig aufgebaut» ansehen.`);
      ready = preview(k2);
    } catch (e) { errors.push(`Der Bauplan lässt sich nicht aufbauen (${String(e?.message ?? e).slice(0, 120)}).`); }
  }
  const cost = [...need].reduce((sum, [role, n]) => sum + n * shop.get(role), 0);
  if (cost > def.scenario.budget) errors.push(`Das Budget reicht nicht: Allein die Geräte für die Ziele kosten mindestens CHF ${cost} (Budget CHF ${def.scenario.budget}).`);
  let goals = [];
  try { goals = kern.goals(); } catch (e) { errors.push(`Ein Ziel lässt sich nicht prüfen (${String(e?.message ?? e).slice(0, 120)}).`); }
  if (goals.length && goals.every((x) => x.done)) warnings.push('Alle Ziele sind schon beim Start erfüllt.');
  return { errors, warnings, info: { devices: [...have].filter((x) => /^[a-z]+\d+$/.test(x)).sort(), done: goals.filter((x) => x.done).map((x) => x.id), buy: Object.fromEntries(need),
    preview: preview(kern), ready } };
}

/** Startzustand fuer die Vorschau im Admin-Board: Racks mit Belegung, Geraete am Platz, Kabel, Inventar, Budget */
function preview(kern) {
  const placed = kern.placed.map((p) => ({ node: p.node, vorlage: p.vorlage, item: p.item ?? null, rack: p.rack ?? null, u: p.u ?? null, he: p.he ?? null, ids: [...(p.ids ?? [])] }));
  return { placed, links: kern.links.map((l) => [l.a, l.b]), inventory: { ...kern.inventory }, budget: kern.unlimited ? null : kern.budget };
}

/** Fuer Tests: eigenes Level aus einem eingebauten, der Bauplan wird zum Startzustand */
export function customFrom(id, newId) {
  const lv = LEVELS.find((l) => l.id === id);
  const def = levelFrom(lv, newId);
  if (lv?.bauplan) def.scenario.start = [...Object.entries(lv.bauplan.kaufen ?? {}).map(([item, qty]) => ({ action: 'buy', item, qty })), ...(lv.bauplan.einbau ?? []).map((e) => ({ action: 'install', ...e }))];
  return def;
}

// ---------- Verbundsaufgaben ----------
export { MODI, TASK_LIST, auftragsblatt, taskGoals, createLoesungen, partnerSeat };
export { FEHLER_ARTEN, FEHLER_MAX } from './fehlersuche.js';
export { planFrom } from './levelcheck.js';
export { verbundAwards } from './awards.js';

/**
 * Standort eines Platzes nachspielen und pruefen. partner: { topology, uplink } eines geprueften Standorts, sonst antwortet der Referenz-Standort.
 * only 'site': nur Netz und Stufe (erster Durchgang, damit die Partner bekannt sind).
 * -> { goals: [{ id, done, reason? }], level, uplink, topology, plan } (topology/plan nur aus dem Kern, nie vom Spiel)
 */
export async function judge({ task, seat, modus = 'bauen', fehler = null, intents, partner = null, only = null }) {
  const lv = verbundLevel(task, seat, modus, fehler);
  if (!lv) throw new Error('taskUnknown');
  const kern = new EmbeddedKern({ manifest, scenario: lv.scenario, kit });
  kern.quiet = true;
  await kern.send({ action: 'hello' });
  for (const i of intents) {
    if (!i || typeof i !== 'object' || typeof i.action !== 'string' || i.action === 'hello' || i.action === 'cash' || READ_ONLY.has(i.action)) continue; // cash: zaehlt in der Klasse nicht
    try { await kern.send(i); } catch { /* ungueltige Absicht: zaehlt nicht */ }
  }
  kern.quiet = false;
  kern.partner = partner;
  const uplink = kern.uplink();
  const goals = only === 'site' ? [] : kern.goals();
  const net = verbundTopology({ task, seat, own: kern.t, uplink, names: new Map([...kern.coreId].map(([k, c]) => [c, k])), partner });
  const test = (check) => core.evaluateGoal(net, { id: 'x', text: '', check }).passed;
  const p = seatPlan(seat);
  let level = 'offline';
  if (uplink) {
    const dev = [...kern.coreId].find(([, c]) => c === uplink.device)?.[0];
    const web = test({ type: 'http', from: 'Zentrale', url: `http://${p.pub}/` });
    level = web ? 'services' : test({ type: 'verbundSite' }) || (dev && test({ type: 'ping', from: dev, to: HUB_IP })) ? 'online' : 'connected';
  }
  const st = kern.state();
  const used = new Set(st.links.flatMap((l) => [l.a, l.b]));
  return { goals: goals.map((g) => ({ id: g.id, done: !!g.done, ...(g.reason ? { reason: String(g.reason) } : {}) })), level, uplink, topology: kern.t, budget: kern.budget,
    plan: { devices: st.devices.map((d) => ({ id: d.id, rack: d.rack, ports: Object.fromEntries(Object.entries(d.ports).filter(([q]) => used.has(`${d.id}/${q}`))) })),
      links: st.links.map((l) => ({ id: l.id, a: l.a, b: l.b })), trunks: st.trunks, power: st.power, plan: st.plan } };
}
/** Welche Stufe muss der Partner haben, damit er selbst antwortet (sonst Referenz-Standort)? */
export const partnerNeeds = (task) => (taskById(task)?.sterne <= 2 ? 'online' : 'services');
