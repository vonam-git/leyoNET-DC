// Aussenwelt (Plan v11 R2b, 2026-12-08): Himmel mit Sonne (three Sky), Tageslauf (Sonne geht auf und unter), Wiese, Terrasse und
// die Buchstaben-Statue «vonam.ch», deren Buchstaben von innen leuchten (Easter Egg: Schalter im Serverraum, linke Wand bei der
// Glasfront; User 2026-12-08: Leuchtbuchstaben statt Lichterkette).
// Innen bleibt das gebackene Raumlicht: die Aussenflaechen haben ein eigenes, einfaches Licht (Sonne + Himmel) im Shader, damit
// die Sonne nicht durch die Waende in den Raum scheint.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

const OUTDOOR = ['outside_paving', 'outside_meadow', 'statue_vonam', 'statue_vonam_base'];
const GLOW_NODES = new Set(['statue_vonam_base']); // Schein auf den Sockel; die Buchstaben leuchten selbst (uSelf)
export const DAY_MINUTES = 24; // Echtzeit-Minuten fuer einen Tag (1 Minute = 1 Stunde)

const VERT = /* glsl */`
uniform mat3 mapTransform;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vUv = (mapTransform * vec3(uv, 1.0)).xy;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
uniform sampler2D map;
uniform float hasMap;
uniform vec3 color;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uGlowColor;
uniform vec3 uGlowPos;
uniform float uGlow;
uniform float uSelf;
uniform vec3 uSelfColor;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
#include <fog_pars_fragment>
void main() {
  vec3 alb = color * (hasMap > 0.5 ? texture2D(map, vUv).rgb : vec3(1.0));
  vec3 n = normalize(vN);
  vec3 l = uAmbient * (0.55 + 0.45 * (0.5 + 0.5 * n.y)) + uSunColor * max(dot(n, uSunDir), 0.0);
  vec3 d = vW - uGlowPos;
  l += uGlowColor * uGlow * max(dot(n, normalize(-d)) * 0.5 + 0.5, 0.0) / (1.0 + dot(d, d) * 0.35);
  // Leuchtbuchstaben: Front (Acryl, Blick zum Gebaeude = +z) hell, Flanken schwaecher; Farbe aus dem Lack, nach warm verschoben
  vec3 self = uSelfColor * uSelf * (0.25 + 0.75 * max(n.z, 0.0));
  gl_FragColor = vec4(alb * l + self, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Aussen {
  /** root: Raum-GLB-Szene VOR dem Buendeln (Aussenflaechen, Himmelswand und Lichterkette werden herausgeloest) */
  constructor({ scene, root, uf }) {
    this.scene = scene;
    this.hour = 10;
    this.dayMinutes = DAY_MINUTES;
    this.lightsOn = false;
    this.u = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() },
      uGlowColor: { value: new THREE.Color(1.0, 0.62, 0.30) }, uGlowPos: { value: new THREE.Vector3() }, uGlow: { value: 0 },
      uSelfColor: { value: new THREE.Color(1.0, 0.30, 0.05) } }; // warmes Bernstein, gesaettigt
    this.uSelf = { value: 0 }; // nur die Buchstaben
    root.updateMatrixWorld(true);
    root.getObjectByName('outside_sky')?.removeFromParent(); // Tageslicht-Wand (nur fuer den Bake) -> Sky
    const statue = uf?.garden?.statue;
    if (statue) this.u.uGlowPos.value.set(statue[0], 1.0, statue[2] + 0.6);
    this.meshes = [];
    for (const name of OUTDOOR) {
      const o = root.getObjectByName(name);
      if (!o) continue;
      scene.attach(o);
      o.traverse((m) => {
        if (!m.isMesh) return;
        const src = m.material;
        const map = src.map ?? null;
        map?.updateMatrix();
        m.material = new THREE.ShaderMaterial({
          vertexShader: VERT, fragmentShader: FRAG, fog: true,
          uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, hasMap: { value: 0 }, color: { value: new THREE.Color() },
            mapTransform: { value: new THREE.Matrix3() } }]),
        });
        Object.assign(m.material.uniforms, this.u, GLOW_NODES.has(name) ? {} : { uGlow: { value: 0 } },
          { uSelf: name === 'statue_vonam' ? this.uSelf : { value: 0 } });
        m.material.uniforms.map.value = map;
        m.material.uniforms.hasMap.value = map ? 1 : 0;
        m.material.uniforms.color.value.copy(src.color ?? new THREE.Color(1, 1, 1));
        if (map) m.material.uniforms.mapTransform.value.copy(map.matrix);
        if (name === 'statue_vonam') m.material.uniforms.color.value.multiply(new THREE.Color(0.80, 0.42, 0.24)); // Kupfer: der einfache Aussen-Shader kennt kein Metall -> Farbe satter
        m.material.name = `aussen_${src.name}`;
        this.meshes.push(m);
      });
    }
    this.sky = new Sky();
    this.sky.scale.setScalar(1500);
    const su = this.sky.material.uniforms;
    su.turbidity.value = 3.5;
    su.rayleigh.value = 1.6;
    su.mieCoefficient.value = 0.004;
    su.mieDirectionalG.value = 0.82;
    this.sky.material.onBeforeCompile = (sh) => { // Belichtung des Spiels ist 1.0 (Sky erwartet ~0.5)
      sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb *= 0.5;\n#include <tonemapping_fragment>');
    };
    scene.add(this.sky);
    this.fog = new THREE.Fog(0xb8c8da, 35, 190); // Kamera sieht 200 m weit: am Ende ganz im Dunst
    this.update(0);
  }

  /** Sonnenstand 0..1 (Tag) aus der Uhrzeit: Aufgang 6 Uhr, Untergang 18 Uhr, Mittag 60 Grad hoch */
  get sunElevation() { return Math.sin(((this.hour - 6) / 12) * Math.PI) * (Math.PI / 3); }

  setStatueLights(on) { this.lightsOn = on; this.update(0); }

  update(dt) {
    if (this.dayMinutes > 0) this.hour = (this.hour + (dt * 24) / (this.dayMinutes * 60)) % 24;
    else if (dt > 0 && (this.hour < 9 || this.hour > 15)) this.hour = 10; // «immer Tag»
    const el = this.sunElevation;
    const az = ((this.hour - 6) / 12) * Math.PI; // Osten (+x) -> Sueden (hinter dem Gebaeude, +z) -> Westen (-x)
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    if (!(this.hour > 6 && this.hour < 18)) dir.set(Math.cos(az), Math.sin(el), Math.abs(Math.sin(az))).normalize(); // Nacht: unter dem Horizont
    this.sky.material.uniforms.sunPosition.value.copy(dir);
    this.u.uSunDir.value.copy(dir).normalize();
    const day = THREE.MathUtils.smoothstep(Math.sin(el), -0.22, 0.20); // 0 Nacht .. 1 Tag (lange Daemmerung)
    const low = 1 - THREE.MathUtils.smoothstep(Math.sin(el), -0.05, 0.45); // tiefe Sonne: warm
    this.u.uSunColor.value.setRGB(1.0, 0.92 - 0.30 * low, 0.80 - 0.45 * low).multiplyScalar(2.4 * day);
    this.u.uAmbient.value.setRGB(0.05 + 0.40 * day, 0.06 + 0.48 * day, 0.10 + 0.58 * day);
    this.fog.color.setRGB(0.03 + 0.69 * day + 0.12 * low * day, 0.04 + 0.75 * day, 0.08 + 0.80 * day - 0.15 * low * day);
    const night = 1 - day;
    this.u.uGlow.value = this.lightsOn ? 0.4 + 2.2 * night : 0; // Schein auf Sockel und Buchstaben-Flanken
    this.uSelf.value = this.lightsOn ? 0.30 + 0.55 * night : 0; // nicht zu hell: ACES entsaettigt sonst zu Beige
  }

  /** Nebel nur fuer die Weite draussen (Horizont ohne Kante); innen liegt alles naeher als 35 m */
  attach(scene) { scene.fog = this.fog; }
}
