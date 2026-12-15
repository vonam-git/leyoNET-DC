// Plan v8: Abzeichen, XP und Raenge. Ohne DOM: laeuft im Spiel (allein) und auf dem Server beim Nachspielen
// (server-kern.js replay) - beide rechnen mit demselben Kern-Endzustand dasselbe aus.
import { LEVELS } from './levels.js';
import { DATA_CABLE, isFrame } from './kern.js';
import { ORDNUNG_BADGE_NOTE, cableGrade } from './ordnung.js';

export const BADGES = [
  { id: 'sauber', name: 'Ordentlich verkabelt', icon: '▦', text: 'Stolperfallen eingeschaltet, kein Kabel im Gang liegen gelassen.' },
  { id: 'sparfuchs', name: 'Sparfuchs', icon: '₣', text: 'Nichts Unnötiges gekauft: am Ende höchstens CHF 20 an unbenutzten Teilen übrig.' },
  { id: 'fehlerfrei', name: 'Ohne Fehlgriff', icon: '✓', text: 'Kein Schritt, den das Rechenzentrum abgelehnt hat.' },
  { id: 'schnell', name: 'Unter 10 Minuten', icon: '⏱', text: 'In unter 10 Minuten geschafft, am Stück.' },
  { id: 'team', name: 'Teamarbeit', icon: '◎', text: 'Im Team geschafft.' },
  { id: 'tickets', name: 'Störungen im Griff', icon: '⚑', text: 'Alle Störungstickets gelöst.' },
  { id: 'dokumentiert', name: 'Dokumentiert', icon: '✎', text: 'Jedes Gerät mit Etikett und jedes Datenkabel mit Kabelfahne – mindestens eins selbst angebracht.' },
  { id: 'loopkiller', name: 'Loop-Killer', icon: '∞', text: 'Redundante Switch-Verbindungen (Schleife) gebaut und mit Rapid Spanning Tree gesichert.' },
  { id: 'ordnung', name: 'Ordnung im Rack', icon: '≡', text: 'Kabelordnung mit Note 5.5 oder besser: passende Längen, Patchpanels zwischen Racks, Fahnen, Strom A/B, Gang frei.' },
  { id: 'spuernase', name: 'Spürnase', icon: '⌕', text: 'Fehlersuche ohne einen einzigen Hinweis geschafft.' },
  // Plan v9: Verbundaufgaben (vergibt der Klassen-Server bei der Abnahme)
  { id: 'erstabnahme', name: 'Beim ersten Mal abgenommen', icon: '①', text: 'Verbundaufgabe: gleich bei der ersten Abnahme bestanden.', verbund: true },
  { id: 'imzeitplan', name: 'Im Zeitplan', icon: '⌛', text: 'Verbundaufgabe: innerhalb der vorgesehenen Dauer fertig.', verbund: true },
];
export const BADGE_BY_ID = new Map(BADGES.map((b) => [b.id, b]));
export const BADGE_XP = 25;
export const FAST_MS = 10 * 60 * 1000;

export const RANKS = [
  { xp: 0, name: 'Patch-Azubi' },
  { xp: 500, name: 'Kabel-Profi' },
  { xp: 1500, name: 'Netzwerk-Techniker' },
  { xp: 3000, name: 'Systemtechniker' },
  { xp: 5000, name: 'RZ-Architekt' },
];

const LEVEL_BY_ID = new Map(LEVELS.map((l) => [l.id, l]));

/** Sparfuchs: hoechstens so viel CHF an gekauften, aber unbenutzten Teilen im Inventar (etwa zwei Reservekabel) */
export const SPARE_CHF = 20;

/** Wert der gekauften Teile, die am Ende ungenutzt im Inventar liegen (CHF) */
export function unusedValue(kern) {
  let sum = 0;
  for (const [item, n] of Object.entries(kern.bought ?? {})) {
    const left = Math.min(n, kern.inventory?.[item] ?? 0);
    if (left > 0) sum += left * (kern.catalog?.get(item)?.preis ?? 0);
  }
  return sum;
}

/**
 * Abzeichen eines geschafften Laufs (ids, sortiert wie BADGES).
 * kern: EmbeddedKern nach dem Lauf; run: { ms, resumed, team } (weitere Felder wie level werden ignoriert)
 */
export function awardsFor(kern, { ms = null, resumed = false, team = false } = {}) {
  if (kern.cash > 0) return []; // Geld dazugeholt: geschafft, aber ohne Abzeichen
  const out = new Set();
  const t = kern.tripState ?? {};
  if (t.watched && !t.off && !(kern.tripFines > 0) && kern.links.length > 0) out.add('sauber');
  if (!kern.unlimited && kern.spent > 0 && unusedValue(kern) <= SPARE_CHF + 1e-6) out.add('sparfuchs');
  if (!(kern.rejects > 0)) out.add('fehlerfrei');
  if (ms !== null && !resumed && ms < FAST_MS) out.add('schnell');
  if (team) out.add('team');
  const tickets = kern.tickets ?? [];
  if (tickets.length && tickets.every((x) => x.solved !== null)) out.add('tickets');
  if (loopGuarded(kern.t) === true) out.add('loopkiller');
  if (documented(kern)) out.add('dokumentiert');
  if (kern.puzzle && !(kern.hintsUsed > 0)) out.add('spuernase');
  if ((cableGrade(kern)?.note ?? 0) >= ORDNUNG_BADGE_NOTE) out.add('ordnung'); // Plan v10 B3
  return BADGES.map((b) => b.id).filter((id) => out.has(id));
}

