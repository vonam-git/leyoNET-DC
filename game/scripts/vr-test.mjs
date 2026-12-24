// Plan v18 VR: Test ohne Brille - IWER (Meta, MIT, nur devDependency) emuliert eine Meta Quest 3 im Chromium von playwright.
// Prueft: WebXR erkannt, Sitzung, Kopfhoehe, Laufen (linker Stick), Drehen (rechter Stick), echtes Gehen, Zielstrahl,
// Lichtschalter per Strahl + Abzug (nur der eigene Raum), Hinweistafel, Fenster als Tafel (Klick, Scrollen, Tastatur,
// Schliessen), Kamera danach normal.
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
// Fenster in der Brille: Y oeffnet das Menue als Tafel, VR laeuft weiter
const press = async (hand, btn) => {
  await p.evaluate(([h, b]) => __xrdev.controllers[h].updateButtonValue(b, 1), [hand, btn]);
  await p.waitForTimeout(250);
  await p.evaluate(([h, b]) => __xrdev.controllers[h].updateButtonValue(b, 0), [hand, btn]);
  await p.waitForTimeout(400);
};
// Rechten Controller auf einen Weltpunkt richten (Pose im Rig-Raum = XR-Raum)
await p.evaluate(() => {
  window.__aimAt = (target) => {
    const d = __dc, T = d.THREE, rig = d.vr.rig;
    rig.updateMatrixWorld(true);
    const tl = target.clone().applyMatrix4(rig.matrixWorld.clone().invert());
    const c = __xrdev.controllers.right, head = d.camera.position;
    c.position.set(head.x + 0.15, head.y - 0.3, head.z);
    const dir = tl.sub(new T.Vector3(c.position.x, c.position.y, c.position.z)).normalize();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, -1), dir);
    c.quaternion.set(q.x, q.y, q.z, q.w);
  };
  // Mitte eines Elements im echten Fenster -> Punkt auf der Tafel
  window.__aimEl = (el) => {
    const pn = __dc.vr.panel, win = pn.win, r = el.getBoundingClientRect(), w = win.getBoundingClientRect();
    const u = (r.left + r.width / 2 - w.left) / w.width, v = 1 - (r.top + r.height / 2 - w.top) / w.height;
    pn.view.mesh.updateMatrixWorld(true);
    __aimAt(pn.view.mesh.localToWorld(new __dc.THREE.Vector3(u - 0.5, v - 0.5, 0)));
  };
  window.__aimKey = (ch) => {
    const pn = __dc.vr.panel, k = pn.keys.find((q) => q.layer === pn.layer && q.ch === ch);
    pn.kbd.mesh.updateMatrixWorld(true);
    __aimAt(pn.kbd.mesh.localToWorld(new __dc.THREE.Vector3((k.x + k.w / 2) / 1200 - 0.5, 0.5 - (k.y + k.h / 2) / 520, 0)));
  };
});
const panelPng = async (name) => {
  const url = await p.evaluate(() => __dc.vr.panel.view.canvas.toDataURL('image/png'));
  fs.writeFileSync(OUT + name, Buffer.from(url.split(',')[1], 'base64'));
};
await press('left', 'y-button');
await p.waitForTimeout(600);
const m = await p.evaluate(() => { const pn = __dc.vr.panel; return { pres: __dc.renderer.xr.isPresenting, ui: !!__dc.ui?.open, panel: pn.open, renders: pn.renders, err: pn.error ?? null, ms: Math.round(pn.drawMs), size: [pn.view.canvas.width, pn.view.canvas.height], vis: pn.group.visible }; });
ok('Y oeffnet Menue als Tafel, VR laeuft weiter', m.pres && m.ui && m.panel && m.vis && m.renders > 0 && !m.err, JSON.stringify(m));
await panelPng('vr_menue.png');
// Strahl auf «Einstellungen» und Abzug
const titel = () => p.evaluate(() => document.querySelector('.ui-win .ui-head .t')?.textContent ?? null);
await p.evaluate(() => __aimEl([...document.querySelectorAll('.ui-win .menu-btn')].find((b) => /Einstellungen/.test(b.textContent))));
await p.waitForTimeout(400);
const hv = await p.evaluate(() => { const pn = __dc.vr.panel, e = pn.pt && document.elementFromPoint(pn.pt.x, pn.pt.y); return { dot: pn.dot.visible, pt: pn.pt, win: JSON.stringify(pn.win.getBoundingClientRect()), at: e ? e.tagName + '.' + e.className : null, hover: pn.hover?.closest('.menu-btn')?.textContent?.slice(0, 20) ?? null }; });
await press('right', 'trigger');
const t1 = await titel();
ok("Strahl + Abzug klickt im Fenster", hv.dot && /Einstellungen/.test(hv.hover ?? '') && /Einstellungen/.test(t1 ?? ''), JSON.stringify({ hv, t1 }));
await p.waitForTimeout(400);
await panelPng('vr_einstellungen.png');
// Scrollen mit dem rechten Stick
await p.evaluate(() => __aimEl(document.querySelector('.ui-win .ui-body')));
await p.waitForTimeout(300);
const sc0 = await p.evaluate(() => document.querySelector('.ui-win .ui-body').scrollTop);
await p.evaluate(() => __xrdev.controllers.right.updateAxes('thumbstick', 0, 1));
await p.waitForTimeout(500);
await p.evaluate(() => __xrdev.controllers.right.updateAxes('thumbstick', 0, 0));
await p.waitForTimeout(300);
const sc1 = await p.evaluate(() => { const b = document.querySelector('.ui-win .ui-body'); return { top: b.scrollTop, max: b.scrollHeight - b.clientHeight }; });
ok('rechter Stick scrollt', sc1.max <= 0 || sc1.top > sc0, JSON.stringify({ sc0, sc1 }));
await panelPng('vr_einstellungen_scroll.png');
// B schliesst, VR bleibt
await press('right', 'b-button');
const c1 = await p.evaluate(() => ({ ui: !!__dc.ui?.open, panel: __dc.vr.panel.open, pres: __dc.renderer.xr.isPresenting }));
ok('B schliesst das Fenster, VR bleibt', !c1.ui && !c1.panel && c1.pres, JSON.stringify(c1));
// Notebook-Terminal mit der Tastatur in der Brille
const nbinfo = await p.evaluate(async () => { await __dc.ui.openNotebook('nb1'); return { t: document.querySelector('.ui-win .ui-head .t')?.textContent, tabs: [...document.querySelectorAll('.ui-win .ui-tabs button')].map((b) => b.textContent) }; });
console.log('nb1', JSON.stringify(nbinfo));
await p.waitForTimeout(500);
await p.evaluate(() => __aimEl(document.querySelector('.ui-win .boot .pwr')));
await p.waitForTimeout(300);
await press('right', 'trigger'); // Einschaltknopf per Strahl
await panelPng('vr_boot.png');
await p.waitForFunction(() => [...document.querySelectorAll('.ui-win .ui-tabs button')].some((b) => b.textContent === 'Terminal'), null, { timeout: 20000 });
await p.waitForTimeout(500);
await p.waitForTimeout(800);
await p.evaluate(() => __aimEl([...document.querySelectorAll('.ui-win .ui-tabs button')].find((b) => b.textContent === 'Terminal')));
await p.waitForTimeout(300);
await press('right', 'trigger');
await p.waitForTimeout(600);
const k0 = await p.evaluate(() => ({ kbd: __dc.vr.panel.kbdShown, focus: document.activeElement?.tagName, tab: document.querySelector('.ui-win .ui-tabs .on')?.textContent }));
ok('Terminal-Reiter per Strahl, Tastatur erscheint', k0.kbd && k0.focus === 'INPUT' && k0.tab === 'Terminal', JSON.stringify(k0));
for (const ch of 'help') { await p.evaluate((c) => __aimKey(c), ch); await p.waitForTimeout(150); await press('right', 'trigger'); }
const typed = await p.evaluate(() => document.activeElement?.value);
await p.evaluate(() => __dc.vr.panel.type('\n'));
await p.waitForTimeout(800);
const term = await p.evaluate(() => document.querySelector('.ui-win .ui-term pre')?.textContent ?? '');
ok('Tippen in der Brille, Enter fuehrt aus', typed === 'help' && /help/.test(term) && term.split('\n').length > 3, JSON.stringify({ typed, term: term.slice(0, 160) }));
await p.waitForTimeout(400);
await panelPng('vr_terminal.png');
await p.screenshot({ path: OUT + 'vr_3.png' });
await press('left', 'y-button'); // Y schliesst das Fenster
const c2 = await p.evaluate(() => ({ ui: !!__dc.ui?.open, pres: __dc.renderer.xr.isPresenting }));
ok('Y schliesst das Fenster', !c2.ui && c2.pres, JSON.stringify(c2));
// Sitzung beenden -> normale Kamera
await p.evaluate(() => __dc.vr.stop());
await p.waitForTimeout(800);
const back = await p.evaluate(() => ({ active: __dc.vr.active, parent: __dc.camera.parent?.name ?? null, head: __dc.camera.position.toArray().map((v) => +v.toFixed(2)), pl: __dc.player.position.toArray().map((v) => +v.toFixed(2)) }));
ok('nach VR wieder normale Kamera', !back.active && !back.parent && Math.hypot(back.head[0] - back.pl[0], back.head[2] - back.pl[2]) < 0.1, JSON.stringify(back));
console.log(errs.length ? errs.join('\n') : 'keine Fehler in der Konsole');
await br.close();
process.exitCode = fehler || errs.length ? 1 : 0;
