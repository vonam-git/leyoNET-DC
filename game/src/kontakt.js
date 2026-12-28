// Plan v17 Q3: Kontaktschatten fuer platzierte Geraete. Raum und Moebel tragen ihre Schatten in der Lightmap, die
// Geraete (beweglich, ungebacken) standen ohne Schatten "auf" Tisch und Boden. Je Geraet ein weiches, dunkles Quad unter
// der Grundflaeche - nur wenn es auf dem Boden oder einer Tischplatte steht (nicht im Rack, nicht an Wand/Decke).
// Ein InstancedMesh, eine Zeichnung; Web und HD gleich.
import * as THREE from 'three';

const MAX = 512;
const RAND = 0.035;          // Schatten ragt so weit ueber die Grundflaeche hinaus (m)
const AUF = 0.0012;          // ueber der Flaeche (Tiefenpuffer, dazu polygonOffset)
const NAH = 0.02;            // Geraeteunterkante so nah an der Flaeche = steht darauf

function verlauf() {
  const n = 64, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // abgerundetes Rechteck: innen voll, zum Rand weich (Abstand zur Kante in beiden Achsen)
    const dx = Math.abs((x + 0.5) / n * 2 - 1), dy = Math.abs((y + 0.5) / n * 2 - 1);
    const d = Math.hypot(Math.max(dx - 0.55, 0), Math.max(dy - 0.55, 0)) / 0.45;
    const a = Math.max(0, 1 - d) ** 1.6;
    const i = (y * n + x) * 4;
    // alphaMap liest in three.js den GRUENkanal (nicht Alpha): Verlauf als Grauwert, Alpha voll
    // (Fix 2026-12-28, Hinweis Codex G02: vorher RGB = 0 -> Schatten seit Q3 unsichtbar)
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(a * 255);
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export class Kontakt {
  constructor(scene, { staerke = 0.55 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: verlauf(), transparent: true, opacity: staerke, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false, fog: false });
    mat.name = 'kontaktschatten';
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.name = 'kontaktschatten';
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.raycast = () => {}; // nie Ziel fuer E/R
    scene.add(this.mesh);
    this.n = 0;
  }

  /** boxes: [{ box: Box3, rack }] (placement.devBoxes); flaechen: Box3 der Tischplatten (Oberkante = max.y) */
  update(boxes, flaechen = []) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0;
    for (const { box, rack } of boxes ?? []) {
      if (rack || n >= MAX || box.isEmpty()) continue;
      const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
      let y = null;
      if (Math.abs(box.min.y) < NAH) y = 0;
      else {
        for (const f of flaechen) {
          if (cx >= f.min.x && cx <= f.max.x && cz >= f.min.z && cz <= f.max.z && Math.abs(box.min.y - f.max.y) < NAH) { y = f.max.y; break; }
        }
      }
      if (y === null) continue;
      p.set(cx, y + AUF, cz);
      s.set(box.max.x - box.min.x + 2 * RAND, 1, box.max.z - box.min.z + 2 * RAND);
      this.mesh.setMatrixAt(n++, m.compose(p, q, s));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.n = n;
    return n;
  }
}
