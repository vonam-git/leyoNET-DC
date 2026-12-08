// Plan v10 B1: Waerme und Kuehlung im Raum (Raum-Physik wie das Strommodell aus Plan v9, bleibt im DC-Kern).
// Vereinfachtes Modell fuer den Unterricht - die Zahlen sind Richtwerte, keine Klimatechnik-Auslegung:
// - Jedes laufende Geraet gibt seine Leistung als Waerme ab (WATT je Rolle).
// - Kuehlleistung = Raumklima (Szenario kuehlung.raum_kw) + je laufendem In-Row-Kuehler COOLER_KW.
// - Ohne Kaltgang-Einhausung mischt sich warme und kalte Luft: nur EFF_OPEN der Kuehlleistung wirkt.
// - Zulufttemperatur des Raums steigt mit dem Verhaeltnis Last/Kuehlung, je Rack kommt ein Hotspot dazu
//   (dichte Racks werden waermer, ein Kuehler direkt daneben kuehlt mit).
// - Grenzen nach ASHRAE (Zuluft): bis 27 Grad empfohlen, bis 32 erlaubt, darueber kritisch.
// Rein, ohne DOM: check-thermal.ts rechnet damit, der Kern liefert das Ergebnis im Zustand.

/** Leistungsaufnahme = Waermeabgabe in Watt je Kern-Rolle (Richtwerte) */
export const WATT = { srv: 400, cs: 250, fw: 90, sw: 80, rt: 40, kvm: 25, ups: 60 };
export const COOLER_KW = 6;
export const EFF_OPEN = 0.7;
export const T_SUPPLY = 21; // Zuluft bei schwacher Last
export const T_OK = 27; // empfohlen (ASHRAE A1)
export const T_WARN = 32; // erlaubt, aber zu warm
export const T_CRIT = 35; // darueber schalten Geraete nach OVERHEAT_TICKS Betriebstakten ab
export const T_MAX = 45;
export const OVERHEAT_TICKS = 8;
export const RECOVER_T = 30; // abgeschaltetes Rack darf wieder laufen, sobald es darunter ist

/** Plan v10 B2: elektrische Leistung je Rolle fuer das Strombudget - wie WATT, dazu der Kuehler (Kompressor, Luefter) */
export const ELECTRIC = { ...WATT, ac: 600 }; // Kaltwasser-Kuehler: nur Luefter + Regelung
export const PDU_KW = 3.7; // 0U-PDU 16 A an 230 V
export const elecOf = (id) => {
  const m = /^[a-z]+/.exec(id);
  return (m && ELECTRIC[m[0]]) || 0;
};

export const wattOf = (id) => {
  const m = /^[a-z]+/.exec(id);
  return (m && WATT[m[0]]) || 0;
};
export const stateOf = (t) => (t <= T_OK ? 'ok' : t <= T_WARN ? 'warm' : t <= T_CRIT ? 'heiss' : 'kritisch');
const round1 = (x) => Math.round(x * 10) / 10;

/**
 * input: { racks: [{ node, row, x, ids: [Kern-IDs der Geraete im Rack] }], coolers: [{ id, node, row, x, on }],
 *          powered: Set, containment: bool, raumKw }
 * Rueckgabe { loadKw, coolKw, eff, contained, room, racks: { node: { t, kw, state } } }
 */
export function computeThermal({ racks, coolers, powered, containment, raumKw }) {
  const eff = containment ? 1 : EFF_OPEN;
  const rackKw = new Map(racks.map((r) => [r.node, r.ids.filter((id) => powered.has(id)).reduce((s, id) => s + wattOf(id), 0) / 1000]));
  const loadKw = [...rackKw.values()].reduce((s, x) => s + x, 0);
  const running = coolers.filter((c) => c.on);
  const coolKw = (raumKw + running.length * COOLER_KW) * eff;
  const q = loadKw / Math.max(coolKw, 0.1);
  const room = T_SUPPLY + 5 * Math.min(q, 1) + Math.max(0, q - 1) * 25;
  const out = {};
  for (const r of racks) {
    const kw = rackKw.get(r.node);
    const hot = kw * (containment ? 0.2 : 0.8);
    const near = running.some((c) => c.row === r.row && Math.abs(c.x - r.x) < 0.65) ? 1.5 : 0;
    const t = kw > 0 ? Math.min(T_MAX, Math.max(T_SUPPLY - 1, room + hot - near)) : room;
    out[r.node] = { t: round1(t), kw: round1(kw), state: stateOf(t) };
  }
  return { loadKw: round1(loadKw), coolKw: round1(coolKw), eff, contained: !!containment, room: round1(Math.min(T_MAX, room)), racks: out };
}
