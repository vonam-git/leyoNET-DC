// Leistung: Tiefen-Vordurchgang, automatische Aufloesung, Kabel nur bei Aenderung neu; Download-Links. Start: npx tsx scripts/check-leistung.ts
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { AutoAufloesung, STUFEN, depthPrepass } from '../src/leistung.js';
import { suchbaum, suchbaumJetzt } from '../src/suchbaum.js';
import { bildAktiv } from '../src/bild.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DOWNLOADS } from '../src/info.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
{
  const g = new THREE.BoxGeometry();
  const M = (o: any) => new THREE.Mesh(g, new THREE.MeshStandardMaterial(o));
  const wall = M({ side: THREE.DoubleSide }), glass = M({ transparent: true }), cut = M({ alphaTest: 0.5 });
  const r = depthPrepass([wall, M({}), glass, cut]);
  const q: any = wall.children[0];
  check('Vordurchgang: nur undurchsichtige Flaechen', r.n === 2 && !glass.children.length && !cut.children.length);
  check('Vordurchgang: zuerst, ohne Farbe, gleiche Seite, kein Treffer beim Zielen', q.renderOrder < 0 && !q.material.colorWrite && q.material.side === THREE.DoubleSide && new THREE.Raycaster(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1)).intersectObject(q).length === 0);
  const plain = q.material;
  r.setHoles(true);
  check('Vordurchgang: offene Bodenplatte nimmt das gelochte Material, danach wieder das schnelle', r.holed.includes(q.material) && (r.setHoles(false), q.material === plain));
}
{
  // fps(scale, sekunde) -> [FPS, Prozessor-Anteil]
  const run = (fps: (s: number, i: number) => number[], sec: number) => { const a: any = new AutoAufloesung(); const log: number[] = []; for (let i = 0; i < sec; i++) { const [f, busy] = fps(a.scale, i); a.second(f, busy); log.push(a.scale); } return { a, log }; };
  const gpu = (f: (s: number, i: number) => number) => (s: number, i: number) => { const v = Math.min(60, f(s, i)); return [v, 0.3 * v / 60]; };
  const wechsel = (log: number[]) => log.filter((s, i) => i && s !== log[i - 1]).length;
  check('Aufloesung: schneller Rechner bleibt bei 100 %', run(gpu(() => 60), 300).log.every((s) => s === 1));
  check('Aufloesung: 30 FPS bei voller, 60 bei 85 % -> 85 %', run(gpu((s) => (s === 1 ? 30 : 60)), 30).a.scale === 0.85);
  check('Aufloesung: Grafik sehr schwach -> nie unter 70 %', Math.min(...run(gpu((s) => 20 / s ** 2), 300).log) === STUFEN.at(-1));
  const cpu = run(() => [30, 0.95], 300);
  check('Aufloesung: bremst der Prozessor, bleibt sie bei 100 %', cpu.log.every((s) => s === 1));
  const back = run(gpu((s) => (s === 1 ? 30 : 60)), 600);
  check('Aufloesung: hoehere Stufe nur einmal neu versucht (kein Pendeln)', wechsel(back.log) <= 3 && back.a.scale === 0.85);
  // Gehen: Blick wechselt, FPS schwanken stark; die Grafik bremst (70 % = 1.7x schneller)
  const walk = run(gpu((s, i) => (34 + [0, 9, -6, 12, -9, 4, -12, 7][i % 8]) * (1 / s) ** 1.5), 120);
  { // gemerkte Stufe: neues Spiel beginnt dort (kein Haenger beim Gehen), tiefe Werte aus dem Speicher werden geprueft
    let mem: any = null; const store = { get: () => mem, set: (x: number) => { mem = x; } };
    const a: any = new AutoAufloesung(store); for (let i = 0; i < 6; i++) a.second(30, 0.2);
    const b: any = new AutoAufloesung(store);
    check('Aufloesung: gemerkte Stufe gilt beim naechsten Start', a.scale < 1 && b.scale === a.scale, `${a.scale} ${b.scale}`);
    mem = '7'; check('Aufloesung: ungueltiger Speicherwert -> 100 %', new AutoAufloesung(store).scale === 1);
  }
  const tief = run(gpu((s) => 24 / s ** 2), 30);
  check('Aufloesung: sehr tiefe FPS -> direkt auf die passende Stufe (ein Wechsel, ein Haenger)', wechsel(tief.log) === 1 && tief.a.scale === 0.7, tief.log.join(' '));
  check('Aufloesung: beim Gehen (schwankende FPS) bleibt die wirksame Senkung', walk.log.slice(20).every((s) => s === 0.7) && wechsel(walk.log) <= 3, walk.log.slice(0, 30).join(' '));
}
{
  // Suchbaum: gleiche Treffer und Dreiecksnummern wie ohne (hitName in batch.js haengt an faceIndex)
  const parts = []; for (let i = 0; i < 40; i++) { const g = new THREE.TorusKnotGeometry(0.2, 0.05, 40, 6); g.translate((i % 8) - 4, Math.floor(i / 8) - 2, (i * 7) % 3); parts.push(g); }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld();
  const rc = new THREE.Raycaster(); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rays = Array.from({ length: 400 }, () => [new THREE.Vector3(rnd() * 10 - 5, rnd() * 6 - 3, 4), new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, -2).normalize()]);
  const shoot = () => rays.map(([o, d]) => { rc.set(o, d); const h = rc.intersectObject(mesh)[0]; return h ? `${h.faceIndex}@${h.distance.toFixed(6)}` : '-'; });
  const ohne = shoot(); suchbaum([mesh]); suchbaumJetzt(); const mit = shoot();
  check('Suchbaum: gebaut, Treffer und Dreiecksnummern wie ohne', !!(mesh.geometry as any).boundsTree && ohne.join() === mit.join() && ohne.filter((h) => h !== '-').length > 50, `${ohne.filter((h) => h !== '-').length} Treffer`);
}
{
  const b = bildAktiv();
  check('Bild wie Blender: beide Shader-Eingriffe greifen (sonst hat ein three-Update die Stellen verschoben)', b.ibl && b.agx, JSON.stringify(b));
  check('Bild wie Blender: Lightmap-Flaechen ohne Umgebungs-Grundlicht, Look nach der AgX-Kurve',
    /#ifndef USE_LIGHTMAP\s+iblIrradiance/.test(THREE.ShaderChunk.lights_fragment_maps) && /agxDefaultContrastApprox\( color \);\s+color = pow/.test(THREE.ShaderChunk.tonemapping_pars_fragment));
}
{
  const yml = readFileSync(new URL('../../.github/workflows/desktop.yml', import.meta.url), 'utf8');
  check('Download: Dateinamen wie im Release-Lauf', DOWNLOADS.length === 3 && DOWNLOADS.every((d) => yml.includes(`n=${d.url.split('/').pop()} `) && d.url.includes('/releases/latest/download/')));
}
console.log(ok ? 'check-leistung: alles OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
