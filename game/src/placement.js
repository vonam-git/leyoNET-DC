import * as THREE from 'three';
import { isFrame } from './kern.js';
import { ownEnv, registerTextures, setOwnEnv } from './unify.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { musterUv, instanzen, freigeben } from './kabelteile.js';

// Plan v3: Bauen statt Vorfinden. Der Kern entscheidet ueber Einbau/Ausbau (Intents install /
// uninstall, docs/archiv/PLAN_V3.md) und schickt `placed` im Zustand. Hier:
// - buildDevices(placed): Bausatz-Vorlagen (kit.glb) klonen, nach Instanz umbenennen
//   (kit_switch -> r3_switch_U41, kit_rack -> rack_3, kit_rack_pdu_0u_L -> r3_pdu_0u_L) und auf
//   die Raum-Slots / Rack-Hoeheneinheiten setzen.
// - target(): was liegt vor dem Fadenkreuz fuer den Artikel in der Hand? Geister-Vorschau
//   (gruen = passt, rot = belegt) + Intent fuer E/Klick.

const REACH_RACK = 3.5; // m, Kopf -> Bodenpunkt eines Rack-Platzes
const REACH_DEVICE = 2.0; // m, Kopf -> Einbauhoehe im Rack
const REACH_DESK = 1.6;
const REACH_CEILING = 3.2; // Plan v14 C6: Montagepunkte an der Decke (von unten, mit Leiter)
const GHOST_OK = 0x22c55e;
const GHOST_BAD = 0xff5a5a;

/** Box eines Racks/Kuehlers ohne die Tueren (offen ragen sie 60 cm heraus; ihre Kollision macht zutritt.js) */
function bodyBox(obj) {
  const box = new THREE.Box3();
  obj.updateMatrixWorld(true);
  obj.traverse((o) => {
    if (!o.isMesh) return;
    for (let q = o; q && q !== obj; q = q.parent) if (/_door_(front|rear)$/.test(q.name)) return;
    box.union(new THREE.Box3().setFromObject(o));
  });
  return box;
}

export const HARDWARE = new Set(['rack', 'geraet', 'notebook', 'kuehler', 'einhausung', 'pc']);
// Umgebungslicht der Geraete (ohne Lightmap) = KIT_ENV.f x scene.environmentIntensity. User-Entscheid 2026-11-23 nach Vergleich
// 1x/2x/3x: 2x mit RoomEnvironment. F1 (2026-12-22): mit dem Panorama aus dem echten Raum ist die Umgebung viel heller; der Faktor
// wird so gesetzt, dass das Rack so hell bleibt wie damals abgenommen (gemessen: 0.85 x 0.6, Rack-Seite Grauwert 46-55 wie vorher).
export const KIT_ENV = { f: 2.0, raum: 0.85 };
export const kitEnvLevel = (scene) => KIT_ENV.f * scene.environmentIntensity;

const ENTRY_R = 0.08; // Bogen Riser -> Rinne (senkrecht -> waagrecht)
/** Viertelbogen vom Riser-Ende p0 (senkrecht) in die Spur (Hoehe y, Querlage z), Richtung d entlang x; ohne p0 */
function entryArc(p0, d, y, z) {
  const out = [];
  for (let k = 1; k <= 6; k++) {
    const th = (k / 6) * (Math.PI / 2);
    out.push(new THREE.Vector3(p0.x + d * ENTRY_R * (1 - Math.cos(th)), y - ENTRY_R + ENTRY_R * Math.sin(th), p0.z + (z - p0.z) * (k / 6)));
  }
  return out;
}

