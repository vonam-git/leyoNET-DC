// Headless-Check Plan v13 B2: Buerokomplex begehbar. Waende aus dem Manifest (immer), Tueren und Moebel aus den
// Roh-GLBs (nur lokal vorhanden, sonst SKIP fuer diesen Teil). Spieler-Radius wie im Spiel (0.25 m).
import { existsSync, readFileSync } from 'node:fs';
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { prepareRoom, resolveCollisions } = await import('../src/room.js');
const { officeWalls, areaAt, cutDoors, furniture } = await import('../src/office.js');
const { Gang } = await import('../src/gang.js');

const json = (f) => JSON.parse(readFileSync(new URL(`../../assets/out/${f}`, import.meta.url), 'utf8'));
const roomM = json('room_v3.manifest.json');
// Plan v14 C3: Bestand + Ostfluegel wie site.js mergeOffice (site.js importiert JSON ueber Vite, hier von Hand)
const v1 = json('office_v1.manifest.json');
const ext = existsSync(new URL('../../assets/out/office_ext.manifest.json', import.meta.url)) ? json('office_ext.manifest.json') : null;
const officeM = !ext ? v1 : { ...v1, office: { ...v1.office, rooms: { ...v1.office.rooms, ...ext.office.rooms }, outlets: [...v1.office.outlets, ...ext.office.outlets],
  openings: ext.office.openings ?? [] }, slots: [...v1.slots, ...ext.slots] };
const corridor = roomM.corridor;
const office = officeM.office;

