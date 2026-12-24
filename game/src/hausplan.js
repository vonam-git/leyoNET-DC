// Plan v14 C3b: Hausinstallationsplan - Logik ohne DOM (Kern, Oberflaeche und Tests nutzen sie).
// Eine Leitung verbindet eine Datendose (B-01, C-03 ...) oder einen AP-Montagepunkt (AP-C ...) fest mit einem Port
// eines Patchpanels. Geplant wird im Spiel, gezogen vom Elektriker (Auftrag -> Ausfuehrung -> Messprotokoll -> Abnahme).

/** Richtpreise Elektriker in CHF (Material + Arbeit) */
export const PREISE = { anfahrt: 80, dose: 45, ap: 95, meter: 2.6, messung: 8, rahmen: 65, // rahmen: neue Doppeldose im Kanal setzen
  lwlMeter: 4.2, spleiss: 18, otdr: 15 }; // Steigleitung: Glasfaser OM3, je Faser beidseitig spleissen, OTDR-Messung je Faser
/** Glasfaser OM3 (10GBASE-SR): Steigleitung hoechstens 300 m */
export const MAX_LWL = 300;
/** Festverkabelung nach Norm (ISO/IEC 11801, Permanent Link) hoechstens 90 m */
export const MAX_M = 90;
const DECKE = 2.9; // Trasse ueber der abgehaengten Decke
const RESERVE = 3; // Servicereserve an beiden Enden
const RACK_U = 0.0445; // m je Hoeheneinheit
const RACK_FUSS = 0.1;

/** Ziel-ID eines AP-Montagepunkts: slot_ap_C -> AP-C */
export const apTarget = (slotNode) => `AP-${slotNode.replace(/^slot_ap_/, '')}`;
export const isAp = (ziel) => /^AP-/.test(ziel ?? '');
/** Steigleitung (Glasfaser) zwischen zwei LWL-Panels: Ziel-ID unabhaengig von der Reihenfolge, z. B. LWL-PP3-PP4 */
export const steigZiel = (a, b) => `LWL-${[a, b].map((x) => x.toUpperCase()).sort().join('-')}`;
export const isSteig = (ziel) => /^LWL-/.test(ziel ?? '');

/** Trassenlaenge in ganzen Metern: hoch zur Decke, rechtwinklig entlang der Gaenge, runter zum Panel, plus Reserve */
export function routeLength(from, to) {
  const [ax, ay, az] = from;
  const [bx, by, bz] = to;
  return Math.ceil(Math.abs(ax - bx) + Math.abs(az - bz) + Math.max(0, DECKE - ay) + Math.max(0, DECKE - by) + RESERVE);
}

/** Position eines Patchpanels im Rack (Rack-Platz + Hoeheneinheit) */
export function panelPos(rackPos, u, he = 1) {
  return [rackPos[0], rackPos[1] + RACK_FUSS + (u + he / 2 - 1) * RACK_U, rackPos[2]];
}

/** Offerte: [{ ziel, m }] (+ Anzahl neuer Doppeldosen) -> { posten: [{ text, chf }], total } */
export function offerte(lines, rahmen = 0) {
  if (!lines.length && !rahmen) return { posten: [], total: 0 };
  const r = (x) => Math.round(x * 20) / 20;
  const kupfer = lines.filter((l) => !isSteig(l.ziel));
  const steig = lines.filter((l) => isSteig(l.ziel));
  const dosen = kupfer.filter((l) => !isAp(l.ziel)).length;
  const aps = kupfer.length - dosen;
  const m = kupfer.reduce((s, l) => s + l.m, 0);
  const posten = [
    { text: 'Anfahrt und Einrichten', chf: PREISE.anfahrt },
    rahmen && { text: `${rahmen} × Doppeldose setzen (à ${PREISE.rahmen})`, chf: rahmen * PREISE.rahmen },
    dosen && { text: `${dosen} × Datendose anschliessen (à ${PREISE.dose})`, chf: dosen * PREISE.dose },
    aps && { text: `${aps} × AP-Montagepunkt: Halterung, Dose an der Decke (à ${PREISE.ap})`, chf: aps * PREISE.ap },
    m && { text: `${m} m Kabel Cat. 6A verlegen (à ${PREISE.meter.toFixed(2)})`, chf: r(m * PREISE.meter) },
    kupfer.length && { text: `${kupfer.length} × Abnahmemessung (à ${PREISE.messung})`, chf: kupfer.length * PREISE.messung },
    ...steig.flatMap((l) => [
      { text: `Steigleitung ${l.panel.toUpperCase()} ↔ ${l.panel2.toUpperCase()}: ${l.m} m Glasfaserkabel OM3, ${l.fasern} Fasern (à ${PREISE.lwlMeter.toFixed(2)})`, chf: r(l.m * PREISE.lwlMeter) },
      { text: `${2 * l.fasern} × Faser spleissen (beide Enden, à ${PREISE.spleiss})`, chf: 2 * l.fasern * PREISE.spleiss },
      { text: `${l.fasern} × OTDR-Messung (à ${PREISE.otdr})`, chf: l.fasern * PREISE.otdr },
    ]),
  ].filter(Boolean);
  return { posten, total: r(posten.reduce((s, p) => s + p.chf, 0)) };
}

