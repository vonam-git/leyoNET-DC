// Plan v13 B2: Buerokomplex hinter dem Gang (Grossraumbuero, Servicedesk, Besprechung).
// Das Buero-GLB (assets/out/office_v1.glb, ~5 MB) laedt erst nach dem Levelstart im Hintergrund oder spaetestens,
// wenn eine Gang-Tuer geoeffnet wird. Waende kommen aus dem Manifest (sofort, ohne GLB), Moebel-Kollider, Lightmaps
// und Kamera-Blocker aus dem GLB. Koordinaten: glTF (x, z), wie room_v3.
import * as THREE from 'three';
import { applyLightmaps } from './room.js';
import { batchRoom } from './batch.js';

const rect = (x0, x1, z0, z1) => ({ x0, x1, z0, z1 });
const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

/** Wand-Rechteck ohne die Tueroeffnungen (boxes: [x0, x1, z0, z1]); geschnitten wird entlang der langen Seite. */
export function cutDoors(r, boxes) {
  let parts = [r];
  for (const [x0, x1, z0, z1] of boxes) {
    const b = rect(x0, x1, z0, z1);
    const next = [];
    for (const p of parts) {
      if (!overlaps(p, b)) { next.push(p); continue; }
      if (p.x1 - p.x0 >= p.z1 - p.z0) {
        if (b.x0 > p.x0) next.push({ ...p, x1: b.x0 });
        if (b.x1 < p.x1) next.push({ ...p, x0: b.x1 });
      } else {
        if (b.z0 > p.z0) next.push({ ...p, z1: b.z0 });
        if (b.z1 < p.z1) next.push({ ...p, z0: b.z1 });
      }
    }
    parts = next;
  }
  return parts;
}

/** Waende aller Bueroraeume (Rechtecke aussen um die Innenflaeche), Oeffnungen an den Gang-Tueren. */
export function officeWalls(office, corridor) {
  const T = office.wall ?? 0.2;
  const boxes = [...(corridor?.doors ?? []).map((d) => d.box), ...(office.openings ?? [])]; // Plan v14 C3: Durchgaenge im Ostfluegel
  const out = [];
  for (const r of Object.values(office.rooms)) {
    for (const w of [
      rect(r.x0 - T, r.x1 + T, r.z0 - T, r.z0), rect(r.x0 - T, r.x1 + T, r.z1, r.z1 + T),
      rect(r.x0 - T, r.x0, r.z0, r.z1), rect(r.x1, r.x1 + T, r.z0, r.z1),
    ]) out.push(...cutDoors(w, boxes));
  }
  return out;
}

/** In welchem Bereich steht (x, z)? 'raum' | 'gang' | Raum-Schluessel (B, S, K) | null */
export function areaAt(x, z, { bounds, corridor, office }) {
  if (bounds && x >= bounds.min.x && x <= bounds.max.x && z >= bounds.min.z && z <= bounds.max.z) return 'raum';
  if (corridor && x >= corridor.x0 && x <= corridor.x1 && z >= corridor.z0 && z <= corridor.z1) return 'gang';
  for (const [k, r] of Object.entries(office?.rooms ?? {})) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return k;
  return null;
}

// Moebel, die man nicht durchlaufen kann. Buerostuehle am Platz nicht: sie stehen zwischen Spieler und Tisch (Dose, Geraete).
const SOLID = /^(desk_[A-Z]\d+_top|plant_floor_[A-Z]\d+|service_shelf|office_sideboard|meeting_table_top|meeting_chair_\d+|reception_counter|print_table|print_shelf|network_shelf)$/; // Plan v14 C3: Ostfluegel
const SHRINK_CHAIR = 0.12;

/** Moebel-Kollider und Tischplatten aus dem Buero-GLB (vor dem Buendeln) */
export function furniture(root) {
  const colliders = [], supports = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!SOLID.test(o.name)) return;
    const b = new THREE.Box3().setFromObject(o, true);
    const k = /chair/.test(o.name) ? SHRINK_CHAIR : 0;
    colliders.push(rect(b.min.x + k, b.max.x - k, b.min.z + k, b.max.z - k));
    if (o.userData.leyonet_desk_top !== undefined) supports.push(b);
  });
  return { colliders, supports };
}

export class Office {
  constructor({ scene, manifest, url, loader }) {
    this.scene = scene;
    this.m = manifest.office;
    this.slots = manifest.slots ?? [];
    this.urls = [url].flat(); // Plan v14 C3: office_v1 + Ostfluegel (office_ext)
    this.loader = loader;
    this.root = null;
    this.ready = false;
    this.colliders = []; // Moebel (nach dem Laden)
    this.supports = []; // Tischplatten (Kabel-Auflage, spaeter Geraete)
    this.cameraBlockers = [];
    this._p = null;
  }

  /** einmal laden (weitere Aufrufe geben dasselbe Promise zurueck) */
  load() {
    this._p ??= Promise.all(this.urls.map((u) => this.loader.loadAsync(u))).then((gs) => this._prepare(gs.map((g) => g.scene))).catch((e) => { this._p = null; throw e; });
    return this._p;
  }

  _prepare(roots) {
    // Plan v14 C3: erstes GLB = Bestand (office_v1), weitere = Ostfluegel; der Ostfluegel bleibt immer sichtbar
    // (man sieht ihn durch die Glasfront), der Bestand nur, wenn man ihn sehen kann.
    this.roots = roots;
    this.root = roots[0];
    this.colliders = [];
    this.supports = [];
    this.stats = [];
    this.batches = [];
    roots.forEach((root, i) => {
      root.name = i ? `office_${i}` : 'office';
      this.scene.add(root);
      root.updateMatrixWorld(true);
      this.stats.push(applyLightmaps(root));
      const f = furniture(root);
      this.colliders.push(...f.colliders);
      this.supports.push(...f.supports);
      for (const n of ['office_shell', 'office_windows', 'office_glass', 'officex_shell', 'officex_windows', 'officex_glass']) root.getObjectByName(n)?.traverse((o) => o.isMesh && this.cameraBlockers.push(o));
      this.batches.push(batchRoom(root)); // Originale bleiben fuer Raycast/Kamera gueltig
    });
    this.batch = { merged: this.batches.flatMap((b) => b.merged), screens: this.batches.flatMap((b) => b.screens), stats: this.batches.map((b) => b.stats) };
    this.ready = true;
    return this;
  }

  /** nur zeichnen, wenn man es sehen kann (Draw-Calls im Serverraum bleiben gleich) */
  setVisible(v) { if (this.root) this.root.visible = v; }
  meshes() { return this.batch ? [...this.batch.merged, ...this.batch.screens] : []; }

  /** Minikarte: Raeume + Moebel */
  mapRects() {
    return Object.values(this.m.rooms).map((r) => ({ ...rect(r.x0, r.x1, r.z0, r.z1), name: r.name }));
  }
}
