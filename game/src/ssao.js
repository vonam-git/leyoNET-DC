// HD-Stufe (User 2026-12-24): Umgebungsverdeckung im Bildraum (GTAO, three.js) - Kontaktschatten fuer alles, was nicht
// gebacken ist: Geraete im Rack, Kabel, Notebooks, Stuehle, Figuren. Gebackene Flaechen haben ihre Verdeckung schon in der
// Lightmap; darum nur teilweise eingeblendet (blendIntensity) und mit kleinem Radius (Ecken und Fugen, keine grossen Hoefe).
// Ablauf: Szene in ein Zwischenbild mit 4-fach-Kantenglaettung -> GTAO (Tiefe/Normalen, entrauscht) -> Ausgabe mit AgX
// (OutputPass nutzt dieselbe Tonwertkurve wie renderer.render, inkl. Look aus bild.js). In VR (Brille) aus: dort zeichnet three
// jedes Auge selbst, eine Nachbearbeitung waere doppelt so teuer.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/** Einstellungen der Verdeckung (Meter; der Raum ist im Massstab 1:1) */
export const AO = Object.freeze({
  radius: 0.35, distanceExponent: 1.5, thickness: 1.2, distanceFallOff: 1, scale: 1, samples: 12, screenSpaceRadius: false,
  blend: 0.75, // 1 = volle Verdeckung; gebackene Flaechen bekaemen sonst doppelte Ecken
});

export class Umgebungsverdeckung {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.composer = null;
    this.key = '';
  }

  _make() {
    const r = this.renderer;
    const size = r.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.gtao = new GTAOPass(this.scene, this.camera, size.x, size.y);
    // Tiefe/Normalen zeichnet GTAO mit einem Ersatz-Material fuer alles - einseitig fehlten doppelseitige Flaechen (Doppelboden):
    // dann lag die Verdeckung der Kabelrinnen darunter sichtbar auf dem Boden
    this.gtao.normalMaterial.side = THREE.DoubleSide;
    const { blend, ...ao } = AO;
    this.gtao.updateGtaoMaterial(ao);
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 12 });
    this.gtao.blendIntensity = blend;
    this.composer.addPass(this.gtao);
    this.composer.addPass(new OutputPass());
  }

  /** Groesse und Pixeldichte wie der Renderer (automatische Aufloesung senkt sie im Spiel) */
  _sync() {
    const r = this.renderer;
    const size = r.getSize(new THREE.Vector2());
    const key = `${size.x}x${size.y}@${r.getPixelRatio()}`;
    if (key === this.key) return;
    this.key = key;
    this.composer.setPixelRatio(r.getPixelRatio());
    this.composer.setSize(size.x, size.y);
  }

  /** ein Bild zeichnen: mit Verdeckung, ausser in der Brille */
  render(dt = 0) {
    if (this.renderer.xr.isPresenting) { this.renderer.render(this.scene, this.camera); return; }
    if (!this.composer) this._make();
    this._sync();
    this.composer.render(dt);
  }

  dispose() {
    if (!this.composer) return;
    this.gtao.dispose();
    this.composer.renderTarget1.dispose();
    this.composer.renderTarget2.dispose();
    this.composer = null;
    this.key = '';
  }
}
