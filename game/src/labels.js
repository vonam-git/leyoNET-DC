import * as THREE from 'three';

// Port-Nummern als Beschriftung am Geraet (eine InstancedMesh = 1 Draw Call, Ziffern-Atlas aus
// einem Canvas). Backen in die 1K-Panel-Textur waere unleserlich (2.1 px/mm -> 3-mm-Ziffer = 6 px).
// Platzierung wie bei echten Geraeten (Masse aus lib.devices, relativ zur Port-Oeffnung):
//   Switch RJ45: ungerade (obere Reihe) darueber, gerade darunter; SFP+: unter dem Kaefig;
//   MGMT/CON: darueber; Patchpanel: dunkel auf dem weissen Beschriftungsstreifen neben dem Strich.

const CELL_W = 96;
const CELL_H = 40;
const COLS = 10;
const LIGHT = new THREE.Color(0.96, 0.97, 0.98); // hell fuer Kontrast auf dunklen Frontplatten
const DARK = new THREE.Color(0.06, 0.06, 0.07);

function atlas(texts) {
  const rows = Math.ceil(texts.length / COLS);
  const c = document.createElement('canvas');
  c.width = CELL_W * COLS;
  c.height = 2 ** Math.ceil(Math.log2(CELL_H * rows));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const rects = new Map();
  texts.forEach((t, i) => {
    const x = (i % COLS) * CELL_W;
    const y = Math.floor(i / COLS) * CELL_H;
    g.font = `bold ${t.length > 2 ? 24 : 32}px system-ui, sans-serif`;
    g.fillText(t, x + CELL_W / 2, y + CELL_H / 2 + 1);
    rects.set(t, [x / c.width, 1 - (y + CELL_H) / c.height, CELL_W / c.width, CELL_H / c.height]);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, rects };
}

/** Text, Hoehe (m), Versatz entlang der Port-Hochachse (m), seitlich (m), Farbe */
function layout(kind, id) {
  const n = Number(id);
  // Groessen 2026-11-19 angehoben (lesbar aus ~60 cm), so weit es die Frontplatte erlaubt
  if (kind === 'keystone') return { text: String(n), h: 0.005, dv: 0.0214, du: 0.0045, color: DARK };
  if (kind === 'rj45' && id === 'mgmt') return { text: 'MGMT', h: 0.003, dv: 0.0107, du: 0, color: LIGHT };
  if (kind === 'console') return { text: 'CON', h: 0.003, dv: 0.0093, du: 0, color: LIGHT };
  if (kind === 'sfp') return { text: String(n), h: 0.0035, dv: n % 2 ? -0.009 : -0.008, du: 0, color: LIGHT };
  return { text: String(n), h: 0.004, dv: n % 2 ? 0.0099 : -0.0093, du: 0, color: LIGHT }; // RJ45
}

export function addPortLabels(scene, batch) {
  const ports = batch.ports;
  if (!ports) return null;
  // nur Rack-Geraete mit Frontplatten-Beschriftung (Switch, Patchpanel); Notebooks haben keine
  const items = ports.userData.names.map((name, i) => {
    if (!/_(switch|coreswitch|patchpanel|router|firewall|outlet)_/.test(name)) return null;
    const ex = ports.userData.extras[i];
    if (ex.leyonet_port_label) { // Router/Firewall: Beschriftung (ETH0, WAN ...) ueber dem Port
      return { i, text: ex.leyonet_port_label, h: ex.leyonet_port_label.length > 3 ? 0.0028 : 0.0032,
        dv: ex.leyonet_port_kind === 'console' ? 0.0093 : 0.0097, du: 0, color: LIGHT };
    }
    return { i, ...layout(ex.leyonet_port_kind, ex.leyonet_port ?? name.split('_port_')[1]) };
  }).filter(Boolean);
  if (!items.length) return null; // Plan v3: (noch) keine beschrifteten Geraete eingebaut
  const { tex, rects } = atlas([...new Set(items.map((it) => it.text))]);
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRect;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * aRect.zw + aRect.xy;');
  };
  const geo = new THREE.PlaneGeometry(1, 1);
  const rectAttr = new Float32Array(items.length * 4);
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  mesh.name = 'port_labels';
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  items.forEach((it, k) => {
    ports.getMatrixAt(it.i, m);
    pos.setFromMatrixPosition(m);
    n.setFromMatrixColumn(m, 2).normalize();
    // oben = Welt-Hochachse (Geraete stehen aufrecht), rechts = aus Sicht des Betrachters;
    // die Matrixspalten sind nach Groesse sortiert (bei RJ45 ist Spalte 0 die Hoehe) - nicht nutzen
    v.set(0, 1, 0);
    u.crossVectors(v, n).normalize();
    const w = it.h * (CELL_W / CELL_H);
    const p = pos.clone().addScaledVector(v, it.dv).addScaledVector(u, it.du).addScaledVector(n, 0.0004);
    mesh.setMatrixAt(k, new THREE.Matrix4().makeBasis(u.clone().multiplyScalar(w), v.clone().multiplyScalar(it.h), n).setPosition(p));
    mesh.setColorAt(k, it.color);
    rectAttr.set(rects.get(it.text), k * 4);
  });
  geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(rectAttr, 4));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.renderOrder = 1;
  scene.add(mesh);
  return mesh;
}

