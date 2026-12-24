// Plan v17 Q2: Ueberlappungen im Spiel. Laedt ein Level (Default DEMOB, voll ausgebaut), prueft jedes platzierte Geraet
// (Huelle 4 mm verkleinert) gegen die Dreiecke aller statischen Meshes (Raum, Buero, Ostfluegel) und gegen die anderen
// Geraete. Geraete im eigenen Rack (Einbau) zaehlen nicht. Die Meshes selbst prueft blender/check_overlap.py.
// Nur lokal (Dev-Server, Chromium aus playwright): node scripts/ueberlappung.mjs [LEVEL]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';

const LEVEL = process.argv[2] ?? 'DEMOB';
const URL0 = process.env.DC_URL ?? 'http://localhost:5199';
const exe = fs.globSync(os.homedir() + '/.cache/ms-playwright/chromium-*/*/chrome')[0];
const br = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const ctx = await br.newContext({ viewport: { width: 960, height: 540 } });
await ctx.addInitScript(() => localStorage.setItem('leyonet-dc.settings', JSON.stringify({ quality: 'mittel', autoRes: false })));
const p = await ctx.newPage();
p.setDefaultTimeout(600000);
p.on('pageerror', (e) => console.log('PAGE', e.message));
await p.goto(`${URL0}/?level=L1&buero=1&hd=0`);
await p.waitForFunction(() => window.__dc?.room?.bereit && window.__dc?.room?.kern && !document.querySelector('#loading'), null, { timeout: 600000 });
const res = await p.evaluate(async (level) => {
  const d = __dc, { THREE } = d;
  const warte = (f) => new Promise((r) => { const w = () => (f() ? r() : setTimeout(w, 200)); w(); });
  await d.startSession(level);
  d.ui.close?.(true);
  await d.ensureOffice?.();
  await warte(() => d.room.office?.ready && d.room.office.batches?.length >= 2 && d.room.placement?.placed?.length);
  await new Promise((r) => setTimeout(r, 3000));
  d.scene.updateMatrixWorld(true);

  // statische Dreiecke in ein 0.5-m-Raster
  const G = 0.5, grid = new Map(), tris = [];
  const key = (x, y, z) => `${x},${y},${z}`;
  const meshes = [...(d.room.static?.merged ?? []), ...(d.room.office?.batch?.merged ?? [])];
  for (const m of meshes) {
    const pos = m.geometry.attributes.position, idx = m.geometry.index;
    const n = idx ? idx.count : pos.count;
    const v = (i) => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld);
    for (let i = 0; i < n; i += 3) {
      const t = new THREE.Triangle(v(i), v(i + 1), v(i + 2)), b = new THREE.Box3().setFromPoints([t.a, t.b, t.c]);
      const k = tris.push({ t, name: m.name }) - 1;
      for (let x = Math.floor(b.min.x / G); x <= Math.floor(b.max.x / G); x++)
        for (let y = Math.floor(b.min.y / G); y <= Math.floor(b.max.y / G); y++)
          for (let z = Math.floor(b.min.z / G); z <= Math.floor(b.max.z / G); z++) {
            const kk = key(x, y, z);
            if (!grid.has(kk)) grid.set(kk, []);
            grid.get(kk).push(k);
          }
    }
  }
  // Geraete: Welt-Huellen, gemessen vor dem Buendeln (placement.devBoxes)
  const devs = (d.room.placement.devBoxes ?? []).map((x) => ({ name: x.node, rack: x.rack, box: x.box.clone().expandByScalar(-0.004) }))
    .filter((x) => !x.box.isEmpty());
  // Easteregg Papierkorb + Kugeln (STATUS 2026-12-16: «Papierkorb steht in einem Moebel»)
  const papier = d.room.papier;
  for (const o of [papier?.bin, ...(papier?.balls ?? []).map((b) => b.obj)].filter(Boolean)) {
    o.updateMatrixWorld(true);
    devs.push({ name: o.name, rack: null, box: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) });
  }
  const props = papier?.on ? 1 + papier.balls.length : 0;
  const imRack = (x) => !!x.rack;
  const hits = [];
  for (const dv of devs) {
    if (imRack(dv)) continue;                                     // Einbaugeraete stecken im Rack (das Rack selbst wird geprueft)
    const b = dv.box, seen = new Set();
    for (let x = Math.floor(b.min.x / G); x <= Math.floor(b.max.x / G); x++)
      for (let y = Math.floor(b.min.y / G); y <= Math.floor(b.max.y / G); y++)
        for (let z = Math.floor(b.min.z / G); z <= Math.floor(b.max.z / G); z++)
          for (const k of grid.get(key(x, y, z)) ?? []) {
            if (seen.has(k)) continue;
            seen.add(k);
            if (b.intersectsTriangle(tris[k].t)) { hits.push({ geraet: dv.name, mit: tris[k].name, wo: tris[k].t.a.toArray().map((q) => +q.toFixed(2)) }); x = y = z = 1e9; }
          }
  }
  for (let i = 0; i < devs.length; i++) for (let j = i + 1; j < devs.length; j++) {
    const a = devs[i], c = devs[j];
    if (imRack(a) || imRack(c)) continue;
    if (a.box.intersectsBox(c.box)) hits.push({ geraet: a.name, mit: c.name, wo: a.box.getCenter(new THREE.Vector3()).toArray().map((q) => +q.toFixed(2)) });
  }
  return { level, geraete: devs.length, papierkorb: props, statischeDreiecke: tris.length, treffer: hits };
}, LEVEL);
console.log(JSON.stringify({ ...res, treffer: res.treffer.slice(0, 60) }, null, 1));
console.log(res.treffer.length ? `${res.treffer.length} Ueberlappungen` : 'KEINE Ueberlappungen');
await br.close();
process.exit(res.treffer.length ? 1 : 0);