let ok = true;
const check = (name, cond, p) => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${p ? ` -> (${p.x.toFixed(2)}, ${p.z.toFixed(2)})` : ''}`); };
const R = 0.25;
const V = (x, z) => new THREE.Vector3(x, 0, z);
const walk = (from, to, colliders) => {
  const p = from.clone();
  const d = to.clone().sub(from);
  const n = Math.ceil(d.length() / 0.02);
  d.divideScalar(n);
  for (let i = 0; i < n; i++) { p.add(d); resolveCollisions(p, R, colliders); }
  return p;
};
const ctx = { bounds: new THREE.Box3(V(0, -6), V(8, 0)), corridor, office };

// 1. Manifest: Raeume, Tueren, Waende mit Oeffnungen
check('3 Raeume (B, S, K) mit Gang-Tuer', ['B', 'S', 'K'].every((k) => office.rooms[k] && corridor.doors.some((d) => d.node === office.rooms[k].door)));
check('Ostfluegel: Gang Ost an der Tuer in der Stirnwand, 5 Raeume ueber Durchgaenge', !ext || (corridor.doors.some((d) => d.node === office.rooms.G?.door && d.wall === 'right')
  && ['V', 'D', 'L', 'C', 'E'].every((k) => office.rooms[k]?.via === 'G') && office.openings.length === 5));
check('cutDoors schneidet eine Oeffnung', cutDoors({ x0: 0, x1: 8, z0: 2.2, z1: 2.4 }, [[2.1, 3.1, 2.2, 2.4]]).length === 2);
const walls = officeWalls(office, corridor);
const open = [...walls];
for (const d of corridor.doors) {
  const [x0, x1, z0, z1] = d.box;
  check(`Oeffnung ${d.label} frei`, !walls.some((w) => w.x0 < (x0 + x1) / 2 && w.x1 > (x0 + x1) / 2 && w.z0 < (z0 + z1) / 2 && w.z1 > (z0 + z1) / 2));
}
// Gang -> Raum (Tueren offen, ohne Blatt): durch die Tuer-Mitte in die Raum-Mitte
for (const [k, r] of Object.entries(office.rooms)) {
  if (!r.door) { // Plan v14 C3: Raum am Gang Ost - durch seinen Durchgang
    const G = office.rooms[r.via];
    const o = office.openings.find(([x0, x1, z0, z1]) => (z0 + z1) / 2 > Math.min(G.z1, r.z1) - 0.5 && (z0 + z1) / 2 < Math.max(G.z0, r.z0) + 0.5 && (x0 + x1) / 2 > r.x0 && (x0 + x1) / 2 < r.x1);
    const mx = (o[0] + o[1]) / 2;
    const inG = V(mx, (G.z0 + G.z1) / 2), inR = V(mx, r.z0 > G.z0 ? r.z0 + 1.0 : r.z1 - 1.0);
    const p = walk(inG, inR, open);
    check(`Gang Ost -> ${r.name} durch den Durchgang`, areaAt(p.x, p.z, ctx) === k && p.distanceTo(inR) < 0.05, p);
    continue;
  }
  const d = corridor.doors.find((x) => x.node === r.door);
  const [x0, x1, z0, z1] = d.box;
  const mid = V((x0 + x1) / 2, (z0 + z1) / 2);
  const inC = d.wall === 'back' ? V(mid.x, corridor.z1 - 0.5) : d.wall === 'right' ? V(corridor.x1 - 0.5, mid.z) : V(corridor.x0 + 0.5, mid.z);
  const inR = d.wall === 'back' ? V(mid.x, r.z0 + 1.0) : d.wall === 'right' ? V(r.x0 + 1.0, mid.z) : V(r.x1 - 1.0, mid.z);
  const p = walk(inC, inR, open);
  check(`Gang -> ${r.name} durch die offene Tuer`, areaAt(p.x, p.z, ctx) === k && p.distanceTo(inR) < 0.05, p);
}
if (ext) {
  const ent = walk(V(16.0, 1.2), V(18.5, 1.2), walls);
  check('Haupteingang (Glastuer) bleibt zu', ent.x <= office.rooms.G.x1 - R + 1e-3, ent);
}
const bs = walk(V(4.5, 5.0), V(6.5, 5.0), walls);
check('Wand zwischen Bueros und Servicedesk haelt', areaAt(bs.x, bs.z, ctx) === 'B', bs);
const out = walk(V(2.6, 7.5), V(2.6, 12), walls);
check('Aussenwand Bueros haelt', out.z <= office.rooms.B.z1 - R + 1e-3, out);

// 2. Roh-GLBs: Tuerblaetter (zu = blockiert, offen = frei) und Moebel
const raw = (f) => new URL(`../../assets/out/${f}`, import.meta.url);
if (!existsSync(raw('room_v3.raw.glb')) || !existsSync(raw('office_v1.raw.glb'))) {
  console.log('SKIP Tueren/Moebel: Roh-GLB fehlt (blender -b -P blender/tasks/room_v3.py bzw. office_v1.py)');
  process.exit(ok ? 0 : 1);
}
const parse = async (f) => {
  const b = readFileSync(raw(f));
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')).scene;
};
const roomRoot = await parse('room_v3.raw.glb');
const scene = new THREE.Scene();
scene.add(roomRoot);
roomRoot.updateMatrixWorld(true);
const room = prepareRoom(roomRoot);
const gang = new Gang({ scene, root: roomRoot, corridor });
check(`${ext ? 4 : 3} Buero-Tueren beweglich`, gang.doors.length === (ext ? 4 : 3));
const base = [...room.colliders.filter((_, i) => i !== 3), ...gang.walls, ...walls];
const B = office.rooms.B, dB = corridor.doors.find((x) => x.node === B.door);
const from = V((dB.box[0] + dB.box[1]) / 2, corridor.z1 - 0.5), to = V(from.x, B.z0 + 1.0);
let p = walk(from, to, [...base, ...gang.rects]);
check('Tuer Bueros zu: blockiert', areaAt(p.x, p.z, ctx) === 'gang', p);
for (const o of gang.doors) { o.open = true; }
for (let i = 0; i < 40; i++) gang.update(0.05);
check('Tueren schwenken auf', gang.doors.every((o) => o.t === 1) && gang.officeOpen);
for (const d of gang.doors) {
  const r = Object.values(office.rooms).find((x) => x.door === d.node);
  const [x0, x1, z0, z1] = corridor.doors.find((x) => x.node === d.node).box;
  const mid = V((x0 + x1) / 2, (z0 + z1) / 2);
  const wall = corridor.doors.find((x) => x.node === d.node).wall;
  const a = wall === 'left' ? V(corridor.x0 + 0.5, mid.z) : wall === 'right' ? V(corridor.x1 - 0.5, mid.z) : V(mid.x, corridor.z1 - 0.5);
  const b = wall === 'left' ? V(r.x1 - 1.0, mid.z) : wall === 'right' ? V(r.x0 + 1.0, mid.z) : V(mid.x, r.z0 + 1.0);
  const q = walk(a, b, [...base, ...gang.rects]);
  check(`Tuer ${d.label} offen: Blatt im Raum, Durchgang frei`, q.distanceTo(b) < 0.05 && areaAt((d.opened.x0 + d.opened.x1) / 2, (d.opened.z0 + d.opened.z1) / 2, ctx) === Object.entries(office.rooms).find(([, x]) => x === r)[0], q);
}
const officeRoot = await parse('office_v1.raw.glb');
const f = furniture(officeRoot);
check('Moebel-Kollider (9 Tische, Regal, Sideboard, Besprechung)', f.colliders.length >= 19, null);
check('Tischplatten als Auflage', f.supports.length >= 9);
if (ext && existsSync(raw('office_ext.raw.glb'))) { // Plan v14 C3: Ostfluegel - 7 Tische, Theke, Drucktisch, 2 Regale
  const fx = furniture(await parse('office_ext.raw.glb'));
  check('Ostfluegel: Moebel-Kollider und Tischplatten', fx.colliders.length >= 11 && fx.supports.length >= 8, null);
  f.colliders.push(...fx.colliders);
}
const all = [...base, ...gang.rects, ...f.colliders];
const inside = (pt, c) => pt.x > c.x0 && pt.x < c.x1 && pt.z > c.z0 && pt.z < c.z1;
// Jeder Platz ist vom Gang aus erreichbar: Flutfuellung auf einem 5-cm-Raster (Kollider um den Spieler-Radius
// aufgeblasen) ab dem Gang; ein freier, erreichbarer Rasterpunkt muss in Griffweite (1.2 m) des Platzes liegen.
const G = 0.05, X0 = -5, Z0 = -4.5, NX = 450, NZ = 280; // Plan v14 C3: bis zum Ostfluegel (x 16.8, z -4.2)
const blocked = (x, z) => all.some((c) => x > c.x0 - R && x < c.x1 + R && z > c.z0 - R && z < c.z1 + R) || areaAt(x, z, ctx) === 'raum';
const seen = new Uint8Array(NX * NZ);
const start = [Math.round((4 - X0) / G), Math.round((1.2 - Z0) / G)]; // im Gang
const queue = [start];
seen[start[1] * NX + start[0]] = 1;
while (queue.length) {
  const [i, j] = queue.pop();
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const a = i + di, b = j + dj;
    if (a < 0 || b < 0 || a >= NX || b >= NZ || seen[b * NX + a]) continue;
    if (blocked(X0 + a * G, Z0 + b * G)) { seen[b * NX + a] = 2; continue; }
    seen[b * NX + a] = 1;
    queue.push([a, b]);
  }
}
const reach = (x, z, d, area = null) => { // area: nur Punkte in diesem Bereich (Plan v14 C3: Plaetze nahe am Gang Ost)
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (seen[j * NX + i] !== 1) continue;
    if (area && areaAt(X0 + i * G, Z0 + j * G, ctx) !== area) continue;
    if (Math.hypot(X0 + i * G - x, Z0 + j * G - z) <= d) return V(X0 + i * G, Z0 + j * G);
  }
  return null;
};
for (const s of officeM.slots) {
  const q = reach(s.pos[0], s.pos[2], 1.2, s.room);
  check(`Platz ${s.node} erreichbar`, !!q, q);
}
for (const o of office.outlets) {
  const q = reach(o.pos[0], o.pos[2], 1.6);
  check(`Dose ${o.id} in Griffweite`, !!q, q);
}
process.exit(ok ? 0 : 1);
