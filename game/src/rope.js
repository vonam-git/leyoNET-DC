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
// Ebene 3: ist die Startform kuerzer als das Kabel, wird es ueber GROW_STEPS Teilschritte (1.5 s) auf seine
// Laenge "ausgegeben" - es legt sich von oben ueber Hindernisse statt unter ihnen hindurch zu starten.
const GROW_STEPS = 180;
const SETTLE_DAMP = 0.9; // pro Frame (bei 10 fps nicht in Zeitlupe, aber begrenzt)

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const AX = ['x', 'y', 'z'];

/** Punkt p (Vorgaenger q) aus der um c erweiterten Box b schieben (kleinste Eindringtiefe), mit Reibung. */
function pushOut(p, q, b, c, fr) {
  const x0 = b.min.x - c, x1 = b.max.x + c, y0 = b.min.y - c, y1 = b.max.y + c, z0 = b.min.z - c, z1 = b.max.z + c;
  if (p.x <= x0 || p.x >= x1 || p.y <= y0 || p.y >= y1 || p.z <= z0 || p.z >= z1) return false;
  // Ebene 3: durch die Flaeche hinaus, durch die der Punkt hereinkam (Vorgaenger q ausserhalb, Slab-Methode:
  // Achse mit dem spaetesten Eintritt). Kleinste Eindringtiefe nur, wenn q selbst schon drin war - sonst
  // wandert ein Seil seitlich durch duenne Waende/Tischkanten, statt oben aufzuliegen.
  const lo = [x0, y0, z0], hi = [x1, y1, z1];
  let m = -1, tBest = -Infinity;
  for (let k = 0; k < 3; k++) {
    const a = AX[k], d = p[a] - q[a];
    let t = null, face = -1;
    if (q[a] <= lo[k] && d > 0) { t = (lo[k] - q[a]) / d; face = 2 * k; } else if (q[a] >= hi[k] && d < 0) { t = (hi[k] - q[a]) / d; face = 2 * k + 1; }
    if (t !== null && t > tBest) { tBest = t; m = face; }
  }
  if (m < 0) {
    const cand = [p.x - x0, x1 - p.x, p.y - y0, y1 - p.y, p.z - z0, z1 - p.z];
    m = 0;
    for (let k = 1; k < 6; k++) if (cand[k] < cand[m]) m = k;
  }
  const axis = AX[m >> 1];
  p[axis] = [x0, x1, y0, y1, z0, z1][m];
  q[axis] = p[axis];
  for (const t of AX) if (t !== axis) q[t] += (p[t] - q[t]) * fr;
  return true;
}

const _m = new THREE.Vector3();
const _mq = new THREE.Vector3();
const _m0 = new THREE.Vector3();
const _d = new THREE.Vector3();

/** Punkt p (Vorgaenger q) aus einem Hindernis schieben: Box3 direkt, gedrehte Huelle im lokalen System. */
function collideObstacle(p, q, o, c, fr) {
  if (o.isBox3) return pushOut(p, q, o, c, fr);
  if (!o.box.containsPoint(p) && o.box.distanceToPoint(p) >= c) return false;
  _p.copy(p).applyMatrix4(o.inv);
  _q.copy(q).applyMatrix4(o.inv);
  if (!pushOut(_p, _q, o.local, c, fr)) return false;
  p.copy(_p.applyMatrix4(o.mat));
  q.copy(_q.applyMatrix4(o.mat));
  return true;
}

export class Rope {
  /**
   * curve: Startform (THREE.Curve), length: Soll-Laenge in m.
   * opts: { pinA: {pos, normal}, pinB: {pos, normal}, straight, obstacles: Box3[], floorY, clearance }
   */
  constructor(curve, length, { pinA, pinB, straight = 0.06, obstacles = [], floorY = 0, clearance = 0.009 } = {}) {
    this.length = length;
    this.n = Math.min(ROPE.MAX_PARTICLES, Math.max(8, Math.round(length / ROPE.SEG) + 1));
    this.segTarget = length / (this.n - 1);
    this.seg = Math.min(this.segTarget, curve.getLength() / (this.n - 1)); // < segTarget: Startform kuerzer
    this.grow = (this.segTarget - this.seg) / GROW_STEPS;
    this.straight = straight;
    this.floorY = floorY;
    this.clearance = clearance;
    this.allObstacles = obstacles;
    this.pos = curve.getSpacedPoints(this.n - 1).map((p) => p.clone());
    this.prev = this.pos.map((p) => p.clone());
    // gepinnt: Partikel innerhalb des geraden Auslaufs an jedem Ende
    this.pinCount = Math.min(Math.floor(this.n / 2) - 1, Math.max(2, Math.floor(straight / this.segTarget + 1e-6) + 1));
    this.acc = 0;
    this.setPins(pinA ?? { pos: this.pos[0], normal: new THREE.Vector3() },
      pinB ?? { pos: this.pos[this.n - 1], normal: new THREE.Vector3() });
  }

