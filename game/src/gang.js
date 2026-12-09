// Plan v12 (User 2026-12-08): Gang hinter der Serverraum-Tuer. Die Tuer laesst sich mit E oeffnen und schliessen
// (Blatt dreht um das Scharnier in den Gang), der Gang ist begehbar. Plan v13 B2: die drei Tueren im Gang (Servicedesk,
// Bueros, Besprechung) gehen ebenso auf (Blatt schwenkt in den Buerokomplex, office.js); bis das Buero-GLB geladen
// ist, bleiben sie zu.
// Geometrie und Masse kommen aus dem Raum-Manifest (corridor, glTF-Koordinaten).
import * as THREE from 'three';
import { cutDoors } from './office.js';

const WALL = 0.2;
const SPEED = 2.4; // 1/s: ganz auf in ~0.4 s
export const DOOR_REACH = 2.2;

export class Gang {
  constructor({ scene, root, corridor }) {
    this.c = corridor;
    this.open = false;
    this.t = 0; // 0 zu .. 1 offen
    this.leaf = root.getObjectByName('door') ?? null;
    const glass = root.getObjectByName('door_glass');
    root.updateMatrixWorld(true);
    if (this.leaf) {
      scene.attach(this.leaf); // nicht buendeln (beweglich)
      if (glass) this.leaf.attach(glass);
      this.base = this.leaf.quaternion.clone();
    }
    this.labels = new Map(corridor.doors.map((d) => [d.node, d.label]));
    this.doors = corridor.doors.map((d) => this._officeDoor(scene, root, d)).filter(Boolean);
  }

  /** Buero-Tuer: Blatt (+ Glas) aus dem Raum loesen; Kollider zu = Oeffnung, offen = Blatt-Box nach dem Schwenk */
  _officeDoor(scene, root, d) {
    const leaf = root.getObjectByName(d.node);
    if (!leaf) return null;
    const glass = root.getObjectByName(`${d.node}_glass`);
    scene.attach(leaf);
    if (glass) leaf.attach(glass);
    const base = leaf.quaternion.clone();
    const [x0, x1, z0, z1] = d.box;
    const long = x1 - x0 >= z1 - z0;
    const closed = long ? { x0: x0 + 0.05, x1: x1 - 0.05, z0, z1 } : { x0, x1, z0: z0 + 0.05, z1: z1 - 0.05 };
    leaf.quaternion.copy(base).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.open));
    leaf.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(leaf);
    leaf.quaternion.copy(base);
    leaf.updateMatrixWorld(true);
    return { node: d.node, label: d.label, leaf, base, angle: d.open, open: false, t: 0, closed,
      opened: { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z } };
  }

  /** feste Wand-Kollider: Vorderwand mit Tueroeffnung, Gangwaende */
  get walls() {
    const { x0, x1, z0, z1, door: d } = this.c;
    return [
      { x0: x0 - WALL, x1: d.x0 + 0.05, z0: 0, z1: z0 },
      { x0: d.x1 - 0.05, x1: x1 + WALL, z0: 0, z1: z0 },
      ...cutDoors({ x0: x0 - WALL, x1: x1 + WALL, z0: z1, z1: z1 + WALL }, this.c.doors.map((o) => o.box)), // Rueckwand des Gangs
      ...cutDoors({ x0: x0 - WALL, x1: x0, z0, z1 }, this.c.doors.map((o) => o.box)),
      ...cutDoors({ x0: x1, x1: x1 + WALL, z0, z1 }, this.c.doors.map((o) => o.box)), // Plan v14 C3: Tuer zum Ostfluegel
    ];
  }

  /** Tuerblatt: zu = in der Oeffnung, offen = im Gang am Scharnier */
  get rects() {
    const { door: d } = this.c;
    const [hx, hz] = d.hinge;
    const office = this.doors.map((o) => (o.t < 0.5 ? o.closed : o.opened));
    if (this.t < 0.5) return [{ x0: d.x0 + 0.05, x1: d.x1 - 0.05, z0: 0, z1: z0Of(this.c) }, ...office];
    return [{ x0: hx - 0.03, x1: hx + 0.08, z0: hz, z1: hz + (d.x1 - d.x0 - 0.11) }, ...office];
  }

  meshes() {
    const out = [];
    this.leaf?.traverse((o) => o.isMesh && out.push(o));
    for (const o of this.doors) o.leaf.traverse((x) => x.isMesh && out.push(x));
    return out;
  }

  isDoor(name) { return /^door(_\d+|_glass)?$/.test(name ?? ''); }
  /** Buero-Tuer im Gang (Blatt, Glas, Zarge, Schild) -> Beschriftung */
  officeLabel(name) {
    return this.officeDoor(name)?.label ?? null;
  }
  officeDoor(name) {
    const m = /^(corridor_door_[a-z]+)/.exec(name ?? '');
    return m ? this.doors.find((o) => o.node === m[1]) ?? null : null;
  }
  /** steht irgendeine Tuer (Serverraum oder Buero) offen bzw. schwenkt noch? */
  get anyOpen() { return this.t > 0 || this.doors.some((o) => o.t > 0); }
  get officeOpen() { return this.doors.some((o) => o.t > 0); }

  toggle(v = !this.open) { this.open = v; }
  toggleOffice(door, v = !door.open) { door.open = v; }
  reset() {
    this.open = false; this.t = 0; this._apply();
    for (const o of this.doors) { o.open = false; o.t = 0; this._applyDoor(o); }
  }

  /** true, wenn die Kollision sich geaendert hat */
  update(dt) {
    let changed = false;
    for (const o of this.doors) {
      const g = o.open ? 1 : 0;
      if (o.t === g) continue;
      const was = o.t >= 0.5;
      o.t = step(o.t, g, dt);
      this._applyDoor(o);
      changed ||= was !== (o.t >= 0.5);
    }
    const goal = this.open ? 1 : 0;
    if (this.t === goal) return changed;
    const was = this.t >= 0.5;
    this.t = step(this.t, goal, dt);
    this._apply();
    return changed || was !== (this.t >= 0.5);
  }

  _applyDoor(o) {
    const e = o.t * o.t * (3 - 2 * o.t);
    o.leaf.quaternion.copy(o.base).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.angle * e));
  }

  _apply() {
    if (!this.leaf) return;
    const e = this.t * this.t * (3 - 2 * this.t);
    this.leaf.quaternion.copy(this.base).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.c.door.open * e));
  }
}

const z0Of = (c) => c.z0;
const step = (t, goal, dt) => (goal > t ? Math.min(1, t + dt * SPEED) : Math.max(0, t - dt * SPEED));
