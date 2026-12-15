// Leistung (Messrunde 2026-12-15, docs/PERFORMANCE.md). Auf schwacher Grafik bremst nicht die Zahl der Dreiecke, sondern das
// Beleuchten der Bildpunkte: grosse Raumflaechen liegen hintereinander und wurden mehrfach beleuchtet.
import * as THREE from 'three';

/** Raumflaechen zuerst nur in die Tiefe zeichnen (billig) - danach beleuchtet die Grafikkarte jeden Bildpunkt nur noch einmal.
 *  Gleiches Bild, Pixel fuer Pixel. Nicht fuer durchsichtige, ausgestanzte Materialien.
 *  Doppelboden: holed sind eigene Materialien fuer Boden.patch (Loecher im Shader). Sie kosten die fruehe Tiefenpruefung und damit
 *  fast den ganzen Gewinn, darum nur solange eine Platte offen ist: setHoles(true). -> { n, holed, setHoles } */
export function depthPrepass(meshes) {
  const neu = (side) => new THREE.MeshBasicMaterial({ colorWrite: false, side, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const mats = {}; // je Seite [ohne Loecher, mit Loechern]
  const list = [];
  let open = false;
  for (const m of meshes) {
    const x = m.material;
    if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || Array.isArray(x) || x.transparent || x.alphaTest || x.alphaMap || !x.depthWrite) continue;
    const pair = mats[x.side] ??= [neu(x.side), neu(x.side)];
    const q = new THREE.Mesh(m.geometry, pair[0]); // Kind der Flaeche: Sichtbarkeit und Lage folgen ihr
    q.name = 'tiefe';
    q.renderOrder = -1000;
    q.raycast = () => {};
    m.add(q);
    list.push([q, pair]);
  }
  const setHoles = (on) => {
    if (on === open) return;
    open = on;
    for (const [q, pair] of list) q.material = pair[on ? 1 : 0];
  };
  return { n: list.length, holed: Object.values(mats).map((p) => p[1]), setHoles };
}

/** Automatische Aufloesung: unter 48 FPS stufenweise weniger Bildpunkte, hoechstens bis 70 %. Hilft eine Stufe nicht (dann bremst
 *  nicht die Grafikkarte), geht es zurueck. Nach einer ruhigen Minute wird einmal wieder die hoehere Stufe versucht. */
export const STUFEN = [1, 0.85, 0.7];
const LANGSAM = 48, SEKUNDEN = 3, RUHE = 60;
export class AutoAufloesung {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { stufe: 0, bad: 0, good: 0, before: null, ende: STUFEN.length - 1, tried: false }); }
  get scale() { return STUFEN[this.stufe]; }

  /** einmal je Sekunde mit den gemessenen FPS -> true = neue Stufe */
  second(fps) {
    if (this.before !== null && ++this.wait >= 2) { // Wirkung der letzten Senkung pruefen (erste Sekunde: Umbau)
      const gain = fps / this.before;
      this.before = null;
      if (gain < 1.08) { this.ende = this.stufe - 1; this.stufe--; this.bad = 0; return true; }
    }
    if (this.before !== null) return false;
    if (fps < LANGSAM) { this.bad++; this.good = 0; } else { this.bad = 0; this.good++; }
    if (this.bad >= SEKUNDEN && this.stufe < this.ende) {
      Object.assign(this, { stufe: this.stufe + 1, bad: 0, good: 0, before: fps, wait: 0 });
      return true;
    }
    if (this.good >= RUHE && this.stufe > 0 && !this.tried) { this.tried = true; this.stufe--; this.good = 0; return true; }
    return false;
  }
}