/** Plan v9: Etikett-Textur (Beschriftungsband: helles Band, schwarze Schrift), Seitenverhaeltnis w:h */
function tapeTexture(text, w, h, bg = '#f2f1ea') {
  const W = 512, H = Math.max(16, Math.round((W * h) / w));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#111';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let px = Math.floor(H * 0.72);
  const font = (n) => `bold ${n}px ui-monospace, 'DejaVu Sans Mono', monospace`;
  x.font = font(px);
  while (px > 10 && x.measureText(text).width > W * 0.92) x.font = font(--px);
  x.fillText(text, W / 2, H / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const tapeMaterial = (text, w, h, bg) => new THREE.MeshStandardMaterial({ map: tapeTexture(text, w, h, bg), roughness: 0.55, metalness: 0,
  polygonOffset: true, polygonOffsetFactor: -2 });

/**
 * Plan v9: Geraete-Etiketten. spots: Map Knoten -> { matrix, w, h } (placement.labelSpots), labels: { Knoten: Text }
 * aus dem Kern. Rueckgabe Gruppe (Aufrufer haengt sie ein, gibt sie mit disposeDeviceLabels frei).
 */
export function deviceLabels(spots, labels) {
  const g = new THREE.Group();
  g.name = 'device_labels';
  for (const [node, text] of Object.entries(labels ?? {})) {
    const s = spots.get(node);
    if (!s || !text) continue;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), tapeMaterial(text, s.w, s.h));
    m.name = `label_${node}`;
    m.matrixAutoUpdate = false;
    m.matrix.copy(s.matrix);
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

const FLAG_W = 0.04, FLAG_H = 0.011, FLAG_AT = 0.07; // m: Fahne 4 x 1.1 cm, 7 cm hinter dem Stecker
/**
 * Plan v9: Kabelfahnen an beiden Enden. cables: [{ id, curve }] (CableManager.cables), labels: { Link-ID: Text }.
 * Die Fahne steht seitlich vom Kabel ab (quer zur Kabelrichtung, moeglichst waagrecht), Text auf beiden Seiten lesbar.
 */
export function cableFlags(cables, labels) {
  const g = new THREE.Group();
  g.name = 'cable_flags';
  const up = new THREE.Vector3(0, 1, 0);
  for (const c of cables ?? []) {
    const text = labels?.[c.id];
    if (!text || !c.curve) continue;
    const len = c.curve.getLength();
    if (len < 2 * FLAG_AT) continue;
    const mat = tapeMaterial(text, FLAG_W, FLAG_H, '#f5f3e6');
    for (const u of [FLAG_AT / len, 1 - FLAG_AT / len]) {
      const p = c.curve.getPointAt(u), t = c.curve.getTangentAt(u).normalize();
      // seitlich: quer zum Kabel und zur Senkrechten; haengt das Kabel senkrecht, quer zur Blickrichtung x
      let side = t.clone().cross(up);
      if (side.lengthSq() < 1e-4) side = t.clone().cross(new THREE.Vector3(1, 0, 0));
      side.normalize();
      const normal = side.clone().cross(t).normalize();
      // Schrift-Oberkante = Kabelrichtung; an beiden Enden nach oben (sonst steht eine Fahne auf dem Kopf)
      const turn = t.y < -1e-3 || (Math.abs(t.y) <= 1e-3 && t.x + t.z < 0) ? -1 : 1;
      for (const flip of [1, -1]) { // Vorder- und Rueckseite (Text nie gespiegelt)
        const x = side.clone().multiplyScalar(flip * turn), n = normal.clone().multiplyScalar(flip);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(FLAG_W, FLAG_H), mat);
        m.matrixAutoUpdate = false;
        m.matrix.makeBasis(x, n.clone().cross(x), n).setPosition(p.clone().addScaledVector(side, FLAG_W / 2 + 0.003).addScaledVector(n, 0.0004));
        m.name = `flag_${c.id}`;
        g.add(m);
      }
    }
  }
  return g;
}
export function disposeDeviceLabels(g) {
  g?.removeFromParent();
  const mats = new Set();
  g?.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); mats.add(o.material); } });
  for (const m of mats) { m.map?.dispose(); m.dispose(); }
}
