// Plan v12 (User 2026-12-08): Gang hinter der Serverraum-Tuer. Die Tuer laesst sich mit E oeffnen und schliessen
// (Blatt dreht um das Scharnier in den Gang), der Gang ist begehbar. Die drei Tueren im Gang (Servicedesk, Bueros,
// Besprechung) bleiben vorerst zu: dort entsteht spaeter der Buerokomplex.
// Geometrie und Masse kommen aus dem Raum-Manifest (corridor, glTF-Koordinaten).
import * as THREE from 'three';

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
  }

  /** feste Wand-Kollider: Vorderwand mit Tueroeffnung, Gangwaende */
  get walls() {
    const { x0, x1, z0, z1, door: d } = this.c;
    return [
      { x0: x0 - WALL, x1: d.x0 + 0.05, z0: 0, z1: z0 },
      { x0: d.x1 - 0.05, x1: x1 + WALL, z0: 0, z1: z0 },
      { x0: x0 - WALL, x1: x1 + WALL, z0: z1, z1: z1 + WALL }, // Rueckwand des Gangs
      { x0: x0 - WALL, x1: x0, z0, z1 },
      { x0: x1, x1: x1 + WALL, z0, z1 },
    ];
  }

  /** Tuerblatt: zu = in der Oeffnung, offen = im Gang am Scharnier */
  get rects() {
    const { door: d } = this.c;
    const [hx, hz] = d.hinge;
    if (this.t < 0.5) return [{ x0: d.x0 + 0.05, x1: d.x1 - 0.05, z0: 0, z1: z0Of(this.c) }];
    return [{ x0: hx - 0.03, x1: hx + 0.08, z0: hz, z1: hz + (d.x1 - d.x0 - 0.11) }];
  }

  meshes() {
    const out = [];
    this.leaf?.traverse((o) => o.isMesh && out.push(o));
    return out;
  }

  isDoor(name) { return /^door(_\d+|_glass)?$/.test(name ?? ''); }
  /** Buero-Tuer im Gang -> Beschriftung */
  officeLabel(name) {
    const m = /^(corridor_door_[a-z]+)/.exec(name ?? '');
    return m ? this.labels.get(m[1]) ?? null : null;
  }

  toggle(v = !this.open) { this.open = v; }
  reset() { this.open = false; this.t = 0; this._apply(); }

  /** true, wenn die Kollision sich geaendert hat */
  update(dt) {
    const goal = this.open ? 1 : 0;
    if (this.t === goal) return false;
    const was = this.t >= 0.5;
    this.t = goal > this.t ? Math.min(1, this.t + dt * SPEED) : Math.max(0, this.t - dt * SPEED);
    this._apply();
    return was !== (this.t >= 0.5);
  }

  _apply() {
    if (!this.leaf) return;
    const e = this.t * this.t * (3 - 2 * this.t);
    this.leaf.quaternion.copy(this.base).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.c.door.open * e));
  }
}

const z0Of = (c) => c.z0;
