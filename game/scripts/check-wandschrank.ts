// Glastuer des Wandschranks (STATUS 2026-12-16): auf/zu, Zustand bleibt beim Neuaufbau, Strahl-Treffer -> Schrank.
import * as THREE from 'three';
import { WR_OPEN, Wandschrank } from '../src/wandschrank.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const build = () => {
  const root = new THREE.Group();
  const wr = new THREE.Group(); wr.name = 'wallrack_1';
  const door = new THREE.Group(); door.name = 'wallrack_1_door_front';
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.01)); glass.name = 'wallrack_1_door_front_2';
  door.add(glass); wr.add(door); root.add(wr);
  const rack = new THREE.Group(); rack.name = 'rack_1';
  const rd = new THREE.Group(); rd.name = 'rack_1_door_front'; rack.add(rd); root.add(rack);
  return { root, door };
};
const w = new Wandschrank();
let { root, door } = build();
w.bind(root);
check('nur die Wandschrank-Tuer wird gebunden', w.doors.size === 1 && w.doors.has('wallrack_1'));
check('startet offen (wie bisher)', w.isOpen('wallrack_1') && door.rotation.y === WR_OPEN);
check('Strahl auf das Glas -> Schrank', w.hover('wallrack_1_door_front_2') === 'wallrack_1' && w.hover('rack_1_door_front') === null && w.hover(undefined) === null);
check('Meshes fuer den Strahl', w.meshes().length === 1);
check('E schliesst', w.toggle('wallrack_1') === false);
for (let i = 0; i < 120; i++) w.tick(1 / 60);
check('Tuer schwenkt zu', Math.abs(door.rotation.y) < 1e-6 && !w.tick(1 / 60), door.rotation.y);
({ root, door } = build());
w.bind(root);
check('Neuaufbau: bleibt zu', !w.isOpen('wallrack_1') && door.rotation.y === 0);
w.toggle('wallrack_1');
for (let i = 0; i < 120; i++) w.tick(1 / 60);
check('E oeffnet wieder', w.isOpen('wallrack_1') && door.rotation.y === WR_OPEN, door.rotation.y);
console.log(ok ? 'ALLE OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
