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

/** Automatische Aufloesung: unter 48 FPS stufenweise weniger Bildpunkte, hoechstens bis 70 %, aber nur wenn die Grafikkarte bremst.
 *  Massgeblich ist das Mittel der letzten 3 Sekunden (beim Gehen ist fast immer eine schnelle Sekunde dabei).
 *  Ob die Grafikkarte bremst, zeigt der Anteil der Zeit, den der Bild-Durchlauf im Prozessor braucht («busy», 0-1): unter 60 % wartet das Spiel auf die
 *  Grafikkarte, dann helfen weniger Bildpunkte; sonst bremst der Prozessor und die Aufloesung bleibt. Nach einer ruhigen Minute
 *  wird einmal wieder die hoehere Stufe versucht.
 *  Frueher: senken, dann FPS vorher/nachher vergleichen. Beim Gehen schwanken die FPS mit dem Blick staerker als die Wirkung der
 *  Aufloesung; die Pruefung nahm wirksame Senkungen zurueck (F0, 2026-12-22, HD auf Intel HD P530). */
export const STUFEN = [1, 0.85, 0.7];
const LANGSAM = 48, SEKUNDEN = 3, RUHE = 60, GRAFIK = 0.6;
const mittel = (a) => a.reduce((x, y) => x + y, 0) / a.length;
export class AutoAufloesung {
  /** store (Plan v17, HD-Ruckler): { get() -> Stufe|null, set(stufe) } - gefundene Stufe merken. Jede Umschaltung kostet in HD
   *  ~90 ms (Bildpuffer neu); mit gemerkter Stufe beginnt das naechste Spiel gleich dort, die Umschaltung faellt ins Laden. */
  constructor(store = null) { this.store = store; this.reset(); }
  reset() {
    const s = Number(this.store?.get?.());
    Object.assign(this, { stufe: Number.isInteger(s) && s >= 0 && s < STUFEN.length ? s : 0, hist: [], good: 0, tried: false });
  }
  _save() { try { this.store?.set?.(this.stufe); } catch { /* Speicher gesperrt */ } }
  get scale() { return STUFEN[this.stufe]; }

  /** einmal je Sekunde mit den gemessenen FPS und dem Prozessor-Anteil -> true = neue Stufe */
  second(fps, busy = 0) {
    this.hist = [...this.hist, [fps, busy]].slice(-SEKUNDEN);
    const f = mittel(this.hist.map((h) => h[0])), b = mittel(this.hist.map((h) => h[1]));
    this.good = f >= LANGSAM ? this.good + 1 : 0;
    if (this.hist.length === SEKUNDEN && f < LANGSAM && b < GRAFIK && this.stufe < STUFEN.length - 1) {
      // Jede Umschaltung legt die Bildpuffer neu an (HD: ~60 ms Haenger). Darum gleich die Stufe, die nach der Schaetzung reicht
      // (Kosten ~ Bildpunkte = Skalierung hoch 2), statt Schritt fuer Schritt (Plan v17, HD-Ruckler)
      const cur = STUFEN[this.stufe];
      let next = this.stufe + 1;
      while (next < STUFEN.length - 1 && f * (cur / STUFEN[next]) ** 2 < 0.8 * LANGSAM) next++; // nur bei deutlich zu wenig
      Object.assign(this, { stufe: next, hist: [], good: 0 }); // neue Stufe: wieder 3 Sekunden sammeln
      this._save();
      return true;
    }
    if (this.good >= RUHE && this.stufe > 0 && !this.tried) { this.tried = true; this.stufe--; this.good = 0; this.hist = []; this._save(); return true; }
    return false;
  }
}
