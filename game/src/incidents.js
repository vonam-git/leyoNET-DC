// Physische Vorfaelle (Plan v5 H) im Raum: gefundener USB-Stick auf dem Tisch, CO2-Loescher neben dem Tisch (solange einer im
// Inventar ist), Rauch und Flammen vor einem brennenden Geraet mit Brandalarm. Der Zustand kommt aus dem Kern (state.incidents);
// nach FIRE_MS ohne Loeschen meldet das Spiel den Schaden (Absicht fire_damage, im Protokoll wie jede andere).
import * as THREE from 'three';
import { drawScope, scopeTrace } from './oszi.js';

/** Plan v17 K6: Display des Oszilloskops auf dem Pult - ruhige Messkurve einer guten Leitung (Canvas, planare UV) */
function scopeScreen(root) {
  root.traverse((m) => {
    if (!m.isMesh || !/_screen$/.test(m.name)) return;
    const g = m.geometry;
    g.computeBoundingBox();
    const { min, max } = g.boundingBox, pos = g.attributes.position, uv = new Float32Array(pos.count * 2);
    for (let k = 0; k < pos.count; k++) { uv[2 * k] = (pos.getX(k) - min.x) / (max.x - min.x || 1); uv[2 * k + 1] = (max.z - pos.getZ(k)) / (max.z - min.z || 1); }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const c = document.createElement('canvas');
    c.width = 480; c.height = 300;
    drawScope(c, scopeTrace({ cable: true, up: true, metres: 3, near: { powered: true }, far: { powered: true } }), { title: 'CH A' });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    m.material = new THREE.MeshBasicMaterial({ map: tex });
  });
}

