// Plan v18 VR (User 2026-12-23: «dass man das Spiel auch mit einer 3D-Brille spielen kann», Web und Desktop-App).
// WebXR immersive-vr: Kamera auf einem Traeger (Rig) an der Spielerposition, Boden = Spielboden (local-floor).
// Steuerung mit zwei Controllern (xr-standard):
//   links Stick laufen (in Blickrichtung), rechts Stick drehen in 30-Grad-Schritten,
//   Abzug rechts = benutzen, Griff rechts oder B = abbrechen, Abzug links = naechstes Teil in der Hand,
//   Y (links oben) = Menue. Ohne Controller zielt der Blick (Mitte der Brille).
// Gezielt wird mit dem Strahl des rechten Controllers: `aim` ist eine Kamera fuer Raycaster.setFromCamera, ausserhalb
// von VR folgt sie einfach der Spielkamera (Fadenkreuz) - alle Treffer-Abfragen laufen darum ueber `aim`.
// Fenster (Terminal, Shop, Menue ...) sind HTML: vr-panel.js zeigt das offene Fenster als Tafel vor dem Spieler,
// bedienbar mit dem Strahl (Abzug klickt, rechter Stick scrollt, Griff/B/Y schliesst), Textfelder mit Tastatur.
// Solange ein Fenster offen ist, laeuft und benutzt der Spieler nichts (wie am Bildschirm).
// Desktop-App: die WebView (WebView2/WebKitGTK) kann kein WebXR. Die App startet dann einen Server nur auf 127.0.0.1
// und oeffnet das Spiel im Standardbrowser (Chrome/Edge mit SteamVR, Meta Link oder Windows Mixed Reality).
import * as THREE from 'three';
import { VRPanel } from './vr-panel.js';

const TURN = Math.PI / 6; // Schritt der Drehung
const DEAD = 0.2; // Totzone der Sticks
const RAY_LEN = 6;
const BTN = { trigger: 0, squeeze: 1, a: 4, b: 5 }; // xr-standard; a/b = X/Y links

const tauri = () => (typeof window !== 'undefined' ? window.__TAURI_INTERNALS__ : undefined);

/** Laeuft das Spiel in der Desktop-App (WebView ohne WebXR)? */
export const IN_APP_WEBVIEW = !!tauri();

/**
 * on: { moveBy(dx, dz) - Spieler mit Kollision verschieben, player() -> Object3D|null,
 *       use(), cancel(), hotbar(step), menu(), panel() -> offenes .ui-win|null, closeUi(), blocked() -> Text|null,
 *       flash(text, ms, kind), started(), ended() }
 */
export class VR {
  constructor({ renderer, scene, camera, on }) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.on = on;
    this.session = null;
    this.status = 'pruefen'; // pruefen | ja | nein | app (Desktop: ueber den Browser) | kein-https
    this.supported = this._check();

    this.rig = new THREE.Group();
    this.rig.name = 'vr_rig';
    // Zielkamera fuer Raycaster (setFromCamera braucht matrixWorld + projectionMatrixInverse)
    this.aim = new THREE.PerspectiveCamera();
    this.aim.matrixAutoUpdate = false;
    this.aim.matrixWorldAutoUpdate = false;

