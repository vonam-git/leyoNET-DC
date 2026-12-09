// Plan v14 C3b: Hausinstallationsplan - Logik ohne DOM (Kern, Oberflaeche und Tests nutzen sie).
// Eine Leitung verbindet eine Datendose (B-01, C-03 ...) oder einen AP-Montagepunkt (AP-C ...) fest mit einem Port
// eines Patchpanels. Geplant wird im Spiel, gezogen vom Elektriker (Auftrag -> Ausfuehrung -> Messprotokoll -> Abnahme).

/** Richtpreise Elektriker in CHF (Material + Arbeit) */
export const PREISE = { anfahrt: 80, dose: 45, ap: 95, meter: 2.6, messung: 8 };
/** Festverkabelung nach Norm (ISO/IEC 11801, Permanent Link) hoechstens 90 m */
export const MAX_M = 90;
const DECKE = 2.9; // Trasse ueber der abgehaengten Decke
const RESERVE = 3; // Servicereserve an beiden Enden
const RACK_U = 0.0445; // m je Hoeheneinheit
const RACK_FUSS = 0.1;

/** Ziel-ID eines AP-Montagepunkts: slot_ap_C -> AP-C */
export const apTarget = (slotNode) => `AP-${slotNode.replace(/^slot_ap_/, '')}`;
export const isAp = (ziel) => /^AP-/.test(ziel ?? '');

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

/** Offerte: [{ ziel, m }] -> { posten: [{ text, chf }], total } */
export function offerte(lines) {
  if (!lines.length) return { posten: [], total: 0 };
  const r = (x) => Math.round(x * 20) / 20;
  const dosen = lines.filter((l) => !isAp(l.ziel)).length;
  const aps = lines.length - dosen;
  const m = lines.reduce((s, l) => s + l.m, 0);
  const posten = [
    { text: 'Anfahrt und Einrichten', chf: PREISE.anfahrt },
    dosen && { text: `${dosen} × Datendose anschliessen (à ${PREISE.dose})`, chf: dosen * PREISE.dose },
    aps && { text: `${aps} × AP-Montagepunkt: Halterung, Dose an der Decke (à ${PREISE.ap})`, chf: aps * PREISE.ap },
    { text: `${m} m Kabel Cat. 6A verlegen (à ${PREISE.meter.toFixed(2)})`, chf: r(m * PREISE.meter) },
    { text: `${lines.length} × Abnahmemessung (à ${PREISE.messung})`, chf: lines.length * PREISE.messung },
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
  const dosen = lines.filter((l) => !isAp(l.ziel));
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
  return { id: line.id, ziel: line.ziel, panel: line.panel, port: line.port, m: line.m, durchgang,
    laenge: line.m <= MAX_M, ok: durchgang && line.m <= MAX_M };
}