export const FIRE_MS = 30_000;
const PUFFS = 26;

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Incidents {
  /** scene, placement, nodeOf(id) -> GLB-Node, tableSlot: Manifest-Slot slot_nb_1, send(intent), flash(text, ms, kind) */
  constructor({ scene, placement, nodeOf, tableSlot, send, flash }) {
    Object.assign(this, { scene, placement, nodeOf, tableSlot, send, flash });
    this.stick = null;
    this.co2 = null;
    this.fires = new Map(); // id -> { group, puffs, t0, sent }
    this.tex = puffTexture();
    this.alarm = document.createElement('div');
    this.alarm.id = 'fire-alarm';
    this.alarm.className = 'glass';
    this.alarm.hidden = true;
    document.body.append(this.alarm);
  }

  /** Neuer Zustand vom Kern */
  sync(st) {
    const inc = st?.incidents ?? {};
    const want = inc.usb?.state === 'liegt';
    if (want && !this.stick) {
      this.stick = this.placement.propClone('kit_usbstick', 'incident_usb');
      const [x, y, z] = this.tableSlot.pos;
      this.stick.position.set(x + 0.26, y + 0.001, z + 0.16);
      this.stick.rotation.y = 0.6;
      this.scene.add(this.stick);
    } else if (!want && this.stick) { this.scene.remove(this.stick); this.stick = null; }
    const haveCo2 = (st?.inventory?.['co2-loescher'] ?? 0) > 0;
    if (haveCo2 && !this.co2) {
      this.co2 = this.placement.propClone('kit_co2', 'incident_co2');
      const [x, , z] = this.tableSlot.pos;
      this.co2.position.set(x - 0.55, 0, z + 0.55);
      this.co2.rotation.y = -0.4;
      this.scene.add(this.co2);
    } else if (!haveCo2 && this.co2) { this.scene.remove(this.co2); this.co2 = null; }
    const haveOszi = (st?.inventory?.oszilloskop ?? 0) > 0 && this.placement.kit?.has?.('kit_oszi') !== false; // Plan v17 K6
    if (haveOszi && !this.oszi && this.tableSlot) {
      this.oszi = this.placement.propClone('kit_oszi', 'tool_oszi');
      const [x, y, z] = this.tableSlot.pos;
      this.oszi.position.set(x - 0.30, y + 0.001, z + 0.12);
      this.oszi.rotation.y = 0.25;
      scopeScreen(this.oszi);
      this.scene.add(this.oszi);
    } else if (!haveOszi && this.oszi) { this.scene.remove(this.oszi); this.oszi = null; }
    this._dosePhones(st);
    const burning = new Set(inc.fires ?? []);
    for (const [id, f] of this.fires) if (!burning.has(id)) { this.scene.remove(f.group); this.fires.delete(id); }
    for (const id of burning) if (!this.fires.has(id)) this._ignite(id);
  }

  /** Plan v17 K7: Telefone hinter Wanddosen (Verbund V6) stehen zum Testen auf dem Pult; E = Telefon bedienen */
  _dosePhones(st) {
    const list = Object.entries(st?.plan?.dosen ?? {}).filter(([, e]) => e.type === 'ipphone');
    const key = list.map(([r, e]) => `${r}=${e.name}`).join();
    if (key === (this.phoneKey ?? '')) return;
    for (const g of this.phones ?? []) this.scene.remove(g);
    this.phones = [];
    this.phoneKey = key;
    this.changed = true;
    if (!this.tableSlot || this.placement.kit?.has?.('kit_ipphone') === false) return;
    const [x, y, z] = this.tableSlot.pos;
    list.forEach(([ref, e], i) => {
      const g = this.placement.propClone('kit_ipphone', `dosephone:${ref}`);
      g.traverse((o) => { if (o.isMesh) o.name = `dosephone:${ref}`; });
      g.userData.label = e.name;
      g.position.set(x + 0.40 + i * 0.32, y + 0.001, z + 0.10);
      g.rotation.y = 0.12 - i * 0.24; // Tasten zum Stuhl (+z), RJ45 hinten
      this.scene.add(g);
      this.phones.push(g);
    });
  }

  /** Meshes der Pult-Telefone (Fadenkreuz) */
  phoneMeshes() {
    const out = [];
    for (const g of this.phones ?? []) g.traverse((o) => { if (o.isMesh) out.push(o); });
    return out;
  }

  /** true, wenn sich die Props geaendert haben (Fadenkreuz-Ziele neu setzen) */
  takeChanged() { const c = !!this.changed; this.changed = false; return c; }

  _ignite(id) {
    const at = this.placement.devicePoint(this.nodeOf(id));
    if (!at) return;
    const group = new THREE.Group();
    group.name = `incident_fire_${id}`;
    group.position.copy(at);
    const puffs = [];
    for (let k = 0; k < PUFFS; k++) {
      const flame = k < 8;
      const m = new THREE.SpriteMaterial({ map: this.tex, color: flame ? 0xff7a1a : 0x55585c, transparent: true, depthWrite: false,
        blending: flame ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0 });
      const s = new THREE.Sprite(m);
      s.userData = { flame, age: Math.random() * (flame ? 0.8 : 3), life: flame ? 0.8 : 3, dx: (Math.random() - 0.5) * 0.3 };
      group.add(s);
      puffs.push(s);
    }
    this.scene.add(group);
    this.fires.set(id, { group, puffs, t0: performance.now(), sent: false });
    this.flash(`Brandalarm: Rauch an ${id.toUpperCase()}! CO₂-Löscher nehmen und E auf das Gerät – du hast 30 Sekunden.`, 6000, 'err');
  }

  /** Jeder Frame: Rauch bewegen, Brandalarm-Countdown, nach FIRE_MS Schaden melden */
  tick(dt) {
    let alarm = '';
    for (const [id, f] of this.fires) {
      for (const s of f.puffs) {
        const u = s.userData;
        u.age += dt;
        if (u.age > u.life) { u.age = 0; u.dx = (Math.random() - 0.5) * 0.3; }
        const a = u.age / u.life;
        s.position.set(u.dx * a, (u.flame ? 0.05 : 0.15) + a * (u.flame ? 0.18 : 1.1), 0.02 + a * 0.1);
        const size = u.flame ? 0.08 + 0.06 * (1 - a) : 0.12 + a * 0.5;
        s.scale.set(size, size, 1);
        s.material.opacity = u.flame ? 0.9 * (1 - a) : 0.55 * Math.sin(Math.PI * a);
      }
      const left = Math.max(0, FIRE_MS - (performance.now() - f.t0));
      if (!left && !f.sent) {
        f.sent = true;
        this.send({ action: 'fire_damage', device: id });
      }
      alarm ||= `🔥 Brandalarm ${id.toUpperCase()} – noch ${Math.ceil(left / 1000)} s · CO₂-Löscher, E auf das Gerät`;
    }
    this.alarm.hidden = !alarm;
    if (alarm) this.alarm.textContent = alarm;
  }

  /** Stick unter dem Fadenkreuz? */
  stickHit(ray, max = 2.0) {
    if (!this.stick) return false;
    const h = ray.intersectObject(this.stick, true)[0];
    return !!h && h.distance <= max;
  }

  burning(id) { return this.fires.has(id); }

  reset() {
    for (const f of this.fires.values()) this.scene.remove(f.group);
    this.fires.clear();
    if (this.stick) this.scene.remove(this.stick);
    if (this.co2) this.scene.remove(this.co2);
    this.stick = this.co2 = null;
    this.alarm.hidden = true;
  }
}
