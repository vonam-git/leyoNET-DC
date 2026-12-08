// Zutritt (2026-12-08): Rack-Tueren (vorne/hinten, um das Scharnier drehbar, offen = Kollision) und der Badge-Leser an der
// Raumtuer. Zustand (offen/zu, abgeschlossen, Badges, Protokoll) kommt nur aus dem Kern (state.racksec / state.zutritt).
// Die Tueren sind nur sichtbar, wenn das Level ein Zutrittssystem hat (scenario.zutritt) - sonst sind sie «ausgehaengt»
// (die Kabel der anderen Levels laufen vorne aus dem Rack heraus).
import * as THREE from 'three';

export const DOOR_OPEN = -1.75; // rad (~100 Grad nach aussen); Blender-Test: vorne und hinten gleiches Vorzeichen
const LED = { off: new THREE.Color(0.05, 0.06, 0.05), ok: new THREE.Color(0.2, 3, 0.4), deny: new THREE.Color(3, 0.25, 0.15) };

export class ZutrittView {
  constructor({ scene, placement, doorBox, bounds }) {
    this.doors = new Map(); // rack -> { front, rear } (Object3D)
    this.enabled = false;
    this.rects = [];
    this.reader = null;
    this._dirty = true;
    if (!doorBox || doorBox.isEmpty() || !placement.templates?.has?.('kit_badge')) return;
    const r = placement._clone('kit_badge', 'badge_reader');
    const b = doorBox;
    const c = b.getCenter(new THREE.Vector3());
    const walls = [['minX', Math.abs(c.x - bounds.min.x)], ['maxX', Math.abs(c.x - bounds.max.x)], ['minZ', Math.abs(c.z - bounds.min.z)], ['maxZ', Math.abs(c.z - bounds.max.z)]];
    const wall = walls.sort((x, y) => x[1] - y[1])[0][0];
    const y = bounds.max.y + 1.32; // ueber dem Lichtschalter
    // neben dem Tuerrahmen, an der Wand-Innenseite, Front in den Raum
    if (wall === 'maxZ') { r.position.set(b.max.x + 0.22, y, bounds.max.z); r.rotation.y = Math.PI; }
    else if (wall === 'minZ') { r.position.set(b.max.x + 0.22, y, bounds.min.z); r.rotation.y = 0; }
    else if (wall === 'minX') { r.position.set(bounds.min.x, y, b.max.z + 0.22); r.rotation.y = Math.PI / 2; }
    else { r.position.set(bounds.max.x, y, b.max.z + 0.22); r.rotation.y = -Math.PI / 2; }
    scene.add(r);
    this.reader = r;
    this.leds = {};
    r.traverse((o) => {
      const m = /_led_(ok|deny)$/.exec(o.name);
      if (m && o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: LED.off.clone() }); this.leds[m[1]] = o; }
    });
  }

  /** Meshes fuer den Interaktions-Strahl (Leser + sichtbare Tueren) */
  meshes() {
    const out = [];
    this.reader?.traverse((o) => o.isMesh && out.push(o));
    if (this.enabled) for (const d of this.doors.values()) for (const o of [d.front, d.rear]) o?.traverse((m) => m.isMesh && out.push(m));
    return out;
  }

  /** nach jedem Neuaufbau der Geraete-Gruppe */
  bind(root) {
    this.doors.clear();
    root.traverse((o) => {
      const m = /^(rack_\d+)_door_(front|rear)$/.exec(o.name);
      if (!m) return;
      const d = this.doors.get(m[1]) ?? {};
      d[m[2]] = o;
      o.userData.angle = o.userData.angle ?? DOOR_OPEN;
      this.doors.set(m[1], d);
    });
    this._apply();
  }

  /** Kern-Zustand + ob das Level ein Zutrittssystem hat */
  sync(state, enabled) {
    this.enabled = !!enabled;
    this.sec = state?.racksec ?? {};
    this._apply();
  }

  _apply() {
    for (const [rack, d] of this.doors) {
      const s = this.sec?.[rack] ?? { front: true, rear: true };
      for (const side of ['front', 'rear']) {
        const o = d[side];
        if (!o) continue;
        o.visible = this.enabled;
        o.userData.target = s[side] ? DOOR_OPEN : 0;
      }
    }
    this._dirty = true;
  }

  /** jeden Frame: Tueren drehen; true, wenn sich die Kollision geaendert hat */
  tick(dt) {
    let moving = false;
    for (const d of this.doors.values()) {
      for (const o of [d.front, d.rear]) {
        if (!o) continue;
        const t = o.userData.target ?? DOOR_OPEN;
        const a = o.userData.angle;
        if (Math.abs(t - a) < 1e-3) { if (o.rotation.y !== t) o.rotation.y = t; continue; }
        o.userData.angle = a + (t - a) * (1 - Math.exp(-8 * dt));
        if (Math.abs(t - o.userData.angle) < 0.01) o.userData.angle = t;
        o.rotation.y = o.userData.angle;
        moving = true;
      }
    }
    if (!moving && !this._dirty) return false;
    this._dirty = moving;
    // offene Tuer = duenne Platte vor/hinter dem Rack (Kollision der Figur)
    this.rects = [];
    if (this.enabled) {
      for (const d of this.doors.values()) {
        for (const o of [d.front, d.rear]) {
          if (!o || Math.abs(o.userData.angle) < 0.15) continue;
          const b = new THREE.Box3().setFromObject(o);
          this.rects.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z });
        }
      }
    }
    return true;
  }

  /** Leser blinkt gruen (ok) oder rot */
  blink(ok) {
    const led = this.leds?.[ok ? 'ok' : 'deny'];
    if (!led) return;
    led.material.color.copy(ok ? LED.ok : LED.deny);
    clearTimeout(this._blink);
    this._blink = setTimeout(() => led.material.color.copy(LED.off), 1200);
  }
}
