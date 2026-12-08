// Plan v10 B3: Bewertung der Kabelordnung. Ohne DOM und ohne 3D-Geometrie: rechnet nur mit dem Kern-Zustand
// (Rack, Hoeheneinheit, Kabel, Fahnen, Stolperfallen), damit Spiel und Server-Nachspiel dieselbe Note geben.
// Schweizer Notenskala: 6 = sehr gut, 4 = genuegend, 1 = schlecht.
import { DATA_CABLE } from './kern.js';
import { RACK_TAUT } from './rackweg.js';

export const U_M = 0.0445; // eine Hoeheneinheit in Metern
export const RESERVE_M = 0.2; // Bogen vorne am Rack und Reserve
export const ORDNUNG_BADGE_NOTE = 5.5;

/** Die fuenf Kriterien mit Gewicht (Summe 1) und dem Satz, der bei Abzug erscheint */
export const KRITERIEN = [
  { id: 'laenge', w: 0.3, name: 'Passende Länge', hint: 'Im selben Rack das kürzeste Kabel nehmen, das reicht – Überlänge wird zum Kabelsalat, ein straffes Kabel rutscht heraus.' },
  { id: 'struktur', w: 0.2, name: 'Strukturiert', hint: 'Zwischen Racks über Patchpanel oder Trunk verbinden, nicht Gerät direkt an Gerät.' },
  { id: 'fahnen', w: 0.2, name: 'Kabelfahnen', hint: 'Jedes Datenkabel mit Kabelfahne beschriften (beide Enden).' },
  { id: 'strom', w: 0.15, name: 'Strom sauber', hint: 'Strom aus der PDU im eigenen Rack; zwei Netzteile an zwei verschiedene PDUs.' },
  { id: 'gang', w: 0.15, name: 'Gang frei', hint: 'Kein Kabel quer durch den Gang – Stolperfalle.' },
];

const isPatch = (id) => /^pp\d/.test(id);
const devOf = (ref) => ref.split('/')[0];

/**
 * Note der Kabelordnung. kern: EmbeddedKern. Rueckgabe null, wenn es nichts zu bewerten gibt (keine selbst gesteckten Kabel),
 * sonst { note, punkte, teile: [{ id, name, wert 0..1, n, ok, hint }], fehler: [Saetze] }.
 */
