import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describePort } from './interact.js';
import { Rope, CableField } from './rope.js';
import { RACK_TAUT, polyLength, rackNeed, rackPath } from './rackweg.js';
import { musterUv, instanzen, freigeben, verteilen } from './kabelteile.js';

// Kabelziehen (KONZEPT Kap. 4): E auf Port A -> Vorschau folgt der Hand -> E auf Port B.
// "Gequantelt": Laenge rastet auf Standard-Patchkabel ein, der Durchhang wird so bestimmt,
// dass die Kurve genau diese Laenge hat (Realismus-Regel 5: CatmullRom + Durchhang, nie straff).
// (Ein 1-cm-Raster des Durchhang-Punkts machte die Laenge sprunghaft - bei 0.25 m bis 8 % daneben,
// deshalb quantisiert nur die Laenge.) Alle verlegten Kabel = EINE Mesh (1 Draw Call).

export const LENGTHS = [0.25, 0.5, 1, 1.5, 2, 3, 5]; // m, Patchkabel
const RADIUS = 0.0029; // Cat6-Patchkabel ~5.8 mm
const PLUG = { w: 0.0115, h: 0.0082, d: 0.022 }; // RJ45-Stecker
const STRAIGHT = 0.06; // m gerader Auslauf vor dem Port (Stecker + Knickschutz)
const CLASS = { rj45: 'copper', keystone: 'copper', sfp: 'sfp', console: 'console', power: 'power' };
const CLASS_LABEL = { copper: 'Kupfer (RJ45)', sfp: 'SFP+ (Glasfaser)', console: 'Konsole', power: 'Strom (C13/C14)' };
const COLORS = [0x1f5fd1, 0xe0b21a, 0x8a8f96, 0xd23a2a, 0x2e9b46];
// Kollision (Kabel durch Geraete): Kurve alle ~1 cm abtasten gegen Geraete-Huellen (AABB, um
// Kabelradius + Spiel erweitert) und den Boden; der gerade Auslauf am Port ist ausgenommen.
// Ausweichen: Woelbung nach vorn (vor die Rackfront) schrittweise erhoehen, Durchhang je
// Schritt neu loesen (Laenge bleibt Standard); reicht das nicht -> naechste Standardlaenge.
const CLEARANCE = RADIUS + 0.002;
export const ROPE_TOUCH = RADIUS; // Sicherheitsnetz Seil: Kabeloberflaeche beruehrt, dringt nicht ein
const FLOOR_Y = 0.0;
// Boden als Huelle nur fuer die Startform des Seils (analytische Kurven duerfen hindurch, _supported legt sie auf)
const FLOOR_HULL = { name: 'boden', box: new THREE.Box3(new THREE.Vector3(-1e3, FLOOR_Y - 10, -1e3), new THREE.Vector3(1e3, FLOOR_Y, 1e3)) };
const END_SKIP = 0.05; // m Bogenlaenge an jedem Ende ohne Pruefung (Stecker sitzt am Geraet)
const OUT_STEPS = Array.from({ length: 16 }, (_, k) => k * 0.02); // 0 .. 0.30 m zusaetzlich
// Kabelbinder (Regel 5): alle ~30 cm, nicht naeher als 8 cm an einem Stecker
const TIE_PITCH = 0.3;
const TIE_END = 0.08;

/**
 * Feiner Stecker (HD) im Steckerraum von PLUG: x = Breite, y = Hoehe, +z = vom Geraet weg. Die Farbe steckt in Vertexfarben (_colored laesst
 * vorhandene stehen): Kupfer = klarer RJ45 mit Rastnase und Kontakten, SFP = LC-Duplex, Strom = schwarzer Kaltgeraetestecker.
 */