/** Deterministische Zahl 0..1 aus einem Text (Nachspielen auf dem Server ergibt dasselbe) */
export function hash01(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * Fehler des Elektrikers in einem Auftrag (wie in echt, nicht jedes Mal): hoechstens einer.
 * 'durchgang' = eine Leitung ohne Durchgang (Messprotokoll zeigt es), 'etikett' = zwei Leitungen am Panel vertauscht
 * (Messprotokoll sagt ok - auffallen tut es erst im Betrieb). Rueckgabe { kind, lines: [lineId ...] } oder null.
 */
export function rollFault(key, lines) {
  if (lines.length < 2 || hash01(`${key}:f`) >= 0.4) return null;
  const dosen = lines.filter((l) => !isAp(l.ziel) && !isSteig(l.ziel));
  const pick = (arr, salt) => arr[Math.floor(hash01(`${key}:${salt}`) * arr.length)];
  if (dosen.length >= 2 && hash01(`${key}:k`) < 0.5) {
    const a = pick(dosen, 'a');
    const b = pick(dosen.filter((l) => l !== a), 'b');
    return { kind: 'etikett', lines: [a.id, b.id] };
  }
  return { kind: 'durchgang', lines: [pick(lines, 'd').id] };
}

/** Messprotokoll-Zeile einer gezogenen Leitung */
export function messung(line) {
  const durchgang = line.fehler !== 'durchgang';
  const max = isSteig(line.ziel) ? MAX_LWL : MAX_M;
  return { id: line.id, ziel: line.ziel, panel: line.panel, port: line.port, m: line.m, durchgang,
    ...(isSteig(line.ziel) ? { panel2: line.panel2, fasern: line.fasern } : {}),
    laenge: line.m <= max, ok: durchgang && line.m <= max };
}

// ---- Freie Dosen-Platzierung (2026-12-24): neue Doppeldosen im Bruestungskanal ----
/** Abstand Buchse - Mitte der Doppeldose (wie office_v1.build_trunking) */
export const DOSE_HALB = 0.02;
/** Mindestabstand zweier Doppeldosen (Mitte - Mitte; Rahmen 86 mm + Luft) */
export const DOSE_ABSTAND = 0.12;
/** Abstand vom Raumende (Ecke: Kanal der Nachbarwand) */
const KANAL_RAND = 0.15;

/** Kanalwaende aus den festen Dosen: jede Wand mit Dosen hat einen durchgehenden Bruestungskanal.
 *  slots: Kern-Slots (mit dose, room, pos, yaw), rooms: { B: { x0, x1, z0, z1 } } -> [{ room, langs: 'x'|'z', c, yaw, y, lo, hi }] */
export function kanaele(slots, rooms) {
  const out = new Map();
  for (const sl of slots) {
    if (!sl.dose || sl.neu || !rooms[sl.room]) continue;
    const langs = Math.abs(Math.sin(sl.yaw)) > 0.5 ? 'z' : 'x'; // Blick +-x -> Wand laeuft entlang z
    const c = langs === 'z' ? sl.pos[0] : sl.pos[2];
    const key = `${sl.room}:${langs}:${c.toFixed(2)}`;
    if (out.has(key)) continue;
    const r = rooms[sl.room];
    const [lo, hi] = langs === 'z' ? [r.z0, r.z1] : [r.x0, r.x1];
    out.set(key, { room: sl.room, langs, c, yaw: sl.yaw, y: sl.pos[1], lo: lo + KANAL_RAND, hi: hi - KANAL_RAND });
  }
  return [...out.values()];
}

/** Mitte der Doppeldose (Buchsen-Mitte) auf der naechsten Kanalwand des Raums, null wenn der Raum keinen Kanal hat */
export function doseAnKanal(kanal, room, x, z) {
  let best = null;
  for (const k of kanal) {
    if (k.room !== room) continue;
    const quer = k.langs === 'z' ? Math.abs(x - k.c) : Math.abs(z - k.c);
    const t = Math.min(k.hi, Math.max(k.lo, k.langs === 'z' ? z : x));
    if (!best || quer < best.quer) best = { quer, k, t: Math.round(t * 100) / 100 };
  }
  if (!best) return null;
  const { k, t } = best;
  return { room, yaw: k.yaw, langs: k.langs, mitte: k.langs === 'z' ? [k.c, k.y, t] : [t, k.y, k.c] };
}

/** Lage der beiden Buchsen einer Doppeldose (a, b) wie bei den festen Dosen: entlang z ist a bei +2 cm, entlang x bei -2 cm */
export function doseBuchsen({ langs, mitte }) {
  const [x, y, z] = mitte;
  const r = (v) => Math.round(v * 1000) / 1000;
  return langs === 'z' ? [[x, y, r(z + DOSE_HALB)], [x, y, r(z - DOSE_HALB)]] : [[r(x - DOSE_HALB), y, z], [r(x + DOSE_HALB), y, z]];
}

/** Naechste freie Nummer je Raum: ['B-01' ... 'B-14'] -> ['B-15', 'B-16'] */
export function neueDosenIds(room, vorhanden) {
  const n = Math.max(0, ...vorhanden.filter((id) => id[0] === room).map((id) => Number(id.slice(2)) || 0));
  return [1, 2].map((k) => `${room}-${String(n + k).padStart(2, '0')}`);
}
