// Headless-Check Kabel: Laenge = Standardlaenge, Durchhang > 0 (nie straff), gerader Auslauf
// aus dem Port, > 5 m -> abgelehnt.
const THREE = await import('three');
import { existsSync, readFileSync } from 'node:fs';
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
const { routeCable, rackRoute, LENGTHS, cableCollision, tiePositions, deviceHulls, rackWalls, inCollider, ropeStart, ROPE_TOUCH, componentBoxes, roomObstacles, tripHazards } = await import('../src/cables.js');
const { quadMatrix } = await import('../src/batch.js');
const { Rope, CableField } = await import('../src/rope.js');
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const n = V(1, 0, 0); // Rack-Front zeigt nach +X (Kaltgang)
let ok = true;
const check = (name, cond, extra = '') => { ok &&= cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
for (const [label, a, b] of [
  ['U41 -> U42 (1 HE)', V(1.6, 1.87, -1.7), V(1.6, 1.915, -1.65)],
  ['U41 -> U38 quer', V(1.6, 1.87, -1.8), V(1.6, 1.735, -1.45)],
  ['Rack -> Boden 2 m', V(1.6, 1.9, -1.7), V(1.6, 0.2, -1.4)],
]) {
  const r = routeCable(a, n, b, n);
  const len = r.curve.getLength();
  check(`${label}: Standardlaenge`, LENGTHS.includes(r.length) && Math.abs(len - r.length) / r.length < 0.01,
    `(${r.length} m, Kurve ${len.toFixed(3)} m, min ${r.minLen.toFixed(3)} m)`);
  check(`${label}: Durchhang > 0`, r.sag > 0.005, `(sag ${r.sag.toFixed(3)} m)`);
  const t = r.curve.getTangent(0.01);
  check(`${label}: gerader Auslauf`, t.dot(n) > 0.9, `(tangent.n ${t.dot(n).toFixed(2)})`);
}
check('> 5 m abgelehnt', routeCable(V(0, 1, 0), n, V(6, 1, 0), n.clone().negate()).blocked === true);

// --- Kollision synthetisch: 1U-Kabelmanager mit Ringen ragt 15 cm vor die Front zwischen den Ports
// (im aktuellen Raum ragt nichts so weit vor - Server-Bezel 25 mm < 6 cm Auslauf)
{
  const a = V(1.6, 1.9, -1.7), b = V(1.6, 1.2, -1.7);
  const hull = [{ name: 'cable_manager', box: new THREE.Box3(V(1.55, 1.5, -1.95), V(1.75, 1.6, -1.45)) }];
  const naive = routeCable(a, n, b, n);
  const r = routeCable(a, n, b, n, hull);
  check('synthetisch: naiv kollidiert', !!cableCollision(naive.curve, hull), `(${cableCollision(naive.curve, hull)?.hull})`);
  check('synthetisch: Route frei', !r.blocked && !cableCollision(r.curve, hull), `(${r.length} m, Woelbung +${r.out?.toFixed(2)} m)`);
  const wall = [{ name: 'wand', box: new THREE.Box3(V(1.62, 1.0, -3), V(3, 2.2, 0)) }];
  const rb = routeCable(a, n, b, n, wall);
  check('synthetisch: kein freier Weg -> abgelehnt mit Grund', rb.blocked && /wand/.test(rb.reason), `(${rb.reason})`);
  check('synthetisch: Kabelbinder ~30 cm', tiePositions(r.curve).length === Math.floor((r.length - 0.08) / 0.3),
    `(${tiePositions(r.curve).length} bei ${r.length} m)`);
}

// --- Spike 1 Kabelphysik (rope.js, ?physik=1): Verlet-Seil aus der analytischen Route aushaengen ---
const hang = (a, b, hulls = []) => {
  const r = routeCable(a, n, b, n, hulls);
  const rope = new Rope(r.curve, r.length, { pinA: { pos: a, normal: n }, pinB: { pos: b, normal: n },
    obstacles: hulls.map((h) => h.box) });
  const t0 = performance.now();
  const steps = rope.settle();
  return { r, rope, curve: rope.curve(), steps, ms: performance.now() - t0 };
};
for (const [label, a, b] of [
  ['Seil U41 -> U38', V(1.6, 1.87, -1.8), V(1.6, 1.735, -1.45)],
  ['Seil Rack -> Boden 2 m', V(1.6, 1.9, -1.7), V(1.6, 0.2, -1.4)],
  ['Seil 5 m auf den Boden', V(1.6, 1.9, -1.7), V(4.5, 1.0, -1.7)],
]) {
  const { r, rope, curve, steps, ms } = hang(a, b);
  const err = Math.abs(rope.arcLength() - r.length) / r.length;
  check(`${label}: Laenge erhalten`, err < 0.01, `(${r.length} m, Seil ${rope.arcLength().toFixed(3)} m, ${steps} Schritte, ${ms.toFixed(0)} ms)`);
  const chordY = Math.min(a.y, b.y);
  const minY = Math.min(...rope.pos.map((p) => p.y));
  check(`${label}: haengt durch, nicht unter Boden`, minY < chordY - 0.005 && minY >= 0, `(minY ${minY.toFixed(3)} m)`);
  check(`${label}: gerader Auslauf`, curve.getTangent(0.005).dot(n) > 0.9);
}
{
  const a = V(1.6, 1.9, -1.7), b = V(1.6, 1.2, -1.7);
  const hull = [{ name: 'cable_manager', box: new THREE.Box3(V(1.55, 1.5, -1.95), V(1.75, 1.6, -1.45)) }];
  const { curve } = hang(a, b, hull);
  check('Seil synthetisch: liegt auf dem Kabelmanager statt hindurch', !cableCollision(curve, hull));
  const one = hang(a, b, hull).rope.pos.map((p) => p.toArray().join()).join();
  const two = hang(a, b, hull).rope.pos.map((p) => p.toArray().join()).join();
  check('Seil deterministisch (gleicher Start -> gleiche Form)', one === two);
  // Vorschau: Echtzeit-Schritte mit wanderndem Ende bleiben endlich und nahe der Laenge
  const r = routeCable(a, n, b, n);
  const live = new Rope(r.curve, r.length, { pinA: { pos: a, normal: n }, pinB: { pos: b, normal: n } });
  let fine = true;
  for (let f = 0; f < 120; f++) {
    live.setPins({ pos: a, normal: n }, { pos: b.clone().add(V(0.1 * Math.sin(f / 10), 0, 0.1 * Math.cos(f / 10))), normal: n });
    live.step(1 / 60);
    fine &&= live.pos.every((p) => Number.isFinite(p.x + p.y + p.z));
  }
  check('Seil Vorschau: 120 Frames mit bewegtem Ende stabil', fine && Math.abs(live.arcLength() - r.length) / r.length < 0.05,
    `(${live.arcLength().toFixed(3)} m von ${r.length} m)`);
}

// --- Plan v7 Ebene 2: Rack-Gehaeuse hohl (Seitenwaende, Pfosten, Dach mit Einfuehrung, Sockel) ---
{
  // Reihe A wie im Raum v3: Racks 1 + 2 nebeneinander (0.6 m), yaw 180 Grad -> Front zeigt nach -z
  const frame = (x, yaw) => new THREE.Matrix4().compose(V(x, 0, -2.0), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(1, 1, 1));
  const racks = [{ name: 'rack_1', matrix: frame(1.9, Math.PI) }, { name: 'rack_2', matrix: frame(2.5, Math.PI) }];
  const walls = rackWalls(racks);
  const toWorld = (r, x, y, z) => V(x, y, z).applyMatrix4(racks[r].matrix);
  const hit = (p) => walls.find((w) => inCollider(p, w, 0))?.name ?? null;
  check('Rack-Waende: Seitenwand gedreht richtig (Welt)', /rack_1_wand_[LR]/.test(hit(toWorld(0, 0.29, 1, -0.5)) ?? '')
    && hit(toWorld(0, 0, 1, -0.5)) === null && hit(toWorld(0, 0, 1, 0.05)) === null,
    `(Wand ${hit(toWorld(0, 0.29, 1, -0.5))}, Mitte frei, vor der Front frei)`);
  check('Rack-Waende: Dach hat Kabelschlitz ueber der Kabelfuehrung (Plan v11)', hit(toWorld(0, 0, 1.98, -0.925)) === null && hit(toWorld(0, 0.2, 1.98, -0.925)) === null && /dach/.test(hit(toWorld(0, 0, 1.98, -0.3)) ?? ''));
  const nF = V(0, 0, 1).transformDirection(racks[0].matrix); // Front-Normale in Welt
  const port = (r, x, y) => toWorld(r, x, y, -0.095);
  const hangW = (a, b, len, label) => {
    const r = routeCable(a, nF, b, nF, walls, [len]);
    const start = r.blocked ? routeCable(a, nF, b, nF, [], [len]) : r;
    const rope = new Rope(start.curve, len, { pinA: { pos: a, normal: nF }, pinB: { pos: b, normal: nF }, obstacles: walls });
    const t0 = performance.now();
    rope.settle();
    const ms = performance.now() - t0;
    const c = cableCollision(rope.curve(), walls);
    const err = Math.abs(rope.arcLength() - len) / len;
    check(`${label}: nicht durch das Gehaeuse`, !c, `(${c ? c.hull : 'frei'}, Start ${r.blocked ? 'ohne Waende' : 'um Waende'}, ${ms.toFixed(0)} ms)`);
    check(`${label}: Laenge erhalten`, err < 0.01, `(${rope.arcLength().toFixed(3)} von ${len} m)`);
    return rope;
  };
  // im selben Rack: Switch U41 -> Patchpanel U42, aussen am Rand (Port 1 = links)
  hangW(port(0, -0.2, 1.87), port(0, -0.2, 1.915), 0.5, 'Rack-Seil im Rack U41 -> U42');
  // Nachbar-Rack: Rack 1 -> Rack 2, die einander zugewandten Seiten (yaw 180: lokales x gespiegelt), ueber die Seitenwaende hinweg
  hangW(port(0, -0.2, 1.5), port(1, 0.2, 1.5), 1, 'Rack-Seil Rack 1 -> Rack 2 (1 m)');
  hangW(port(0, -0.2, 1.2), port(1, 0.2, 1.6), 2, 'Rack-Seil Rack 1 -> Rack 2 (2 m, haengt tief)');
  // ohne Waende geht ein langes Seil zwischen Nachbarn durch die Seitenwaende (Grund fuer Ebene 2)
  {
    const a = port(0, -0.2, 1.2), b = port(1, 0.2, 1.6);
    const r = routeCable(a, nF, b, nF, [], [2]);
    const naive = new Rope(r.curve, 2, { pinA: { pos: a, normal: nF }, pinB: { pos: b, normal: nF } });
    naive.settle();
    console.log(`     ohne Rack-Waende: ${cableCollision(naive.curve(), walls)?.hull ?? 'frei'}`);
  }
}

// --- Plan v7 Ebene 3: duenne Hindernisse (Anti-Tunneling) - freie Startform + Pruefung pro Seilstueck ---
// Punkte liegen bis 6 cm auseinander: ohne Stueck-Pruefung gehen 5 von 6 Faellen durch (Wandkante, Tischkante)
for (const [label, box, a, b, na, nb, len] of [
  ['5 m ueber 2-cm-Wand', new THREE.Box3(V(0, 0, -1), V(0.02, 1.0, 1)), V(-0.3, 1.5, 0), V(0.3, 1.5, 0), V(0, -1, 0), V(0, -1, 0), 5],
  ['2 m ueber 2-cm-Wand', new THREE.Box3(V(0, 0, -1), V(0.02, 1.0, 1)), V(-0.3, 1.5, 0), V(0.3, 1.5, 0), V(0, -1, 0), V(0, -1, 0), 2],
  ['5 m 2-cm-Wand seitlich', new THREE.Box3(V(0, 0, -1), V(0.02, 1.0, 1)), V(-0.3, 1.5, 0.1), V(0.3, 1.5, -0.1), V(-1, 0, 0), V(1, 0, 0), 5],
  ['5 m ueber 2-cm-Brett quer', new THREE.Box3(V(-1, 0.98, -0.3), V(1, 1.0, 0.3)), V(-0.2, 1.6, -0.5), V(0.3, 1.6, 0.5), V(0, -1, 0), V(0, -1, 0), 5],
  ['3 m vom Tisch ueber die Kante', new THREE.Box3(V(-0.4, 0.72, -0.4), V(0.4, 0.75, 0.4)), V(0.2, 0.8, 0), V(0.9, 0.3, 0), V(1, 0, 0), V(0, 1, 0), 3],
  ['5 m vom Tisch ueber die Kante', new THREE.Box3(V(-0.4, 0.72, -0.4), V(0.4, 0.75, 0.4)), V(0.2, 0.8, 0), V(0.9, 0.3, 0.2), V(1, 0, 0), V(0, 1, 0), 5],
]) {
  const H = [{ name: 'hindernis', box }];
  const start = ropeStart(a, na, b, nb, len, H);
  if (!start) { check(`Ebene 3 ${label}: freie Startform`, false); continue; }
  const rope = new Rope(start, len, { pinA: { pos: a, normal: na }, pinB: { pos: b, normal: nb }, obstacles: [box] });
  const t0 = performance.now();
  const steps = rope.settle();
  const hit = cableCollision(rope.curve(), H, ROPE_TOUCH);
  check(`Ebene 3 ${label}: nicht hindurch`, !hit, `(${hit ? hit.point.toArray().map((v) => v.toFixed(3)).join(',') : 'frei'}, Start ${start.getLength().toFixed(2)} m, ${steps} Schritte, ${(performance.now() - t0).toFixed(0)} ms)`);
  check(`Ebene 3 ${label}: Laenge erhalten`, Math.abs(rope.arcLength() - len) / len < 0.01, `(${rope.arcLength().toFixed(3)} von ${len} m)`);
}

// --- Plan v7 Ebene 1: Raum (Waende/Glasfront aus der Bodenflaeche, Tischgestell in Einzelteilen) ---
{
  const { mergeGeometries } = await import('three/examples/jsm/utils/BufferGeometryUtils.js');
  const boxGeo = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  // Gestell wie furniture.build_desk (2.8 x 0.9 m, Beine 4 cm, Zargen), als EIN Mesh; Kanten mit getrennten Normalen
  const parts = [];
  for (const x of [-1.35, 0, 1.35]) for (const z of [-0.4, 0.4]) parts.push(boxGeo(x - 0.02, x + 0.02, 0, 0.71, z - 0.02, z + 0.02));
  for (const z of [-0.4, 0.4]) parts.push(boxGeo(-1.35, 1.35, 0.65, 0.71, z - 0.015, z + 0.015));
  const frame = new THREE.Mesh(mergeGeometries(parts.map((g) => g.toNonIndexed())));
  frame.name = 'desk_1_frame';
  frame.position.set(6.15, 0, -5.3);
  const comps = componentBoxes(frame);
  // Zargen beruehren die Beine nicht an gemeinsamen Ecken -> 6 Beine + 2 Zargen
  check('Ebene 1: Tischgestell in Einzelteile zerlegt', comps.length === 8, `(${comps.length} Teile)`);
  const legFree = comps.every((b) => !b.containsPoint(V(6.15, 0.3, -5.3)));
  check('Ebene 1: unter dem Tisch zwischen den Beinen frei', legFree);
  const root = new THREE.Group();
  const floor = new THREE.Mesh(boxGeo(0, 8, -0.03, 0, -6, 0)); floor.name = 'floor_tiles';
  const ceil = new THREE.Mesh(boxGeo(0, 8, 3, 3.001, -6, 0)); ceil.name = 'ceiling';
  const pole = new THREE.Mesh(boxGeo(4.845, 4.955, 0.74, 3, -5.295, -5.185)); pole.name = 'service_pole';
  root.add(floor, ceil, frame, pole);
  const obs = roomObstacles(root);
  const names = obs.map((o) => o.name);
  check('Ebene 1: Waende, Glasfront, Gestell, Saeule', ['wand_links', 'wand_rechts', 'wand_tuer', 'glasfront', 'service_pole'].every((n) => names.includes(n))
    && names.filter((n) => n.startsWith('desk_1_frame_')).length === 8, `(${obs.length}: ${names.slice(0, 5).join(', ')} ...)`);
  // Kabel vom Pult (Hinterkante, Glasfront 25 cm dahinter) 5 m nach hinten hinunter: nicht durch das Glas
  const a = V(6.0, 0.76, -5.7), na = V(0, 0, -1), b = V(4.0, 0.3, -5.85), nb = V(0, 1, 0);
  const top = { name: 'tisch', box: new THREE.Box3(V(4.75, 0.71, -5.75), V(7.55, 0.74, -4.85)) };
  const start = ropeStart(a, na, b, nb, 5, [...obs, top]);
  const rope = new Rope(start, 5, { pinA: { pos: a, normal: na }, pinB: { pos: b, normal: nb }, obstacles: [...obs.map((o) => o.box), top.box] });
  rope.settle();
  const hit = cableCollision(rope.curve(), [...obs, top], ROPE_TOUCH);
  const minZ = Math.min(...rope.pos.map((p) => p.z));
  check('Ebene 1: 5 m hinter dem Pult - nicht durch Glas, Saeule, Gestell', !hit, `(${hit ? hit.hull : 'frei'}, hinterster Punkt z ${minZ.toFixed(3)}, Glas ab -6.000)`);
}

// --- Plan v7 Ebene 4: Kabel untereinander (jedes neue legt sich auf die liegenden) ---
{
  const R = 0.0029;
  // kleinster Achsabstand zweier Kurven (ohne die 8 cm an den Steckern)
  const gap = (c1, c2) => {
    const pts = (c) => { const L = c.getLength(); return c.getSpacedPoints(Math.ceil(L / 0.005)).filter((_, i, a) => i * L / (a.length - 1) > 0.08 && i * L / (a.length - 1) < L - 0.08); };
    const A = pts(c1), B = pts(c2);
    let m = Infinity;
    for (const p of A) for (const q of B) m = Math.min(m, p.distanceToSquared(q));
    return Math.sqrt(m);
  };
  const lay = (specs, withField) => {
    const field = withField ? new CableField() : null;
    const curves = [];
    for (const [a, b, na, nb, len] of specs) {
      const start = ropeStart(a, na, b, nb, len, []);
      const rope = new Rope(start, len, { pinA: { pos: a, normal: na }, pinB: { pos: b, normal: nb }, cables: field, radius: R });
      rope.settle();
      const c = rope.curve();
      curves.push(c);
      field?.add(c.getSpacedPoints(Math.ceil(c.getLength() / 0.02)), R + 0.001);
    }
    return curves;
  };
  const minGap = (curves) => { let m = Infinity; for (let i = 0; i < curves.length; i++) for (let j = i + 1; j < curves.length; j++) m = Math.min(m, gap(curves[i], curves[j])); return m; };
  // Buendel im Rack: 6 Switch-Ports (1.4 cm Abstand) -> 6 Patchpanel-Ports 1 HE hoeher, je 0.5 m (haengen durch)
  const bundle = Array.from({ length: 6 }, (_, k) => [V(1.6, 1.87, -1.8 + k * 0.014), V(1.6, 1.915, -1.75 + k * 0.014), n, n, 0.5]);
  const loose = minGap(lay(bundle, false)), packed = minGap(lay(bundle, true));
  check('Ebene 4 Buendel: ohne Feld ineinander', loose < 2 * R, `(kleinster Achsabstand ${(loose * 1000).toFixed(1)} mm)`);
  check('Ebene 4 Buendel: mit Feld nebeneinander', packed > 2 * R * 0.9, `(kleinster Achsabstand ${(packed * 1000).toFixed(1)} mm, Kabel ${(2 * R * 1000).toFixed(1)} mm dick)`);
  // Kreuzung: ein Kabel liegt laengs am Boden, ein zweites 3-m-Kabel faellt quer darueber
  {
    const field = new CableField();
    field.add([V(1.6, R, -3.0), V(1.6, R, -1.0)], R);
    const a = V(0.6, 0.5, -2.0), b = V(2.6, 0.5, -2.0), down = V(0, -1, 0);
    const rope = new Rope(ropeStart(a, down, b, down, 3, []), 3, { pinA: { pos: a, normal: down }, pinB: { pos: b, normal: down }, cables: field, radius: R });
    rope.settle();
    const c = rope.curve();
    const over = c.getSpacedPoints(600).filter((p) => Math.abs(p.x - 1.6) < 0.004 && Math.abs(p.z + 2) < 0.3);
    const y = over.length ? Math.min(...over.map((p) => p.y)) : NaN;
    check('Ebene 4 Kreuzung: zweites liegt auf dem ersten', y > 3 * R * 0.9, `(Achse ueber dem liegenden Kabel bei y ${(y * 1000).toFixed(1)} mm, erwartet ~${(3 * R * 1000).toFixed(1)} mm)`);
  }
  const again = lay(bundle, true).map((c) => c.points.map((p) => p.toArray().join()).join()).join('|');
  const once = lay(bundle, true).map((c) => c.points.map((p) => p.toArray().join()).join()).join('|');
  check('Ebene 4 deterministisch (gleiche Reihenfolge -> gleiche Form)', again === once);
}

// --- Kollision im echten Rack (Roh-GLB): alle Switch -> Patchpanel-Paare -----------------------
const url = new URL('../../assets/out/test_room_rack_pbr.raw.glb', import.meta.url);
if (!existsSync(url)) {
  console.log('SKIP Rack-Test: raw GLB fehlt');
} else {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const buf = readFileSync(url);
  const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  gltf.scene.updateMatrixWorld(true);
  const hulls = deviceHulls(gltf.scene);
  const ports = new Map();
  gltf.scene.traverse((o) => {
    if (o.isMesh && o.userData.leyonet_overlay === 'port') {
      const m = quadMatrix(o);
      ports.set(o.name, { pos: new THREE.Vector3().setFromMatrixPosition(m),
        normal: new THREE.Vector3().setFromMatrixColumn(m, 2).normalize() });
    }
  });
  const sw = ['coreswitch_U37', 'switch_U39', 'switch_U41'], pp = ['U38', 'U40', 'U42']; // U37 = Core-Switch (L7)
  let pairs = 0, free = 0, naiveHits = 0, blocked = [];
  let ropes = 0, ropeHits = 0;
  const ropeMs = [];
  const lens = {};
  for (const s1 of sw) for (const p1 of pp) for (let k = 1; k <= 24; k++) {
    const id = String(k).padStart(2, '0');
    const a = ports.get(`r1_${s1}_port_${id}`), b = ports.get(`r1_patchpanel_${p1}_port_${id}`);
    pairs++;
    const naive = routeCable(a.pos, a.normal, b.pos, b.normal);
    if (!naive.blocked && cableCollision(naive.curve, hulls)) naiveHits++;
    const r = routeCable(a.pos, a.normal, b.pos, b.normal, hulls);
    if (r.blocked) { blocked.push(`${s1}/${id}->${p1}`); continue; }
    if (!cableCollision(r.curve, hulls)) free++;
    lens[r.length] = (lens[r.length] ?? 0) + 1;
    if (k % 6 === 1) { // Seil-Stichprobe: 4 Ports pro Switch/Panel-Paar
      const rope = new Rope(r.curve, r.length, { pinA: { pos: a.pos, normal: a.normal }, pinB: { pos: b.pos, normal: b.normal },
        obstacles: hulls.map((h) => h.box) });
      const t0 = performance.now();
      rope.settle();
      ropeMs.push(performance.now() - t0);
      ropes++;
      if (cableCollision(rope.curve(), hulls)) ropeHits++;
    }
  }
  console.log(`     Rack: ${hulls.length} Geraete-Huellen, ${pairs} Paare, naiv kollidierend ${naiveHits}, Laengen ${JSON.stringify(lens)}`);
  check('Rack: alle Routen frei oder begruendet abgelehnt', free + blocked.length === pairs,
    `(frei ${free}, abgelehnt ${blocked.length}${blocked.length ? ': ' + blocked.slice(0, 4).join(', ') : ''})`);
  ropeMs.sort((x, y) => x - y);
  // Treffer an Ecken faengt CableManager._hang ab (Rueckfall auf die analytische Route) - hier nur Quote
  check('Rack Seil: hoechstens 10 % Eckentreffer (Rueckfall analytisch)', ropeHits <= ropes * 0.1,
    `(${ropeHits}/${ropes}, settle median ${ropeMs[ropeMs.length >> 1].toFixed(1)} ms, max ${ropeMs.at(-1).toFixed(1)} ms)`);
}
// ---------- Plan v7 Stolperfalle ----------
{
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const cable = (id, pts) => ({ id, a: id, b: id, curve: new THREE.CatmullRomCurve3(pts) });
  const zones = { bounds: new THREE.Box3(V(0, -0.1, 0), V(6, 0, 4)), keepOut: [{ x0: 1, x1: 1.6, z0: 0, z1: 1 }] };
  const R = 0.003;
  const trips = tripHazards([
    cable('gang', [V(2, 1, 0.5), V(2, R, 1.5), V(3, R, 1.5), V(4, R, 1.5), V(4, 1, 0.5)]), // liegt 2 m quer im Gang
    cable('rack', [V(1.1, 1, 0.2), V(1.2, R, 0.5), V(1.5, R, 0.5), V(1.5, 1, 0.2)]), // nur im Rack-Grundriss
    cable('wand', [V(0.05, 1, 2), V(0.05, R, 2.5), V(0.05, R, 3), V(0.05, 1, 3.5)]), // an der Wand entlang
    cable('haengt', [V(2, 1.5, 3), V(3, 0.5, 3), V(4, 1.5, 3)]), // haengt durch, beruehrt den Boden nicht
  ], zones);
  const ids = trips.map((t) => t.cable.id);
  check('Stolperfalle: Kabel quer im Gang erkannt', ids.includes('gang'), `(${trips.map((t) => `${t.cable.id} ${t.length} m`).join(', ')})`);
  check('Stolperfalle: im Rack-Grundriss, an der Wand und haengend nicht', ids.length === 1, `(${ids.join(', ')})`);
  const g = trips.find((t) => t.cable.id === 'gang');
  check('Stolperfalle: Markierung auf dem liegenden Stueck', g && Math.abs(g.point.y) < 0.02 && g.length > 1.5, g ? `(y ${g.point.y.toFixed(3)}, ${g.length} m)` : '');
}
// --- Notebooks: Port seitlich, Kabel zum Nachbarn um das Geraet herum (hinten, sonst vorne), nie hindurch ---
{
  const B = (x0, x1) => ({ name: `t1_notebook_${x0}`, box: new THREE.Box3(V(x0, 0.74, -4.858), V(x1, 0.96, -4.555)) });
  const nb1 = B(5.334, 5.666), nb2 = B(5.834, 6.166);
  const desk = { name: 'tisch', box: new THREE.Box3(V(4.5, 0.70, -5.1), V(7, 0.74, -4.2)) };
  const pA = V(5.334, 0.749, -4.638), pB = V(5.834, 0.749, -4.638), nx = V(-1, 0, 0), back = V(0, 0, -1);
  const obst = [nb1, nb2, desk];
  const zr = (c) => { const z = c.getSpacedPoints(60).map((q) => q.z); return [Math.min(...z), Math.max(...z)]; };
  const long = ropeStart(pA, nx, pB, nx, 2.0, obst, back);
  const short = ropeStart(pA, nx, pB, nx, 1.0, obst, back);
  check('Notebooks: 2 m Kabel hinten herum, nicht durch NB1', !!long && zr(long)[0] < -4.858 && !cableCollision(long, [nb1, nb2], ROPE_TOUCH), long ? `(z ${zr(long).map((z) => z.toFixed(2))})` : '');
  check('Notebooks: 1 m reicht hinten nicht -> vorne herum', !!short && zr(short)[1] > -4.555 && !cableCollision(short, [nb1, nb2], ROPE_TOUCH), short ? `(z ${zr(short).map((z) => z.toFixed(2))})` : '');
}
// Kabelfuehrung im Rack (2026-12-08): Switch vorne U41 -> Server hinten U36, Server-PSU -> PDU rechts. Rack um 90 Grad gedreht.
{
  const mat = new THREE.Matrix4().compose(new THREE.Vector3(3.4, 0, -3.2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), new THREE.Vector3(1, 1, 1));
  const w = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(mat);
  const n = (z) => new THREE.Vector3(0, 0, z).transformDirection(mat);
  const dev = (name, y0, y1, z1) => { const local = new THREE.Box3(new THREE.Vector3(-0.241, y0, z1), new THREE.Vector3(0.241, y1, -0.075)); return { name, local, inv: mat.clone().invert(), mat, box: local.clone().applyMatrix4(mat) }; };
  const devs = [dev('sw', 1.87, 1.91, -0.40), dev('s38', 1.74, 1.78, -0.80), dev('s37', 1.69, 1.73, -0.80), dev('s36', 1.65, 1.69, -0.80), dev('kvm', 1.56, 1.60, -0.70)];
  const pdu = { name: 'pdu', local: new THREE.Box3(new THREE.Vector3(0.247, 0.15, -0.94), new THREE.Vector3(0.299, 1.88, -0.895)) };
  Object.assign(pdu, { inv: mat.clone().invert(), mat, box: pdu.local.clone().applyMatrix4(mat) });
  const data = rackRoute(w(-0.153, 1.895, -0.096), n(1), w(-0.090, 1.657, -0.801), n(-1), mat, { length: 2 });
  const ld = data.getLength();
  check('Rack: Datenkabel vorne -> hinten geht durch kein Geraet und nicht durch die PDU', !cableCollision(data, [...devs.slice(1), pdu], ROPE_TOUCH), `(${ld.toFixed(2)} m)`);
  check('Rack: Ueberlaenge als Serviceschlaufe (Kurve ~ Kabellaenge)', Math.abs(ld - 2) < 0.12, `(${ld.toFixed(2)} m)`);
  const pwr = rackRoute(w(-0.185, 1.89, -0.404), n(-1), w(0.273, 1.57, -0.942), n(-1), mat, { pdu: 'b', length: 1 });
  check('Rack: Stromkabel Switch -> PDU an den Servern vorbei, von hinten in die Steckdose', !cableCollision(pwr, devs.slice(1), ROPE_TOUCH)
    && pwr.getPoint(0.97).clone().applyMatrix4(mat.clone().invert()).z < -0.94, `(${pwr.getLength().toFixed(2)} m)`);
  const side = rackRoute(w(0.1, 1.0, -0.096), n(1), w(0.12, 1.3, -0.096), n(1), mat, { length: 0.5 });
  check('Rack: vorne -> vorne nicht durch den Kanal (haengt wie bisher vor dem Rack)', side === null);
}
process.exit(ok ? 0 : 1);
