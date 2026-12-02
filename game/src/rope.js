import * as THREE from 'three';

// Spike 1 Kabelphysik (Flag ?physik=1): Verlet-Seil (Position Based Dynamics) ohne Abhaengigkeit.
// Das Seil startet auf der analytischen Route (cables.js routeCable, Laenge = Standardlaenge) und
// haengt sich danach physikalisch aus: Schwerkraft, feste Laenge (Distanz-Constraints), leichte
// Biegesteifigkeit, Kollision gegen Geraete-Huellen/Tischplatten (AABB) und den Boden.
// Enden: Stecker + gerader Auslauf (STRAIGHT) sind fest gepinnt (Regel 5: kein Knick am Port).
// Verwendung: verlegte Kabel -> settle() einmal, danach statische TubeGeometry (0 ms pro Frame);
// Vorschau beim Ziehen -> step(dt) pro Frame, Ende folgt der Hand.

export const ROPE = {
  SEG: 0.025, // m Partikelabstand (kurze Kabel)
  MAX_PARTICLES: 81, // lange Kabel: Abstand waechst, CatmullRom glaettet
  ITER: 12, // Constraint-Iterationen pro Teilschritt
  DT: 1 / 120, // s fester Teilschritt (deterministisch)
  DAMP: 0.98, // Geschwindigkeits-Daempfung pro Teilschritt
  BEND: 0.12, // Biegesteifigkeit (0 = Kette, 1 = Stab)
  FRICTION: 0.7, // 0 = rutscht, 1 = klebt (bei Kontakt)
  GRAVITY: -9.81,
};

const MAX_SUBSTEPS = 6;
const SETTLE_DAMP = 0.9; // pro Frame (bei 10 fps nicht in Zeitlupe, aber begrenzt)

export class Rope {
  /**
   * curve: Startform (THREE.Curve), length: Soll-Laenge in m.
   * opts: { pinA: {pos, normal}, pinB: {pos, normal}, straight, obstacles: Box3[], floorY, clearance }
   */
  constructor(curve, length, { pinA, pinB, straight = 0.06, obstacles = [], floorY = 0, clearance = 0.009 } = {}) {
    this.length = length;
    this.n = Math.min(ROPE.MAX_PARTICLES, Math.max(8, Math.round(length / ROPE.SEG) + 1));
    this.seg = length / (this.n - 1);
    this.straight = straight;
    this.floorY = floorY;
    this.clearance = clearance;
    this.allObstacles = obstacles;
    this.pos = curve.getSpacedPoints(this.n - 1).map((p) => p.clone());
    this.prev = this.pos.map((p) => p.clone());
    // gepinnt: Partikel innerhalb des geraden Auslaufs an jedem Ende
    this.pinCount = Math.min(Math.floor(this.n / 2) - 1, Math.max(2, Math.floor(straight / this.seg + 1e-6) + 1));
    this.acc = 0;
    this.setPins(pinA ?? { pos: this.pos[0], normal: new THREE.Vector3() },
      pinB ?? { pos: this.pos[this.n - 1], normal: new THREE.Vector3() });
  }

  /** Enden setzen (Port A / Hand oder Port B); filtert die Hindernisse auf die Umgebung. */
  setPins(pinA, pinB) {
    this.pinA = { pos: pinA.pos.clone(), normal: pinA.normal.clone() };
    this.pinB = { pos: pinB.pos.clone(), normal: pinB.normal.clone() };
    for (let k = 0; k < this.pinCount; k++) {
      const s = k * this.seg;
      this.pos[k].copy(this.pinA.pos).addScaledVector(this.pinA.normal, s);
      this.pos[this.n - 1 - k].copy(this.pinB.pos).addScaledVector(this.pinB.normal, s);
      this.prev[k].copy(this.pos[k]);
      this.prev[this.n - 1 - k].copy(this.pos[this.n - 1 - k]);
    }
    // Broadphase: nur Huellen in Reichweite (Seil kommt nie weiter als L/2 von einem Ende weg)
    const reach = new THREE.Box3().setFromPoints([this.pinA.pos, this.pinB.pos]).expandByScalar(this.length / 2 + this.clearance);
    this.obstacles = this.allObstacles.filter((b) => b.intersectsBox(reach));
  }

  /** Echtzeit: dt in s (Vorschau). */
  step(dt) {
    this.acc = Math.min(this.acc + dt, ROPE.DT * MAX_SUBSTEPS);
    while (this.acc >= ROPE.DT) {
      this._substep();
      this.acc -= ROPE.DT;
    }
  }

  /** Bis zur Ruhe simulieren (verlegte Kabel). Rueckgabe: Anzahl Teilschritte. */
  settle(maxSteps = 600, tol = 1e-5) {
    let i = 1;
    // statisches Ergebnis gesucht: starke Daempfung -> schneller in Ruhe (Form ist dieselbe)
    for (; i <= maxSteps; i++) if (this._substep(SETTLE_DAMP) < tol && i > 20) break;
    // Laenge nachziehen: nur Constraints + Kollision, ohne Schwerkraft (PBD dehnt unter Last leicht)
    for (let k = 0; k < 60; k++) this._project();
    for (const [j, p] of this.pos.entries()) this.prev[j].copy(p);
    return Math.min(i, maxSteps);
  }

