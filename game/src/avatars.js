// Andere Personen im Team (Plan v6): einfache Figur (Koerper, Kopf mit Blickrichtung) in der Teamfarbe, Name darueber.
// Positionen kommen alle ~300 ms vom Server; dazwischen gleitet die Figur weich zum letzten Stand.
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

export class Avatars {
  constructor(scene) {
    this.scene = scene;
    this.byId = new Map(); // id -> { group, target, name }
  }

  /** members: [{ id, name, color, me, online, pose }] vom Server */
  update(members) {
    const seen = new Set();
    for (const m of members) {
      if (m.me || !m.pose || !m.online) continue;
      seen.add(m.id);
      let a = this.byId.get(m.id);
      if (!a || a.name !== m.name) {
        if (a) this.scene.remove(a.group);
        const color = TEAM_COLORS[m.color % TEAM_COLORS.length];
        const group = figure(color);
        group.name = `avatar_${m.id}`;
        const label = nameSprite(m.name, color);
        label.position.y = 2.05;
        group.add(label);
        group.position.set(m.pose.x, 0, m.pose.z);
        this.scene.add(group);
        a = { group, name: m.name, target: m.pose };
        this.byId.set(m.id, a);
      }
      a.target = m.pose;
    }
    for (const [id, a] of this.byId) if (!seen.has(id)) { this.scene.remove(a.group); this.byId.delete(id); }
  }

  /** Jeder Frame: weich zum Ziel gleiten */
  tick(dt) {
    const k = 1 - Math.exp(-10 * dt);
    for (const a of this.byId.values()) {
      const p = a.target;
      const g = a.group;
      g.position.x += (p.x - g.position.x) * k;
      g.position.z += (p.z - g.position.z) * k;
      g.position.y += ((p.y ?? 0) - g.position.y) * k;
      let d = p.yaw - g.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      g.rotation.y += d * k;
      g.userData.head.rotation.x = p.pitch ?? 0;
      const s = p.crouch ? 0.72 : 1;
      g.scale.y += (s - g.scale.y) * k;
    }
  }

  clear() {
    for (const a of this.byId.values()) this.scene.remove(a.group);
    this.byId.clear();
  }
}
