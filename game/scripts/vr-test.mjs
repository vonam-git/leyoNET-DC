// Plan v18 VR: Test ohne Brille - IWER (Meta, MIT, nur devDependency) emuliert eine Meta Quest 3 im Chromium von playwright.
// Prueft: WebXR erkannt, Sitzung, Kopfhoehe, Laufen (linker Stick), Drehen (rechter Stick), echtes Gehen, Zielstrahl,
// Lichtschalter per Strahl + Abzug (nur der eigene Raum), Hinweistafel, Menue pausiert VR, Kamera danach normal.
// Nur lokal (braucht Dev-Server): DC_URL=http://localhost:5199 node scripts/vr-test.mjs
import { chromium } from 'playwright-core';
import { buildSync } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
const HERE = new URL('.', import.meta.url).pathname;
const URL0 = process.env.DC_URL ?? 'http://localhost:5199';
const OUT = process.env.VR_OUT ?? HERE + '../../blender/render/vr/'; // Bilder (nicht im Git)
fs.mkdirSync(OUT, { recursive: true });
const iwer = buildSync({ stdin: { contents: "import * as IWER from 'iwer'; window.IWER = IWER;", resolveDir: HERE }, bundle: true, format: 'iife', write: false }).outputFiles[0].text;
const exe = fs.globSync(os.homedir() + '/.cache/ms-playwright/chromium-*/*/chrome')[0];
const br = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const ctx = await br.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript({ content: iwer + ';window.__xrdev=new IWER.XRDevice(IWER.metaQuest3);window.__xrdev.installRuntime({ forceInstall: true });' });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGE ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/502/.test(m.text())) errs.push('CERR ' + m.text().slice(0, 200)); if (m.type() === 'warning' && /XR|VR/.test(m.text())) errs.push('WARN ' + m.text().slice(0, 200)); });
await p.goto(`${URL0}/?level=L1&hd=0`);
await p.waitForFunction(() => window.__dc?.room?.bereit && !document.querySelector('#loading'), null, { timeout: 600000 });
await p.evaluate(() => __dc.startSession('L1', true));
await p.waitForFunction(() => window.__dc?.room?.bereit && window.__dc?.player, null, { timeout: 600000 });
await p.waitForTimeout(1500);
let fehler = 0;
const ok = (n, c, info = '') => { if (!c) fehler++; console.log(`${c ? 'OK  ' : 'FEHL'} ${n} ${info}`); };
const st = await p.evaluate(async () => { await __dc.vr.supported; return __dc.vr.status; });
ok('WebXR erkannt', st === 'ja', st);
const p0 = await p.evaluate(() => __dc.player.position.toArray().map((v) => +v.toFixed(2)));
await p.evaluate(() => { document.querySelectorAll('.ui-overlay,.ui').forEach(() => {}); __dc.ui?.close?.(); });
const started = await p.evaluate(() => __dc.vr.start());
await p.waitForTimeout(1500);
const s1 = await p.evaluate(() => ({ pres: __dc.renderer.xr.isPresenting, parent: __dc.camera.parent?.name, rig: __dc.vr.rig.position.toArray().map((v) => +v.toFixed(2)), head: __dc.camera.getWorldPosition(new __dc.THREE.Vector3()).toArray().map((v) => +v.toFixed(2)) }));
ok('Sitzung laeuft', started && s1.pres, JSON.stringify(s1));
ok('Kopf ueber dem Spieler', Math.hypot(s1.head[0] - p0[0], s1.head[2] - p0[2]) < 0.05 && s1.head[1] > 1.2, `Spieler ${p0}`);
await p.screenshot({ path: OUT + 'vr_1.png' });
// Laufen: linker Stick nach vorn
await p.evaluate(() => __xrdev.controllers.left.updateAxes('thumbstick', 0, -1));
await p.waitForTimeout(1000);
await p.evaluate(() => __xrdev.controllers.left.updateAxes('thumbstick', 0, 0));
await p.waitForTimeout(300);
const p1 = await p.evaluate(() => __dc.player.position.toArray().map((v) => +v.toFixed(2)));
ok('linker Stick bewegt', Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 0.4, `${p0} -> ${p1}`);
// Drehen: rechter Stick
const r0 = await p.evaluate(() => __dc.vr.rig.rotation.y);
await p.evaluate(() => __xrdev.controllers.right.updateAxes('thumbstick', 1, 0));
await p.waitForTimeout(400);
await p.evaluate(() => __xrdev.controllers.right.updateAxes('thumbstick', 0, 0));
await p.waitForTimeout(300);
const r1 = await p.evaluate(() => __dc.vr.rig.rotation.y);
ok('rechter Stick dreht 30 Grad', Math.abs(Math.abs(r1 - r0) - Math.PI / 6) < 0.01, `${(r0 * 57.3).toFixed(1)} -> ${(r1 * 57.3).toFixed(1)}`);
// Physisch gehen: Brille 0.5 m zur Seite
await p.evaluate(() => { __xrdev.position.x += 0.5; });
await p.waitForTimeout(500);
const p2 = await p.evaluate(() => ({ pl: __dc.player.position.toArray().map((v) => +v.toFixed(2)), head: __dc.camera.getWorldPosition(new __dc.THREE.Vector3()).toArray().map((v) => +v.toFixed(2)) }));
ok('Kopf-Verschiebung bewegt Spieler', Math.hypot(p2.pl[0] - p1[0], p2.pl[2] - p1[2]) > 0.3 && Math.hypot(p2.head[0] - p2.pl[0], p2.head[2] - p2.pl[2]) < 0.05, JSON.stringify(p2));
// Zielen: Strahl = rechter Controller
const aim = await p.evaluate(() => {
  const v = __dc.vr, ptr = v.pointer();
  const a = new __dc.THREE.Vector3().setFromMatrixPosition(v.aim.matrixWorld), b = ptr ? ptr.getWorldPosition(new __dc.THREE.Vector3()) : null;
  const ray = new __dc.THREE.Raycaster(); ray.setFromCamera(new __dc.THREE.Vector2(0, 0), v.aim);
  const d = ptr ? new __dc.THREE.Vector3(0, 0, -1).transformDirection(ptr.matrixWorld) : null;
  return { ptr: !!ptr, dist: b ? a.distanceTo(b) : -1, dot: d ? ray.ray.direction.dot(d) : 0, laser: ptr?.children[0].visible };
});
ok('Zielstrahl am rechten Controller', aim.ptr && aim.dist < 1e-3 && aim.dot > 0.999 && aim.laser, JSON.stringify(aim));
// Controller auf einen Lichtschalter richten und Abzug druecken
const sw = await p.evaluate(async () => {
  const d = __dc, T = d.THREE;
  let sw = null; d.scene.traverse((o) => { if (!sw && o.name === 'light_switch_1') sw = o; });
  if (!sw) return { err: 'kein Schalter' };
  const target = sw.getWorldPosition(new T.Vector3());
  // Spieler 0.9 m vor den Schalter stellen (Schalter-Normale ~ zur Raummitte)
  const n = new T.Vector3(0, 0, 1).transformDirection(sw.matrixWorld); n.y = 0; n.normalize();
  d.player.position.set(target.x, d.player.position.y, target.z - 0.9); // Serverraum liegt bei z < 0
  return { target: target.toArray(), on: d.room.lightsOn ?? null };
});
await p.waitForTimeout(400);
await p.evaluate(() => {
  const d = __dc, T = d.THREE, v = d.vr;
  let sw = null; d.scene.traverse((o) => { if (!sw && o.name === 'light_switch_1') sw = o; });
  const target = sw.getWorldPosition(new T.Vector3());
  // Controller-Pose (Rig-Raum = XR-Raum): auf den Schalter zeigen
  const rig = v.rig; rig.updateMatrixWorld(true);
  const inv = rig.matrixWorld.clone().invert();
  const tl = target.clone().applyMatrix4(inv);
  const c = __xrdev.controllers.right;
  const head = d.camera.position.clone();
  c.position.set(head.x + 0.15, head.y - 0.3, head.z);
  const dir = tl.clone().sub(c.position.clone ? new T.Vector3(c.position.x, c.position.y, c.position.z) : c.position).normalize();
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, -1), dir);
  c.quaternion.set(q.x, q.y, q.z, q.w);
});
await p.waitForTimeout(500);
const hov = await p.evaluate(() => ({ hit: __dc.room.interact.lastHit?.name ?? null, lights: null }));
const before = await p.evaluate(() => JSON.stringify([...(__dc.licht?.()?.on ?? [])]));
await p.evaluate(() => __xrdev.controllers.right.updateButtonValue('trigger', 1));
await p.waitForTimeout(300);
await p.evaluate(() => __xrdev.controllers.right.updateButtonValue('trigger', 0));
await p.waitForTimeout(500);
const after = await p.evaluate(() => JSON.stringify([...(__dc.licht?.()?.on ?? [])]));
ok('Strahl trifft Lichtschalter', /light_switch_1/.test(hov.hit ?? ''), JSON.stringify({ sw, hov }));
ok('Abzug schaltet Licht', before !== after, `${before} -> ${after}`);
await p.screenshot({ path: OUT + 'vr_2.png' });
// Tafel im Blickfeld
const hud = await p.evaluate(() => ({ vis: __dc.vr.hudMesh.visible, text: __dc.vr.hudText }));
ok('Hinweistafel', hud.vis && hud.text.length > 0, JSON.stringify(hud));
// Menue (Y links) -> VR pausiert
await p.evaluate(() => __xrdev.controllers.left.updateButtonValue('y-button', 1));
await p.waitForTimeout(400);
await p.evaluate(() => __xrdev.controllers.left.updateButtonValue('y-button', 0));
await p.waitForTimeout(800);
const end = await p.evaluate(() => ({ pres: __dc.renderer.xr.isPresenting, active: __dc.vr.active, ui: !!__dc.ui?.open, parent: __dc.camera.parent?.name ?? null }));
ok('Y oeffnet Menue, VR pausiert sauber', !end.pres && !end.active && end.ui && !end.parent, JSON.stringify(end));
await p.evaluate(() => __dc.ui.close());
await p.waitForTimeout(800);
await p.screenshot({ path: OUT + 'vr_3.png' });
const back = await p.evaluate(() => ({ head: __dc.camera.position.toArray().map((v) => +v.toFixed(2)), pl: __dc.player.position.toArray().map((v) => +v.toFixed(2)) }));
ok('nach VR wieder normale Kamera', Math.hypot(back.head[0] - back.pl[0], back.head[2] - back.pl[2]) < 0.1, JSON.stringify(back));
console.log(errs.length ? errs.join('\n') : 'keine Fehler in der Konsole');
await br.close();
process.exitCode = fehler || errs.length ? 1 : 0;
