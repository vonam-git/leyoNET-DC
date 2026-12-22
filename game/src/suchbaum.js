// Zielerkennung schnell (F0, 2026-12-22): Das Fadenkreuz prueft bei jedem Bild, worauf es zeigt. Ohne Suchbaum testet three jedes
// Dreieck der zusammengelegten Raum- und Geraeteflaechen; in HD (600k Dreiecke) war das 74 % der Rechenzeit (20-30 ms je Bild).
// three-mesh-bvh legt einen Suchbaum (BVH) darueber: gleicher Treffer, nur wenige Dreiecke geprueft. «indirect» laesst die
// Reihenfolge der Dreiecke unveraendert, damit hitName() (batch.js) ueber die Dreiecksnummer das richtige Geraet findet.
// Gebaut wird in Ruhepausen, je Flaeche einzeln; bis dahin prueft three wie bisher. Ist die Grafik voll ausgelastet, gibt es keine
// Ruhepausen: dann nach spaetestens 1 s trotzdem eine Flaeche (HD, alle zusammen ca. 180 ms auf Intel HD P530).
import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh';

THREE.Mesh.prototype.raycast = acceleratedRaycast; // ohne Suchbaum: der alte Weg von three

const warte = [];
const schon = new WeakSet();
const ruhe = globalThis.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1000 })
  : (f) => setTimeout(() => f({ timeRemaining: () => 8, didTimeout: true }), 50);
let laeuft = false;

function weiter(dl) {
  let eine = dl.didTimeout; // Frist abgelaufen: mindestens eine Flaeche
  while (warte.length && (eine || dl.timeRemaining() > 4)) {
    eine = false;
    const g = warte.shift();
    if (!g.boundsTree && g.attributes.position) computeBoundsTree.call(g, { indirect: true });
  }
  if (warte.length) ruhe(weiter); else laeuft = false;
}

/** Suchbaeume fuer diese Objekte bauen (Meshes, nicht rekursiv; instanzierte und Skin-Meshes bleiben beim alten Weg) */
export function suchbaum(objekte) {
  for (const o of objekte) {
    const g = o?.geometry;
    if (!o?.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !g || schon.has(g)) continue;
    schon.add(g);
    if (g.index ? g.index.count < 300 : g.attributes.position.count < 300) continue; // kleine Flaechen: lohnt nicht
    warte.push(g);
  }
  if (warte.length && !laeuft) { laeuft = true; ruhe(weiter); }
}

/** fuer Tests: alle sofort bauen */
export function suchbaumJetzt() { weiter({ timeRemaining: () => Infinity }); }
