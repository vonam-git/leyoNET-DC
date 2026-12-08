// Plan v10 B1: Kuehlung im Raum - Temperatur-Display am In-Row-Kuehler und Schiebetueren der Kaltgang-Einhausung.
// Werte kommen nur aus dem Kern (state.thermal); hier wird gezeichnet und animiert.
import * as THREE from 'three';

const COLOR = { ok: '#3ddc84', warm: '#f2c14e', heiss: '#ff8a3d', kritisch: '#ff4d4d' };
// Display-Feld der Vorlage (blender devices.build_inrow_cooler): x -0.12..0.06, z 1.76..1.88, Front y = -0.0106
const DISP = { x: -0.03, y: 1.82, z: 0.0114, w: 0.176, h: 0.116 };
const DOOR_OPEN = 0.52; // m, so weit gleitet ein Fluegel zur Seite
const DOOR_NEAR = 1.6; // m Abstand zum Gang-Ende, ab dem die Tuer oeffnet

export class CoolingView {
  constructor() {
    this.displays = new Map(); // cooler node -> { mesh, canvas, tex, key }
    this.doors = [];
    this.aisle = null;
  }

  /** nach jedem Neuaufbau der Geraete-Gruppe */
  bind(placement, root) {
    for (const d of this.displays.values()) { d.mesh.removeFromParent(); d.tex.dispose(); d.mesh.geometry.dispose(); d.mesh.material.dispose(); }
    this.displays.clear();
    for (const [node, obj] of placement.coolers()) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 168;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(DISP.w, DISP.h), new THREE.MeshBasicMaterial({ map: tex }));
      mesh.position.set(DISP.x, DISP.y, DISP.z);
      mesh.name = `${node}_tempdisplay`;
      obj.add(mesh);
      this.displays.set(node, { mesh, canvas, tex, key: '' });
    }
    this.aisle = placement.aisle();
    this.doors = [];
    root.traverse((o) => {
      const m = /^containment_\d+_door_(\d)$/.exec(o.name);
      if (!m) return;
      const k = Number(m[1]);
      const sy = k % 2 === 1 ? -1 : 1; // Blender-y der Fluegel (1,3: -y; 2,4: +y) -> glTF z = -y
      this.doors.push({ o, base: o.position.z, dir: -sy, end: k <= 2 ? -1 : 1, open: 0 });
    });
  }

  /** Display je Kuehler: Zuluft-Temperatur des waermsten Racks seiner Reihe, sonst Raum; AUS/STOERUNG */
  update(st, placed) {
    const th = st?.thermal;
    if (!th) return;
    for (const [node, d] of this.displays) {
      const p = placed.find((q) => q.node === node);
      const id = p?.ids?.[0];
      const failed = (st.tickets ?? []).some((t) => t.kind === 'cooling_fail' && t.target === id && t.solved === null);
      const on = !!th.coolers?.[id];
      const rowRacks = placed.filter((q) => q.vorlage === 'kit_rack' && q.row === p?.row).map((q) => th.racks[q.node]).filter((r) => r?.kw > 0);
      const t = rowRacks.length ? Math.max(...rowRacks.map((r) => r.t)) : th.room;
      const state = rowRacks.length ? rowRacks.find((r) => r.t === t).state : 'ok';
      const key = `${on}|${failed}|${t}|${state}`;
      if (key === d.key) continue;
      d.key = key;
      const g = d.canvas.getContext('2d');
      g.fillStyle = '#081016';
      g.fillRect(0, 0, 256, 168);
      g.textAlign = 'center';
      if (!on) {
        g.fillStyle = failed ? COLOR.kritisch : '#55606f';
        g.font = '700 40px monospace';
        g.fillText(failed ? 'STÖRUNG' : 'AUS', 128, 96);
      } else {
        g.fillStyle = COLOR[state] ?? COLOR.ok;
        g.font = '700 64px monospace';
        g.fillText(`${t.toFixed(1)}°`, 128, 92);
        g.font = '600 22px sans-serif';
        g.fillText('Zuluft Rack', 128, 132);
      }
      g.fillStyle = '#55606f';
      g.font = '500 16px sans-serif';
      g.fillText(`Last ${th.loadKw} kW · Kühlung ${th.coolKw} kW`, 128, 158);
      d.tex.needsUpdate = true;
    }
  }

  /** Schiebetueren: offen, solange jemand nahe am Gang-Ende steht */
  tick(dt, pos) {
    if (!this.doors.length || !this.aisle || !pos) return;
    const a = this.aisle;
    for (const d of this.doors) {
      const ex = a.x + d.end * (a.len / 2);
      const near = Math.abs(pos.x - ex) < DOOR_NEAR && Math.abs(pos.z - a.z) < a.w / 2 + 0.6;
      d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 4);
      d.o.position.z = d.base + d.dir * DOOR_OPEN * d.open;
    }
  }
}
