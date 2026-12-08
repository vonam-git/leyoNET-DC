// Doppelboden (Plan v11, 2026-12-08): Saugheber an der Wand holen, ganze Bodenplatten (600 x 600) anheben und wieder
// einsetzen. Darunter: Stuetzen, Stromrinnen und die Zuleitungen der Rack-PDUs (Raum-GLB node «underfloor», placement.feedPath).
// Nur Optik im eigenen Browser (nicht im Kern, nicht im Spielstand): eine offene Stelle ist ein Loch (Kollision), die Platte
// liegt daneben. Die gebuendelten Raum-Materialien verwerfen Fragmente der Platte im Loch (Shader, uHoles).
import * as THREE from 'three';

export const LIFT_REACH = 2.4; // m vom Kopf zur Platte
const MAX_HOLES = 8;
const KEY = 'boden-v1';

export class Boden {
  /** uf: Manifest underfloor; root: Raum-GLB-Szene (VOR dem Buendeln: Heber und lose Platte werden herausgeloest) */
  constructor({ scene, uf, root }) {
    this.scene = scene;
    this.uf = uf;
    this.holes = new Map(); // "i,j" -> { rect, tile }
    this.held = false;
    this.uHoles = { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) };
    this.uHoleN = { value: 0 };
    this.lifter = root.getObjectByName('tile_lifter') ?? null;
    this.tile = root.getObjectByName('floor_tile_loose') ?? null;
    root.updateMatrixWorld(true);
    for (const o of [this.lifter, this.tile]) if (o) scene.attach(o); // nicht buendeln (beweglich)
    if (this.tile) this.tile.visible = false;
    this.home = this.lifter ? this.lifter.matrix.clone() : null;
  }

  /** Meshes fuer den Raycast (Heber in der Halterung) */
  meshes() {
    const out = [];
    if (this.lifter?.visible) this.lifter.traverse((o) => o.isMesh && out.push(o));
    return out;
  }

  /** Raum-Materialien (gebuendelt) verwerfen die Fragmente einer angehobenen Platte */
  patch(materials) {
    for (const m of new Set(materials)) {
      if (m.userData[KEY]) continue;
      m.userData[KEY] = true;
      const prev = m.onBeforeCompile;
      const prevKey = m.customProgramCacheKey;
      m.onBeforeCompile = (sh, r) => {
        prev?.call(m, sh, r);
        sh.uniforms.uHoles = this.uHoles;
        sh.uniforms.uHoleN = this.uHoleN;
        sh.vertexShader = `varying vec3 vBodenW;\n${sh.vertexShader}`.replace('#include <project_vertex>',
          '#include <project_vertex>\n  vBodenW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = `uniform vec4 uHoles[${MAX_HOLES}];\nuniform int uHoleN;\nvarying vec3 vBodenW;\n${sh.fragmentShader}`.replace('void main() {',
          `void main() {
  if (vBodenW.y > -0.0299 && vBodenW.y < 0.0015) {
    for (int i = 0; i < ${MAX_HOLES}; i++) {
      if (i >= uHoleN) break;
      vec4 h = uHoles[i];
      if (vBodenW.x > h.x && vBodenW.x < h.y && vBodenW.z > h.z && vBodenW.z < h.w) discard;
    }
  }`);
      };
      m.customProgramCacheKey = () => `${prevKey ? prevKey.call(m) : ''}|${KEY}`;
      m.needsUpdate = true;
    }
  }

  /** Ganze Platte unter (x, z) oder null: { key, rect } */
  cellAt(x, z) {
    const { xs, zs } = this.uf;
    const i = xs.findIndex((v, k) => k < xs.length - 1 && x >= v && x < xs[k + 1]);
    const j = zs.findIndex((v, k) => k < zs.length - 1 && z <= v && z > zs[k + 1]);
    if (i < 0 || j < 0) return null;
    const rect = { x0: xs[i], x1: xs[i + 1], z0: zs[j + 1], z1: zs[j] };
    if (Math.abs(rect.x1 - rect.x0 - this.uf.cell) > 0.01 || Math.abs(rect.z1 - rect.z0 - this.uf.cell) > 0.01) return null; // Randplatte (zugeschnitten)
    return { key: `${i},${j}`, rect };
  }

  /** Warum diese Platte nicht angehoben werden kann (oder null). blockers: Rechtecke (Racks, Tisch, Einhausung ...) */
  blocked(cell, blockers, player) {
    if (this.holes.has(cell.key)) return null;
    const r = cell.rect;
    const hit = (b) => b.x0 < r.x1 - 0.02 && b.x1 > r.x0 + 0.02 && b.z0 < r.z1 - 0.02 && b.z1 > r.z0 + 0.02;
    if (blockers.some(hit)) return 'Auf dieser Platte steht etwas.';
    if (player && player.x > r.x0 - 0.2 && player.x < r.x1 + 0.2 && player.z > r.z0 - 0.2 && player.z < r.z1 + 0.2) return 'Du stehst zu nah – einen Schritt zurück.';
    if (this.holes.size >= MAX_HOLES) return `Schon ${MAX_HOLES} Platten offen – zuerst eine wieder einsetzen.`;
    return null;
  }

  lift(cell, player) {
    const r = cell.rect;
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    let tile = null;
    if (this.tile) {
      tile = this.tile.clone();
      // zum Spieler hin daneben abgelegt, leicht verdreht
      const dx = player.x - cx, dz = player.z - cz;
      const ax = Math.abs(dx) > Math.abs(dz);
      tile.position.set(cx + (ax ? Math.sign(dx) * 0.62 : 0.05), 0.0, cz + (ax ? 0.05 : Math.sign(dz) * 0.62));
      tile.rotation.set(0, 0.12, 0);
      tile.visible = true;
      this.scene.add(tile);
    }
    this.holes.set(cell.key, { rect: r, tile });
    this._sync();
  }

  place(cell) {
    const h = this.holes.get(cell.key);
    if (!h) return;
    h.tile?.removeFromParent();
    this.holes.delete(cell.key);
    this._sync();
  }

  reset() {
    for (const h of this.holes.values()) h.tile?.removeFromParent();
    this.holes.clear();
    this._sync();
    this.hang();
  }

  /** Saugheber nehmen / zurueckhaengen */
  take() { this.held = true; if (this.lifter) this.lifter.visible = false; }
  hang() { this.held = false; if (this.lifter) { this.lifter.visible = true; this.lifter.matrix.copy(this.home); this.lifter.matrix.decompose(this.lifter.position, this.lifter.quaternion, this.lifter.scale); } }

  /** Kollision: offene Stellen (nicht hineinfallen) */
  get rects() {
    return [...this.holes.values()].map(({ rect: r }) => ({ x0: r.x0 + 0.02, x1: r.x1 - 0.02, z0: r.z0 + 0.02, z1: r.z1 - 0.02 }));
  }

  _sync() {
    let k = 0;
    for (const { rect: r } of this.holes.values()) this.uHoles.value[k++].set(r.x0, r.x1, r.z0, r.z1);
    this.uHoleN.value = k;
  }
}
