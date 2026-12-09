// Easteregg: Papierkorb - Kugel aufheben, werfen, Treffer zaehlen, daneben liegt sie wieder am Boden.
import * as THREE from 'three';
import { KORB, KUGELN, Papierkorb } from '../src/papierkorb.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
const tpl = (r: number) => new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6));
const placement: any = {
  templates: new Map([['kit_papierkorb', tpl(0.15)], ['kit_papierkugel', tpl(0.034)]]),
  kit: new Map([['kit_papierkorb', { r0: 0.12, r1: 0.15, height: 0.32 }], ['kit_papierkugel', { r: 0.034 }]]),
  propClone: (n: string) => placement.templates.get(n).clone(),
};
const flashes: string[] = [];
const scene = new THREE.Scene();
const rooms = { B: { x0: 0, x1: 5.2, z0: 2.4, z1: 8.4 } };
const p = new Papierkorb({ scene, placement, rooms, flash: (t: string) => flashes.push(t) });
check('Korb und Kugeln in der Szene', p.on && p.balls.length === KUGELN.length && scene.children.length === KUGELN.length + 1);
const run = (s = 4) => { for (let i = 0; i < s * 120; i++) p.tick(1 / 120, cam); };
const cam = new THREE.PerspectiveCamera();
const ray = new THREE.Raycaster();
// vor eine Kugel stellen und anvisieren
const b0 = p.balls[0];
cam.position.set(b0.home.x, 1.6, b0.home.z - 1.2);
cam.lookAt(b0.home);
cam.updateMatrixWorld();
scene.updateMatrixWorld(true);
ray.setFromCamera(new THREE.Vector2(0, 0), cam);
const hit = p.hit(ray);
check('Kugel anvisiert (E: aufheben)', hit === b0);
p.pickUp(b0);
p.tick(0.01, cam);
check('Kugel in der Hand vor der Kamera', p.held === b0 && b0.obj.position.distanceTo(cam.position) < 0.6);
p.drop();
run(2);
// Wurf: Blickrichtung so waehlen, dass der Bogen im Korb endet (Suche ueber den Nickwinkel)
const aim = (from: THREE.Vector3, pitch: number) => {
  cam.position.copy(from);
  const yaw = Math.atan2(KORB[0] - from.x, KORB[2] - from.z);
  cam.lookAt(from.x + Math.sin(yaw), from.y + Math.tan(pitch), from.z + Math.cos(yaw));
  cam.updateMatrixWorld();
};
const from = new THREE.Vector3(KORB[0], 1.6, KORB[2] - 2.2);
let scored = false;
for (let pitch = -0.6; pitch < 0.6 && !scored; pitch += 0.02) {
  const b = p.balls.find((x: any) => x.state === 'liegt')!;
  p.pickUp(b);
  aim(from, pitch);
  p.tick(0.001, cam);
  p.throw(cam);
  run();
  scored = p.hits > 0;
}
check('Treffer aus 2.2 m (Bogen gefunden)', scored, `${p.hits}/${p.throws}`);
check('Meldung mit Zaehler und Rekord', /Treffer! 1 von \d+ Würfen/.test(flashes.at(-1) ?? '') && store.get('leyonet-dc-papierkorb') === '1', flashes.at(-1));
run(3);
check('nach dem Treffer liegt die Kugel wieder am alten Platz', p.balls.every((x: any) => x.state === 'liegt'), JSON.stringify(p.balls.map((x: any) => [x.state, x.t.toFixed(1), x.obj.position.toArray().map((v: number) => v.toFixed(2))])));
// daneben: nach hinten werfen -> landet am Boden, im Raum, kein Treffer
const before = p.hits;
const b = p.balls[1];
p.pickUp(b);
aim(new THREE.Vector3(2.6, 1.6, 5), 0.2);
cam.lookAt(2.6, 1.7, 2.0);
cam.updateMatrixWorld();
p.tick(0.001, cam);
p.throw(cam);
run(6);
check('daneben: liegt am Boden im Raum', p.hits === before && b.state === 'liegt' && Math.abs(b.obj.position.y - 0.034) < 1e-6 && b.obj.position.z >= 2.4, JSON.stringify(b.obj.position));
// fallen lassen zaehlt nicht als Wurf
const t = p.throws;
p.pickUp(p.balls[2]);
p.drop();
run(2);
check('fallen lassen: kein Wurf, liegt wieder', p.throws === t && p.balls[2].state === 'liegt');
const off = new Papierkorb({ scene: new THREE.Scene(), placement: { ...placement, templates: new Map() }, rooms });
check('ohne Bausatz-Vorlagen: aus', !off.on && off.hit(ray) === null);
console.log(ok ? 'ALLE OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
