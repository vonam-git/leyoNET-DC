// Kabelweg im Rack (2026-12-08, Plan v11: Rack 1.2 m). Ohne THREE und ohne DOM: Spiel (cables.js zeichnet), Kern (lehnt
// zu kurze Kabel ab, erkennt «unter Zug»), Server-Nachspiel und Kabelordnung (ordnung.js) rechnen dieselbe Laenge.
// Rack-Koordinaten: Ursprung Boden/Frontmitte, x quer (+-0.3), y hoch, z nach hinten negativ (0 .. -1.2).
// Geraete (19") reichen bis x +-0.241 und hinten bis z -0.80, die hintere Schiene endet bei z -0.88. Dahinter links und
// rechts die senkrechte Kabelfuehrung (x +-0.18..0.256, z -0.89..-0.96, Finger vorne, offen zur Mitte) = Kabelkanal fuer
// Daten; ganz hinten die 0U-PDUs (x +-0.247..0.299, z -1.057..-1.102, Steckdosen nach hinten, Zuleitung unten).
// Daten: vom Port gerade heraus; vorne seitlich in den Spalt zwischen Geraet und Seitenwand (x +-SIDE) und darin nach
// hinten in den Kanal, hinten gerade nach hinten bis auf Kanalhoehe und von innen hinein; im Kanal (x +-CX, z CHAN)
// senkrecht auf die Hoehe des Ziels und gleich wieder hinaus. Vorne-vorne zaehlt nicht dazu (haengt vor den Geraeten,
// kurze Patchkabel wie bisher, cables.routeCable).
// Strom zwischen zwei Geraeten (1-HE-Leiste -> Netzteil): im Seitenspalt gleich hinter dem tieferen Geraet, nie im Datenkanal.
// Strom zur 0U-PDU: hinter dem Geraet innen an der Kabelfuehrung vorbei (x +-INNER) nach hinten in die Strom-Gasse zwischen Kanal
// und PDU (z PWRZ), dort senkrecht neben der PDU (x +-PWR) und von hinten in die Steckdose.
import PORTS from '../../assets/out/kit.ports.json' with { type: 'json' };

export const RACKWEG = { SIDE: 0.2525, CX: 0.222, CHAN: -0.925, FRONT_OF_CHAN: -0.875, INNER: 0.16, PWR: 0.232, PWRZ: -1.01, STRAIGHT: 0.06 };
/** Laenger als der Weg muss das Kabel sein: Weg / Laenge ueber diesem Wert = unter Zug (im Kanal kaum Spiel noetig) */
export const RACK_TAUT = 0.98;

/** Port-Lage in der Vorlage: { p: [x,y,z], n: [x,y,z] } oder null */
export const portOf = (tpl, port) => PORTS[tpl]?.[port] ?? null;

/**
 * Polylinie des Wegs zwischen zwei Ports im selben Rack. a, b: { p: [x,y,z], nz: +1 (vorne) | -1 (hinten) } in
 * Rack-Koordinaten; pdu: 'a' | 'b' | null (welches Ende an der Steckdosenleiste). -> { left, right, x, z, flip }
 */
