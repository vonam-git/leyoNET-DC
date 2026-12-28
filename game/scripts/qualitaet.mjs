// Plan v17 Q1: Qualitaets-Messung. Rendert das Spiel aus genau den Kameras der Cycles-Ansichten (blender/lib/*.VIEWS,
// Bilder in blender/render/<raum>_pbr_<view>.png) und vergleicht: SSIM (Struktur), mittlere Helligkeit, Kontrast (ffmpeg).
// Dazu eine feste Bildreihe im voll ausgebauten Demo-Level DEMOB. Ergebnis: blender/render/qualitaet/<stufe>/ + bericht.md.
// Nur lokal (braucht Dev-Server auf :5199 und Chromium aus playwright): node scripts/qualitaet.mjs [web|hd|beide]
import { chromium } from 'playwright-core';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REN = path.join(ROOT, 'blender/render');
const URL0 = process.env.DC_URL ?? 'http://localhost:5199';
const W = 1600, H = 900; // wie render_view(res=(1600, 900))
const stufen = { web: ['web'], hd: ['hd'], beide: ['web', 'hd'] }[process.argv[2] ?? 'beide'];

/** Cycles-Kameras: [raum, view, pos, ziel, linse] in Blender-Koordinaten (aus den VIEWS der lib-Dateien gelesen) */
const views = [];
for (const [raum, datei] of [['room_v3', 'room_v3'], ['office_v1', 'office_v1'], ['office_ext', 'office_ext']]) {
  const src = fs.readFileSync(path.join(ROOT, `blender/lib/${datei}.py`), 'utf8');
  const blk = src.slice(src.indexOf('VIEWS = {'), src.indexOf('}', src.indexOf('VIEWS = {')));
  for (const m of blk.matchAll(/"(view_\w+)":\s*\(\(([^)]*)\),\s*\(([^)]*)\),\s*(\d+)\)/g)) {
    const png = path.join(REN, `${raum}_pbr_${m[1]}.png`);
    if (fs.existsSync(png)) views.push({ raum, view: m[1], pos: m[2].split(',').map(Number), ziel: m[3].split(',').map(Number), linse: +m[4], png });
  }
}
/** Blender (x, y, z) -> Spiel (x, z, -y) */
const g = ([x, y, z]) => [x, z, -y];

/** feste Bildreihe im Demo-Level (Spiel-Koordinaten): [name, pos, ziel, fov]
 *  rz_rack ab 2026-12-28 hinter Rack 1 im Gang (vorher z -1.6 = im Rack: man sah Port-Hotspots von hinten als schwarze Quadrate) */
const REIHE = [
  ['rz_tuer', [7.2, 1.65, -0.5], [3.0, 1.0, -3.2], 70], ['rz_reihe', [4.9, 1.6, -2.6], [1.2, 0.9, -2.6], 60],
  ['rz_rack', [1.9, 1.6, -0.55], [1.9, 1.3, -2.6], 55], ['rz_pult', [6.1, 1.6, -2.7], [6.1, 0.95, -6.0], 60],
  ['rz_glas', [0.6, 1.7, -0.6], [6.5, 1.2, -5.8], 70], ['gang', [0.6, 1.62, 1.2], [8.0, 1.3, 1.25], 62],
  ['bueros', [2.6, 1.65, 2.7], [2.6, 1.0, 8.4], 70], ['buero_tisch', [1.3, 1.12, 2.75], [0.35, 0.86, 3.45], 46],
  ['bespr', [-0.6, 1.65, 1.0], [-3.6, 0.9, 4.6], 70], ['service', [6.9, 1.65, 2.8], [6.2, 1.0, 8.0], 70],
  ['ost', [10.8, 1.65, 2.7], [10.8, 1.0, 8.4], 70], ['empfang', [15.1, 1.65, 2.7], [15.0, 0.9, 6.0], 70],
  ['leitung', [14.9, 1.65, -0.3], [16.4, 1.0, -3.6], 70], ['gang_ost', [8.6, 1.65, 1.2], [16.6, 1.1, 1.2], 70],
  ['aussen_haus', [5.0, 1.7, -24.0], [5.0, 1.5, -6.0], 58], ['aussen_weg', [5.0, 1.3, -8.2], [5.2, 1.0, -40.0], 60],
];

