// Leistung: Tiefen-Vordurchgang, automatische Aufloesung, Kabel nur bei Aenderung neu; Download-Links. Start: npx tsx scripts/check-leistung.ts
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { AutoAufloesung, STUFEN, depthPrepass } from '../src/leistung.js';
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
  const run = (fps: (s: number) => number, sec: number) => { const a: any = new AutoAufloesung(); const log: number[] = []; for (let i = 0; i < sec; i++) { a.second(fps(a.scale)); log.push(a.scale); } return { a, log }; };
  check('Aufloesung: schneller Rechner bleibt bei 100 %', run(() => 60, 300).log.every((s) => s === 1));
  check('Aufloesung: 30 FPS bei voller, 60 bei 85 % -> 85 %', run((s) => (s === 1 ? 30 : 60), 30).a.scale === 0.85);
  check('Aufloesung: Grafik sehr schwach -> nie unter 70 %', Math.min(...run((s) => 20 / s ** 2, 300).log) === STUFEN.at(-1));
  const cpu = run(() => 30, 300);
  check('Aufloesung: bremst nicht die Grafik, geht es zurueck auf 100 %', cpu.a.scale === 1 && cpu.log.filter((s, i) => i && s !== cpu.log[i - 1]).length === 2);
  const back = run((s) => (s === 1 ? 30 : 60), 600);
  check('Aufloesung: hoehere Stufe nur einmal neu versucht (kein Pendeln)', back.log.filter((s, i) => i && s !== back.log[i - 1]).length <= 3 && back.a.scale === 0.85);
}
{
  const yml = readFileSync(new URL('../../.github/workflows/desktop.yml', import.meta.url), 'utf8');
  check('Download: Dateinamen wie im Release-Lauf', DOWNLOADS.length === 3 && DOWNLOADS.every((d) => yml.includes(`n=${d.url.split('/').pop()} `) && d.url.includes('/releases/latest/download/')));
}
console.log(ok ? 'check-leistung: alles OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