  /** Enden setzen (Port A / Hand oder Port B); filtert die Hindernisse auf die Umgebung. */
  setPins(pinA, pinB) {
    this.pinA = { pos: pinA.pos.clone(), normal: pinA.normal.clone() };
    this.pinB = { pos: pinB.pos.clone(), normal: pinB.normal.clone() };
    for (let k = 0; k < this.pinCount; k++) {
      const s = k * this.segTarget;
      this.pos[k].copy(this.pinA.pos).addScaledVector(this.pinA.normal, s);
      this.pos[this.n - 1 - k].copy(this.pinB.pos).addScaledVector(this.pinB.normal, s);
      this.prev[k].copy(this.pos[k]);
      this.prev[this.n - 1 - k].copy(this.pos[this.n - 1 - k]);
    }
    // Broadphase: nur Huellen in Reichweite (Seil kommt nie weiter als L/2 von einem Ende weg)
    const reach = new THREE.Box3().setFromPoints([this.pinA.pos, this.pinB.pos]).expandByScalar(this.length / 2 + this.clearance);
    // Hindernis: Box3 (achsparallel) oder { box: Welt-AABB, local: Box3, inv, mat } (gedreht, z. B. Rack-Wand)
    this.obstacles = this.allObstacles.filter((b) => (b.isBox3 ? b : b.box).intersectsBox(reach));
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
  settle(maxSteps = 600, tol = 1e-4) {
    let i = 1;
    // statisches Ergebnis gesucht: starke Daempfung -> schneller in Ruhe (Form ist dieselbe)
    for (; i <= maxSteps + GROW_STEPS; i++) if (this._substep(SETTLE_DAMP) < tol && i > 20 && this.seg === this.segTarget) break;
    // Laenge nachziehen: nur Constraints + Kollision, ohne Schwerkraft (PBD dehnt unter Last leicht)
    this._broad();
    for (let k = 0; k < 60; k++) this._project();
    for (const [j, p] of this.pos.entries()) this.prev[j].copy(p);
    return Math.min(i, maxSteps + GROW_STEPS);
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
    if (this.seg < this.segTarget) this.seg = Math.min(this.segTarget, this.seg + this.grow);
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
    this._broad();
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

  /**
   * Broadphase pro Teilschritt: je Partikel die Hindernisse, deren Welt-AABB es (plus Spielraum fuer
   * die Bewegung in den Iterationen) beruehren koennte. Die 12 Iterationen pruefen nur diese.
   */
  _broad() {
    const { n, pos, obstacles } = this;
    const m = this.clearance + 2 * this.seg;
    this.near ??= [];
    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const list = (this.near[i] ??= []);
      list.length = 0;
      for (const o of obstacles) {
        const b = o.isBox3 ? o : o.box;
        if (p.x > b.min.x - m && p.x < b.max.x + m && p.y > b.min.y - m && p.y < b.max.y + m && p.z > b.min.z - m && p.z < b.max.z + m) list.push(o);
      }
    }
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
      for (const o of this.near[i]) collideObstacle(p, q, o, c, fr);
    }
    this._collideSegments();
  }

  /**
   * Plan v7 Ebene 3 (Anti-Tunneling): Seilpunkte liegen bis ~6 cm auseinander. Liegen zwei Punkte links und
   * rechts eines duennen Hindernisses (Wand, Tischkante), geht das Stueck dazwischen hindurch, obwohl kein
   * Punkt drin ist. Darum zusaetzlich die Stueckmitte pruefen; steckt sie drin, beide Enden so verschieben,
   * dass die Mitte heraus ist (fester Punkt bewegt sich nicht, der freie dann doppelt).
   */
  _collideSegments() {
    const { n, pos, prev, near, clearance: c } = this;
    for (let i = 0; i < n - 1; i++) {
      const fa = this._fixed(i), fb = this._fixed(i + 1);
      if (fa && fb) continue;
      const a = pos[i], b = pos[i + 1];
      for (const list of [near[i], near[i + 1]]) {
        for (const o of list) {
          _m.copy(a).add(b).multiplyScalar(0.5);
          _mq.copy(prev[i]).add(prev[i + 1]).multiplyScalar(0.5); // Mitte im letzten Teilschritt (Eintrittsseite)
          if (!collideObstacle(_m, _mq, o, c, 0)) continue;
          _d.subVectors(_m, _m0.copy(a).add(b).multiplyScalar(0.5));
          const ka = fa ? 0 : fb ? 2 : 1, kb = fb ? 0 : fa ? 2 : 1;
          a.addScaledVector(_d, ka);
          prev[i].addScaledVector(_d, ka);
          b.addScaledVector(_d, kb);
          prev[i + 1].addScaledVector(_d, kb);
        }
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