  _project() {
    const n = this.n;
    for (let i = 0; i < n - 1; i++) this._dist(i, i + 1, this.seg, 1);
    for (let i = n - 2; i >= 0; i--) this._dist(i, i + 1, this.seg, 1);
    this._attach();
    this._collide();
  }

  /**
   * Long-Range-Attachments: kein Partikel weiter vom letzten gepinnten Punkt entfernt als seine
   * Bogenlaenge (beide Enden). Verhindert, dass lange haengende Kabel sich dehnen (Gauss-Seidel
   * braucht sonst ~n^2 Iterationen, bis die Korrektur durchs Seil gewandert ist).
   */
  _attach() {
    const { n, pos, pinCount, seg } = this;
    const A = pos[pinCount - 1], B = pos[n - pinCount];
    for (let i = pinCount; i < n - pinCount; i++) {
      const p = pos[i];
      for (const [P, s] of [[A, (i - pinCount + 1) * seg], [B, (n - pinCount - i) * seg]]) {
        const dx = p.x - P.x, dy = p.y - P.y, dz = p.z - P.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > s) {
          const k = s / d;
          p.set(P.x + dx * k, P.y + dy * k, P.z + dz * k);
        }
      }
    }
  }

  _substep(damp = ROPE.DAMP) {
    const { n, pos, prev, pinCount } = this;
    const g = ROPE.GRAVITY * ROPE.DT * ROPE.DT;
    let maxMove = 0;
    for (let i = pinCount; i < n - pinCount; i++) {
      const p = pos[i], q = prev[i];
      const vx = (p.x - q.x) * damp, vy = (p.y - q.y) * damp, vz = (p.z - q.z) * damp;
      q.copy(p);
      p.x += vx;
      p.y += vy + g;
      p.z += vz;
    }
    for (let it = 0; it < ROPE.ITER; it++) {
      // abwechselnd vorwaerts/rueckwaerts: Korrektur laeuft schneller durch lange Seile
      if (it & 1) for (let i = n - 2; i >= 0; i--) this._dist(i, i + 1, this.seg, 1);
      else for (let i = 0; i < n - 1; i++) this._dist(i, i + 1, this.seg, 1);
      for (let i = 0; i < n - 2; i++) this._dist(i, i + 2, 2 * this.seg, ROPE.BEND);
      this._attach();
      this._collide();
    }
    // Ruhe-Kriterium: tatsaechliche Bewegung nach den Constraints (nicht die Schwerkraft-Vorhersage)
    for (let i = pinCount; i < n - pinCount; i++) maxMove = Math.max(maxMove, pos[i].distanceTo(prev[i]));
    return maxMove;
  }

  _fixed(i) {
    return i < this.pinCount || i >= this.n - this.pinCount;
  }

  _dist(i, j, rest, stiff) {
    const a = this.pos[i], b = this.pos[j];
    const fa = this._fixed(i), fb = this._fixed(j);
    if (fa && fb) return;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-9) return;
    // Biege-Constraint nur gegen Zusammenfalten (Druck), nie als Zug -> Laenge bleibt Seil-Laenge
    if (stiff < 1 && d > rest) return;
    const k = ((d - rest) / d) * stiff;
    const wa = fa ? 0 : fb ? 1 : 0.5, wb = fb ? 0 : fa ? 1 : 0.5;
    a.x += dx * k * wa; a.y += dy * k * wa; a.z += dz * k * wa;
    b.x -= dx * k * wb; b.y -= dy * k * wb; b.z -= dz * k * wb;
  }

  _collide() {
    const { n, pos, prev, pinCount, clearance: c } = this;
    const fr = ROPE.FRICTION;
    const yMin = this.floorY + c;
    for (let i = pinCount; i < n - pinCount; i++) {
      const p = pos[i], q = prev[i];
      if (p.y < yMin) {
        p.y = yMin;
        q.y = p.y;
        q.x += (p.x - q.x) * fr;
        q.z += (p.z - q.z) * fr;
      }
      for (const b of this.obstacles) {
        const x0 = b.min.x - c, x1 = b.max.x + c, y0 = b.min.y - c, y1 = b.max.y + c, z0 = b.min.z - c, z1 = b.max.z + c;
        if (p.x <= x0 || p.x >= x1 || p.y <= y0 || p.y >= y1 || p.z <= z0 || p.z >= z1) continue;
        // kuerzester Weg hinaus (Flaeche mit kleinster Eindringtiefe)
        const cand = [p.x - x0, x1 - p.x, p.y - y0, y1 - p.y, p.z - z0, z1 - p.z];
        let m = 0;
        for (let k = 1; k < 6; k++) if (cand[k] < cand[m]) m = k;
        const axis = m >> 1 === 0 ? 'x' : m >> 1 === 1 ? 'y' : 'z';
        p[axis] = [x0, x1, y0, y1, z0, z1][m];
        q[axis] = p[axis];
        for (const t of ['x', 'y', 'z']) if (t !== axis) q[t] += (p[t] - q[t]) * fr;
      }
    }
  }

  /** Glatte Kurve durch die Partikel (fuer TubeGeometry / Kabelbinder). */
  curve() {
    return new THREE.CatmullRomCurve3(this.pos.map((p) => p.clone()), false, 'centripetal');
  }

  /** Polygonlaenge (Kontrolle: soll ~ length sein). */
  arcLength() {
    let s = 0;
    for (let i = 1; i < this.n; i++) s += this.pos[i].distanceTo(this.pos[i - 1]);
    return s;
  }
}