    this.ctl = [0, 1].map((i) => {
      const c = renderer.xr.getController(i);
      c.userData.hand = null;
      c.addEventListener('connected', (e) => { c.userData.hand = e.data.handedness; c.userData.src = e.data; c.visible = true; });
      c.addEventListener('disconnected', () => { c.userData.hand = null; c.userData.src = null; c.visible = false; });
      c.add(this._laser());
      c.visible = false;
      this.rig.add(c);
      return c;
    });
    this.hudMesh = this._hud();
    this.panel = new VRPanel();
    this.prev = new Map(); // Tasten je Hand vom letzten Bild (Flanken)
    this.turnArmed = true;
    this.hudText = '';
    this.noteText = '';
    this.noteUntil = 0;
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
  }

  get active() { return !!this.session; }

  async _check() {
    if (IN_APP_WEBVIEW) { this.status = 'app'; return true; }
    if (typeof navigator === 'undefined' || !navigator.xr) { this.status = window.isSecureContext === false ? 'kein-https' : 'nein'; return false; }
    try { this.status = (await navigator.xr.isSessionSupported('immersive-vr')) ? 'ja' : 'nein'; } catch { this.status = 'nein'; }
    return this.status === 'ja';
  }

  /** Text fuer die Einstellungen */
  statusText() {
    return {
      pruefen: 'Wird geprüft …',
      ja: 'Eine VR-Brille ist bereit (WebXR).',
      nein: 'Keine VR-Brille gefunden. Brille anschliessen (SteamVR, Meta Link oder Windows Mixed Reality) und Chrome oder Edge verwenden – auf einer Meta Quest direkt im Quest-Browser.',
      app: 'Die Desktop-App zeigt VR über den Browser: «VR starten» öffnet das Spiel in Chrome oder Edge auf diesem PC (ohne Internet, nur lokal).',
      'kein-https': 'VR braucht eine sichere Verbindung (https oder localhost).',
    }[this.status];
  }

  /** Aus einem Klick heraus aufrufen (der Browser verlangt eine Eingabe). */
  async start() {
    if (this.session) return true;
    if (IN_APP_WEBVIEW) {
      try {
        const url = await tauri().invoke('vr_im_browser');
        this.on.flash(`Das Spiel öffnet sich im Browser (${url}). Dort «VR starten» wählen.`, 6000);
        return true;
      } catch (e) {
        this.on.flash(`Browser konnte nicht geöffnet werden: ${e}`, 6000, 'warn');
        return false;
      }
    }
    if (!(await this.supported)) { this.on.flash(this.statusText(), 5000, 'warn'); return false; }
    const xr = this.renderer.xr;
    xr.enabled = true;
    xr.setReferenceSpaceType('local-floor');
    xr.setFramebufferScaleFactor(1);
    let s;
    try {
      s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    } catch (e) {
      this.on.flash(`VR konnte nicht starten: ${e.message ?? e}`, 5000, 'warn');
      return false;
    }
    this.session = s;
    s.addEventListener('end', () => this._ended());
    const p = this.on.player?.();
    this.rig.position.set(p?.position.x ?? 0, 0, p?.position.z ?? 0);
    this.rig.rotation.set(0, this.on.yaw?.() ?? 0, 0);
    this.scene.add(this.rig, this.panel.group);
    this.rig.add(this.camera);
    this.camera.position.set(0, 1.6, 0);
    this.camera.quaternion.identity();
    this.camera.add(this.hudMesh);
    await xr.setSession(s);
    xr.setFoveation?.(1);
    this.prev.clear();
    this.lastHead = null;
    this.on.started?.();
    return true;
  }

  stop() { this.session?.end().catch(() => {}); }

  _ended() {
    this.session = null;
    this.panel.hide();
    this.scene.remove(this.panel.group);
    this.camera.remove(this.hudMesh);
    this.rig.remove(this.camera);
    this.scene.remove(this.rig);
    this.camera.position.set(0, 1.6, 0);
    this.camera.quaternion.identity();
    this.camera.updateMatrixWorld();
    this.on.ended?.();
  }

  /** Blickrichtung (Yaw) der Brille in der Welt */
  headYaw() {
    this.camera.getWorldDirection(this._v);
    return Math.atan2(-this._v.x, -this._v.z);
  }

  /** Rechter Controller (sonst irgendeiner mit Strahl), null = mit dem Blick zielen */
  pointer() {
    const r = this.ctl.find((c) => c.userData.hand === 'right') ?? this.ctl.find((c) => c.userData.hand);
    return r?.userData.src?.targetRayMode === 'tracked-pointer' ? r : null;
  }

  /**
   * Pro Bild vor der Spiellogik. Rueckgabe { move: {x, y}, yaw } fuer updatePlayer (in VR) oder null (ohne VR).
   * Ohne VR wird nur `aim` auf die Spielkamera gesetzt.
   */
  update(dt) {
    const aim = this.aim;
    if (!this.session) {
      this.camera.updateMatrixWorld();
      aim.matrixWorld.copy(this.camera.matrixWorld);
      aim.projectionMatrix.copy(this.camera.projectionMatrix);
      aim.projectionMatrixInverse.copy(this.camera.projectionMatrixInverse);
      return null;
    }
    const win = this.on.panel?.() ?? null;
    if (win) this.panel.show(win, this.camera); else this.panel.hide();
    const blocked = this.on.blocked?.() ?? null;
    if (blocked) this.note(blocked, 500);
    // Physisch gehen: Kopf-Verschiebung seit dem letzten Bild (im Rig) -> Spieler (mit Kollision); danach das Rig so setzen,
    // dass der Kopf ueber dem Spieler steht. Nur die Aenderung zaehlt, sonst zoege es den Spieler nach dem Laufen zurueck.
    const p = this.on.player?.();
    const lx = this.camera.position.x, lz = this.camera.position.z;
    if (p) {
      if (this.lastHead) {
        const d = this._v.set(lx - this.lastHead.x, 0, lz - this.lastHead.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.rig.rotation.y);
        if (Math.hypot(d.x, d.z) > 0.0005) this.on.moveBy(d.x, d.z);
      }
      const off = this._v.set(lx, 0, lz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.rig.rotation.y);
      this.rig.position.set(p.position.x - off.x, 0, p.position.z - off.z);
    }
    this.lastHead = { x: lx, z: lz };

    // Zielen: Strahl des Controllers, sonst Blick
    const ptr = this.pointer();
    const src = ptr ?? this.camera;
    src.updateMatrixWorld(true);
    aim.matrixWorld.copy(src.matrixWorld);
    aim.projectionMatrixInverse.copy(this.camera.projectionMatrixInverse);
    if (ptr) { // Raycaster.setFromCamera rechnet ueber die Projektion: eine neutrale Kamera, Blick = -z des Controllers
      aim.projectionMatrix.makePerspective(-0.1, 0.1, 0.1, -0.1, 0.1, 100);
      aim.projectionMatrixInverse.copy(aim.projectionMatrix).invert();
    }
    for (const c of this.ctl) c.children[0].visible = c === ptr;

    const move = { x: 0, y: 0 };
    const ui = this.panel.open;
    let click = false, scroll = 0;
    for (const c of this.ctl) {
      const src = c.userData.src, gp = src?.gamepad;
      if (!gp) continue;
      const hand = c.userData.hand;
      const now = gp.buttons.map((b) => b.pressed || b.value > 0.6);
      const was = this.prev.get(hand) ?? [];
      const hit = (k) => now[k] && !was[k];
      this.prev.set(hand, now);
      const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0] ?? 0, gp.axes[1] ?? 0];
      const sx = Math.abs(ax[0]) < DEAD ? 0 : ax[0], sy = Math.abs(ax[1]) < DEAD ? 0 : ax[1];
      if (hand === 'left') {
        if (ui) { if (hit(BTN.b)) this.on.closeUi?.(); continue; } // Y schliesst das Fenster wieder (wie Esc)
        if (blocked) continue;
        move.x = sx;
        move.y = -sy;
        if (hit(BTN.trigger)) this.on.hotbar?.(1);
        if (hit(BTN.b)) this.on.menu?.();
      } else {
        if (Math.abs(sx) > 0.6 && this.turnArmed) { this.turn(-Math.sign(sx) * TURN); this.turnArmed = false; if (ui) this.panel.place(this.camera); }
        if (Math.abs(sx) < 0.3) this.turnArmed = true;
        if (ui) { // Fenster bedienen
          click = now[BTN.trigger] || now[BTN.a];
          if (Math.abs(sy) > 0.3) scroll = sy;
          if (hit(BTN.squeeze) || hit(BTN.b)) this.on.closeUi?.();
          continue;
        }
        if (blocked) continue;
        if (hit(BTN.trigger) || hit(BTN.a)) this.on.use?.();
        if (hit(BTN.squeeze) || hit(BTN.b)) this.on.cancel?.();
      }
    }

    if (this.panel.open) {
      const d = this.panel.update(aim, click, scroll, dt);
      if (ptr) ptr.children[0].scale.z = d ?? RAY_LEN;
    }
    return { move, yaw: this.headYaw() };
  }

  /** Laenge des Strahls bis zum Treffer (aus der Spiellogik, z. B. interact.lastHit.point) */
  setRayEnd(point) {
    const ptr = this.pointer();
    if (!ptr || this.panel.open) return; // am Fenster setzt die Tafel die Laenge
    const len = point ? Math.min(RAY_LEN, ptr.getWorldPosition(this._v).distanceTo(point)) : RAY_LEN;
    ptr.children[0].scale.z = len;
  }

  /** Drehen um den Kopf (nicht um den Rig-Ursprung) */
  turn(a) {
    const head = this.camera.getWorldPosition(new THREE.Vector3());
    this.rig.rotation.y += a;
    this.rig.updateMatrixWorld(true);
    const after = this.camera.getWorldPosition(new THREE.Vector3());
    this.rig.position.x += head.x - after.x;
    this.rig.position.z += head.z - after.z;
  }

  /** Hinweiszeile (Tastenhinweis des Spiels) und Meldungen auf einer Tafel im Blickfeld */
  hud(prompt) {
    if (!this.session) return;
    const note = performance.now() < this.noteUntil ? this.noteText : '';
    const text = [this.panel.open ? '' : prompt, note].filter(Boolean).join('\n');
    if (text === this.hudText) return;
    this.hudText = text;
    const { ctx, tex, mesh } = this.hudMesh.userData;
    ctx.clearRect(0, 0, 1024, 256);
    mesh.visible = !!text;
    if (!text) return;
    ctx.fillStyle = 'rgba(16,20,28,0.78)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 1008, 240, 28);
    ctx.fill();
    ctx.fillStyle = '#eef2f7';
    ctx.font = '600 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const lines = text.split('\n').flatMap((l) => wrap(ctx, l, 960)).slice(0, 4);
    lines.forEach((l, i) => ctx.fillText(l, 512, 128 + (i - (lines.length - 1) / 2) * 50 + 14));
    tex.needsUpdate = true;
  }

  note(text, ms = 2600) {
    this.noteText = text;
    this.noteUntil = performance.now() + ms;
  }

  _laser() {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x7fd3ff, transparent: true, opacity: 0.8, fog: false }));
    l.name = 'vr_strahl';
    l.scale.z = RAY_LEN;
    l.frustumCulled = false;
    return l;
  }

  _hud() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), mat);
    mesh.name = 'vr_hud';
    mesh.position.set(0, -0.32, -1.2);
    mesh.rotation.x = -0.25;
    mesh.renderOrder = 999;
    mesh.visible = false;
    mesh.userData = { ctx: canvas.getContext('2d'), tex, mesh };
    return mesh;
  }
}

function wrap(ctx, text, max) {
  const out = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