export function finePlug(p) {
  const box = (w, h, d, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
  const boot = (r0, r1, len, z, hex) => paint(new THREE.CylinderGeometry(r1, r0, len, 14).rotateX(Math.PI / 2).translate(0, 0, z), hex);
  const d = PLUG.d, back = d / 2;
  if (p.cls === 'power') {
    return mergeGeometries([box(0.0150, 0.0105, d, 0, 0, 0, 0x17181a), box(0.0120, 0.0085, 0.008, 0, 0, back + 0.004, 0x17181a), boot(0.0046, 0.0035, 0.014, back + 0.014, 0x202124)]);
  }
  if (p.cls === 'sfp') {
    const one = (x) => [box(0.0045, 0.0058, d, x, 0, 0, 0x2c7fb8), box(0.0026, 0.0009, d * 0.55, x, 0.0036, 0.002, 0x2c7fb8), box(0.0030, 0.0040, 0.006, x, 0, back + 0.003, 0xe8ebee)];
    return mergeGeometries([...one(-0.0031), ...one(0.0031), boot(0.0042, 0.0034, 0.012, back + 0.011, 0xe8ebee)]);
  }
  const n = /switch\w*_port_(\d+)$/.exec(p.name ?? '')?.[1]; // Rastnase: untere Reihe am Switch unten, sonst oben
  const up = n && n <= 24 && n % 2 === 0 ? -1 : 1;
  const parts = [box(0.0112, 0.0078, d, 0, 0, 0, 0xc3cbd2), box(0.0040, 0.0010, d * 0.62, 0, up * (PLUG.h / 2 + 0.0009), 0.001, 0xd5dbe0),
    box(0.0092, 0.0012, 0.0050, 0, -up * (PLUG.h / 2 + 0.0001), -d / 2 + 0.0034, 0xb88a2c), boot(0.0044, 0.0034, 0.016, back + 0.008, 0x3a3f45)];
  return mergeGeometries(parts);
}
/** Lage des feinen Steckers: aufrecht (die Spalten der Port-Matrix sind nach Groesse sortiert, nicht nach oben); Strom dreht mit der Dose */
/** HD-Detailstufe der Stecker: naeher als das fein (Steckabstand 40 cm, Nahsicht am Rack) */
export const LOD_M = 1.0;

/** Lage des feinen Steckers (alt) */
export function plugMatrix(p) {
  const z = p.normal.clone().normalize();
  let y = Math.abs(z.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  let x = new THREE.Vector3().crossVectors(y, z).normalize();
  y = new THREE.Vector3().crossVectors(z, x);
  const span = (axis) => [0, 1].reduce((s, i) => s + Math.abs(new THREE.Vector3().setFromMatrixColumn(p.basis, i).dot(axis)), 0);
  if (p.cls === 'power' && span(y) > span(x)) [x, y] = [y, x.negate()];
  // Kupfer steckt 10 mm in der echten Buchse; SFP sitzt im Modul, Strom in der Dose
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p.pos.clone().addScaledVector(z, PLUG.d / 2 - (p.cls === 'sfp' ? 0.002 : 0.010)));
}
function paint(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

function curveFor(pA, nA, pB, nB, sag, extraOut = 0) {
  const up = new THREE.Vector3(0, 1, 0);
  const a1 = pA.clone().addScaledVector(nA, STRAIGHT * 0.5);
  const a2 = pA.clone().addScaledVector(nA, STRAIGHT);
  const b1 = pB.clone().addScaledVector(nB, STRAIGHT * 0.5);
  const b2 = pB.clone().addScaledVector(nB, STRAIGHT);
  const out = nA.clone().add(nB);
  if (out.lengthSq() < 1e-6) out.copy(nA);
  out.normalize();
  const m = a2.clone().add(b2).multiplyScalar(0.5).addScaledVector(up, -sag)
    .addScaledVector(out, sag * 0.35 + extraOut);
  return new THREE.CatmullRomCurve3([pA, a1, a2, m, b2, b1, pB], false, 'centripetal');
}

/** Kollision 3: Kabel unter Zug = kaum Durchhang (kuerzester Weg ueber 92 % der Kabellaenge). Stromkabel ausgenommen. */
export const TAUT = 0.92;
export const taut = (r) => !!r && !r.blocked && r.minLen > 0 && r.minLen / r.length > (r.rack ? RACK_TAUT : TAUT); // im Kabelkanal: Kern rechnet gleich

/** Durchhang so loesen, dass die Kurve `length` lang ist. null = zu kurz fuer diese Form. */
// Performance (Levelstart: ~60 % der Kabelzeit lag hier): Bisektion bis 0.5 mm statt 24 Schritte (~0.1 um),
// Laenge mit 50 statt 200 Stuetzstellen (Sehnenfehler < 0.2 %, Test erlaubt 1 %).
const SAG_TOL = 0.0005;
const SAG_DIVISIONS = 50;
function solveSag(pA, nA, pB, nB, length, extraOut) {
  const lenAt = (sag) => {
    const c = curveFor(pA, nA, pB, nB, sag, extraOut);
    c.arcLengthDivisions = SAG_DIVISIONS;
    return c.getLength();
  };
  if (lenAt(0) > length) return null;
  let lo = 0;
  let hi = length / 2;
  while (hi - lo > SAG_TOL) {
    const mid = (lo + hi) / 2;
    if (lenAt(mid) < length) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Plan v7 Ebene 2: Rack-Gehaeuse als HOHLER Koerper (Front und Rueckseite offen). Masse aus
// blender/lib/devices.py build_rack_42he, glTF-Koordinaten des Racks: Ursprung Boden/Frontmitte,
// x quer (+-0.3), y hoch, z nach hinten negativ (0 .. -1.2, Plan v11). Duenne Bleche als mind. 2 cm dicke
// Platte nach innen (Seilpunkte liegen bis ~6 cm auseinander). Seitenwand innen erst ab 0.28:
// die 0U-PDU sitzt bei x = 0.273 (Stecker bleiben frei).
const RACK_W = 0.3, RACK_D = 1.2, RACK_H = 2.0;
// Dachschlitz ueber der senkrechten Kabelfuehrung (devices.py: Schiene 0.84 + CM_Y0/CM_Y1 -+5 mm, Buerste x +-0.225)
const SLOT_X = 0.225, SLOT_Z0 = -0.965, SLOT_Z1 = -0.885;
// Teile ueberlappen sich nicht (Wand ueber dem Sockel und unter dem Dach, Pfosten nur bis zur Wand):
// an ueberlappenden Ecken schiebt das Seil Punkte abwechselnd durch zwei Flaechen hinaus und kommt nie zur Ruhe.
const RACK_PARTS = [
  // [name, x0, x1, y0, y1, z0, z1]
  ['wand_L', -RACK_W - 0.0015, -0.28, 0.085, 1.96, -RACK_D, 0],
  ['wand_R', 0.28, RACK_W + 0.0015, 0.085, 1.96, -RACK_D, 0],
  ['pfosten_VL', -0.28, -0.26, 0.085, 1.96, -0.04, 0],
  ['pfosten_VR', 0.26, 0.28, 0.085, 1.96, -0.04, 0],
  ['pfosten_HL', -0.28, -0.26, 0.085, 1.96, -RACK_D, -RACK_D + 0.04],
  ['pfosten_HR', 0.26, 0.28, 0.085, 1.96, -RACK_D, -RACK_D + 0.04],
  ['sockel', -RACK_W - 0.0015, RACK_W + 0.0015, 0.0, 0.085, -RACK_D, 0],
  // Dach mit Dachschlitz (Buerstenleiste) als Loch: 4 Platten
  ['dach_vorn', -RACK_W - 0.0015, RACK_W + 0.0015, 1.96, RACK_H + 0.0015, SLOT_Z1, 0],
  ['dach_hinten', -RACK_W - 0.0015, RACK_W + 0.0015, 1.96, RACK_H + 0.0015, -RACK_D, SLOT_Z0],
  ['dach_L', -RACK_W - 0.0015, -SLOT_X, 1.96, RACK_H + 0.0015, SLOT_Z0, SLOT_Z1],
  ['dach_R', SLOT_X, RACK_W + 0.0015, 1.96, RACK_H + 0.0015, SLOT_Z0, SLOT_Z1],
];

/**
 * Kollider der Rack-Gehaeuse. frames: [{ name, matrix }] (Weltmatrix des Racks, Ursprung wie oben).
 * Rueckgabe wie deviceHulls ({ name, box = Welt-AABB fuer Broadphase }) plus local/inv/mat (OBB).
 */
export function rackWalls(frames) {
  const out = [];
  for (const { name, matrix } of frames) {
    const mat = matrix.clone();
    const inv = mat.clone().invert();
    for (const [part, x0, x1, y0, y1, z0, z1] of RACK_PARTS) {
      const local = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
      out.push({ name: `${name}_${part}`, local, inv, mat, box: local.clone().applyMatrix4(mat) });
    }
  }
  return out;
}

const _lp = new THREE.Vector3();
/** Punkt in Huelle (AABB oder OBB mit local/inv), um c erweitert? */
export function inCollider(p, h, c) {
  let q = p, b = h.box;
  if (h.inv) {
    q = _lp.copy(p).applyMatrix4(h.inv);
    b = h.local;
  }
  return q.x > b.min.x - c && q.x < b.max.x + c && q.y > b.min.y - c && q.y < b.max.y + c && q.z > b.min.z - c && q.z < b.max.z + c;
}

/** Erster Kollisionspunkt der Kurve mit Huellen/Boden oder null. */
export function cableCollision(curve, hulls, clearance = CLEARANCE) {
  const len = curve.getLength();
  const n = Math.max(8, Math.ceil(len / 0.01));
  const pts = curve.getSpacedPoints(n);
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * len;
    if (s < END_SKIP || s > len - END_SKIP) continue;
    const p = pts[i];
    // Boden ist KEIN Hindernis: ueberschuessiges Kabel liegt auf (siehe CableManager._supported)
    for (const h of hulls) {
      if (inCollider(p, h, clearance)) return { point: p, hull: h.name };
    }
  }
  return null;
}

/**
 * Kabelweg A -> B mit Standardlaenge, Durchhang und ohne Geraete-Durchdringung.
 * hulls: [{ name, box: THREE.Box3 }]. Rueckgabe { curve, length, sag, out, minLen } oder
 * { blocked: true, reason } (zu weit / kein freier Weg).
 */
export function routeCable(pA, nA, pB, nB, hulls = [], lengths = LENGTHS) {
  const minLen = curveFor(pA, nA, pB, nB, 0).getLength();
  let lastHit = null;
  // Kollision 3: zuerst nur Laengen mit Durchhang (nicht unter Zug), dann auch knappe
  const slack = lengths.filter((l) => l >= minLen / TAUT);
  for (const length of [...slack, ...lengths.filter((l) => !slack.includes(l))]) {
    if (length < minLen * 1.02) continue;
    for (const extra of OUT_STEPS) {
      const sag = solveSag(pA, nA, pB, nB, length, extra);
      if (sag === null) break; // noch mehr Woelbung macht es nur laenger
      const curve = curveFor(pA, nA, pB, nB, sag, extra);
      const hit = cableCollision(curve, hulls);
      if (!hit) return { curve, length, sag, out: extra, minLen };
      lastHit = hit;
    }
  }
  if (!lengths.length) return { blocked: true, reason: 'kein Kabel im Inventar' };
  if (minLen * 1.02 > lengths.at(-1)) {
    return { blocked: true, reason: lengths === LENGTHS ? 'zu weit (max. 5 m)' : `kein passendes Kabel im Inventar (braucht > ${lengths.at(-1)} m)` };
  }
  return { blocked: true, reason: `kein freier Weg (${lastHit?.hull ?? '?'} im Weg)` };
}

/**
 * Plan v7 Ebene 3: freie Startform fuer das Seil (rope.js waechst daraus auf `length`). Das Seil darf nie in
 * oder unter einem Hindernis starten - sonst liegt es danach auf beiden Seiten einer Wand/Tischplatte.
 * 1. kuerzester freier analytischer Weg ueber dem Boden; 2. Bogen: gerader Auslauf, hoch, hinueber, hinunter
 * (Stecker auf dem Tisch -> ueber die Kante). Rueckgabe Kurve oder null.
 */
export function ropeStart(pA, nA, pB, nB, length, obstacles, back = null) {
  const solid = [...obstacles, FLOOR_HULL];
  // Notebook-Ports seitlich: der Weg zum Nachbargeraet fuehrt um das Geraet herum, bevorzugt hinten (User 2026-12-02)
  if (back) {
    const around = aroundCurve(pA, nA, pB, nB, length, obstacles, back, solid);
    if (around) return around;
  }
  const r = routeCable(pA, nA, pB, nB, solid, [...LENGTHS.filter((l) => l < length), length]);
  if (!r.blocked) return r.curve;
  const a2 = pA.clone().addScaledVector(nA, STRAIGHT), b2 = pB.clone().addScaledVector(nB, STRAIGHT);
  // erst weiter vom Port weg (aus dem Rack-Rahmen heraus), dann hoch - sonst geht der Bogen durch die Seitenwand
  for (const out of [0, 0.15, 0.3]) {
    // +3 cm: die Kurve steigt nach dem Auslauf leicht an, statt auf einer Tischplatte durchzuhaengen
    const lift = out ? 0.03 : 0;
    const a3 = pA.clone().addScaledVector(nA, STRAIGHT + out).setY(pA.y + nA.y * (STRAIGHT + out) + lift);
    const b3 = pB.clone().addScaledVector(nB, STRAIGHT + out).setY(pB.y + nB.y * (STRAIGHT + out) + lift);
    for (const h of [0.05, 0.1, 0.2, 0.4]) {
      const y = Math.max(a3.y, b3.y) + h;
      const pts = [pA, pA.clone().addScaledVector(nA, STRAIGHT * 0.5), a2, ...(out ? [a3] : []), new THREE.Vector3(a3.x, y, a3.z),
        new THREE.Vector3(b3.x, y, b3.z), ...(out ? [b3] : []), b2, pB.clone().addScaledVector(nB, STRAIGHT * 0.5), pB];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      // Kabelradius genuegt: den Abstand stellt das Seil selbst her (Notebook-Port liegt nur 9 mm ueber der Platte)
      if (curve.getLength() <= length && !cableCollision(curve, solid, ROPE_TOUCH)) return curve;
    }
  }
  return null;
}

/**
 * Umweg in Port-Hoehe: Auslauf, dann seitlich hinter (back) bzw. vor (-back) die Geraete an den Ports, hinueber, zurueck.
 * Nur wenn der gerade Weg versperrt ist. Hinten zuerst; vorne nur, wenn das Kabel fuer hinten zu kurz ist.
 */
export function aroundCurve(pA, nA, pB, nB, length, obstacles, back, solid) {
  const straight = new THREE.CatmullRomCurve3([pA, pA.clone().addScaledVector(nA, STRAIGHT), pB.clone().addScaledVector(nB, STRAIGHT), pB]);
  if (!cableCollision(straight, solid, ROPE_TOUCH)) return null;
  const a2 = pA.clone().addScaledVector(nA, STRAIGHT), b2 = pB.clone().addScaledVector(nB, STRAIGHT);
  // nur Geraete-Huellen (r1_/b1_/t1_), nicht Waende/Raum-Hindernisse, die den Port auch enthalten koennen
  const at = (p) => obstacles.filter((o) => DEVICE_HULL.test(o.name ?? '') && o.box.clone().expandByScalar(0.02).containsPoint(p));
  const own = [...at(pA), ...at(pB)];
  if (!own.length) return null;
  for (const dir of [back, back.clone().negate()]) {
    // so weit hinaus, dass das Kabel hinter allen Geraeten an den Ports vorbeigeht (+3 cm)
    let reach = -Infinity;
    for (const o of own) {
      const b = o.box ?? o;
      for (const x of [b.min.x, b.max.x]) for (const z of [b.min.z, b.max.z]) reach = Math.max(reach, x * dir.x + z * dir.z);
    }
    for (const extra of [0.03, 0.06]) {
      const ka = reach + extra - (a2.x * dir.x + a2.z * dir.z), kb = reach + extra - (b2.x * dir.x + b2.z * dir.z);
      const lift = 0.004; // knapp ueber der Platte, das Seil legt sich selbst ab
      const a3 = a2.clone().addScaledVector(dir, ka).setY(a2.y + lift), b3 = b2.clone().addScaledVector(dir, kb).setY(b2.y + lift);
      const pts = [pA, pA.clone().addScaledVector(nA, STRAIGHT * 0.5), a2, a2.clone().lerp(a3, 0.5), a3, b3, b2.clone().lerp(b3, 0.5), b2,
        pB.clone().addScaledVector(nB, STRAIGHT * 0.5), pB];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      if (curve.getLength() <= length && !cableCollision(curve, solid, ROPE_TOUCH)) return curve;
    }
  }
  return null;
}

// Kabelfuehrung im Rack (2026-12-08): Weg und Laenge aus rackweg.js (gleiche Rechnung wie Kern und Kabelordnung),
// hier nur gezeichnet - Ecken abgerundet, Ueberlaenge als Serviceschlaufe unten im Kanal (zweiter Strang 1.2 cm daneben).
const RK_FILLET = 0.03;
const RK_FLOOR = 0.12; // ueber dem Sockel (0.085) plus Kabel

/** Ecken einer Polylinie abrunden (Punkte vor/nach jeder Ecke) -> CatmullRom-Kurve */
const PDU_DROP = 0.08; // m: Stromkabel an der 0U-PDU biegt so weit unter der Dose nach vorn ab

function filletCurve(poly) {
  const pts = [poly[0]];
  for (let k = 1; k < poly.length - 1; k++) {
    const a = poly[k - 1], c = poly[k], b = poly[k + 1];
    const ra = Math.min(RK_FILLET, c.distanceTo(a) / 2), rb = Math.min(RK_FILLET, c.distanceTo(b) / 2);
    const ua = a.clone().sub(c).normalize(), ub = b.clone().sub(c).normalize();
    if (ua.dot(ub) < -0.999) { pts.push(c); continue; } // gerade weiter
    pts.push(c.clone().addScaledVector(ua, ra), c.clone().addScaledVector(ua, ra * 0.3).addScaledVector(ub, rb * 0.3), c.clone().addScaledVector(ub, rb));
  }
  pts.push(poly.at(-1));
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

/** Punkte, die naeher als 5 mm am Vorgaenger liegen, weglassen (Kurve braucht verschiedene Punkte) */
function dedupe(poly) {
  const out = [];
  for (const p of poly) if (!out.length || out.at(-1).distanceTo(p) > 0.005) out.push(p);
  return out;
}

/**
 * Weg eines Kabels zwischen zwei Ports im selben Rack (Welt-Koordinaten rein und raus, rackMat = Weltmatrix des Racks).
 * pdu: 'a' | 'b' | null (welches Ende an der Steckdosenleiste steckt), length: Kabellaenge (Serviceschlaufe).
 * -> CatmullRom-Kurve oder null (Port zeigt nicht nach vorn/hinten).
 */
export function rackRoute(pA, nA, pB, nB, rackMat, { pdu = null, length = null, power = false } = {}) {
  const inv = rackMat.clone().invert();
  const end = (p, n) => {
    const q = p.clone().applyMatrix4(inv), d = n.clone().transformDirection(inv);
    return Math.abs(d.z) < 0.9 ? null : { p: [q.x, q.y, q.z], nz: Math.sign(d.z) };
  };
  const a = end(pA, nA), b = end(pB, nB);
  if (!a || !b) return null;
  const V = (q) => new THREE.Vector3(q[0], q[1], q[2]);
  const path = rackPath(a, b, pdu, power);
  if (!path) return null; // vorne-vorne: wie bisher vor den Geraeten
  const left = path.left.map(V);
  let right = path.right.map(V);
  const { x, z } = path;
  if (pdu && right.length === 4) {
    // Nur Zeichnung (Laenge im Kern bleibt rackPath): Die Dose zeigt nach hinten, das Kabel kommt von vorn. Statt einer
    // 4 cm schmalen Haarnadel neben der PDU (sah aus wie ein Knick) hinter der PDU schraeg nach unten innen und
    // PDU_DROP tiefer nach vorn in die Strom-Gasse.
    const [, , back, plug] = right, y = back.y - PDU_DROP;
    right = [new THREE.Vector3(x, y, z), new THREE.Vector3(x, y, back.z - 0.02), back, plug];
  }
  const extra = length ? length - polyLength([...path.left, ...path.right]) : 0;
  let mid = [];
  if (extra > 0.04) {
    const top = Math.min(left.at(-1).y, right[0].y);
    const low = Math.max(RK_FLOOR, top - extra / 2);
    const dz = z > -0.5 ? -0.012 : 0.012;
    mid = [new THREE.Vector3(x, low + 0.02, z), new THREE.Vector3(x, low, z + dz / 2), new THREE.Vector3(x, low + 0.02, z + dz),
      new THREE.Vector3(x, right[0].y, z + dz)];
    right = [right[0].clone().setZ(z + dz), ...right.slice(1)];
  }
  let poly = dedupe([...left, ...mid, ...right]);
  if (path.flip) poly = poly.reverse();
  return filletCurve(poly.map((p) => p.applyMatrix4(rackMat)));
}

/** Kabelbinder-Positionen (Punkt + Tangente) alle TIE_PITCH entlang der Kurve. */
export function tiePositions(curve) {
  const len = curve.getLength();
  const out = [];
  for (let s = TIE_PITCH; s < len - TIE_END + 1e-6; s += TIE_PITCH) {
    if (s < TIE_END) continue;
    const u = s / len;
    out.push({ point: curve.getPointAt(u), tangent: curve.getTangentAt(u) });
  }
  return out;
}

/**
 * Einzelteile eines zusammengefassten Meshes als Boxen (Welt): Zusammenhangskomponenten ueber die Dreiecke,
 * Ecken an gleicher Position gelten als verbunden (Kanten mit getrennten Normalen/UVs). Ein Tischgestell
 * aus Beinen und Zargen wird so zu Bein-Boxen statt einer Box um den ganzen Tisch.
 */
export function componentBoxes(mesh) {
  const g = mesh.geometry, pos = g.attributes.position, n = pos.count;
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
  const byKey = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    if (byKey.has(k)) join(byKey.get(k), i); else byKey.set(k, i);
  }
  const idx = g.index;
  if (idx) for (let t = 0; t < idx.count; t += 3) { join(idx.getX(t), idx.getX(t + 1)); join(idx.getX(t), idx.getX(t + 2)); }
  else for (let t = 0; t < n; t += 3) { join(t, t + 1); join(t, t + 2); }
  mesh.updateWorldMatrix(true, false);
  const boxes = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!boxes.has(r)) boxes.set(r, new THREE.Box3());
    boxes.get(r).expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
  }
  return [...boxes.values()];
}

const SHELL_T = 0.2; // m Wand-/Glas-Platte ausserhalb der Bodenflaeche (duenne Hindernisse sind mind. 2 cm)
const ROOM_PROPS = ['service_pole', 'fire_extinguisher', 'wall_display']; // in Kabelreichweite, feste Lage

/**
 * Plan v7 Ebene 1: feste Raum-Hindernisse fuers Seil (vor dem Buendeln, Original-Meshes). Waende + Glasfront
 * aus der Bodenflaeche, Tischgestelle in Einzelteilen, Alltagsobjekte in Reichweite. Nicht dabei: Gitterrinnen
 * und Abgangskaesten (ab 2.29 m, Patchkabel haengen tiefer), Bodendurchfuehrungen (unter dem Rack-Sockel,
 * nur Trunks), Stuhl (rollt). Rueckgabe [{ name, box }].
 */
export function roomObstacles(root) {
  root.updateMatrixWorld(true);
  const out = [];
  const floor = root.getObjectByName('floor_tiles');
  if (floor) {
    const f = new THREE.Box3().setFromObject(floor);
    const ceil = root.getObjectByName('ceiling');
    const top = ceil ? new THREE.Box3().setFromObject(ceil).max.y : 3;
    const T = SHELL_T, y0 = f.max.y - T;
    const slab = (name, x0, x1, z0, z1) => out.push({ name, box: new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, top, z1)) });
    slab('wand_links', f.min.x - T, f.min.x, f.min.z - T, f.max.z + T);
    slab('wand_rechts', f.max.x, f.max.x + T, f.min.z - T, f.max.z + T);
    slab('wand_tuer', f.min.x - T, f.max.x + T, f.max.z, f.max.z + T);
    slab('glasfront', f.min.x - T, f.max.x + T, f.min.z - T, f.min.z);
  }
  root.traverse((o) => {
    if (!/^desk_\d+_frame$/.test(o.name)) return;
    o.traverse((m) => { if (m.isMesh) for (const [k, box] of componentBoxes(m).entries()) out.push({ name: `${o.name}_${k}`, box }); });
  });
  for (const name of ROOM_PROPS) {
    const o = root.getObjectByName(name);
    if (o) out.push({ name, box: new THREE.Box3().setFromObject(o) });
  }
  return out;
}

