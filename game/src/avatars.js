// Andere Personen im Team (Plan v6): Figur in der Teamfarbe, Name darueber. Positionen kommen alle ~300 ms vom Server;
// dazwischen gleitet die Figur weich zum letzten Stand.
// Plan v16 T1: Gliederpuppe aus assets/out/figur.glb (blender/lib/figur.py, ohne Skelett) - das Spiel dreht die Gelenke:
// Gehen/Rennen aus der Geschwindigkeit, Ducken, Kopf mit dem Blick, Greifen bei jeder Aktion der Person. Bis die Datei
// geladen ist (oder falls sie fehlt), steht die einfache Kapsel-Figur da.
import * as THREE from 'three';

export const TEAM_COLORS = ['#1f6fd1', '#e0812a', '#2e9b46', '#b03ab8'];
const EYE = 1.62;

function nameSprite(text, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.font = '600 30px system-ui, sans-serif';
  const w = Math.min(248, g.measureText(text).width + 28);
  g.fillStyle = 'rgba(15,18,22,0.72)';
  g.beginPath();
  g.roundRect((256 - w) / 2, 8, w, 46, 14);
  g.fill();
  g.fillStyle = color;
  g.fillRect((256 - w) / 2 + 10, 25, 10, 10);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128 + 8, 32, w - 30);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true }));
  s.scale.set(0.8, 0.2, 1);
  return s;
}

function figure(color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.75, 4, 12), mat);
  body.position.y = 0.2 + 0.375 + 0.2;
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.55, 12), dark);
  legs.position.y = 0.3;
  const head = new THREE.Group();
  head.position.y = EYE - 0.05;
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardMaterial({ color: 0xe2c4a8, roughness: 0.7 })));
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), dark); // zeigt die Blickrichtung
  visor.position.set(0, 0.02, -0.12);
  head.add(visor);
  g.add(legs, body, head);
  g.userData.head = head;
  g.userData.body = body;
  return g;
}

// Gelenke der Puppe (Namen aus blender/lib/figur.py); Drehung um x: positiv = nach vorn (Blick -z)
const JOINTS = ['rumpf', 'kopf', 'oberarm_l', 'oberarm_r', 'unterarm_l', 'unterarm_r', 'oberschenkel_l', 'oberschenkel_r',
  'unterschenkel_l', 'unterschenkel_r', 'schuh_l', 'schuh_r'];
const HIP = 0.93;
const REACH_S = 0.9;

function puppet(template, color) {
  const g = new THREE.Group();
  const root = template.clone(true);
  const tint = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const next = mats.map((m) => {
      if (!/^figur_jacke/.test(m.name)) return m;
      if (!tint.has(m)) { const c = m.clone(); c.color.set(color).multiplyScalar(1.45); tint.set(m, c); } // Albedo ~0.6 grau: Teamfarbe
      return tint.get(m);
    });
    o.material = Array.isArray(o.material) ? next : next[0];
  });
  g.add(root);
  const j = {};
  for (const n of JOINTS) j[n] = root.getObjectByName(`figur_${n}`) ?? null;
  const hips = j.rumpf?.parent ?? root; // Becken = Elternteil des Rumpfs (Knoten figur)
  g.userData = { puppet: true, root: hips, j, rest: Object.fromEntries(JOINTS.map((n) => [n, j[n]?.rotation.clone() ?? null])), hip: hips.position.y };
  return g;
}

export class Avatars {
  constructor(scene) {
    this.scene = scene;
    this.byId = new Map(); // id -> { group, target, name, color, phase, speed, reach, last }
    this.template = null;
  }

  /** Plan v16 T1: Vorlage der Gliederpuppe (Szene aus figur.glb); vorhandene Kapseln werden ersetzt */
  setFigur(scene) {
    this.template = scene; // ganze glTF-Szene klonen (der Knoten figur enthaelt alle Teile)
    for (const [id, a] of [...this.byId]) this._swap(id, a);
  }

  _make(m) {
    const color = TEAM_COLORS[m.color % TEAM_COLORS.length];
    const group = this.template ? puppet(this.template, color) : figure(color);
    group.name = `avatar_${m.id}`;
    const label = nameSprite(m.name, color);
    label.position.y = this.template ? 1.98 : 2.05;
    group.add(label);
    return group;
  }

  _swap(id, a) {
    const g = this._make({ id, name: a.name, color: a.color });
    g.position.copy(a.group.position);
    g.rotation.y = a.group.rotation.y;
    this.scene.remove(a.group);
    this.scene.add(g);
    a.group = g;
  }

  /** members: [{ id, name, color, me, online, pose }] vom Server */
  update(members) {
    const seen = new Set();
    for (const m of members) {
      if (m.me || !m.pose || !m.online) continue;
      seen.add(m.id);
      let a = this.byId.get(m.id);
      if (!a || a.name !== m.name || a.color !== m.color) {
        if (a) this.scene.remove(a.group);
        const group = this._make(m);
        group.position.set(m.pose.x, 0, m.pose.z);
        group.rotation.y = m.pose.yaw;
        this.scene.add(group);
        a = { group, name: m.name, color: m.color, target: m.pose, phase: 0, speed: 0, reach: 0, crouch: 0 };
        this.byId.set(m.id, a);
      }
      a.target = m.pose;
    }
    for (const [id, a] of this.byId) if (!seen.has(id)) { this.scene.remove(a.group); this.byId.delete(id); }
  }

