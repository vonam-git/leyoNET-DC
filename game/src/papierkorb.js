// Easteregg (User 2026-12-09): Papierkorb im Grossraumbuero - zerknuellte Papierkugeln aufheben (E) und in den Korb werfen
// (E/Klick, Wurf im Bogen). Nur lokal: nicht im Kern, nicht im Spielstand, kein Einfluss auf Ziele oder Abzeichen.
import * as THREE from 'three';

const G = 9.81;
const SPEED = 5.2; // m/s Abwurf
const STORE = 'leyonet-dc-papierkorb';
/** Korb (glTF: x, Boden y, z) im Grossraumbuero an der Rueckwand, Kugeln verstreut (Boden bzw. Tischkante).
 *  Plaetze frei von Moebeln (STATUS 2026-12-16; geprueft mit scripts/ueberlappung.mjs): Korb neben dem Schreibtischende
 *  statt darunter im Gestell, Kugel 0 vor statt unter dem Stuhl. */
export const KORB = [3.4, 0, 8.02];
export const KUGELN = [[1.55, 0, 6.8], [3.45, 0, 4.7], [2.1, 0, 3.35], [3.9, 0, 6.6], [0.52, 0.74, 7.85]];

export class Papierkorb {
  /** rooms: Buero-Raeume aus dem Manifest (Waende fuer den Abprall); ohne die Bausatz-Vorlagen bleibt alles aus */
  constructor({ scene, placement, rooms = {}, flash = () => {} }) {
    Object.assign(this, { scene, flash });
    this.on = placement.templates.has('kit_papierkorb') && placement.templates.has('kit_papierkugel');
    this.balls = [];
    this.held = null;
    this.throws = 0;
    this.hits = 0;
    this.streak = 0;
    this.rooms = Object.values(rooms);
    try { this.best = Number(localStorage.getItem(STORE)) || 0; } catch { this.best = 0; }
    if (!this.on) return;
    const spec = placement.kit.get?.('kit_papierkorb') ?? {};
    this.r0 = spec.r0 ?? 0.12;
    this.r1 = spec.r1 ?? 0.15;
    this.h = spec.height ?? 0.32;
    this.br = placement.kit.get?.('kit_papierkugel')?.r ?? 0.034;
    this.bin = placement.propClone('kit_papierkorb', 'easter_papierkorb');
    // auf den Boden stellen: Hoehe aus der echten Huelle (das Modell beginnt nicht genau bei 0)
    this.bin.position.set(KORB[0], KORB[1] - new THREE.Box3().setFromObject(this.bin).min.y, KORB[2]);
    scene.add(this.bin);
    KUGELN.forEach((p, i) => {
      const o = placement.propClone('kit_papierkugel', `easter_papierkugel_${i}`);
      o.rotation.set(i * 1.3, i * 0.7, i * 2.1);
      // zerknuellt ist die Kugel nicht rund: so hoch legen, dass die tiefste Stelle aufliegt (nicht im Boden/Tisch)
      const home = new THREE.Vector3(p[0], p[1] - new THREE.Box3().setFromObject(o).min.y, p[2]);
      o.position.copy(home);
      scene.add(o);
      this.balls.push({ obj: o, home, vel: null, state: 'liegt', t: 0 });
    });
  }

  /** Anvisierte Kugel (liegend, max. 2 m) oder null */
  hit(ray, max = 2.0) {
    if (!this.on || this.held) return null;
    let best = null;
    for (const b of this.balls) {
      if (b.state !== 'liegt') continue;
      const h = ray.intersectObject(b.obj, true)[0];
      if (h && h.distance <= max && (!best || h.distance < best.d)) best = { b, d: h.distance };
    }
    return best?.b ?? null;
  }

  pickUp(b) {
    this.held = b;
    b.state = 'hand';
    b.vel = null;
  }

