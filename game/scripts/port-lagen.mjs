// Port-Lagen je Bausatz-Vorlage (2026-12-08) fuer die Kabellaenge im Rack (rackweg.js): Spiel, Kern, Server-Nachspiel und
// Kabelordnung rechnen denselben Weg. Liest den Roh-GLB des Bausatzes (ohne Draco) mit derselben Klon- und Port-Logik wie
// das Spiel (Placement._clone, batch.quadMatrix) und schreibt assets/out/kit.ports.json.
//   node scripts/port-lagen.mjs           -> neu schreiben (nach jedem Kit-Bau)
//   node scripts/port-lagen.mjs --check   -> nur pruefen, ob die Datei zum Roh-GLB passt (ohne Roh-GLB: SKIP)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { Placement } = await import('../src/placement.js');
const { quadMatrix } = await import('../src/batch.js');

const raw = new URL('../../assets/out/kit.raw.glb', import.meta.url);
const out = new URL('../../assets/out/kit.ports.json', import.meta.url);
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
if (!existsSync(raw)) {
  console.log('SKIP: kit.raw.glb fehlt (blender -b -P blender/tasks/kit.py)');
  process.exit(0);
}
const buf = readFileSync(raw);
const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
gltf.scene.updateMatrixWorld(true);
const pl = new Placement({ scene: new THREE.Scene(), kitScene: gltf.scene, kit, slots: [] });
const r4 = (v) => +v.toFixed(4);
const table = {};
for (const t of kit.templates) {
  if (!Object.keys(t.ports ?? {}).length && !(t.parts ?? []).some((p) => Object.keys(p.ports ?? {}).length)) continue;
  const c = pl._clone(t.node, 'X');
  c.updateMatrixWorld(true);
  c.traverse((o) => {
    if (!o.isMesh || o.userData.leyonet_overlay !== 'port') return;
    const m = /^X_?(.*)_port_(.+)$/.exec(o.name);
    if (!m) return;
    const key = m[1] ? `${t.node}_${m[1]}` : t.node; // Teil einer Vorlage (PDU im Rack): kit_rack_pdu_0u_L
    const q = quadMatrix(o);
    const p = new THREE.Vector3().setFromMatrixPosition(q);
    const n = new THREE.Vector3().setFromMatrixColumn(q, 2).normalize();
    (table[key] ??= {})[m[2]] = { p: [r4(p.x), r4(p.y), r4(p.z)], n: [r4(n.x), r4(n.y), r4(n.z)] };
  });
}
const text = `${JSON.stringify(table, null, 1)}\n`;
if (process.argv.includes('--check')) {
  const same = existsSync(out) && readFileSync(out, 'utf8') === text;
  console.log(`${same ? 'OK  ' : 'FAIL'} kit.ports.json passt zum Roh-GLB${same ? '' : ' - node scripts/port-lagen.mjs ausfuehren'}`);
  process.exit(same ? 0 : 1);
}
writeFileSync(out, text);
console.log(`kit.ports.json: ${Object.keys(table).length} Vorlagen, ${Object.values(table).reduce((n, x) => n + Object.keys(x).length, 0)} Ports`);
