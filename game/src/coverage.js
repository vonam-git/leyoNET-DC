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
    heatImage(this.canvas, this, aps);
    this.tex.needsUpdate = true;
  }
}

/** Heatmap in eine Canvas (1 Bildpunkt = CELL m) - fuer den Boden und den Grundriss im WLAN-Controller */
function heatImage(canvas, grid, aps) {
  const g = canvas.getContext('2d');
  const img = g.createImageData(grid.w, grid.h);
  const live = aps.filter((a) => a.on);
  for (let j = 0; j < grid.h; j++) {
    for (let i = 0; i < grid.w; i++) {
      const x = grid.x0 + (i + 0.5) * CELL, z = grid.z0 + (j + 0.5) * CELL;
      const room = grid.roomAt(x, z);
      if (!room) continue;
      let best = 0;
      for (const a of live) best = Math.max(best, signalAt(a.pos, a.room, [x, 0, z], room));
      const [r, gg, b, al] = heatColor(best);
      const o = 4 * (j * grid.w + i);
      img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = al;
    }
  }
  g.putImageData(img, 0, 0);
}

/** Plan v14 C6b: Grundriss mit Abdeckung, Access Points und Clients (WLAN-Controller, Handy). Gibt eine Canvas zurueck. */
export function coveragePlan(rooms, aps, clients = [], { px = 34 } = {}) {
  const grid = { rooms: [...Object.entries(rooms ?? {}), ['gang', GANG_WEST]] };
  const xs = grid.rooms.flatMap(([, r]) => [r.x0, r.x1]);
  const zs = grid.rooms.flatMap(([, r]) => [r.z0, r.z1]);
  Object.assign(grid, { x0: Math.min(...xs), z0: Math.min(...zs) });
  grid.w = Math.ceil((Math.max(...xs) - grid.x0) / CELL);
  grid.h = Math.ceil((Math.max(...zs) - grid.z0) / CELL);
  grid.roomAt = (x, z) => { for (const [k, r] of grid.rooms) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return k; return null; };
  const heat = document.createElement('canvas');
  heat.width = grid.w; heat.height = grid.h;
  heatImage(heat, grid, aps);
  const out = document.createElement('canvas');
  const m = 12;
  out.width = Math.round((grid.w * CELL) * px) + 2 * m;
  out.height = Math.round((grid.h * CELL) * px) + 2 * m;
  const g = out.getContext('2d');
  const X = (x) => m + (x - grid.x0) * px, Z = (z) => m + (z - grid.z0) * px;
  g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, out.width, out.height);
  g.imageSmoothingEnabled = true;
  g.drawImage(heat, m, m, grid.w * CELL * px, grid.h * CELL * px);
  g.strokeStyle = '#3b4652'; g.lineWidth = 2; g.font = '600 12px system-ui, sans-serif'; g.fillStyle = '#1f2933';
  for (const [, r] of grid.rooms) {
    g.strokeRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * px, (r.z1 - r.z0) * px);
    g.fillText(r.name ?? '', X(r.x0) + 5, Z(r.z0) + 15);
  }
  const apPos = new Map(aps.map((a) => [a.id, a]));
  for (const c of clients) { // Linie Client -> AP
    const a = apPos.get(c.ap);
    if (!a) continue;
    g.strokeStyle = 'rgba(37,99,235,0.55)'; g.lineWidth = 1.5; g.setLineDash([4, 3]);
    g.beginPath(); g.moveTo(X(c.pos[0]), Z(c.pos[2])); g.lineTo(X(a.pos[0]), Z(a.pos[2])); g.stroke(); g.setLineDash([]);
  }
  for (const a of aps) {
    g.beginPath(); g.arc(X(a.pos[0]), Z(a.pos[2]), 8, 0, Math.PI * 2);
    g.fillStyle = a.on ? '#2563eb' : '#9aa4ae'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#0f172a'; g.font = '700 12px system-ui, sans-serif'; g.fillText(a.id.toUpperCase(), X(a.pos[0]) + 11, Z(a.pos[2]) + 4);
  }
  for (const c of clients) {
    const hd = c.id === 'hd1';
    g.beginPath(); g.arc(X(c.pos[0]), Z(c.pos[2]), hd ? 6 : 5, 0, Math.PI * 2);
    g.fillStyle = hd ? '#db2777' : '#0f766e'; g.fill();
    g.fillStyle = '#0f172a'; g.font = '11px system-ui, sans-serif';
    g.fillText(hd ? 'Handy' : c.id.toUpperCase(), X(c.pos[0]) + 8, Z(c.pos[2]) - 6);
  }
  return out;
}