export function cableGrade(kern) {
  const own = (kern.links ?? []).filter((l) => !l.preset);
  if (!own.length) return null;
  const cat = (l) => kern.catalog?.get(l.item) ?? null;
  const typ = (l) => cat(l)?.typ ?? (l.power ? 'stromkabel' : 'patchkabel');
  const placed = kern.placed ?? [];
  const entryOf = (id) => placed.find((p) => p.ids?.includes(id)) ?? null;
  const rackOf = (id) => { const e = entryOf(id); return e?.rack ?? (e?.vorlage === 'kit_rack' ? e.node : null); };
  const uOf = (id) => entryOf(id)?.u ?? null;
  const out = [];

  // 1 Laenge: beide Enden im selben Rack. Bedarf = Weg durch den Kabelkanal (rackweg.js, wenn ein Ende hinten steckt),
  // sonst Hoehenunterschied + Reserve (vorne-vorne). Zu lang = laenger als das kuerzeste Katalogkabel, das ohne Zug reicht
  const lengths = new Map();
  for (const c of kern.catalog?.values?.() ?? []) {
    if (!c.laenge) continue;
    const k = c.klasse ?? 'copper';
    lengths.set(k, [...(lengths.get(k) ?? []), c.laenge].sort((a, b) => a - b));
  }
  const lenChecked = [];
  for (const l of own) {
    if (l.power || l.console || !l.length) continue;
    const [a, b] = [devOf(l.a), devOf(l.b)];
    const ra = rackOf(a), rb = rackOf(b);
    if (!ra || ra !== rb || uOf(a) === null || uOf(b) === null) continue;
    const weg = kern.cableNeed?.(l.a, l.b) ?? null;
    const need = weg ?? Math.abs(uOf(a) - uOf(b)) * U_M + RESERVE_M;
    const fit = (lengths.get(cat(l)?.klasse ?? 'copper') ?? []).find((x) => (weg !== null ? weg / x <= RACK_TAUT : x >= need - 1e-9)) ?? l.length;
    lenChecked.push({ l, ok: l.length <= fit + 1e-9 });
  }
  // Kollision 3: zu straff gespannt ist genauso falsch wie zu lang
  for (const l of own.filter((x) => x.zug)) {
    const i = lenChecked.find((x) => x.l === l);
    if (i) Object.assign(i, { ok: false, zug: true }); else lenChecked.push({ l, ok: false, zug: true });
  }
  out.push(part('laenge', lenChecked.map((x) => x.ok), lenChecked.filter((x) => !x.ok).map((x) => `${x.l.a.toUpperCase()}–${x.l.b.toUpperCase()}: ${x.zug ? `${x.l.length} m ist zu knapp (unter Zug)` : `${x.l.length} m ist zu lang`}`)));

  // 2 Struktur: Datenkabel zwischen zwei Racks muss an mindestens einem Ende ein Patchpanel haben
  const data = own.filter((l) => !l.power && !l.console && DATA_CABLE.has(typ(l)));
  const cross = data.filter((l) => { const ra = rackOf(devOf(l.a)), rb = rackOf(devOf(l.b)); return ra && rb && ra !== rb; });
  out.push(part('struktur', cross.map((l) => isPatch(devOf(l.a)) || isPatch(devOf(l.b))),
    cross.filter((l) => !isPatch(devOf(l.a)) && !isPatch(devOf(l.b))).map((l) => `${l.a.toUpperCase()}–${l.b.toUpperCase()} geht direkt von Rack zu Rack`)));

  // 3 Kabelfahnen auf allen Datenkabeln
  const labels = kern.cableLabels ?? {};
  out.push(part('fahnen', data.map((l) => l.id in labels), data.filter((l) => !(l.id in labels)).length ? [`${data.filter((l) => !(l.id in labels)).length} Datenkabel ohne Fahne`] : []));

  // 4 Strom: PDU im eigenen Rack; Geraet mit zwei Stromkabeln an zwei verschiedenen Quellen
  const power = own.filter((l) => l.power && l.outlet);
  const pchecks = [];
  const pfail = [];
  for (const l of power) {
    const src = devOf(l.outlet);
    const rd = rackOf(l.power), rs = rackOf(src);
    const ok = !rd || !rs || rd === rs || !/^pdu\d/.test(src);
    pchecks.push(ok);
    if (!ok) pfail.push(`${l.power.toUpperCase()} holt Strom aus ${src.toUpperCase()} im Nachbar-Rack`);
  }
  const byDev = new Map();
  for (const l of (kern.links ?? []).filter((x) => x.power && x.outlet)) byDev.set(l.power, [...(byDev.get(l.power) ?? []), devOf(l.outlet)]);
  for (const [dev, srcs] of byDev) {
    if (srcs.length < 2 || !own.some((l) => l.power === dev)) continue;
    const ok = new Set(srcs).size === srcs.length;
    pchecks.push(ok);
    if (!ok) pfail.push(`${dev.toUpperCase()}: beide Netzteile an derselben PDU – keine Redundanz`);
  }
  out.push(part('strom', pchecks, pfail));

  // 5 Gang frei: am Ende liegt kein Kabel als Stolperfalle im Gang
  const trips = (kern.trips ?? []).length;
  out.push(part('gang', [trips === 0], trips ? [`${trips} Kabel quer durch den Gang`] : []));

  const punkte = out.reduce((s, p) => s + p.w * p.wert, 0);
  const note = Math.floor((1 + 5 * punkte) * 2 + 1e-9) / 2; // abrunden auf halbe Noten: eine 6 nur ohne Fehler
  return { note, punkte: Math.round(punkte * 100), teile: out, fehler: out.flatMap((p) => p.fehler.slice(0, 3)) };
}

function part(id, checks, fehler) {
  const k = KRITERIEN.find((x) => x.id === id);
  const n = checks.length;
  const ok = checks.filter(Boolean).length;
  return { id, name: k.name, w: k.w, n, ok, wert: n ? ok / n : 1, hint: k.hint, fehler };
}
