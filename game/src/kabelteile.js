import * as THREE from 'three';

// G07 (Codex, kabel.glb): Stecker, SFP-Modul, Klettbinder und Mantel-Materialien als Vorlagen. Kabelwege zeichnet weiter cables.js /
// placement.js; hier nur Teile auslesen und als InstancedMesh setzen. Vertrag: docs/grafik/auftraege/G07-kabel-stecker.md
// Stecker: Ursprung = Mitte der Steckflaeche, +Z zum Kabel, +Y Rastnase. Binder: Kabelachse +Y. Muster: U 0..1 = 0.5 m.

const VORLAGEN = ['stecker_rj45', 'stecker_lc', 'stecker_c13', 'stecker_c14', 'sfp_modul', 'kabelbinder_kabel', 'kabelbinder_buendel'];
export const MUSTER_M = 0.5; // m Kabellaenge je Textur-Wiederholung (U)

/** gltf.scene von kabel.glb -> { teil(name) -> [{ part, geo, mat }], mantel, buendel } oder null, wenn etwas fehlt */
export function kabelteile(root) {
  root.updateMatrixWorld(true);
  const vorlagen = {};
  for (const name of VORLAGEN) {
    const t = root.getObjectByName(name);
    if (!t) return null;
    const inv = t.matrixWorld.clone().invert();
    const parts = [];
    t.traverse((o) => {
      if (!o.isMesh) return;
      let q = o; // Kind direkt unter der Vorlage bestimmt den Teil (_koerper, _tuelle, _buegel)
      while (q.parent && q.parent !== t && q !== t) q = q.parent;
      const part = q === t ? 'ganz' : q.name.slice(name.length + 1);
      const geo = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      parts.push({ part, geo, mat: o.material });
    });
    if (!parts.length) return null;
    vorlagen[name] = parts;
  }
  const matOf = (node) => { let m = null; root.getObjectByName(node)?.traverse((o) => { if (o.isMesh) m ??= o.material; }); return m; };
  const mantel = matOf('kabel_muster'), buendel = matOf('buendel_muster');
  if (!mantel || !buendel) return null;
  for (const m of [mantel, buendel]) {
    m.vertexColors = true; // Grundfarbe weiss, die Kabelfarbe kommt als Vertexfarbe
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) { m[k].wrapS = m[k].wrapT = THREE.RepeatWrapping; m[k].needsUpdate = true; }
    m.needsUpdate = true;
  }
  return { vorlagen, mantel, buendel };
}

/** Roehre (TubeGeometry) auf Muster-Wiederholung bringen: U normiert 0..1 -> Bogenlaenge / MUSTER_M (Schrift nicht gestreckt) */
export function musterUv(geo, len) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  const f = len / MUSTER_M;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * f);
  uv.needsUpdate = true;
  return geo;
}

/**
 * Instanzen einer Vorlage: liste [{ matrix, color? }] -> Gruppe mit einer InstancedMesh je Teil.
 * Teile mit Material kabel_tuelle (Tuelle, Buegel) bekommen die Instanzfarbe (Kabel- bzw. Modulfarbe), die anderen nicht.
 */
export function instanzen(teile, name, liste, label = name) {
  const g = new THREE.Group();
  g.name = label;
  if (!liste.length) return g;
  for (const { part, geo, mat } of teile.vorlagen[name]) {
    const farbig = mat.name === 'kabel_tuelle';
    const mesh = new THREE.InstancedMesh(geo, mat, liste.length);
    liste.forEach((x, i) => {
      mesh.setMatrixAt(i, x.matrix);
      if (farbig) mesh.setColorAt(i, x.color ?? new THREE.Color(0xffffff));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.name = `${label}_${part}`;
    mesh.castShadow = false;
    g.add(mesh);
  }
  return g;
}

/** Gruppe aus instanzen() freigeben (Geometrien gehoeren der Vorlage, nur die Instanzpuffer) */
export function freigeben(g) {
  if (!g) return;
  g.removeFromParent();
  g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
}

/**
 * Detailstufe (HD): dieselbe Liste in zwei Gruppen (fein/grob). Nahe Instanzen (< grenze m zur Kamera) in die feine, der Rest in die
 * grobe Gruppe; count je InstancedMesh, damit ferne feine Stecker gar nicht erst durch den Vertex-Shader laufen (G07: HD-Gangreihe).
 */
export function verteilen(fein, grob, liste, cam, grenze) {
  const nah = [], fern = [];
  for (const x of liste) (x.matrix.elements[12] - cam.x) ** 2 + (x.matrix.elements[13] - cam.y) ** 2 + (x.matrix.elements[14] - cam.z) ** 2 < grenze * grenze ? nah.push(x) : fern.push(x);
  for (const [g, l] of [[fein, nah], [grob, fern]]) {
    for (const mesh of g.children) {
      l.forEach((x, i) => {
        mesh.setMatrixAt(i, x.matrix);
        if (mesh.instanceColor) mesh.setColorAt(i, x.color ?? new THREE.Color(0xffffff));
      });
      mesh.count = l.length;
      mesh.visible = l.length > 0; // leere Haelfte kostet sonst einen Draw Call
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  return nah.length;
}