export class Placement {
  /** kitScene: geladene kit.glb-Szene, kit: kit.kit.json, slots: Raum-Manifest slots */
  constructor({ scene, kitScene, kit, slots, trays = null, underfloor = null }) {
    this.trays = trays; // Gitterrinnen (Raum-Manifest): Trunk-Wege ueber Kopf (nur Daten)
    this.underfloor = underfloor; // Plan v11: Doppelboden - Stromrinnen, Unterverteilung (Raum-Manifest)
    this.scene = scene;
    this.kit = new Map(kit.templates.map((t) => [t.node, t]));
    this.rackSpec = this.kit.get('kit_rack');
    this.slots = new Map(slots.map((s) => [s.node, s]));
    this.templates = new Map();
    for (const t of kit.templates) {
      const o = kitScene.getObjectByName(t.node);
      if (!o) throw new Error(`Bausatz: Vorlage ${t.node} fehlt in kit.glb`);
      this.templates.set(t.node, o);
    }
    // gltf-transform optimize flacht die Hierarchie ab: Overlays (LEDs, Ports, Displays), Deckel und Rack-PDUs
    // liegen als Wurzel-Nodes in der Szene. Alle Vorlagen sind im Ursprung exportiert -> wieder an die
    // Vorlage mit dem laengsten passenden Namenspraefix haengen (attach behaelt die Weltlage).
    registerTextures(kitScene); // gemeinsame Sets auch fuer Materialien, deren Basis gerade nicht verbaut ist
    // Bausatz hat keine Lightmap (Plan v3): Umgebungslicht (PMREM) fuer diese Materialien staerker, sonst
    // wirken schwarze Racks/Geraete neben dem gebackenen Raum wie Loecher (Ref-Vergleich 2026-11-20)
    setOwnEnv(kitEnvLevel(scene));
    const seen = new Set();
    kitScene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (seen.has(m) || !m.isMeshStandardMaterial) continue;
        seen.add(m);
        ownEnv(m, scene.environment);
      }
    });
    kitScene.updateMatrixWorld(true);
    const byLen = [...this.templates.keys()].sort((a, b) => b.length - a.length);
    for (const o of [...kitScene.children]) {
      if (this.templates.has(o.name)) continue;
      const owner = byLen.find((n) => o.name.startsWith(`${n}_`));
      if (owner) this.templates.get(owner).attach(o);
    }
    this.root = null; // aktuelle Geraete-Gruppe
    this.racks = new Map(); // rack node -> Object3D (fuer Zielwahl)
    this.placed = [];
    this.ray = new THREE.Raycaster();
    const mat = new THREE.MeshBasicMaterial({ color: GHOST_OK, transparent: true, opacity: 0.28, depthWrite: false });
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    this.ghostEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: GHOST_OK, transparent: true, opacity: 0.9 }));
    this.ghost.add(this.ghostEdges);
    this.ghost.visible = false;
    this.ghost.renderOrder = 3;
    scene.add(this.ghost);
    this._v = new THREE.Vector3();
    this._p = new THREE.Plane();
  }

  _slotMatrix(sl) {
    return new THREE.Matrix4().compose(new THREE.Vector3(...sl.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sl.yaw), new THREE.Vector3(1, 1, 1));
  }

  _clone(tplNode, newName, partPrefix = null) {
    const src = this.templates.get(tplNode);
    const c = src.clone(true);
    c.traverse((o) => {
      if (o.name.startsWith(tplNode)) {
        // Rack-Teile: kit_rack_pdu_0u_L -> r3_pdu_0u_L, Gehaeuse kit_rack -> rack_3
        o.name = partPrefix && o.name.startsWith(`${tplNode}_`) && /_pdu_/.test(o.name)
          ? `${partPrefix}${o.name.slice(tplNode.length + 1)}`
          : newName + o.name.slice(tplNode.length);
      }
    });
    c.position.set(0, 0, 0);
    c.quaternion.identity();
    c.scale.set(1, 1, 1);
    return c;
  }

  /** Freie Dosen (2026-12-24): Slots und Rahmen der neuen Doppeldosen aus dem Kern-Zustand (haus.neu), vor buildDevices */
  setDosenNeu(neu) {
    for (const [k, sl] of this.slots) if (sl.neu) this.slots.delete(k);
    this.dosenNeu = (neu ?? []).map((f) => ({ ...f }));
    for (const f of this.dosenNeu) {
      f.ids.forEach((id, k) => this.slots.set(`outlet_${id}`, { node: `outlet_${id}`, kind: 'fixed', vorlage: 'kit_wall_outlet', index: 1, room: f.room,
        buero: true, dose: id, pos: f.buchsen[k], yaw: f.yaw, neu: f.id }));
    }
  }

  /** Etikett einer neuen Dose (wie die gedruckten Schilder der festen Dosen) */
  _tagMaterial(text) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#f2f2ee';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#111';
    g.font = '700 74px ui-monospace, Menlo, Consolas, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2 + 4);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.name = `dosen_etikett_${text}`; // eindeutig: unify.js buendelt nach Textur-Namen
    // hell wie der Rahmen (siehe buildDevices); Name auf _panel: einzeln, nicht ueber unify.js
    return new THREE.MeshStandardMaterial({ name: `dosen_etikett_${text}_panel`, map: t, color: new THREE.Color(3.6, 3.4, 3.0), roughness: 0.75, metalness: 0 });
  }

  /** Masse des Einbau-Gestells (Rack oder Pult-Gestell) zu seinem Node */
  _spec(node) {
    if (node.startsWith('wallrack')) return this.kit.get('kit_wallrack'); // Plan v14 C4
    return node.startsWith('bench') ? this.kit.get('kit_bench') : this.rackSpec;
  }

  /** Geraete-Gruppe aus der Kern-Liste neu aufbauen. Rueckgabe: neue Gruppe (schon in der Szene). */
  buildDevices(placed) {
    if (this.root) {
      this.scene.remove(this.root);
      // gebuendelte Geometrie der alten Gruppe freigeben (Vorlagen im Bausatz sind eigene Geometrien)
      this.root.getObjectByName('room_batched')?.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    }
    this.placed = placed.map((p) => ({ ...p }));
    const root = new THREE.Group();
    root.name = 'devices';
    this.racks.clear();
    this._coolers = new Map();
    // zuerst Racks + Notebooks (Slots), dann Geraete in die Racks
    for (const p of placed.filter((q) => q.slot)) {
      const sl = this.slots.get(p.slot);
      if (!sl) continue;
      const idx = p.node.replace(/^(rack|t1_notebook)_/, '');
      const c = this._clone(p.vorlage, p.node, p.vorlage === 'kit_rack' ? `r${idx}_` : null);
      c.applyMatrix4(this._slotMatrix(sl));
      root.add(c);
      if (isFrame(p)) this.racks.set(p.node, c);
      if (p.vorlage === 'kit_wallrack') { // Plan v14 C4: Glastuer des Wandschranks steht offen (kein Zutrittssystem im Verteiler)
        const door = c.getObjectByName(`${p.node}_door_front`);
        if (door) door.rotation.y = -1.85;
      }
      if (p.vorlage === 'kit_cooler') this._coolers.set(p.node, c);
    }
    // Freie Dosen: Rahmen der gesetzten neuen Doppeldosen (die Keystones sind Kern-Geraete auf den Slots outlet_<ID>)
    for (const f of (this.dosenNeu ?? []).filter((x) => x.status === 'gesetzt' && this.templates.has('kit_outlet_frame'))) {
      const c = this.propClone('kit_outlet_frame', `outlet_frame_${f.id}`);
      c.applyMatrix4(this._slotMatrix({ pos: f.mitte, yaw: f.yaw }));
      c.updateMatrixWorld(true);
      const tags = ['a', 'b'].map((x) => c.getObjectByName(`outlet_frame_${f.id}_tag_${x}`)).filter(Boolean);
      f.ids.forEach((id, k) => { // Etikett ueber der eigenen Buchse (welches Feld links liegt, haengt von der Wand ab)
        const at = new THREE.Vector3(...f.buchsen[k]);
        const mitte = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()); // Quads haben den Ursprung des Rahmens
        const t = tags.sort((x, y) => mitte(x).distanceTo(at) - mitte(y).distanceTo(at)).shift();
        if (t) t.material = this._tagMaterial(id); // eigenes Material: batchRoom fasst es nicht mit anderen zusammen
      });
      // ohne Lightmap wirkt der Rahmen neben dem gebackenen Kanal grau: Weiss wie die festen Dosen
      // (Name auf _panel: unify.js laesst das Material einzeln, sonst wuerde die Toenung in Vertex-Farben auf 1 begrenzt)
      c.traverse((o) => {
        if (!o.isMesh || o.material?.name !== 'switch_white') return;
        o.material = o.material.clone();
        o.material.name = 'switch_white_dose_panel';
        o.material.color.multiply(new THREE.Color(4.2, 3.9, 3.3)); // gemessen: wie der gebackene Rahmen E-01 (Lightmap)
      });
      root.add(c);
    }
    // Plan v10 B1: Kaltgang-Einhausung ueber dem Gang zwischen den Reihen (Mitte aus den Rack-Plaetzen)
    for (const p of placed.filter((q) => q.vorlage === 'kit_containment')) {
      const a = this.aisle();
      if (!a) continue;
      const c = this._clone(p.vorlage, p.node);
      c.position.set(a.x, 0, a.z);
      root.add(c);
    }
    for (const p of placed.filter((q) => q.rack)) {
      const rack = this.racks.get(p.rack);
      if (!rack) continue;
      const { mount_gltf: mount, u: U } = this._spec(p.rack);
      const c = this._clone(p.vorlage, p.node);
      c.position.set(mount[0], mount[1] + (p.u - 1) * U, mount[2]);
      rack.add(c);
    }
    this.scene.add(root);
    root.updateMatrixWorld(true);
    this.root = root;
    this._labelSpots = this._measureLabelSpots(placed);
    // jetzt messen: batchRoom nimmt die Meshes gleich aus der Gruppe, danach waeren die Boxen leer
    // Plan v17 Q2: Welt-Huellen aller platzierten Geraete fuer die Ueberlappungspruefung (scripts/ueberlappung.mjs)
    this.devBoxes = placed.map((p) => {
      const n = p.rack ? this.racks.get(p.rack)?.getObjectByName(p.node) : root.getObjectByName(p.node);
      return n ? { node: p.node, rack: p.rack ?? null, box: new THREE.Box3().setFromObject(n) } : null;
    }).filter((x) => x && !x.box.isEmpty());
    this._rackRects = [...[...this.racks].filter(([node]) => node.startsWith('rack_')), ...this._coolers].map(([, r]) => {
      const b = bodyBox(r);
      return { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z };
    });
    // Kamera-Kollision (Third-Person): volle Boxen der gekauften Racks und Kuehler (Mesh-Raycast waere zu teuer)
    this._rackBoxes = [...[...this.racks].filter(([node]) => node.startsWith('rack_')), ...this._coolers].map(([, r]) => bodyBox(r));
    this._rackFrames = [...this.racks].filter(([node]) => node.startsWith('rack_'))
      .map(([node, r]) => ({ name: node, matrix: r.matrixWorld.clone() }));
    return root;
  }

  /** Plan v10 B1: Kaltgang = Rechteck zwischen den Frontlinien der Reihen A und B -> { x, z, len, w } (Welt), sonst null */
  aisle() {
    const rs = [...this.slots.values()].filter((s) => s.kind === 'rack');
    const a = rs.filter((s) => s.row === 'A'), b = rs.filter((s) => s.row === 'B');
    if (!a.length || !b.length) return null;
    const xs = rs.map((s) => s.pos[0]);
    const half = (this.rackSpec?.width ?? 0.6) / 2;
    const x0 = Math.min(...xs) - half, x1 = Math.max(...xs) + half;
    const za = a[0].pos[2], zb = b[0].pos[2];
    return { x: (x0 + x1) / 2, z: (za + zb) / 2, len: x1 - x0, w: Math.abs(za - zb) };
  }

  /** Plan v10 B1: Weltlage der Kuehler (fuer Temperatur-Displays) */
  coolers() { return this._coolers ?? new Map(); }

  /** Plan v5 H: freie Kopie einer Bausatz-Vorlage (USB-Stick, CO2-Loescher) - nicht gebuendelt, das Spiel stellt sie selbst auf */
  propClone(tplNode, name) {
    const c = this._clone(tplNode, name);
    c.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    return c;
  }

  /**
   * Plan v9: Platz fuer das Geraete-Etikett je Knoten -> { matrix (Welt; Ebene XY, Normale +Z), w, h }.
   * Rack-Geraet: links oben auf der Front (Rack-lokal +Z). Notebook: flach vorne rechts auf der Handballenauflage.
   * Muss vor batchRoom gemessen werden (danach sind die Meshes aus der Gruppe genommen).
   */
  _measureLabelSpots(placed) {
    const spots = new Map();
    const boxIn = (obj, frameInv, skip = null) => {
      const box = new THREE.Box3(), m = new THREE.Matrix4();
      obj.traverse((o) => {
        if (!o.isMesh || (skip && skip(o))) return;
        const b = new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position);
        box.union(b.applyMatrix4(m.multiplyMatrices(frameInv, o.matrixWorld)));
      });
      return box;
    };
    for (const p of placed) {
      if (!p.ids?.length) continue;
      if (p.rack) {
        const rack = this.racks.get(p.rack);
        const dev = rack?.getObjectByName(p.node);
        if (!dev) continue;
        const box = boxIn(dev, rack.matrixWorld.clone().invert());
        if (box.isEmpty()) continue;
        // Patchpanel: oben laeuft der Nummernstreifen ueber die ganze Breite -> kleineres Etikett unten links
        const pp = /patchpanel/.test(p.node);
        // G06-Fronten: Router/Firewall/WLC haben links oben CONSOLE, PWR/SYS -> Etikett aufs Logo-Feld daneben (Modellname bleibt darunter
        // frei). Switch und Server: das Logo-Feld liegt schon links oben. Zwischen Ports und Lueftung klebt in HD das Inventaretikett.
        const appliance = /^kit_(firewall|router|wlc)/.test(p.vorlage ?? '');
        const h = pp ? 0.0075 : Math.min(0.012, (box.max.y - box.min.y) * 0.3), w = pp ? 0.036 : 0.05;
        const y = pp ? box.min.y + 0.0025 + h / 2 : appliance ? box.max.y - 0.014 : box.max.y - 0.004 - h / 2;
        const local = new THREE.Matrix4().makeTranslation(box.min.x + (appliance ? 0.082 : 0.03) + w / 2, y, box.max.z + 0.0007);
        spots.set(p.node, { matrix: rack.matrixWorld.clone().multiply(local), w, h });
      } else if (p.slot && /notebook/.test(p.node)) {
        const nb = this.root.getObjectByName(p.node);
        if (!nb) continue;
        const inv = nb.matrixWorld.clone().invert();
        const isTop = (o) => { for (let q = o; q && q !== nb; q = q.parent) if (/_(lid|screen)$/.test(q.name)) return true; return false; };
        const base = boxIn(nb, inv, isTop);
        const top = boxIn(nb, inv, (o) => !isTop(o));
        if (base.isEmpty() || top.isEmpty()) continue;
        // hinten = Seite mit dem Bildschirm (lokal x oder z)
        const c = base.getCenter(new THREE.Vector3()), t = top.getCenter(new THREE.Vector3()).sub(c);
        const back = Math.abs(t.z) >= Math.abs(t.x) ? new THREE.Vector3(0, 0, Math.sign(t.z) || -1) : new THREE.Vector3(Math.sign(t.x), 0, 0);
        const up = new THREE.Vector3(0, 1, 0), right = back.clone().cross(up);
        const half = base.getSize(new THREE.Vector3()).multiplyScalar(0.5);
        const hr = Math.abs(right.x) * half.x + Math.abs(right.z) * half.z, hd = Math.abs(back.x) * half.x + Math.abs(back.z) * half.z;
        const w = 0.045, h = 0.011;
        const pos = c.clone().setY(base.max.y + 0.0005).addScaledVector(right, hr - 0.02 - w / 2).addScaledVector(back, -(hd - 0.012 - h / 2));
        const local = new THREE.Matrix4().makeBasis(right, back, up).setPosition(pos);
        spots.set(p.node, { matrix: nb.matrixWorld.clone().multiply(local), w, h });
      }
    }
    return spots;
  }

  labelSpots() { return this._labelSpots ?? new Map(); }

  /** Plan v5 H: Weltpunkt vor der Front eines eingebauten Geraets (Rauch beim Brand), sonst null */
  devicePoint(node) {
    const p = this.placed?.find((q) => q.node === node && q.rack);
    const rack = p && this.racks.get(p.rack);
    if (!rack) return null;
    const { mount_gltf: mount, u: U } = this._spec(p.rack);
    rack.updateMatrixWorld(true);
    return rack.localToWorld(new THREE.Vector3(mount[0], mount[1] + (p.u - 0.5 + ((p.he ?? 1) - 1) / 2) * U, mount[2] + 0.06));
  }

  /** Kollisionsrechtecke (XZ) der aufgestellten Racks */
  rackColliders() {
    return this._rackRects ?? [];
  }

  /** Kamera-Kollision: Box3 je Rack/Kuehler (Welt) */
  rackBoxes() {
    return this._rackBoxes ?? [];
  }

  /** Plan v7 Ebene 2: Weltmatrix je Rack (Ursprung Boden/Frontmitte) fuer die Kabel-Kollision. */
  rackFrames() {
    return this._rackFrames ?? [];
  }

  _occupied(rackNode, u, he) {
    return this.placed.some((p) => p.rack === rackNode && u <= p.u + p.he - 1 && p.u <= u + he - 1);
  }

  _showGhost(matrix, size, offset, ok) {
    const g = this.ghost;
    g.visible = true;
    g.matrixAutoUpdate = false;
    const local = new THREE.Matrix4().compose(offset, new THREE.Quaternion(), size);
    g.matrix.multiplyMatrices(matrix, local);
    g.matrixWorldNeedsUpdate = true;
    const col = ok ? GHOST_OK : GHOST_BAD;
    g.material.color.setHex(col);
    this.ghostEdges.material.color.setHex(col);
  }

  hide() { this.ghost.visible = false; }

  /**
   * Zielwahl fuer den Artikel `c` (Katalog) in der Hand. camera: Fadenkreuz, head: Kopfposition.
   * Rueckgabe null (kein Ziel) oder { ok, text, intent }.
   */
  target(c, camera, head) {
    this.hide();
    if (!c || !HARDWARE.has(c.typ)) return null;
    this.ray.setFromCamera(new THREE.Vector2(0, 0), camera);
    const r = this.ray.ray;
    const name = c.kurz ?? c.name;
    if (c.typ === 'einhausung') {
      // Plan v10 B1: in den Kaltgang zielen
      const a = this.aisle();
      if (!a) return null;
      this._p.set(new THREE.Vector3(0, 1, 0), 0);
      const hit = r.intersectPlane(this._p, this._v);
      const inside = hit && Math.abs(hit.x - a.x) <= a.len / 2 + 0.6 && Math.abs(hit.z - a.z) <= a.w / 2 + 0.3 && hit.distanceTo(head) <= REACH_RACK + 1;
      if (!inside) return null;
      const taken = this.placed.some((p) => p.vorlage === c.vorlage);
      this._showGhost(new THREE.Matrix4().makeTranslation(a.x, 0, a.z), new THREE.Vector3(a.len, 2.02, a.w), new THREE.Vector3(0, 1.01, 0), !taken);
      return taken ? { ok: false, text: 'Der Kaltgang ist schon eingehaust' }
        : { ok: true, text: `${name} → Kaltgang — E: aufbauen`, intent: { action: 'install', item: c.item } };
    }
    if (c.typ === 'rack' || c.typ === 'kuehler') {
      this._p.set(new THREE.Vector3(0, 1, 0), 0);
      const hit = r.intersectPlane(this._p, this._v);
      if (!hit || hit.distanceTo(head) > REACH_RACK) return null;
      let best = null;
      for (const sl of this.slots.values()) {
        if (sl.kind !== 'rack') continue;
        const local = hit.clone().applyMatrix4(this._slotMatrix(sl).invert());
        const inside = Math.abs(local.x) <= 0.3 && local.z <= 0.15 && local.z >= -1.15;
        if (inside) { best = sl; break; }
      }
      if (!best) return null;
      const taken = this.placed.some((p) => p.slot === best.node);
      const spec = this.rackSpec;
      this._showGhost(this._slotMatrix(best), new THREE.Vector3(spec.width, spec.height, spec.depth),
        new THREE.Vector3(0, spec.height / 2, -spec.depth / 2), !taken);
      const label = `Platz ${best.row}${((best.index - 1) % 4) + 1}`;
      return taken ? { ok: false, text: `${label} ist belegt` }
        : { ok: true, text: `${name} → ${label} — E: aufstellen`, intent: { action: 'install', item: c.item, slot: best.node } };
    }
    if (c.typ === 'ap') {
      // Plan v14 C6: Access Point an einen Montagepunkt an der Decke (Ebene der Decke anvisieren)
      const aps = [...this.slots.values()].filter((s) => s.kind === 'ap' && this.buero);
      let best = null;
      for (const y of new Set(aps.map((s) => s.pos[1]))) {
        this._p.set(new THREE.Vector3(0, 1, 0), -y);
        const hit = r.intersectPlane(this._p, this._v);
        if (!hit || hit.distanceTo(head) > REACH_CEILING) continue;
        for (const s of aps) {
          const d = s.pos[1] === y ? Math.hypot(s.pos[0] - hit.x, s.pos[2] - hit.z) : Infinity;
          if (d <= 0.8 && (!best || d < best.d)) best = { s, d };
        }
      }
      if (!best) return null;
      const taken = this.placed.some((p) => p.slot === best.s.node);
      const size = new THREE.Vector3(0.21, 0.036, 0.21);
      this._showGhost(this._slotMatrix(best.s), size, new THREE.Vector3(0, -size.y / 2, 0), !taken);
      const where = `Montagepunkt AP-${best.s.node.replace('slot_ap_', '')}`;
      return taken ? { ok: false, text: `${where}: da hängt schon ein Access Point` }
        : { ok: true, text: `${name} → ${where} — E: an die Decke montieren`, intent: { action: 'install', item: c.item, slot: best.s.node } };
    }
    if (c.typ === 'endgeraet') {
      // Plan v17 K5: Drucker (Druckerplatz), Tablet (Besprechungstisch), Raum-Display (Wand) - den Platz anvisieren
      const kind = { kit_printer: 'printer', kit_tablet: 'tablet', kit_roompanel: 'panel', kit_sensor: 'sensor' }[c.vorlage];
      let best = null;
      for (const s of this.slots.values()) {
        if (s.kind !== kind || (!this.buero && (kind !== 'sensor' || s.buero))) continue;
        const p = new THREE.Vector3(...s.pos);
        const d = r.distanceToPoint(p);
        if (p.distanceTo(head) <= 3.0 && d <= 0.5 && (!best || d < best.d)) best = { s, d };
      }
      if (!best) return null;
      const taken = this.placed.some((p) => p.slot === best.s.node);
      const [size, mid] = { printer: [[0.42, 0.5, 0.44], [0, 0.25, 0]], tablet: [[0.25, 0.17, 0.1], [0, 0.085, 0]], panel: [[0.26, 0.18, 0.03], [0, 0, 0.015]], sensor: [[0.05, 0.05, 0.03], [0, 0.025, 0]] }[kind];
      this._showGhost(this._slotMatrix(best.s), new THREE.Vector3(...size), new THREE.Vector3(...mid), !taken);
      const where = { printer: `Druckerplatz ${best.s.room === 'D' ? 'Druck/Kopie' : 'Grossraumbüro'}`, tablet: 'Besprechungstisch', panel: 'Wand Besprechung',
        sensor: best.s.room === 'R' ? 'Sensorplatz Pult' : 'Sensorplatz Besprechung' }[kind];
      return taken ? { ok: false, text: `${where}: schon belegt` }
        : { ok: true, text: `${name} → ${where} — E: ${kind === 'panel' ? 'an die Wand montieren' : 'hinstellen'}`, intent: { action: 'install', item: c.item, slot: best.s.node } };
    }
    if (c.typ === 'telefon') {
      // Plan v14 C4: Tischtelefon neben dem Arbeitsplatz, Konferenztelefon auf dem Besprechungstisch
      const kind = c.vorlage === 'kit_confphone' ? 'conf' : 'phone';
      const ph = [...this.slots.values()].filter((s) => s.kind === kind && this.buero);
      let best = null;
      for (const y of new Set(ph.map((s) => s.pos[1]))) {
        this._p.set(new THREE.Vector3(0, 1, 0), -y);
        const hit = r.intersectPlane(this._p, this._v);
        if (!hit || hit.distanceTo(head) > REACH_DESK) continue;
        for (const s of ph) {
          const d = s.pos[1] === y ? Math.hypot(s.pos[0] - hit.x, s.pos[2] - hit.z) : Infinity;
          if (d <= 0.45 && (!best || d < best.d)) best = { s, d };
        }
      }
      if (!best) return null;
      const taken = this.placed.some((p) => p.slot === best.s.node);
      const size = kind === 'conf' ? new THREE.Vector3(0.28, 0.04, 0.28) : new THREE.Vector3(0.2, 0.09, 0.19);
      this._showGhost(this._slotMatrix(best.s), size, new THREE.Vector3(0, size.y / 2, 0), !taken);
      const where = kind === 'conf' ? 'Besprechungstisch' : `Arbeitsplatz ${best.s.ws?.replace('slot_ws_', '') ?? best.s.index}`;
      return taken ? { ok: false, text: `${where}: da steht schon ein Telefon` }
        : { ok: true, text: `${name} → ${where} — E: hinstellen`, intent: { action: 'install', item: c.item, slot: best.s.node } };
    }
    if (c.typ === 'notebook' || c.typ === 'pc') {
      // Plan v13 B3: im Buerotrakt (Level mit scenario.buero) auch die Arbeitsplaetze - Desktop-PC nur auf «desktop»
      const ws = (s) => s.kind === 'workstation' && this.buero && (c.typ === 'pc' ? s.ws === 'desktop' : s.ws !== 'desktop');
      const nbSlots = [...this.slots.values()].filter((s) => (c.typ === 'notebook' && s.kind === 'notebook') || ws(s));
      if (!nbSlots.length) return null;
      let best = null;
      for (const y of new Set(nbSlots.map((s) => s.pos[1]))) {
        this._p.set(new THREE.Vector3(0, 1, 0), -y);
        const hit = r.intersectPlane(this._p, this._v);
        if (!hit || hit.distanceTo(head) > REACH_DESK) continue;
        for (const s of nbSlots) {
          const d = s.pos[1] === y ? Math.hypot(s.pos[0] - hit.x, s.pos[2] - hit.z) : Infinity;
          if (d <= 0.45 && (!best || d < best.d)) best = { s, d };
        }
      }
      if (!best) return null;
      const taken = this.placed.some((p) => p.slot === best.s.node);
      const size = c.typ === 'pc' ? new THREE.Vector3(0.18, 0.37, 0.36) : new THREE.Vector3(0.33, 0.24, 0.23);
      this._showGhost(this._slotMatrix(best.s), size, new THREE.Vector3(0, size.y / 2, 0), !taken);
      const where = best.s.kind === 'workstation' ? `Arbeitsplatz ${best.s.room}${best.s.index}` : `Tisch-Platz ${best.s.index}`;
      return taken ? { ok: false, text: `${where} ist belegt` }
        : { ok: true, text: `${name} → ${where} — E: hinstellen`, intent: { action: 'install', item: c.item, slot: best.s.node } };
    }
    // Geraet: Einbauhoehe im anvisierten Rack (Ebene der vorderen Schiene)
    const tpl = this.kit.get(c.vorlage);
    const he = Math.max(1, tpl?.he ?? 1);
    let best = null;
    for (const [node, rack] of this.racks) {
      const spec = this._spec(node);
      const [mx, my, mz] = spec.mount_gltf;
      const inv = rack.matrixWorld.clone().invert();
      const lr = r.clone().applyMatrix4(inv);
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -mz);
      const p = lr.intersectPlane(plane, new THREE.Vector3());
      if (!p || Math.abs(p.x - mx) > 0.26) continue;
      const u0 = Math.floor((p.y - my) / spec.u) + 1;
      if (u0 < 1 || u0 > spec.slots) continue;
      const world = p.clone().applyMatrix4(rack.matrixWorld);
      const dist = world.distanceTo(head);
      if (dist > REACH_DEVICE || (best && dist > best.dist)) continue;
      best = { node, rack, u: Math.min(u0, spec.slots - he + 1), dist };
    }
    if (!best) return null;
    const taken = this._occupied(best.node, best.u, he);
    const spec = this._spec(best.node);
    const [mx, my, mz] = spec.mount_gltf;
    const depth = tpl?.depth || 0.3;
    this._showGhost(best.rack.matrixWorld, new THREE.Vector3(0.483, he * spec.u - 0.0008, depth),
      new THREE.Vector3(mx, my + (best.u - 1) * spec.u + (he * spec.u) / 2, mz - depth / 2 + 0.002), !taken);
    const where = best.node.startsWith('bench') ? 'Pult-Gestell' : best.node.startsWith('wallrack') ? 'Wandschrank' : `Rack ${best.node.replace('rack_', '')}`;
    const hes = he > 1 ? `HE ${best.u}-${best.u + he - 1}` : `HE ${best.u}`;
    return taken ? { ok: false, text: `${where} · ${hes} ist belegt` }
      : { ok: true, text: `${name} → ${where} · ${hes} — E: einbauen`,
        intent: { action: 'install', item: c.item, rack: best.node, u: best.u } };
  }

  /** Weg eines Patchpanels nach oben (Plan v11): hinten heraus, von innen in die senkrechte Kabelfuehrung, darin hoch,
   * durch den Dachschlitz in die Gitterrinne (Welt-Punkte). Spuren abwechselnd links/rechts, je drei nebeneinander. */
  _riser(node, lane) {
    const p = this.placed.find((q) => q.node === node);
    const rack = p && this.racks.get(p.rack);
    if (!rack || !p.rack.startsWith('rack_')) return null;
    const { mount_gltf: [, my, mz], u } = this.rackSpec;
    const y = my + (p.u - 0.5) * u;
    const back = mz - (this.kit.get('kit_patchpanel')?.depth || 0.12) + 0.004; // bis in die Rueckseite des Panels
    const x0 = -0.09 + 0.06 * (lane % 4);
    const s = lane % 2 ? 1 : -1;
    const cx = s * (0.196 + 0.012 * ((lane >> 1) % 3)); // im Kanal, unter dem Dachschlitz (Buerste bis x +-0.225)
    const CZ = -0.925; // Mitte Kabelfuehrung / Dachschlitz (rackweg.RACKWEG.CHAN)
    const top = this.trays.z - 0.16;
    const pts = [[x0, y, back], [x0, y - 0.012, back - 0.10], [x0, y - 0.015, -0.50]];
    // Viertelbogen (Radius ~13 cm) von waagrecht nach hinten in die Senkrechte der Kabelfuehrung
    const z0 = -0.66, r = z0 - CZ, ya = y - 0.015;
    for (let k = 0; k <= 6; k++) {
      const th = (k / 6) * (Math.PI / 2);
      pts.push([s * 0.15 + (cx - s * 0.15) * (k / 6), ya + r * (1 - Math.cos(th)), z0 - r * Math.sin(th)]);
    }
    const y1 = ya + r;
    for (let h = y1 + 0.3; h < 1.85; h += 0.45) pts.push([cx + (pts.length % 2 ? 0.004 : -0.004), h, CZ + (pts.length % 2 ? 0.005 : -0.005)]);
    for (const h of [1.97, 2.06, top]) if (h > pts.at(-1)[1] + 0.04 && h < this.trays.z - 0.11) pts.push([cx, h, CZ]);
    pts.push([cx, this.trays.z + 0.006 - ENTRY_R, CZ]); // senkrecht bis unter die Rinne, trunkPath biegt im Bogen ein
    const row = this.slots.get(p.slot ?? `slot_rack_${p.rack.replace('rack_', '')}`)?.row ?? 'A';
    return { row, pts: pts.map(([a, b, c]) => new THREE.Vector3(a, b, c).applyMatrix4(rack.matrixWorld)) };
  }

  /**
   * Alles ueber Kopf: Zuleitungen der Rack-PDUs (feedPath), Trunk-Buendel und Leitung der Tischdose: Patchpanel -> Rackdach -> Gitterrinne (Reihe, Querverbindung) ->
   * anderes Rack bzw. Energiesaeule am Pult. Regel 5: CatmullRom mit leichtem Durchhang, Kabelbinder alle ~30 cm.
   * trunks: Kern-Zustand, nodeOf(id) -> GLB-Node (Manifest).
   */
  drawTrunks(trunks, nodeOf) {
    this._trunkArgs = [trunks, nodeOf]; // setTeile zeichnet neu
    for (const m of [this.trunkMesh, this.buendelMesh]) {
      if (!m) continue;
      this.scene.remove(m);
      m.geometry.dispose();
    }
    this.trunkMesh = this.buendelMesh = null;
    freigeben(this.binderTeile);
    this.binderTeile = null;
    if (!this.trays) return;
    const geoms = this.feedGeometries();
    const buendel = [], binder = [];
    const blue = new THREE.Color(0x1f4fa8);
    const teile = this.teile; // G07: Buendel-Mantel mit Einzelbahnen und Klettbinder aus kabel.glb
    (trunks ?? []).forEach((t, lane) => {
      const path = this.trunkPath(t, nodeOf, lane);
      if (!path) return;
      const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
      const len = curve.getLength();
      const r = t.desk ? 0.009 : 0.014; // 8 statt 24 Leitungen
      const tube = tinted(new THREE.TubeGeometry(curve, Math.ceil(len * 22), r, 8, false), blue);
      (teile ? buendel : geoms).push(teile ? musterUv(tube, len) : tube);
      for (let sx = 0.3; sx < len - 0.15; sx += 0.3) { // Kabelbinder (Klett)
        const at = curve.getPointAt(sx / len), tan = curve.getTangentAt(sx / len);
        if (teile) { // Vorlage: Innenradius 10 mm, Achse +Y -> quer auf r skalieren
          const k = r / 0.010;
          binder.push({ matrix: new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan), new THREE.Vector3(k, 1, k)) });
          continue;
        }
        const ring = new THREE.TorusGeometry(r + 0.0025, 0.003, 4, 10);
        ring.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan), new THREE.Vector3(1, 1, 1)));
        geoms.push(tinted(ring, blue));
      }
    });
    if (geoms.length) {
      this.trunkMesh = new THREE.Mesh(mergeTubes(geoms), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
      this.trunkMesh.name = 'trunks';
      this.scene.add(this.trunkMesh);
    }
    if (buendel.length) {
      this.buendelMesh = new THREE.Mesh(mergeTubes(buendel), teile.buendel);
      this.buendelMesh.name = 'trunks_buendel';
      this.scene.add(this.buendelMesh);
    }
    if (binder.length) {
      this.binderTeile = instanzen(teile, 'kabelbinder_buendel', binder, 'trunks_binder');
      this.scene.add(this.binderTeile);
    }
  }

  /** G07: Teile aus kabel.glb (kabelteile.js) fuer die Buendel; zeichnet die Trunks neu */
  setTeile(teile) {
    this.teile = teile;
    if (this._trunkArgs) this.drawTrunks(...this._trunkArgs);
  }

  /**
   * Zuleitung einer Rack-PDU (Plan v11, Welt-Punkte): Unterverteilung an der Wand -> Kanal in den Doppelboden -> Stichrinne ->
   * Rueckgrat -> Stromrinne der Reihe -> unter dem Rack durch die Bodendurchfuehrung -> PDU-Verschraubung unten.
   * side -1 = L (Feed A), +1 = R (Feed B). Rueckgabe { row, order, side, pts } oder null.
   */
  feedPath(node, side) {
    const uf = this.underfloor;
    const p = this.placed.find((q) => q.node === node);
    const rack = this.racks.get(node);
    const sl = this.slots.get(p?.slot);
    if (!uf || !rack || !sl) return null;
    const n = (sl.index - 1) % 4; // 0 = Rack am Reihenanfang (naechstes am Rueckgrat)
    const lane = n * 2 + (side > 0 ? 1 : 0); // 8 Leitungen je Reihe nebeneinander in der Rinne (16 cm)
    const off = -0.0595 + lane * 0.017;
    const zRow = uf.tray.rows[sl.row] + off;
    const yT = uf.tray.y - 0.040 + 0.009 * (lane % 2); // liegt auf dem Gitterboden (-0.26) der Rinne
    const world = (a, b, c) => new THREE.Vector3(a, b, c).applyMatrix4(rack.matrixWorld);
    const pts = [[0.273, 0.125, -1.080], [0.271, 0.105, -1.084], [0.264, 0.087, -1.090], [0.252, 0.072, -1.096], [0.236, 0.060, -1.101], [0.222, 0.045, -1.104],
      [0.212, 0.025, -1.105], [0.206, -0.01, -1.105], [0.203, -0.06, -1.105], [0.200, -0.11, -1.105]]
      .map(([a, b, c]) => world(side * a, b, c)).reverse();
    const xr = pts[0].x;
    const sgnRow = Math.sign(uf.uv.z - uf.tray.rows[sl.row]) || 1; // Richtung Unterverteilung auf dem Rueckgrat
    const xs = uf.tray.spine_x + off * -sgnRow; // auf dem Rueckgrat nebeneinander, ohne Kreuzung
    const path = [new THREE.Vector3(xr, yT + 0.04, zRow), new THREE.Vector3(xr - 0.08, yT, zRow)];
    const run = (ax, az, bx, bz) => { // gerade Strecke mit leichtem Durchhang alle ~40 cm (Regel 5)
      const len = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(len / 0.4));
      for (let i = 1; i <= k; i++) path.push(new THREE.Vector3(ax + ((bx - ax) * i) / k, yT + (i % 2 ? -0.003 : 0.002), az + ((bz - az) * i) / k));
    };
    let zStub = uf.uv.z + off;
    if (Math.abs(uf.uv.z - uf.tray.rows[sl.row]) < 0.2) { // Plan v12: Unterverteilung liegt in der Flucht dieser Reihe -> geradeaus
      zStub = zRow;
      run(xr - 0.08, zRow, uf.uv.x + 0.07, zRow);
    } else {
      run(xr - 0.08, zRow, xs + 0.06, zRow);
      path.push(new THREE.Vector3(xs, yT, zRow + sgnRow * 0.06));
      run(xs, zRow + sgnRow * 0.06, xs, zStub - sgnRow * 0.06);
      path.push(new THREE.Vector3(xs - 0.06, yT, zStub));
      run(xs - 0.06, zStub, uf.uv.x + 0.07, zStub);
    }
    path.push(new THREE.Vector3(uf.uv.x + 0.02, yT + 0.06, zStub * 0.5 + uf.uv.z * 0.5), new THREE.Vector3(uf.uv.x, 0.05, uf.uv.z + off * 0.6),
      new THREE.Vector3(uf.uv.x, uf.uv.y_box - 0.02, uf.uv.z + off * 0.6));
    return { row: sl.row, order: n, side, pts: [...[...path].reverse(), ...pts] }; // Unterverteilung -> ... -> PDU
  }

  /** Zuleitungen aller aufgestellten Racks (unter dem Doppelboden) + Kabelbinder um das Buendel alle ~30 cm (Regel 5) */
  feedGeometries() {
    const geoms = [];
    if (!this.underfloor) return geoms;
    const black = new THREE.Color(0x0c0c0e);
    const reach = {}; // Reihe -> [{ x, lanes }]
    for (const p of this.placed.filter((q) => q.vorlage === 'kit_rack')) {
      for (const side of [-1, 1]) {
        const f = this.feedPath(p.node, side);
        if (!f) continue;
        const curve = new THREE.CatmullRomCurve3(f.pts, false, 'centripetal');
        geoms.push(tinted(new THREE.TubeGeometry(curve, Math.ceil(curve.getLength() * 16), 0.006, 6, false), black));
        (reach[f.row] ??= []).push({ x: f.pts[f.pts.length - 7]?.x ?? 0, lane: f.order * 2 + (side > 0 ? 1 : 0) });
      }
    }
    const uf = this.underfloor;
    for (const [row, list] of Object.entries(reach)) {
      const far = Math.max(...list.map((e) => e.x)) - 0.25;
      for (let x = uf.tray.spine_x + 0.25; x < far; x += 0.3) {
        const lanes = list.filter((e) => e.x - 0.25 > x).map((e) => e.lane);
        if (!lanes.length) continue;
        const a = -0.0595 + Math.min(...lanes) * 0.017 - 0.008, b = -0.0595 + Math.max(...lanes) * 0.017 + 0.008;
        const ring = new THREE.TorusGeometry(1, 0.1, 4, 12);
        ring.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, uf.tray.y - 0.043, uf.tray.rows[row] + (a + b) / 2),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), new THREE.Vector3((b - a) / 2 + 0.002, 0.012, 0.02)));
        geoms.push(tinted(ring, black));
      }
    }
    return geoms;
  }

  /** Punkte eines Trunks (Welt) oder null. t = { a, b, desk? }; lane = Spur in der Rinne */
  trunkPath(t, nodeOf, lane = 0) {
    const tr = this.trays;
    const off = [0.004, -0.028, 0.03, -0.06][lane % 4]; // neben der Strom-Spur (+-0.083..0.125)
    const y = tr.z + 0.006 + 0.026 * Math.floor(lane / 4);
    const from = this._riser(nodeOf(t.desk ? t.b : t.a), lane);
    const to = t.desk ? null : this._riser(nodeOf(t.b), lane);
    if (!from || (!t.desk && !to)) return null;
    const zA = tr.rows[from.row] + off;
    const endRow = t.desk ? 'B' : to.row; // die Rinne zum Pult zweigt von Reihe B ab
    const zB = tr.rows[endRow] + off;
    const xA = from.pts.at(-1).x;
    const xB = t.desk ? tr.pole[0] + off : to.pts.at(-1).x;
    const legs = [[xA, zA]];
    if (from.row !== endRow) legs.push([tr.cross_x + off, zA], [tr.cross_x + off, zB]);
    legs.push([xB, zB]);
    if (t.desk) legs.push([xB, tr.pole[1] + 0.05]);
    const pts = [...from.pts];
    let n = 0;
    legs.forEach(([x, z], k) => {
      if (k === 0) { // aus dem Riser rund in die Spur (nicht rechtwinklig)
        const d = Math.sign(legs[1][0] - x) || 1;
        const p0 = pts.at(-1);
        pts.push(...entryArc(p0, d, y, z));
        return;
      }
      const [px, pz] = legs[k - 1];
      const len = Math.hypot(x - px, z - pz);
      // Ecken rund (15 cm vor/nach dem Knick), dazwischen alle ~40 cm ein Stuetzpunkt mit leichtem Durchhang
      const e = Math.min(0.15, len / 3);
      const at = (d) => new THREE.Vector3(px + ((x - px) * d) / len, y + (n++ % 2 ? 0.003 : -0.004), pz + ((z - pz) * d) / len);
      if (len < 0.05) return;
      for (let d = e; d < len - e + 1e-6; d += Math.max(0.2, (len - 2 * e) / Math.max(1, Math.round((len - 2 * e) / 0.4)))) pts.push(at(d));
      if (k === legs.length - 1) {
        if (t.desk) pts.push(new THREE.Vector3(x, y, z));
        else {
          const d = Math.sign(px - x) || 1;
          pts.push(...entryArc(to.pts.at(-1), d, y, z).reverse());
        }
      }
    });
    if (t.desk) pts.push(new THREE.Vector3(xB - off, y + 0.01, tr.pole[1] + 0.028)); // in den Kabelauslass der Saeule
    else pts.push(...[...to.pts].reverse());
    return pts;
  }

  /** Eingebautes Objekt zu einem Treffer-Namen (laengster passender Node), sonst null */
  entryOf(name) {
    if (!name) return null;
    let best = null;
    for (const p of this.placed) {
      if ((name === p.node || name.startsWith(`${p.node}_`)) && (!best || p.node.length > best.node.length)) best = p;
    }
    // PDU-Teile gehoeren zum Rack
    const pdu = /^r(\d+)_pdu_/.exec(name);
    if (!best && pdu) best = this.placed.find((p) => p.node === `rack_${pdu[1]}`) ?? null;
    return best;
  }
}

/** Farbe als Vertexfarbe: Trunks (blau) und Zuleitungen (schwarz) bleiben EIN Draw Call */
function tinted(g, c) {
  const n = g.attributes.position.count;
  const f = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) f.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(f, 3));
  return g;
}

function mergeTubes(geoms) {
  const flat = geoms.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of flat) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  return mergeGeometries(flat, false);
}