const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
/** SSIM, Helligkeit (Y-Mittel) und Kontrast (Y-Streuung) beider Bilder bei 800x450 */
function vergleich(a, b) {
  const run = (args) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8' }); return `${r.stdout}${r.stderr}`; };
  // Fenster ausblenden: die Cycles-Ansichten haben keinen Himmel (schwarz bzw. weiss). Dort setzt die Maske das Cycles-Bild
  // auch ins Spielbild, so zaehlt nur das Innere.
  const MASKE = "[1]scale=800:450,format=gray,lutyuv=y='if(lt(val,22)+gt(val,250),255,0)'[m1]";
  const s = run(['-i', a, '-i', b, '-lavfi', `[0]scale=800:450,format=gray[x];[1]scale=800:450,format=gray,split[y][y2];${MASKE};[x][y2][m1]maskedmerge[xm];[xm][y]ssim`, '-f', 'null', '-']);
  // Farbwaerme: Mittel R / Mittel B im Innern (warmes Licht > 1)
  const warm = (f) => {
    const o = run(['-i', f, '-i', b, '-filter_complex', `[0]scale=800:450,format=gbrp,extractplanes=r+b[r][bb];${MASKE.replace('[m1]', '[m]')};[m]negate,split[mr][mb];[r][mr]blend=all_mode=multiply,signalstats,metadata=print:key=lavfi.signalstats.YAVG[ro];[bb][mb]blend=all_mode=multiply,signalstats,metadata=print:key=lavfi.signalstats.YAVG[bo];[ro][bo]hstack`, '-f', 'null', '-']);
    const v = [...o.matchAll(/YAVG=([\d.]+)/g)].map((m) => +m[1]);
    return v.length >= 2 ? v[0] / v[1] : NaN;
  };
  const ssim = +(/All:([\d.]+)/.exec(s)?.[1] ?? NaN);
  const stat = (f) => {
    const o = run(['-i', f, '-vf', 'scale=800:450,format=gray,signalstats,metadata=print', '-f', 'null', '-']);
    const avg = +(/YAVG=([\d.]+)/.exec(o)?.[1] ?? NaN), lo = +(/YLOW=([\d.]+)/.exec(o)?.[1] ?? NaN), hi = +(/YHIGH=([\d.]+)/.exec(o)?.[1] ?? NaN);
    return { avg, spanne: hi - lo };
  };
  return { ssim, spiel: { ...stat(a), warm: warm(a) }, cycles: { ...stat(b), warm: warm(b) } };
}

