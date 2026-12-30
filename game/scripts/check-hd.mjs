// Plan v15: HD-Satz (privates Repo, assets/hd) hat dieselben Nodes, Klickflaechen, LEDs und Manifeste wie der Web-Satz.
// Ohne HD-Satz (CI, Klone) wird der Test uebersprungen. Die feinen Stecker (cables.js) werden immer geprueft.
import { existsSync, readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { finePlug, plugMatrix } from '../src/cables.js';

let bad = 0;
const check = (n, ok, info = '') => { console.log(ok ? 'OK  ' : 'FAIL', n, info); if (!ok) bad++; };

for (const cls of ['copper', 'sfp', 'power']) {
  const p = { cls, name: 'r1_switch_U1_port_02', pos: new THREE.Vector3(1, 2, 3), normal: new THREE.Vector3(0, 0, -1),
    basis: new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0.016, 0), new THREE.Vector3(0.0116, 0, 0), new THREE.Vector3(0, 0, -1)) };
  const g = finePlug(p).applyMatrix4(plugMatrix(p));
  g.computeBoundingBox();
  const b = g.boundingBox, m = plugMatrix(p);
  check(`Stecker ${cls}: sitzt am Port und zeigt nach aussen`, m.determinant() > 0 && b.max.z > 3 && b.max.z < 3.011 && b.min.z < 2.975
    && Math.abs((b.min.x + b.max.x) / 2 - 1) < 0.001 && !!g.attributes.color);
}

const out = (f) => new URL(`../../assets/out/${f}`, import.meta.url), hd = (f) => new URL(`../../assets/hd/${f}`, import.meta.url);
const glb = (u) => { const b = readFileSync(u); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); };
/** Plan v17 Q: Grafikspeicher der Texturen schaetzen. KTX2 (UASTC/ETC1S) wird zu BC7/BC1 bzw. ASTC transkodiert:
 *  1 Byte/Pixel, Mipmaps +1/3. Andere Bilder (PNG/JPEG) liegen als RGBA8 im Speicher: 4 Byte/Pixel. */
const texVram = (u) => {
  const b = readFileSync(u), j = glb(u), jl = b.readUInt32LE(12), bin = 20 + jl + 8;
  let sum = 0;
  for (const im of j.images ?? []) {
    const v = j.bufferViews[im.bufferView], o = bin + (v.byteOffset ?? 0);
    if (im.mimeType === 'image/ktx2') sum += b.readUInt32LE(o + 20) * Math.max(1, b.readUInt32LE(o + 24)) * 4 / 3;
    else if (im.mimeType === 'image/png') sum += b.readUInt32BE(o + 16) * b.readUInt32BE(o + 20) * 4 * 4 / 3;
    else sum += v.byteLength * 10 * 4 / 3; // JPEG ohne Kopf-Parser: grob 10:1
  }
  return sum;
};
/** Node -> Huelle im Elternraum (Accessor-Grenzen ueberleben Draco) */
const boxes = (j) => new Map((j.nodes ?? []).filter((n) => n.name).map((n) => {
  const b = new THREE.Box3();
  for (const p of j.meshes?.[n.mesh]?.primitives ?? []) { const a = j.accessors[p.attributes.POSITION]; b.union(new THREE.Box3(new THREE.Vector3(...a.min), new THREE.Vector3(...a.max))); }
  return [n.name, b.isEmpty() ? null : b.applyMatrix4(n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(
    new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1]))))];
}));
for (const [name, side] of [['room_v3', 'manifest'], ['kit', 'kit'], ['office_v1', 'manifest'], ['office_ext', 'manifest'], ['aussen_natur', 'kit']]) {
  if (!existsSync(hd(`${name}.glb`))) { console.log(`SKIP: assets/hd/${name}.glb fehlt (privater HD-Satz)`); continue; }
  const w = boxes(glb(out(`${name}.glb`))), h = boxes(glb(hd(`${name}.glb`)));
  const diff = [...w.keys()].filter((n) => !h.has(n)).concat([...h.keys()].filter((n) => !w.has(n)));
  check(`${name}: gleiche Nodes`, !diff.length, `${w.size} ${diff.slice(0, 5).join(', ')}`);
  const far = [...w].filter(([n, b]) => /_(port_|led_|display$|kvm_kvm$|screen)/.test(n) && b && h.get(n) && Math.max(b.min.distanceTo(h.get(n).min), b.max.distanceTo(h.get(n).max)) > 3e-4).map(([n]) => n);
  check(`${name}: Klickflaechen und LEDs am selben Ort`, !far.length, far.slice(0, 5).join(', '));
  const js = (u) => JSON.stringify(JSON.parse(readFileSync(u, 'utf8')));
  check(`${name}: ${side}.json gleich`, js(out(`${name}.${side}.json`)) === js(hd(`${name}.${side}.json`)));
  check(`${name}: unter 200 MB`, statSync(hd(`${name}.glb`)).size < 200e6, `${(statSync(hd(`${name}.glb`)).size / 1e6).toFixed(1)} MB`); // User 2026-12-23
  const vram = texVram(hd(`${name}.glb`));
  check(`${name}: Grafikspeicher Texturen unter 512 MB`, vram < 512e6, `~${(vram / 1e6).toFixed(0)} MB`);
}
// G07: Kabelteile (kein Manifest) - gleiche Vorlagen und Ursprung, HD-Grenzen laut Auftrag
if (existsSync(hd('kabel.glb'))) {
  const w = boxes(glb(out('kabel.glb'))), h = boxes(glb(hd('kabel.glb')));
  const diff = [...w.keys()].filter((n) => !h.has(n)).concat([...h.keys()].filter((n) => !w.has(n)));
  check('kabel: gleiche Nodes', !diff.length, `${w.size} ${diff.join(', ')}`);
  const far = [...w].filter(([n, b]) => b && h.get(n) && Math.max(b.min.distanceTo(h.get(n).min), b.max.distanceTo(h.get(n).max)) > (/binder/.test(n) ? 1.5e-3 : 1e-3)).map(([n]) => n);
  check('kabel: Teile gleich gross (1 mm, Binder 1.5 mm: Web-Ring mit weniger Segmenten weiter)', !far.length, far.join(', '));
  check('kabel: unter 30 MB', statSync(hd('kabel.glb')).size < 30e6, `${(statSync(hd('kabel.glb')).size / 1e6).toFixed(1)} MB`);
  const vram = texVram(hd('kabel.glb'));
  check('kabel: Grafikspeicher Texturen unter 64 MB', vram < 64e6, `~${(vram / 1e6).toFixed(0)} MB`);
} else console.log('SKIP: assets/hd/kabel.glb fehlt (privater HD-Satz)');
console.log(bad ? `${bad} Fehler` : 'ALLES OK');
process.exit(bad ? 1 : 0);