  /** Werfen in Blickrichtung, leicht nach oben (Bogen) */
  throw(camera) {
    const b = this.held;
    if (!b) return;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const from = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld); // Weltposition (in VR haengt die Kamera am Rig)
    b.obj.position.copy(from).addScaledVector(dir, 0.3); // fliegt Richtung Fadenkreuz, nicht seitlich aus der Hand
    b.room = this._room(from);
    b.vel = dir.multiplyScalar(SPEED).add(new THREE.Vector3(0, 1.4, 0));
    b.state = 'fliegt';
    b.scored = false;
    b.t = 0;
    this.held = null;
    this.throws++;
  }

  drop() {
    const b = this.held;
    if (!b) return;
    b.vel = new THREE.Vector3(0, 0, 0);
    b.room = this._room(b.obj.position);
    b.state = 'fliegt';
    b.scored = true; // fallen lassen zaehlt nicht
    this.held = null;
  }

  _room(p) {
    return this.rooms.find((r) => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1) ?? null;
  }

  _score(b) {
    b.scored = true;
    this.hits++;
    this.streak++;
    if (this.streak > this.best) { this.best = this.streak; try { localStorage.setItem(STORE, String(this.best)); } catch { /* egal */ } }
    this.flash(`Treffer! ${this.hits} von ${this.throws} Würfen${this.streak > 1 ? ` · ${this.streak} in Folge` : ''} · Rekord ${this.best}`, 2600, 'ok');
  }

  tick(dt, camera) {
    if (!this.on) return;
    if (this.held) { // vor der Kamera, rechts unten
      const o = this.held.obj;
      const d = new THREE.Vector3();
      camera.getWorldDirection(d);
      const right = new THREE.Vector3().crossVectors(d, camera.up).normalize();
      o.position.setFromMatrixPosition(camera.matrixWorld).addScaledVector(d, 0.38).addScaledVector(right, 0.14).add(new THREE.Vector3(0, -0.13, 0));
    }
    const c = new THREE.Vector2(this.bin.position.x, this.bin.position.z);
    for (const b of this.balls) {
      if (b.state === 'imKorb') { // nach kurzer Zeit liegt wieder eine Kugel am alten Platz
        if ((b.t += dt) > 1.5) { b.obj.position.copy(b.home); b.state = 'liegt'; }
        continue;
      }
      if (b.state !== 'fliegt') continue;
      b.t += dt;
      const p = b.obj.position;
      const prevY = p.y;
      b.vel.y -= G * dt;
      p.addScaledVector(b.vel, dt);
      b.obj.rotation.x += dt * 6;
      b.obj.rotation.z += dt * 4;
      const rad = Math.hypot(p.x - c.x, p.z - c.y);
      // Oeffnung: von oben durch die Randebene innerhalb des Innenradius -> Treffer
      if (prevY >= this.h && p.y < this.h && rad < this.r1 - this.br * 0.6) {
        if (!b.scored) this._score(b);
        b.state = 'imKorb';
        b.t = 0;
        p.set(c.x, this.br + 0.004, c.y);
        continue;
      }
      // Rand und Aussenwand: abprallen (radial zurueck, gedaempft)
      const rWall = this.r0 + (this.r1 - this.r0) * Math.min(1, Math.max(0, p.y / this.h));
      if (p.y < this.h + this.br && p.y > 0 && rad < rWall + this.br && rad > this.r1 - this.br * 0.6) {
        const n = new THREE.Vector3(p.x - c.x, 0, p.z - c.y).normalize();
        const vn = b.vel.dot(n);
        if (vn < 0) b.vel.addScaledVector(n, -1.4 * vn);
        p.x = c.x + n.x * (rWall + this.br);
        p.z = c.y + n.z * (rWall + this.br);
        b.vel.multiplyScalar(0.6);
      }
      // Waende und Decke des Raums
      const r = b.room; // Raum beim Abwurf: die Kugel bleibt darin (Waende)
      if (r) {
        for (const [k, lo, hi] of [['x', r.x0, r.x1], ['z', r.z0, r.z1]]) {
          if (p[k] < lo + this.br) { p[k] = lo + this.br; b.vel[k] = Math.abs(b.vel[k]) * 0.4; }
          if (p[k] > hi - this.br) { p[k] = hi - this.br; b.vel[k] = -Math.abs(b.vel[k]) * 0.4; }
        }
        if (p.y > 2.6) { p.y = 2.6; b.vel.y = -Math.abs(b.vel.y) * 0.3; }
      }
      // Boden: daempfen, rollen, liegen bleiben
      if (p.y < this.br) {
        p.y = this.br;
        b.vel.y = Math.abs(b.vel.y) * 0.25;
        b.vel.x *= 0.55;
        b.vel.z *= 0.55;
        if (!b.scored) { b.scored = true; this.streak = 0; }
        if (b.vel.length() < 0.25 || b.t > 6) { b.state = 'liegt'; b.vel = null; }
      }
    }
  }
}