/**
 * Plan v7 Stolperfalle: Kabel, die im Gehbereich auf dem Boden liegen. Gehbereich = Bodenflaeche ohne
 * Wandstreifen (WALL_EDGE), ohne Rack-Grundrisse und ohne den Bereich unter/vor dem Tisch (keepOut, XZ-Rechtecke
 * { x0, x1, z0, z1 }). "Liegt" = Kabelachse tiefer als TRIP_Y. Stolperfalle ab TRIP_MIN Laenge am Stueck.
 * zones: { bounds: Box3 (Boden), keepOut: [...] }. Rueckgabe [{ cable, point, length }] (point = Mitte des Stuecks).
 * Nur Anzeige/Hinweis, keine Spielregel im Kern -> im Team darf es je Rechner minimal abweichen.
 */
export const TRIP_Y = 0.02;
export const TRIP_MIN = 0.05;
const WALL_EDGE = 0.15;
export function tripHazards(cables, { bounds, keepOut = [] }) {
  const out = [];
  const inside = (p) => p.x > bounds.min.x + WALL_EDGE && p.x < bounds.max.x - WALL_EDGE && p.z > bounds.min.z + WALL_EDGE && p.z < bounds.max.z - WALL_EDGE
    && !keepOut.some((r) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1);
  for (const c of cables) {
    const L = c.curve.getLength();
    const n = Math.max(8, Math.ceil(L / 0.01));
    const pts = c.curve.getSpacedPoints(n);
    let run = [], best = null;
    const flush = () => {
      if (run.length && (run.length - 1) * (L / n) >= TRIP_MIN && (!best || run.length > best.length)) best = run;
      run = [];
    };
    for (const p of pts) { if (p.y < bounds.max.y + TRIP_Y && inside(p)) run.push(p); else flush(); }
    flush();
    // pts: Punkte am Boden alle ~5 cm (Kollision 2: darueber stolpert man)
    if (best) out.push({ cable: c, point: best[best.length >> 1].clone(), length: +((best.length - 1) * (L / n)).toFixed(2), pts: best.filter((_, k) => k % 5 === 0).map((p) => p.clone()) });
  }
  return out;
}