/** Plan v9: alle eingebauten Geraete (ohne Racks, ohne feste Pult-Teile) beschriftet, alle Datenkabel mit Fahne, eines davon selbst */
export function documented(kern) {
  const devices = (kern.placed ?? []).filter((p) => p.ids?.length && !p.fixed && !isFrame(p));
  const cables = (kern.links ?? []).filter((l) => DATA_CABLE.has(kern.catalog?.get(l.item)?.typ ?? 'patchkabel'));
  // mindestens ein eigenes Etikett: ein fertig beschriftetes RZ allein verdient das Abzeichen nicht
  return kern.labelsMade > 0 && cables.length > 0 && devices.every((p) => p.node in (kern.labels ?? {})) && cables.every((l) => l.id in (kern.cableLabels ?? {}));
}

const BRIDGES = new Set(['switch', 'l3switch', 'modem', 'accesspoint']);
const SWITCHES = new Set(['switch', 'l3switch']);
/**
 * Schleife zwischen Switches (leyoNET-Topologie t)? null = keine; true = jede Schleife nur aus Switches mit RSTP;
 * false = ungesichert (oder klassisches STP). Schleife = Teilnetz aus Bruecken mit mindestens so vielen Kabeln wie Geraeten.
 */
export function loopGuarded(t) {
  const dev = new Map((t?.devices ?? []).map((d) => [d.id, d]));
  const bridge = (id) => BRIDGES.has(dev.get(id)?.type);
  const parent = new Map();
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const edges = [];
  for (const c of t?.cables ?? []) {
    const a = c.a?.device, b = c.b?.device;
    if (a === b || !bridge(a) || !bridge(b)) continue;
    for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x);
    edges.push([a, b]);
    parent.set(find(a), find(b));
  }
  const nodes = new Map(), count = new Map();
  for (const x of parent.keys()) { const r = find(x); (nodes.get(r) ?? nodes.set(r, []).get(r)).push(x); }
  for (const [a] of edges) { const r = find(a); count.set(r, (count.get(r) ?? 0) + 1); }
  const loops = [...nodes].filter(([r, ns]) => (count.get(r) ?? 0) >= ns.length);
  if (!loops.length) return null;
  return loops.every(([, ns]) => ns.every((id) => { const d = dev.get(id); return SWITCHES.has(d.type) && d.stp && d.stpMode === 'rstp'; }));
}

/** Plan v9: XP je Stern einer bestandenen Verbundaufgabe (V1 = 150 ... V5 = 750) */
export const VERBUND_XP = 150;

/**
 * Plan v9: Abnahme einer Verbundaufgabe -> { badges, ever } fuer das Ergebnis des Pseudonyms.
 * prev: bisheriges Ergebnis (oder undefined), run: { passed, ms, dauer (Minuten) }. Einmal bestanden bleibt bestanden (ever),
 * Abzeichen bleiben (Vereinigung). «Beim ersten Mal»: bestanden ohne vorher gescheiterte Abnahme.
 */
export function verbundAwards(prev, { passed, ms = null, dauer = null }) {
  const out = new Set(prev?.badges ?? []);
  if (passed) {
    if (!prev || prev.passed || prev.ever) out.add('erstabnahme');
    if (ms !== null && dauer && ms <= dauer * 60_000) out.add('imzeitplan');
  }
  return { badges: BADGES.map((b) => b.id).filter((id) => out.has(id)), ever: !!(passed || prev?.ever || prev?.passed) };
}

/** Plan v9: XP aus Verbund-Ergebnissen { V1: { passed, ever, sterne, badges }, ... } */
export function verbundXp(verbund) {
  let xp = 0;
  for (const r of Object.values(verbund ?? {})) {
    if (!r || !(r.passed || r.ever)) continue;
    xp += (r.sterne ?? 1) * VERBUND_XP + new Set((r.badges ?? []).filter((b) => BADGE_BY_ID.has(b))).size * BADGE_XP;
  }
  return xp;
}

/** XP einer Level-Variante («L4» bzw. «L4+»); unbekannte Schluessel 0 */
export function levelXp(key) {
  const m = /^L(\d+)(\+?)$/.exec(key);
  if (!m || !LEVEL_BY_ID.has(`L${m[1]}`)) return 0;
  const base = 100 + 20 * (Number(m[1]) - 1);
  return m[2] ? base / 2 : base;
}

/** results: { 'L4': { count, badges: [...] }, ... } -> XP (abgeleitet: Wiederholen bringt nichts Neues) */
export function xpFrom(results) {
  let xp = 0;
  for (const [key, r] of Object.entries(results ?? {})) {
    if (!r || !(r.count > 0)) continue;
    const lx = levelXp(key);
    if (!lx) continue;
    xp += lx + new Set((r.badges ?? []).filter((b) => BADGE_BY_ID.has(b))).size * BADGE_XP;
  }
  return xp;
}

/** -> { name, index, xp, next: { name, xp } | null, progress 0..1 } */
export function rankFor(xp) {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1].xp) i++;
  const next = RANKS[i + 1] ?? null;
  const progress = next ? (xp - RANKS[i].xp) / (next.xp - RANKS[i].xp) : 1;
  return { name: RANKS[i].name, index: i, xp, next, progress };
}

/** Abzeichen zusammenfuehren (Ergebnis behaelt alle je erreichten) */
export function mergeBadges(old = [], add = []) {
  const s = new Set([...old, ...add]);
  return BADGES.map((b) => b.id).filter((id) => s.has(id));
}
