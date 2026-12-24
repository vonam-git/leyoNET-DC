// Wandschrank 12 HE im Etagenverteiler (Plan v14 C4): Glastuer auf und zu (User 2026-12-16, docs/STATUS.md).
// Kein Zutrittssystem im Verteiler, darum kein Kern-Zustand: die Tuer ist nur Ansicht (wie die Bueroturen), startet offen
// und behaelt ihren Zustand ueber einen Neuaufbau der Geraete. Zu verdeckt sie die Ports dahinter (Strahl trifft das Glas).
import * as THREE from 'three';

export const WR_OPEN = -1.85; // rad, wie bisher fest in placement.js

export class Wandschrank {
  constructor() {
    this.doors = new Map(); // wallrack_<n> -> Tuer-Objekt
    this.open = new Map(); // wallrack_<n> -> offen? (bleibt beim Neuaufbau)
  }

  /** nach jedem Neuaufbau der Geraete-Gruppe */
  bind(root) {
    this.doors.clear();
    root.traverse((o) => {
      const m = /^(wallrack_\d+)_door_front$/.exec(o.name);
      if (!m) return;
      const a = this.isOpen(m[1]) ? WR_OPEN : 0;
      o.userData.angle = a;
      o.userData.target = a;
      o.rotation.y = a;
      this.doors.set(m[1], o);
    });
  }

  isOpen(node) { return this.open.get(node) ?? true; }

  /** Meshes fuer den Interaktions-Strahl */
  meshes() {
    const out = [];
    for (const d of this.doors.values()) d.traverse((o) => o.isMesh && out.push(o));
    return out;
  }

  /** Mesh-Name -> Wandschrank-Node oder null */
  hover(name) {
    const m = /^(wallrack_\d+)_door_front/.exec(name ?? '');
    return m && this.doors.has(m[1]) ? m[1] : null;
  }

  toggle(node) {
    const open = !this.isOpen(node);
    this.open.set(node, open);
    const d = this.doors.get(node);
    if (d) d.userData.target = open ? WR_OPEN : 0;
    return open;
  }

  /** jeden Frame: Tuer schwenken; true, solange sich eine bewegt */
  tick(dt) {
    let moving = false;
    for (const o of this.doors.values()) {
      const t = o.userData.target, a = o.userData.angle;
      if (a === t) continue;
      let n = a + (t - a) * (1 - Math.exp(-8 * dt));
      if (Math.abs(t - n) < 0.01) n = t;
      o.userData.angle = n;
      o.rotation.y = n;
      o.updateMatrixWorld(true);
      moving = true;
    }
    return moving;
  }
}

/** fuer Tests: Tuer-Huelle in Weltkoordinaten */
export const doorBox = (o) => new THREE.Box3().setFromObject(o);