/** Geraete-Huellen aus dem Raum-GLB (vor dem Buendeln, Original-Meshes). */
const DEVICE_HULL = /^([rbt]\d+_|rack_\d+_blank_)/; // r3_ = Rack 3, b1_ = Gestell auf dem Pult, t1_ = Notebook auf Tisch 1
export function deviceHulls(root) {
  const byDev = new Map();
  // Geraet = HOECHSTER Vorfahre mit Geraete-Praefix (flach: Gruppe r1_switch_U41 -> Primitive
  // r1_switch_U41_1..; roh: rack_1 > r1_switch_U41). rack_1 selbst (Gehaeuse) ist keine Huelle.
  const devRe = DEVICE_HULL;
  const screens = new Map();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    let dev = null;
    for (let q = o; q; q = q.parent) if (devRe.test(q.name)) dev = q.name;
    if (!dev) return;
    const box = new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.matrixWorld);
    // Bildschirm (auch als Overlay markiert) nur fuer die Richtung «hinten»
    for (let q = o; q && q.name !== dev; q = q.parent) {
      if (q.name === `${dev}_screen`) { (screens.get(dev) ?? screens.set(dev, new THREE.Box3()).get(dev)).union(box); break; }
    }
    if (o.userData.leyonet_overlay) return;
    if (!byDev.has(dev)) byDev.set(dev, new THREE.Box3());
    byDev.get(dev).union(box);
  });
  // Notebook: der aufgeklappte Bildschirm steht hinten -> Richtung «hinten» (waagrecht) fuer die Kabelfuehrung
  return [...byDev].map(([name, box]) => {
    const s = screens.get(name)?.getCenter(new THREE.Vector3());
    const back = s ? s.sub(box.getCenter(new THREE.Vector3())).setY(0) : null;
    return back && back.lengthSq() > 1e-6 ? { name, box, back: back.normalize() } : { name, box };
  });
}