  /** Plan v16 T1: die Person hat etwas getan (Absicht im Team-Protokoll) - kurz nach vorn greifen */
  act(id) {
    const a = this.byId.get(id);
    if (a) a.reach = REACH_S;
  }

  /** Jeder Frame: weich zum Ziel gleiten, Gelenke bewegen */
  tick(dt) {
    this._tickPings(dt);
    const k = 1 - Math.exp(-10 * dt);
    for (const a of this.byId.values()) {
      const p = a.target;
      const g = a.group;
      const ox = g.position.x, oz = g.position.z;
      g.position.x += (p.x - g.position.x) * k;
      g.position.z += (p.z - g.position.z) * k;
      g.position.y += ((p.y ?? 0) - g.position.y) * k;
      let d = p.yaw - g.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      g.rotation.y += d * k;
      const v = dt > 0 ? Math.hypot(g.position.x - ox, g.position.z - oz) / dt : 0;
      a.speed += (v - a.speed) * (1 - Math.exp(-6 * dt));
      a.crouch += ((p.crouch ? 1 : 0) - a.crouch) * k;
      a.reach = Math.max(0, a.reach - dt);
      if (g.userData.puppet) this._pose(a, dt, p);
      else {
        g.userData.head.rotation.x = p.pitch ?? 0;
        const s = p.crouch ? 0.72 : 1;
        g.scale.y += (s - g.scale.y) * k;
      }
    }
  }

  _pose(a, dt, p) {
    const { root, j, rest, hip } = a.group.userData;
    const sp = Math.min(a.speed, 6);
    const amp = Math.min(1, sp / 1.4) * (sp > 3 ? 0.75 : 0.5); // Gehen ~1.4 m/s, Rennen > 3 m/s
    a.phase += dt * (sp > 0.05 ? 1.6 + sp * 1.15 : 0) * Math.PI;
    if (amp < 0.02) a.phase += (Math.round(a.phase / Math.PI) * Math.PI - a.phase) * Math.min(1, dt * 6); // in Ruhe: Beine zusammen
    const s = Math.sin(a.phase);
    const c = a.crouch;
    const set = (n, x, z = 0) => { if (j[n]) { j[n].rotation.x = rest[n].x + x; j[n].rotation.z = rest[n].z + z; } };
    // Ducken: Becken runter, Oberschenkel vor, Unterschenkel zurueck, Oberkoerper leicht vor
    root.position.y = hip - c * 0.36 - Math.abs(Math.cos(a.phase)) * amp * 0.04;
    const bend = c * 1.25;
    set('oberschenkel_l', s * amp + bend);
    set('oberschenkel_r', -s * amp + bend);
    set('unterschenkel_l', -Math.max(0, -s) * amp * 1.3 - bend * 1.7);
    set('unterschenkel_r', -Math.max(0, s) * amp * 1.3 - bend * 1.7);
    set('schuh_l', bend * 0.45);
    set('schuh_r', bend * 0.45);
    set('rumpf', c * 0.35 + amp * 0.12);
    set('kopf', Math.max(-0.7, Math.min(0.7, (p.pitch ?? 0))) - c * 0.25 - amp * 0.08);
    // Arme pendeln gegengleich; Greifen: rechter Arm nach vorn
    const r = a.reach > 0 ? Math.sin(Math.min(1, (REACH_S - a.reach) / REACH_S) * Math.PI) : 0;
    set('oberarm_l', -s * amp * 0.8 + c * 0.3, -0.06);
    set('oberarm_r', s * amp * 0.8 * (1 - r) + c * 0.3 + r * 1.25, 0.06);
    set('unterarm_l', 0.15 + amp * 0.35 + c * 0.3);
    set('unterarm_r', 0.15 + amp * 0.35 * (1 - r) + c * 0.3 + r * 0.25);
  }

  /** Plan v16 T2: Markierung «Hier!» - Ring am Boden, Saeule und Name, 10 s sichtbar, durch Waende hindurch */
  ping(p, color, name) {
    const g = new THREE.Group();
    g.name = 'team_ping';
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 32), mat);
    ring.rotation.x = -Math.PI / 2;
    const pin = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 16), mat);
    pin.rotation.x = Math.PI;
    pin.position.y = 0.45;
    const label = nameSprite(`📍 ${name}`, color);
    label.material.depthTest = false;
    label.position.y = 0.75;
    label.scale.set(0.6, 0.15, 1);
    g.add(ring, pin, label);
    for (const o of [ring, pin, label]) o.renderOrder = 980;
    g.position.set(p.x, p.y + 0.02, p.z);
    g.userData.t = 0;
    this.scene.add(g);
    (this.pings ??= []).push(g);
    while (this.pings.length > 6) this._unping(this.pings[0]);
  }

  _unping(g) {
    this.scene.remove(g);
    g.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    this.pings = this.pings.filter((x) => x !== g);
  }

  _tickPings(dt) {
    for (const g of [...(this.pings ?? [])]) {
      const t = (g.userData.t += dt);
      g.children[1].position.y = 0.45 + Math.sin(t * 5) * 0.05;
      g.children[0].scale.setScalar(1 + (t * 1.5) % 1);
      const fade = Math.min(1, Math.max(0, 10 - t));
      g.traverse((o) => { if (o.material) o.material.opacity = 0.9 * fade; });
      if (t > 10) this._unping(g);
    }
  }

  clear() {
    for (const a of this.byId.values()) this.scene.remove(a.group);
    this.byId.clear();
    for (const g of [...(this.pings ?? [])]) this._unping(g);
  }
}