const exe = fs.globSync(os.homedir() + '/.cache/ms-playwright/chromium-*/*/chrome')[0];
const br = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const bericht = [];
for (const stufe of stufen) {
  const dir = path.join(REN, 'qualitaet', stufe);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript((q) => localStorage.setItem('leyonet-dc.settings', JSON.stringify({ quality: q, autoRes: false })), stufe === 'hd' ? 'hd' : 'hoch');
  const p = await ctx.newPage();
  p.setDefaultTimeout(600000);
  p.on('pageerror', (e) => console.log('PAGE', e.message));
  await p.goto(`${URL0}/?level=L1&buero=1&hd=${stufe === 'hd' ? 1 : 0}`);
  await p.waitForFunction(() => window.__dc?.room?.bereit && window.__dc?.room?.kern && !document.querySelector('#loading'), null, { timeout: 600000 });
  await p.evaluate(async () => {
    const d = __dc;
    d.renderer.setAnimationLoop(null);
    d.renderer.setPixelRatio(1);
    d.renderer.setSize(innerWidth, innerHeight);
    document.querySelectorAll('body > *:not(canvas)').forEach((e) => (e.style.visibility = 'hidden'));
    d.player.traverse((o) => { if (o.isMesh || o.isSkinnedMesh) o.visible = false; });
    const warte = (f) => new Promise((r) => { const w = () => (f() ? r() : setTimeout(w, 200)); w(); });
    window.Q = {
      office: async () => { await d.ensureOffice?.(); await warte(() => d.room.office?.ready && d.room.office.batches?.length >= 2); d.room.office.setVisible?.(true); },
      demo: async () => { await d.startSession('DEMOB'); d.ui.close?.(true); await warte(() => d.room.aussen?.natur && d.room.aussen?.kuppel); await Q.office(); },
      licht: () => { d.setLights(true); d.setHour(10.5); },
      bild: (pos, ziel, fov) => {
        const c = d.camera, { THREE } = d;
        c.fov = fov; c.aspect = innerWidth / innerHeight; c.near = 0.03; c.updateProjectionMatrix();
        c.position.set(...pos); c.lookAt(new THREE.Vector3(...ziel)); c.updateMatrixWorld();
        d.player.position.set(pos[0], 0, pos[2]); // Gangtueren oeffnen sich fuer die Figur
        for (let i = 0; i < 30; i++) { d.room.aussen?.update(1 / 30); d.gang?.update?.(1 / 30); }
        d.renderer.render(d.scene, c);
        return d.renderer.domElement.toDataURL('image/png');
      },
    };
  });
  const foto = async (name, pos, ziel, fov) => {
    await p.evaluate(() => new Promise((r) => setTimeout(r, 400)));
    const url = await p.evaluate(([a, b, c]) => Q.bild(a, b, c), [pos, ziel, fov]);
    const f = path.join(dir, `${name}.png`);
    fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    return f;
  };

  // 1. Cycles-Vergleich im leeren Level (die Cycles-Ansichten zeigen keine platzierten Geraete)
  await p.evaluate(async () => { await Q.office(); Q.licht(); });
  for (const v of views) {
    const hfov = 2 * Math.atan(18 / v.linse), vfov = (2 * Math.atan(Math.tan(hfov / 2) * H / W) * 180) / Math.PI;
    const f = await foto(`cmp_${v.raum}_${v.view}`, g(v.pos), g(v.ziel), vfov);
    const m = vergleich(f, v.png);
    ff(['-y', '-i', f, '-i', v.png, '-filter_complex', '[0]scale=800:450[a];[1]scale=800:450[b];[a][b]hstack', path.join(dir, `paar_${v.raum}_${v.view}.jpg`)]);
    bericht.push({ stufe, art: 'cycles', name: `${v.raum}/${v.view}`, ...m });
    console.log(stufe, v.raum, v.view, 'SSIM', m.ssim.toFixed(3), 'Hell', m.spiel.avg.toFixed(0), '/', m.cycles.avg.toFixed(0));
  }
  // 2. feste Bildreihe im Demo-Level (voll ausgebaut)
  await p.evaluate(async () => { await Q.demo(); Q.licht(); });
  for (const [name, pos, ziel, fov] of REIHE) await foto(`reihe_${name}`, pos, ziel, fov);
  await ctx.close();
}
await br.close();

// Bericht
const z = (n, k = 3) => (Number.isFinite(n) ? n.toFixed(k) : '–');
const zeilen = ['# Qualitäts-Messung (Plan v17 Q1)', '', `Stand: ${new Date().toISOString().slice(0, 16)}`, '',
  'SSIM 1.0 = identisch mit Cycles. Helligkeit/Spanne: Y-Mittel und Y-Spanne (0–255) Spiel / Cycles.', '',
  'Fenster sind ausgeblendet (Cycles-Ansichten ohne Himmel). Wärme = Rot/Blau-Verhältnis im Innern (> 1 warm).', '',
  '| Stufe | Ansicht | SSIM | Helligkeit Spiel / Cycles | Spanne Spiel / Cycles | Wärme Spiel / Cycles |', '|---|---|---|---|---|---|',
  ...bericht.map((b) => `| ${b.stufe} | ${b.name} | ${z(b.ssim)} | ${z(b.spiel.avg, 0)} / ${z(b.cycles.avg, 0)} | ${z(b.spiel.spanne, 0)} / ${z(b.cycles.spanne, 0)} | ${z(b.spiel.warm, 2)} / ${z(b.cycles.warm, 2)} |`)];
for (const s of stufen) {
  const r = bericht.filter((b) => b.stufe === s);
  zeilen.push('', `**${s}:** SSIM-Mittel ${z(r.reduce((a, b) => a + b.ssim, 0) / r.length)} über ${r.length} Ansichten`);
}
fs.writeFileSync(path.join(REN, 'qualitaet', 'bericht.md'), zeilen.join('\n') + '\n');
fs.writeFileSync(path.join(REN, 'qualitaet', 'bericht.json'), JSON.stringify(bericht, null, 1));
console.log(zeilen.slice(-stufen.length * 2).join('\n'));