export function rackPath(a, b, pdu = null, power = false) {
  const { SIDE, CX, CHAN, FRONT_OF_CHAN, INNER, PWR, PWRZ, STRAIGHT } = RACKWEG;
  if (!pdu && a.nz > 0 && b.nz > 0) return null; // vorne-vorne: kein Kanal
  let flip = false;
  if (pdu === 'a') { [a, b] = [b, a]; flip = true; } // b = Steckdose
  const out = (e) => [e.p[0], e.p[1], e.p[2] + e.nz * STRAIGHT];
  const ao = out(a), bo = out(b);
  let left, right, x, z;
  if (pdu) {
    x = Math.sign(b.p[0] || 1) * PWR;
    z = PWRZ;
    const back = bo[2] - 0.004;
    const s = Math.sign(x);
    const inner = (o) => s * Math.min(Math.abs(o[0]), INNER); // innen an der Kabelfuehrung vorbei
    left = a.nz > 0
      ? [a.p, ao, [s * SIDE, ao[1], ao[2]], [s * SIDE, ao[1], FRONT_OF_CHAN], [s * INNER, ao[1], FRONT_OF_CHAN], [s * INNER, ao[1], z], [x, ao[1], z]]
      : [a.p, ao, [inner(ao), ao[1], ao[2]], [inner(ao), ao[1], z], [x, ao[1], z]];
    right = [[x, bo[1], z], [x, bo[1], back], [bo[0], bo[1], back], b.p];
  } else {
    const s = (a.p[0] + b.p[0]) / 2 >= 0 ? 1 : -1;
    if (power) { // Strom nicht im Datenkanal: senkrecht im Seitenspalt gleich hinter dem tieferen Geraet (vor der Kabelfuehrung)
      x = s * SIDE;
      z = Math.max(FRONT_OF_CHAN, Math.min(...[[a, ao], [b, bo]].filter(([e]) => e.nz < 0).map(([, o]) => o[2])));
    } else {
      x = s * CX;
      z = CHAN;
    }
    const end = (e, o) => (e.nz > 0
      ? [e.p, o, [s * SIDE, o[1], o[2]], [s * SIDE, o[1], z], [x, o[1], z]]
      : [e.p, o, [o[0], o[1], z], [x, o[1], z]]);
    left = end(a, ao);
    right = end(b, bo).reverse();
  }
  return { left, right, x, z, flip };
}

export const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
export function polyLength(poly) {
  let L = 0;
  for (let k = 1; k < poly.length; k++) L += dist(poly[k], poly[k - 1]);
  return L;
}

/** Benoetigte Kabellaenge (m) zwischen zwei Ports im selben Rack, auf 1 cm aufgerundet */
export function rackNeed(a, b, pdu = null, power = false) {
  const path = rackPath(a, b, pdu, power);
  if (!path) return null;
  const { left, right } = path;
  return Math.ceil(polyLength([...left, ...right]) * 100) / 100;
}

/**
 * Lage eines Ports im Rack aus dem Kern-Zustand. dev: Kern-Geraete-ID, port: Port-ID. rows: manifest.devices,
 * placed: Kern-Einbauten, kit: Map Vorlage -> Spezifikation. -> { rack, p, nz, pdu } oder null (nicht in einem Rack,
 * Vorlage unbekannt, Port zeigt nicht nach vorn/hinten).
 */
export function portInRack(dev, port, { rows, placed, kit }) {
  const row = rows.find((d) => d.id === dev);
  if (!row) return null;
  const m = /^r\d+_(pdu_0u_[LR])$/.exec(row.node ?? '');
  let p, rack;
  if (m) {
    rack = row.rack;
    const q = portOf(`kit_rack_${m[1]}`, port);
    if (!q || !rack?.startsWith('rack_')) return null;
    p = q.p;
    if (Math.abs(q.n[2]) < 0.9) return null;
    return { rack, p, nz: Math.sign(q.n[2]), pdu: true };
  }
  const e = placed.find((x) => x.ids?.includes(dev));
  if (!e?.rack?.startsWith('rack_') || !e.u) return null;
  const q = portOf(e.vorlage, port);
  const frame = placed.find((x) => x.node === e.rack);
  const spec = frame ? kit.get(frame.vorlage) : null;
  if (!q || !spec?.mount_gltf || Math.abs(q.n[2]) < 0.9) return null;
  const [mx, my, mz] = spec.mount_gltf;
  rack = e.rack;
  p = [q.p[0] + mx, q.p[1] + my + (e.u - 1) * spec.u, q.p[2] + mz];
  return { rack, p, nz: Math.sign(q.n[2]), pdu: false };
}

/** Benoetigte Laenge eines Kabels zwischen zwei Port-Refs (sw1/01) oder null (nicht beide im selben Rack) */
export function needFor(refA, refB, ctx) {
  const [da, pa] = refA.split('/');
  const [db, pb] = refB.split('/');
  const a = portInRack(da, pa, ctx), b = portInRack(db, pb, ctx);
  if (!a || !b || a.rack !== b.rack) return null;
  return rackNeed(a, b, a.pdu ? 'a' : b.pdu ? 'b' : null, /^psu/.test(pa) || /^psu/.test(pb));
}