export class CableManager {
  constructor({ scene, batch, getHand, hulls = [], supports = [], physics = false, fixed = [] }) {
    // Spike 1 (?physik=1): Kabel haengen per Verlet-Seil (rope.js) statt analytischer Kurve
    this.physics = physics;
    this.fixed = fixed; // Plan v7 Ebene 1: Raum-Hindernisse (roomObstacles), nur Kabelphysik
    this._ropes = new Map(); // "A|B|Laenge|Woelbung" -> { sig, curve } (ausgehaengt, einmal pro Kabel + Nachbarn)
    this._ver = new Map(); // Ebene 4: Version je Kabel-Schluessel (neu ausgehaengt -> darauf liegende neu)
    this._live = null; // Vorschau-Seil { rope, key }
    this._t = 0;
    this.supports = supports; // Box3 der Tischplatten
    this.walls = [];
    this._laid = null; // zuletzt verlegt (Kabel + Module), siehe applyState
    this.rev = -1; // zuletzt angewendeter Kern-Zustand
    this.manifest = null; // RoomManifest (E1), gesetzt nach hello
    this.modus = 'sandbox'; // E2
    this.catalog = [];
    this.inventory = {};
    this.awaiting = null; // K11: gesendeter link-Intent, Vorschau bleibt bis ack/reject
    this.sfp = {}; // eingesetzte SFP-Module (Kern-Zustand)
    this.sfpMesh = null;
    this.teile = null; // G07: Vorlagen aus kabel.glb (kabelteile.js), sonst die alten Quader
    this.teilGruppe = null;
    this.batch = batch;
    this.getHand = getHand;
    this.hulls = hulls;
    this._routes = new Map(); // "A|B" -> routeCable-Ergebnis (Kollisionssuche nur einmal pro Paar)
    this.cables = []; // { a, b, length, color }
    this.byPort = new Map(); // Port-Name -> Kabel
    this.pending = null; // { name, index, info }
    this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0, vertexColors: true });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.name = 'cables';
    this.mesh.frustumCulled = false;
    this.preview = new THREE.Mesh(new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ color: COLORS[0], roughness: 0.45, transparent: true, opacity: 0.75 }));
    this.preview.frustumCulled = false;
    this.preview.visible = false;
    scene.add(this.mesh, this.preview);
    this._m = new THREE.Matrix4();
    // LEDs + Kabel kommen ausschliesslich aus dem Kern-Zustand (applyState), nicht aus use()
  }

  port(index) {
    const ports = this.batch.ports;
    ports.getMatrixAt(index, this._m);
    const pos = new THREE.Vector3().setFromMatrixPosition(this._m);
    const normal = new THREE.Vector3().setFromMatrixColumn(this._m, 2).normalize();
    const name = ports.userData.names[index];
    const info = describePort(name, ports.userData.extras[index]);
    const kind = ports.userData.extras[index].leyonet_port_kind;
    return { index, name, pos, normal, info, kind, cls: CLASS[kind] ?? 'copper', basis: this._m.clone() };
  }

  /** Was passiert bei E auf `hover`? -> { action, text } (fuer den Prompt) */
  /** SFP-Modul im Einschub (Kern-Zustand) oder null */
  sfpAt(portName) {
    return this.manifest ? this.sfp[this.manifest.portRef(portName)] ?? null : null;
  }

  /** erstes SFP-Modul mit Bestand (Katalog-Reihenfolge) */
  _sfpItem() {
    return this.catalog.find((c) => c.typ === 'sfp' && (this.modus !== 'katalog' || (this.inventory[c.item] ?? 0) > 0)) ?? null;
  }

  preview_text(hover) {
    if (!hover) return null;
    const p = this.port(hover.index);
    // Plan v17 K6: Oszilloskop in der Hand - messen statt stecken
    if (this.catalog.find((c) => c.item === this.selected)?.typ === 'messgeraet') return { action: 'scope', text: 'E: Signal messen (Oszilloskop)' };
    if (this.byPort.has(p.name)) return { action: 'unplug', text: 'E: Kabel abziehen' };
    if (p.cls === 'sfp' && !this.pending) {
      const mod = this.sfpAt(p.name);
      if (!mod) {
        const it = this._sfpItem();
        return it ? { action: 'sfp_insert', item: it.item, text: `E: SFP-Modul einsetzen (${it.modul}${this.modus === 'katalog' ? `, noch ${this.inventory[it.item]}` : ''})` }
          : { action: 'invalid', text: 'leerer SFP-Einschub - SFP-Modul im Shop kaufen (B)' };
      }
      return { action: 'start', text: `SFP ${mod} — E: Glasfaser anstecken · R: Modul entfernen` };
    }
    if (!this.pending) return { action: 'start', text: 'E: Kabel anstecken' };
    if (this.pending.name === p.name) return { action: 'cancel', text: 'E: abbrechen' };
    const a = this.port(this.pending.index);
    if (a.cls !== p.cls) return { action: 'invalid', text: `passt nicht: ${CLASS_LABEL[a.cls]} -> ${CLASS_LABEL[p.cls]}` };
    const r = this.route(a, p);
    if (r.blocked) return { action: 'invalid', text: r.reason };
    if (this.modus === 'katalog') {
      const it = this.itemFor(r.length, a.cls);
      return { action: 'connect', text: `E: verbinden (${r.length} m, ${it.farbe_name ?? it.item}, noch ${this.inventory[it.item]})${taut(r) ? ' – Achtung: kaum Durchhang, Kabel unter Zug' : ''}` };
    }
    return { action: 'connect', text: `E: verbinden (${r.length} m Kabel)` };
  }

  /** E-Taste. Rueckgabe: Ereignis oder null. */
  use(hover) {
    const what = this.preview_text(hover);
    if (!what) return null;
    const p = this.port(hover.index);
    if (this.awaiting) return null; // K11: auf Antwort des Kerns warten
    if (what.action === 'sfp_insert') {
      return { action: 'intent', intent: { action: 'sfp_insert', port: this.manifest.portRef(p.name), item: what.item } };
    }
    if (what.action === 'unplug') {
      return { action: 'intent', intent: { action: 'unlink', port: this.manifest.portRef(p.name) } };
    }
    if (what.action === 'start') {
      this.pending = { name: p.name, index: p.index };
      this.preview.material.color.setHex(COLORS[this.cables.length % COLORS.length]);
      this.preview.visible = true;
      return { action: 'start', port: p.name };
    }
    if (what.action === 'cancel') {
      this.cancel();
      return { action: 'cancel' };
    }
    if (what.action === 'invalid') return { action: 'invalid', text: what.text };
    const a = this.port(this.pending.index);
    const r = this.route(a, p);
    let cable;
    if (this.modus === 'katalog') {
      const it = this.itemFor(r.length, a.cls); // E2: Artikel aus dem Inventar, Farbe/Laenge daraus
      cable = { item: it.item, length: it.laenge, color: it.farbe, ...(taut(r) ? { zug: true } : {}) };
      this.preview.material.color.set(it.farbe);
    } else {
      cable = { length: r.length, color: `#${COLORS[this.cables.length % COLORS.length].toString(16).padStart(6, '0')}` };
    }
    const intent = { action: 'link', from: this.manifest.portRef(a.name), to: this.manifest.portRef(p.name), cable };
    this.awaiting = { intent, a: a.index, b: p.index }; // K11: Vorschau bleibt bis ack/reject
    return { action: 'intent', intent };
  }

  /** K11: Antwort des Kerns auf einen gesendeten Intent -> Vorschau weg. */
  resolve(_res) {
    if (!this.awaiting) return;
    this.awaiting = null;
    this.cancel();
  }

  /** Kern-Zustand rendern (docs/SCENARIO_API.md): Kabel aus links, LEDs aus leds. */
  /** R auf einem SFP-Einschub: Modul zurueck ins Inventar (Kern lehnt ab, solange ein Kabel steckt). */
  removeSfp(hover) {
    if (!hover || this.awaiting) return null;
    const p = this.port(hover.index);
    if (p.cls !== 'sfp' || !this.sfpAt(p.name)) return null;
    return { action: 'intent', intent: { action: 'sfp_remove', port: this.manifest.portRef(p.name) } };
  }

  /** Eingesetzte SFP-Module als kleine Einschuebe (eine InstancedMesh, Farbe = Modul-Lasche). */
  _rebuildSfp() {
    const names = this.batch.ports.userData.names;
    const list = Object.entries(this.sfp).map(([ref, mod]) => ({ i: names.indexOf(this.manifest.portNode(ref)), mod }))
      .filter((x) => x.i >= 0);
    if (this.sfpMesh) {
      this.sfpMesh.removeFromParent();
      this.sfpMesh.dispose();
      this.sfpMesh = null;
    }
    freigeben(this.sfpTeile);
    this.sfpTeile = null;
    if (!list.length) return;
    if (this.teile) { // G07: Modul mit Zugbuegel in Modulfarbe, Ursprung an der Kaefigkante
      const liste = list.map(({ i, mod }) => {
        const p = this.port(i), m = plugMatrix(p);
        const item = this.catalog.find((c) => c.typ === 'sfp' && c.modul === mod);
        return { matrix: m.setPosition(p.pos), color: new THREE.Color(item?.farbe ?? '#9aa3ad') };
      });
      this.sfpTeile = instanzen(this.teile, 'sfp_modul', liste, 'sfp_modules');
      this.preview.parent.add(this.sfpTeile);
      return;
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.6 }), list.length);
    const m = new THREE.Matrix4();
    list.forEach(({ i, mod }, k) => {
      const p = this.port(i);
      const x = new THREE.Vector3().setFromMatrixColumn(p.basis, 0);
      const y = new THREE.Vector3().setFromMatrixColumn(p.basis, 1);
      // Modul fuellt die Oeffnung und ragt 6 mm heraus (Laschen-Farbe wie im Katalog)
      m.makeBasis(x.multiplyScalar(0.95), y.multiplyScalar(0.95), p.normal.clone().multiplyScalar(0.012))
        .setPosition(p.pos.clone().addScaledVector(p.normal, 0.0));
      mesh.setMatrixAt(k, m);
      const item = this.catalog.find((c) => c.typ === 'sfp' && c.modul === mod);
      mesh.setColorAt(k, new THREE.Color(item?.farbe ?? '#9aa3ad'));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.name = 'sfp_modules';
    this.preview.parent.add(mesh);
    this.sfpMesh = mesh;
  }

  applyState(st) {
    if (st.rev <= this.rev) return false;
    this.rev = st.rev;
    this._last = st; // fuer setPhysics (neu ablegen ohne neuen Kern-Zustand)
    // Meldung ohne neue Kabel (Betriebs-Takt, Ping, Budget): nur Lampen und Inventar - Neubau aller Kabel gab einen Haenger von ~0.1 s
    const laid = JSON.stringify([st.links, st.sfp ?? {}]);
    if (this._laid?.key === laid && this._laid.manifest === this.manifest && this._laid.trip === this.tripZones) {
      this.inventory = { ...(st.inventory ?? {}) };
      for (const [ref, state] of Object.entries(st.leds ?? {})) this.batch.setLed(this.manifest.ledNode(ref), state);
      return false;
    }
    this._laid = { key: laid, manifest: this.manifest, trip: this.tripZones };
    this.sfp = { ...(st.sfp ?? {}) };
    const names = this.batch.ports.userData.names;
    this.cables = [];
    this.byPort.clear();
    this.inventory = { ...(st.inventory ?? {}) };
    // Plan v7 Ebene 4: Kabel in Kern-Reihenfolge ablegen, jedes auf die schon liegenden (nur Physik)
    const field = this.physics ? new CableField() : null;
    const placed = [];
    for (const l of st.links) {
      const ia = names.indexOf(this.manifest.portNode(l.a));
      const ib = names.indexOf(this.manifest.portNode(l.b));
      if (ia < 0 || ib < 0) continue;
      const a = this.port(ia);
      const b = this.port(ib);
      // Form mit der Laenge des gesteckten Kabels (Kern): ein 2-m-Kabel haengt tiefer als ein 1-m-Kabel zwischen
      // denselben Ports. Ist sie nicht frei verlegbar, die naechste freie Standardlaenge darueber - NIE abhaengig
      // vom Inventar (route()): nach dem Abziehen lag sonst nur ein 2-m-Kabel im Inventar, und 0.25-m-Kabel
      // wurden als 2 m gezeichnet.
      // Kabel im selben Rack: feste Fuehrung durch Seitenspalt und Kabelkanal (nie durch Geraete)
      const rk = this._rackCurve(a, b, l.length);
      if (rk) {
        const cable = { id: l.id, a: a.name, b: b.name, length: l.length ?? rk.getLength(), color: l.color ? parseInt(l.color.slice(1), 16) : COLORS[0], curve: rk, out: 0, sag: 0, rack: true };
        if (field) field.add(rk.getSpacedPoints(Math.max(4, Math.ceil(rk.getLength() / 0.02))), RADIUS + 0.001);
        this.cables.push(cable);
        this.byPort.set(a.name, cable);
        this.byPort.set(b.name, cable);
        continue;
      }
      let r = null;
      if (l.length) {
        const key = `${a.name}|${b.name}|>=${l.length}`;
        if (!this._routes.has(key)) {
          this._routes.set(key, routeCable(a.pos, a.normal, b.pos, b.normal, this.hulls, [l.length, ...LENGTHS.filter((x) => x > l.length)]));
        }
        r = this._routes.get(key);
      }
      if (!r || r.blocked) r = this.route(a, b);
      if (r.blocked) r = routeCable(a.pos, a.normal, b.pos, b.normal); // Kern hat entschieden
      if (r.blocked) continue;
      const cable = { id: l.id, a: a.name, b: b.name, length: l.length ?? r.length,
        color: l.color ? parseInt(l.color.slice(1), 16) : COLORS[0], curve: this._hang(a, b, r, l.length, field, placed), out: +(r.out ?? 0).toFixed(2),
        sag: +r.sag.toFixed(3) };
      if (field) {
        // 2-cm-Sehnen liegen in engen Schlaufen (Radius ~5 cm) bis 1 mm innerhalb der Kurve -> Radius + 1 mm
        const pts = cable.curve.getSpacedPoints(Math.max(4, Math.ceil(cable.curve.getLength() / 0.02)));
        field.add(pts, RADIUS + 0.001);
        const key = this._ropeKey(a, b, r, l.length ?? r.length);
        placed.push({ key, ver: this._ver.get(key) ?? 0, box: new THREE.Box3().setFromPoints(pts).expandByScalar(RADIUS) });
      }
      this.cables.push(cable);
      this.byPort.set(a.name, cable);
      this.byPort.set(b.name, cable);
    }
    this._field = field; // Vorschau-Seil legt sich auch auf die liegenden Kabel
    this.trips = this.tripZones ? tripHazards(this.cables, this.tripZones) : [];
    for (const [ref, state] of Object.entries(st.leds ?? {})) this.batch.setLed(this.manifest.ledNode(ref), state);
    this._rebuildSfp();
    this._rebuild();
    return true;
  }

  /** Beide Ports im selben Rack und mindestens eins hinten (oder Strom an der PDU)? -> { a, b, pdu, frame } in Rack-Koordinaten */
  _rackEnds(a, b) {
    const ra = /^r(\d+)_/.exec(a.name)?.[1];
    if (!ra || ra !== /^r(\d+)_/.exec(b.name)?.[1]) return null;
    const frame = this.racks?.get(`rack_${ra}`);
    if (!frame) return null;
    const inv = frame.matrix.clone().invert();
    const end = (q) => {
      const p = q.pos.clone().applyMatrix4(inv), d = q.normal.clone().transformDirection(inv);
      return Math.abs(d.z) < 0.9 ? null : { p: [p.x, p.y, p.z], nz: Math.sign(d.z) };
    };
    const ea = end(a), eb = end(b);
    const pdu = /_pdu_0u_/.test(a.name) ? 'a' : /_pdu_0u_/.test(b.name) ? 'b' : null;
    if (!ea || !eb || (!pdu && ea.nz > 0 && eb.nz > 0)) return null;
    return { a: ea, b: eb, pdu, frame, power: a.cls === 'power' || b.cls === 'power' };
  }

  /** Kurve fuer ein Kabel zwischen zwei Ports desselben Racks (r8_... und r8_...) oder null */
  _rackCurve(a, b, length) {
    const ra = /^r(\d+)_/.exec(a.name)?.[1];
    if (!ra || ra !== /^r(\d+)_/.exec(b.name)?.[1]) return null;
    const f = this.racks?.get(`rack_${ra}`);
    if (!f) return null;
    const pdu = /_pdu_0u_/.test(a.name) ? 'a' : /_pdu_0u_/.test(b.name) ? 'b' : null;
    const curve = rackRoute(a.pos, a.normal, b.pos, b.normal, f.matrix, { pdu, length, power: a.cls === 'power' || b.cls === 'power' });
    if (!curve) return null;
    // Sicherheitsnetz: geht die Fuehrung doch durch ein Geraet (ungewoehnliches Geraet), bleibt der alte Weg
    const reach = new THREE.Box3().setFromPoints(curve.getSpacedPoints(16)).expandByScalar(0.05);
    const near = this.hulls.filter((h) => h.box.intersectsBox(reach));
    return cableCollision(curve, near, ROPE_TOUCH) ? null : curve;
  }

  cancel() {
    this.pending = null;
    this._live = null;
    this.preview.visible = false;
  }

  /** Grafikstufe HD: runde Kabel, Stecker mit Rastnase und Knickschutz (nur Aussehen) */
  setFine(on) { this.fine = on; }

  /** G07: Stecker, Tuellen, Binder, SFP-Module und Mantel aus kabel.glb. Danach alles neu bauen. */
  setTeile(teile, grob = null) {
    if (!teile) return;
    this.teile = teile;
    this.grob = grob; // HD: Web-Teile fuer ferne Stecker (Detailstufe), sonst null
    // Karten ins vorhandene Material uebernehmen statt es zu ersetzen: three.js sortiert Deckendes auch nach Material-ID. Ein neues
    // (spaetes) Material zeichnet die Kabel nach den Geraeten dahinter -> ~10 % Bildzeit vor dem Rack (G07-Messung).
    const m = teile.mantel;
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) this.material[k] = m[k] ?? null;
    if (m.normalMap) this.material.normalScale.copy(m.normalScale);
    this.material.color.copy(m.color);
    this.material.roughness = m.roughness;
    this.material.metalness = m.metalness;
    this.material.vertexColors = true;
    this.material.needsUpdate = true;
    this._geo = null;
    if (this.manifest) this._rebuildSfp();
    this._rebuild();
  }

  /** G07: Steckertyp nach Port-Art. Strom: C13 am Geraet, C14 an der PDU. */
  _steckerTyp(p) {
    if (p.kind === 'lc' || p.cls === 'sfp') return 'stecker_lc';
    if (p.cls === 'power') return /pdu/.test(p.name) ? 'stecker_c14' : 'stecker_c13';
    return 'stecker_rj45';
  }

  /** G07: Lage eines Steckers aus kabel.glb. Ursprung = Steckflaeche, +Z zum Kabel; Einstecktiefe laut Bericht G07. */
  _steckerMatrix(p, typ) {
    const m = plugMatrix(p);
    const x = new THREE.Vector3().setFromMatrixColumn(m, 0), y = new THREE.Vector3().setFromMatrixColumn(m, 1);
    const z = new THREE.Vector3().setFromMatrixColumn(m, 2);
    const n = /switch\w*_port_(\d+)$/.exec(p.name ?? '')?.[1]; // Rastnase: untere Switch-Reihe unten (wie finePlug)
    if (typ === 'stecker_rj45' && n && n <= 24 && n % 2 === 0) { x.negate(); y.negate(); }
    // RJ45/Konsole und Strom 10 mm in der Buchse; LC im SFP-Modul vor dem Kaefig (Spitze 9.95 mm vor der Kaefigkante), am LWL-Panel 3 mm
    const tiefe = typ === 'stecker_lc' ? (p.cls === 'sfp' ? -0.00995 : 0.003) : 0.010;
    return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p.pos.clone().addScaledVector(z, -tiefe));
  }

  _plug(p) {
    if (this.fine) return finePlug(p).applyMatrix4(plugMatrix(p));
    const g = new THREE.BoxGeometry(PLUG.w, PLUG.h, PLUG.d);
    const basis = new THREE.Matrix4();
    const x = new THREE.Vector3().setFromMatrixColumn(p.basis, 0).normalize();
    const y = new THREE.Vector3().setFromMatrixColumn(p.basis, 1).normalize();
    basis.makeBasis(x, y, p.normal).setPosition(p.pos.clone().addScaledVector(p.normal, PLUG.d * 0.5 - 0.004));
    return g.applyMatrix4(basis);
  }

  _tube(curve) {
    return this.fine ? new THREE.TubeGeometry(curve, 96, RADIUS, 12, false) : new THREE.TubeGeometry(curve, 64, RADIUS, 6, false);
  }

  _colored(g, hex) {
    if (g.attributes.color) return g; // feiner Stecker bringt seine Farben mit
    const c = new THREE.Color(hex);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  }

  /** Neues Level: alles zuruecksetzen (Kabel, Vorschau, Kern-rev). */
  reset() {
    this.rev = -1;
    this._laid = null;
    this.sfp = {};
    if (this.manifest) this._rebuildSfp(); // Module des vorigen Levels entfernen
    this.cables = [];
    this.byPort.clear();
    this.awaiting = null;
    this._routes.clear();
    this._ropes.clear();
    this.cancel();
    this._rebuild();
  }

  /** Plan v3: neue Geraete-Gruppe (Ein-/Ausbau) - Ports/LEDs/Huellen neu, Zustand wird neu angewendet. */
  rebind(batch, hulls, walls = [], frames = []) {
    this.batch = batch;
    this.racks = new Map(frames.map((f) => [f.name, f])); // Kabelfuehrung im Rack (rackRoute)
    this.hulls = hulls;
    this.walls = walls; // Plan v7 Ebene 2: Rack-Gehaeuse (nur Kabelphysik; analytische Route wie bisher)
    this._routes.clear();
    this._ropes.clear();
    this.rev = -1;
    this._laid = null;
    if (this.pending && !batch.ports.userData.names.includes(this.pending.name)) this.cancel();
    else if (this.pending) this.pending.index = batch.ports.userData.names.indexOf(this.pending.name);
  }

  /** Sitzung nach hello (E1/E2): Manifest, Modus, Katalog. */
  setSession({ manifest, modus, catalog }) {
    this.manifest = manifest;
    this.modus = modus ?? 'sandbox';
    this.catalog = catalog ?? [];
  }

  /** E2: im Katalog-Modus nur Laengen mit Bestand und passender Kabelklasse (Patch/Konsole). */
  lengths(cls = 'copper') {
    if (this.modus !== 'katalog') return LENGTHS;
    const sel = this.selectedItem(cls);
    if (sel) return [sel.laenge]; // gewaehltes Kabel aus dem Inventar: genau diese Laenge
    const have = this.catalog.filter((c) => (c.klasse ?? 'copper') === cls && (this.inventory[c.item] ?? 0) > 0)
      .map((c) => c.laenge);
    return [...new Set(have)].sort((x, y) => x - y);
  }

  /** E2: Katalog-Artikel fuer Laenge + Klasse (erster mit Bestand). */
  /** Im Inventar gewaehlter Artikel (Hotbar), wenn er zur Kabelklasse passt und Bestand hat. */
  selectedItem(cls) {
    const c = this.selected && this.catalog.find((x) => x.item === this.selected);
    return c && (c.klasse ?? 'copper') === cls && (this.inventory[c.item] ?? 0) > 0 ? c : null;
  }

  itemFor(length, cls = 'copper') {
    const sel = this.selectedItem(cls);
    if (sel) return sel.laenge === length ? sel : null;
    return this.catalog.find((c) => c.laenge === length && (c.klasse ?? 'copper') === cls
      && (this.inventory[c.item] ?? 0) > 0) ?? null;
  }

  /** Kabel liegen auf Tischplatten und dem Boden auf statt hindurchzuhaengen (Punkte anheben). */
  _supported(curve) {
    const pts = curve.getSpacedPoints(96);
    let touched = false;
    for (const p of pts) {
      if (p.y < FLOOR_Y + RADIUS) {
        p.y = FLOOR_Y + RADIUS; // auf dem Boden
        touched = true;
      }
      for (const b of this.supports) {
        if (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && p.y < b.max.y + RADIUS) {
          p.y = b.max.y + RADIUS;
          touched = true;
        }
      }
    }
    return touched ? new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5) : curve;
  }

  /** Hindernisse fuers Seil: Geraete-Huellen + Tischplatten (Boden macht das Seil selbst). */
  _obstacles() {
    return [...this.hulls.map((h) => h.box), ...this.walls, ...this.fixed.map((h) => h.box), ...this.supports];
  }

  /** Plan v7: Kabelphysik ein/aus (Einstellung) - alle Kabel sofort neu ablegen. */
  setPhysics(on) {
    if (on === this.physics) return;
    this.physics = on;
    this._ropes.clear();
    this._live = null;
    if (this._last) { this.rev = -1; this._laid = null; this.applyState(this._last); }
  }

  _ropeKey(a, b, r, length) {
    return `${a.name}|${b.name}|${length}|${r.out ?? 0}`;
  }

  /**
   * Verlegtes Kabel: analytisch (Standard) oder physikalisch ausgehaengt (?physik=1, gecacht).
   * Ebene 4: field = CableField der schon liegenden Kabel, placed = [{ key, ver, box }] in Reihenfolge. Der Cache
   * gilt, solange dieselben frueheren Kabel in Reichweite liegen (gleiche Version); wird eines entfernt oder neu
   * abgelegt, haengt sich dieses Kabel neu aus (und damit auch die, die darauf liegen).
   */
  _hang(a, b, r, length = r.length, field = null, placed = []) {
    if (!this.physics) return this._supported(r.curve);
    const key = this._ropeKey(a, b, r, length);
    // Broadphase: das Kabel kommt nie weiter als length/2 von einem Ende weg
    const reach = new THREE.Box3().setFromPoints([a.pos, b.pos]).expandByScalar(length / 2 + 0.05);
    const sig = placed.filter((x) => x.box.intersectsBox(reach)).map((x) => `${x.key}@${x.ver}`).join(';');
    if (this._ropes.get(key)?.sig !== sig) {
      const near = (list) => list.filter((h) => h.box.intersectsBox(reach));
      const hulls = near(this.hulls);
      const solid = [...hulls, ...near(this.walls), ...near(this.fixed)];
      // Laenge = gekauftes Kabel (Kern), nicht die kuerzeste passende Route: ein 2-m-Kabel haengt tiefer.
      // Ebene 3: freie Startform (ropeStart), das Seil waechst daraus auf seine Laenge und legt sich von oben
      // ueber Hindernisse. Rueckfaelle unten nur, wenn keine freie Startform existiert.
      const tables = this.supports.filter((t) => t.intersectsBox(reach)).map((box) => ({ name: 'tisch', box }));
      const backOf = (p) => hulls.find((h) => h.back && h.box.clone().expandByScalar(0.02).containsPoint(p))?.back ?? null;
      const free = ropeStart(a.pos, a.normal, b.pos, b.normal, length, [...solid, ...tables], backOf(a.pos) ?? backOf(b.pos));
      let start = free ? { curve: free } : routeCable(a.pos, a.normal, b.pos, b.normal, solid, [length]);
      if (start.blocked) start = routeCable(a.pos, a.normal, b.pos, b.normal, hulls, [length]);
      if (start.blocked) start = length === r.length ? r : routeCable(a.pos, a.normal, b.pos, b.normal, [], [length]);
      if (start.blocked) return this._supported(r.curve);
      const rope = new Rope(start.curve, length, { pinA: { pos: a.pos, normal: a.normal },
        pinB: { pos: b.pos, normal: b.normal }, straight: STRAIGHT, obstacles: this._obstacles(), floorY: FLOOR_Y,
        cables: field, radius: RADIUS });
      rope.settle();
      const curve = rope.curve();
      // Sicherheitsnetz: dringt das Kabel doch in eine Huelle ein (Ecke), bleibt die analytische Route.
      // Abstand = Kabelradius: Kurve durch die Seilpunkte darf an Kanten den Spielraum anschneiden, nicht die Huelle
      this._ropes.set(key, { sig, curve: cableCollision(curve, [...solid, ...tables], ROPE_TOUCH) ? this._supported(r.curve) : curve });
      this._ver.set(key, (this._ver.get(key) ?? 0) + 1);
    }
    return this._ropes.get(key).curve;
  }

  /** Vorschau-Seil: Ende folgt Hand bzw. Ziel-Port, schwingt nach (Echtzeit, max. 6 Teilschritte/Frame). */
  _livePreview(a, r, pB, nB) {
    const now = performance.now();
    const dt = this._t ? Math.min((now - this._t) / 1000, 0.05) : 1 / 60;
    this._t = now;
    const key = `${a.name}|${r.length}`;
    if (!this._live || this._live.key !== key) {
      // neue Standardlaenge -> Seil neu aus der analytischen Form starten
      this._live = { key, rope: new Rope(r.curve, r.length, { pinA: { pos: a.pos, normal: a.normal },
        pinB: { pos: pB, normal: nB }, straight: STRAIGHT, obstacles: this._obstacles(), floorY: FLOOR_Y,
        cables: this._field ?? null, radius: RADIUS }) };
    } else {
      this._live.rope.setPins({ pos: a.pos, normal: a.normal }, { pos: pB, normal: nB });
    }
    this._live.rope.step(dt);
    return this._live.rope.curve();
  }

  route(a, p) {
    const lengths = this.lengths(a.cls);
    // Im selben Rack mit einem Ende hinten: Weg durch den Kabelkanal (gleiche Rechnung wie der Kern, rackweg.js)
    const rk = this._rackEnds(a, p);
    if (rk) {
      const key = `rack|${a.name}|${p.name}|${lengths.join(',')}`;
      if (!this._routes.has(key)) {
        const need = rackNeed(rk.a, rk.b, rk.pdu, rk.power);
        const length = lengths.find((x) => need / x <= RACK_TAUT) ?? lengths.find((x) => x >= need - 1e-9);
        this._routes.set(key, length === undefined
          ? { blocked: true, reason: lengths.length ? `zu kurz – im Rack läuft das Kabel durch den Kabelkanal und braucht mindestens ${need} m` : 'kein Kabel im Inventar' }
          : { length, minLen: need, rack: true, sag: 0, out: 0, curve: rackRoute(a.pos, a.normal, p.pos, p.normal, rk.frame.matrix, { pdu: rk.pdu, length, power: rk.power }) });
      }
      return this._routes.get(key);
    }
    const key = `${a.name}|${p.name}|${lengths.join(',')}`;
    if (!this._routes.has(key)) this._routes.set(key, routeCable(a.pos, a.normal, p.pos, p.normal, this.hulls, lengths));
    return this._routes.get(key);
  }

  _ties(curve) {
    return tiePositions(curve).map(({ point, tangent }) => {
      const g = new THREE.CylinderGeometry(RADIUS + 0.0013, RADIUS + 0.0013, 0.008, this.fine ? 16 : 10);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
      return g.applyMatrix4(new THREE.Matrix4().compose(point, q, new THREE.Vector3(1, 1, 1)));
    });
  }

  _rebuild() {
    // Geometrie pro Kabel zwischengespeichert (an der Kurve): ein neues Kabel baut nur seine eigene Roehre,
    // nicht alle 80 neu (Demo-RZ: 430 ms -> nur noch das Zusammenfuegen)
    this._geo ??= new WeakMap();
    const parts = [];
    for (const c of this.cables) {
      const key = `${c.a}|${c.b}|${c.color}`;
      let g = this._geo.get(c.curve);
      if (g?.key !== key) {
        const a = this.port(this.batch.ports.userData.names.indexOf(c.a));
        const b = this.port(this.batch.ports.userData.names.indexOf(c.b));
        if (this.teile) { // G07: nur der Mantel im Sammelmesh; Stecker und Binder als Instanzen (unten)
          const farbe = new THREE.Color(c.color), steck = [a, b].map((p) => { const typ = this._steckerTyp(p); return { typ, matrix: this._steckerMatrix(p, typ), color: farbe }; });
          const binder = tiePositions(c.curve).map(({ point, tangent }) => ({ matrix: new THREE.Matrix4().compose(point,
            new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent), new THREE.Vector3(1, 1, 1)) }));
          g = { key, geo: this._colored(musterUv(this._tube(c.curve), c.curve.getLength()), c.color).toNonIndexed(), steck, binder };
        } else {
          const own = [this._colored(this._tube(c.curve), c.color), this._colored(this._plug(a), 0xd8dde3), this._colored(this._plug(b), 0xd8dde3),
            ...this._ties(c.curve).map((t) => this._colored(t, 0x161616))]; // Klett-Kabelbinder
          g = { key, geo: mergeGeometries(own.map((x) => x.toNonIndexed()), false) };
        }
        this._geo.set(c.curve, g);
      }
      parts.push(g);
    }
    this.mesh.geometry.dispose();
    this.mesh.geometry = parts.length ? mergeGeometries(parts.map((g) => g.geo), false) : new THREE.BufferGeometry();
    freigeben(this.teilGruppe);
    this.teilGruppe = null;
    if (!this.teile) return;
    const typen = {};
    for (const g of parts) for (const s of g.steck ?? []) (typen[s.typ] ??= []).push(s);
    const grp = new THREE.Group();
    grp.name = 'kabel_teile';
    this._lod = [];
    for (const [typ, liste] of Object.entries(typen)) {
      const fein = instanzen(this.teile, typ, liste);
      grp.add(fein);
      if (!this.grob) continue;
      const grob = instanzen(this.grob, typ, liste, `${typ}_grob`);
      grp.add(grob);
      this._lod.push({ fein, grob, liste });
    }
    this._lodAt = null; // naechstes lod() verteilt neu
    grp.add(instanzen(this.teile, 'kabelbinder_kabel', parts.flatMap((g) => g.binder ?? [])));
    this.mesh.parent?.add(grp);
    this.teilGruppe = grp;
  }

  /** pro Frame (HD): Stecker ueber LOD_M zur Kamera mit der groben Web-Geometrie; nur nach 0.3 m Kamerabewegung neu verteilen */
  lod(cam) {
    if (!this._lod?.length || (this._lodAt && this._lodAt.distanceToSquared(cam) < 0.09)) return;
    (this._lodAt ??= new THREE.Vector3()).copy(cam);
    for (const e of this._lod) verteilen(e.fein, e.grob, e.liste, cam, LOD_M);
  }

  /** pro Frame: Vorschau von Port A zur Hand. */
  update(hover) {
    if (!this.pending) return;
    const a = this.port(this.pending.index);
    let r;
    let pB, nB;
    if (this.awaiting) hover = { name: this.batch.ports.userData.names[this.awaiting.b], index: this.awaiting.b };
    if (hover && hover.name !== a.name) {
      const b = this.port(hover.index);
      ({ pos: pB, normal: nB } = b);
      r = this.route(a, b); // mit Kollisionssuche, gecacht pro Paar
      this.preview.material.opacity = r.blocked ? 0.3 : 0.75;
      if (r.blocked) r = routeCable(a.pos, a.normal, b.pos, b.normal);
    } else {
      this.preview.material.opacity = 0.75;
      pB = this.getHand();
      nB = a.normal;
      r = routeCable(a.pos, a.normal, pB, nB); // schnell, ohne Huellen
    }
    if (r.blocked) return;
    this.preview.geometry.dispose();
    this.preview.geometry = this._tube(this.physics ? this._livePreview(a, r, pB, nB) : this._supported(r.curve));
  }

  /** Verbindungen fuer Szenario-Engine / Tests. */
  connections() {
    return this.cables.map(({ curve, ...c }) => ({ ...c }));
  }
}
