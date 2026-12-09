// Plan v14 C6: WLAN-Abdeckung als einblendbare Heatmap am Boden des Bueros (Funktion «WLAN-Abdeckung», Taste V).
// Gleiches Funkmodell wie die Zuordnung der Notebooks im Kern (wlan.js): Entfernung und Waende.
import * as THREE from 'three';
import { GANG_WEST, heatColor, signalAt } from './wlan.js';

const CELL = 0.2; // m je Bildpunkt

export class Coverage {
  constructor(scene, rooms) {
    this.rooms = [...Object.entries(rooms ?? {}), ['gang', GANG_WEST]];
    const xs = this.rooms.flatMap(([, r]) => [r.x0, r.x1]);
    const zs = this.rooms.flatMap(([, r]) => [r.z0, r.z1]);
    this.x0 = Math.min(...xs); this.z0 = Math.min(...zs);
    this.w = Math.ceil((Math.max(...xs) - this.x0) / CELL);
    this.h = Math.ceil((Math.max(...zs) - this.z0) / CELL);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.w; this.canvas.height = this.h;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(this.w * CELL, this.h * CELL);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, toneMapped: false }));
    this.mesh.position.set(this.x0 + (this.w * CELL) / 2, 0.015, this.z0 + (this.h * CELL) / 2);
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    this.mesh.name = 'wlan_coverage';
    this.mesh.raycast = () => {}; // nicht anvisierbar
    scene.add(this.mesh);
  }

  get visible() { return this.mesh.visible; }
  set visible(v) { this.mesh.visible = v; }

  roomAt(x, z) {
    for (const [k, r] of this.rooms) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return k;
    return null;
  }

  /** aps: [{ pos: [x, y, z], room, on }] - nur eingeschaltete strahlen */
  draw(aps) {
    const g = this.canvas.getContext('2d');
    const img = g.createImageData(this.w, this.h);
    const live = aps.filter((a) => a.on);
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        const x = this.x0 + (i + 0.5) * CELL, z = this.z0 + (j + 0.5) * CELL;
        const room = this.roomAt(x, z);
        if (!room) continue;
        let best = 0;
        for (const a of live) best = Math.max(best, signalAt(a.pos, a.room, [x, 0, z], room));
        const [r, gg, b, al] = heatColor(best);
        const o = 4 * (j * this.w + i);
        img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = al;
      }
    }
    g.putImageData(img, 0, 0);
    this.tex.needsUpdate = true;
  }
}
