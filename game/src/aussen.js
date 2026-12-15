// Aussenwelt (Plan v11 R2b, 2026-12-08): Himmel mit Sonne (three Sky), Tageslauf (Sonne geht auf und unter), Wiese, Terrasse und
// die Buchstaben-Statue «vonam.ch», deren Buchstaben von innen leuchten (Easter Egg: Schalter im Serverraum, linke Wand bei der
// Glasfront; User 2026-12-08: Leuchtbuchstaben statt Lichterkette).
// Innen bleibt das gebackene Raumlicht: die Aussenflaechen haben ein eigenes, einfaches Licht (Sonne + Himmel) im Shader, damit
// die Sonne nicht durch die Waende in den Raum scheint.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

const OUTDOOR = ['outside_paving', 'outside_meadow', 'statue_vonam', 'statue_vonam_base'];
// User 2026-12-15: weit draussen auf der Wiese und klein, jeder Buchstabe in eigener Farbe - lesbar erst mit Zoom (rechte Maustaste).
// Der Ort gilt absolut (das GLB hat die Statue noch nahe am Haus), ein neuer Raum-Export aendert hier nichts.
const STATUE_POS = [5.2, -0.02, -62];
const STATUE_SCALE = 0.55;
const LETTER_COLORS = [0xff2d2d, 0xff8a00, 0xffd500, 0x27c93f, 0x00c2d1, 0x2f6bff, 0x9b3dff, 0xff3da5];
const GLOW_NODES = new Set(['statue_vonam_base']); // Schein auf den Sockel; die Buchstaben leuchten selbst (uSelf)
export const DAY_MINUTES = 24; // Echtzeit-Minuten fuer einen Tag (1 Minute = 1 Stunde)

const VERT = /* glsl */`
uniform mat3 mapTransform;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
#ifdef LETTERS
attribute vec3 tint;
varying vec3 vTint;
#endif
#include <fog_pars_vertex>
void main() {
#ifdef LETTERS
  vTint = tint;
#endif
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
uniform float uGlowK;
#ifdef LETTERS
varying vec3 vTint;
#endif
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
#include <fog_pars_fragment>
void main() {
  vec3 alb = color * (hasMap > 0.5 ? texture2D(map, vUv).rgb : vec3(1.0));
#ifdef LETTERS
  // Textur nur als Helligkeit (Schliff, Kratzer), die Farbe kommt vom Buchstaben
  alb = vTint * (0.45 + 0.9 * dot(alb, vec3(0.2126, 0.7152, 0.0722)));
#endif
  vec3 n = normalize(vN);
  vec3 l = uAmbient * (0.55 + 0.45 * (0.5 + 0.5 * n.y)) + uSunColor * max(dot(n, uSunDir), 0.0);
  vec3 d = vW - uGlowPos;
  l += uGlowColor * uGlow * max(dot(n, normalize(-d)) * 0.5 + 0.5, 0.0) / (1.0 + dot(d, d) * uGlowK);
  // Leuchtbuchstaben: Front (Acryl, Blick zum Gebaeude = +z) hell, Flanken schwaecher; Farbe des Buchstabens
  vec3 self = vec3(0.0);
#ifdef LETTERS
  self = vTint * uSelf * (0.25 + 0.75 * max(n.z, 0.0));
#endif
  gl_FragColor = vec4(alb * l + self, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** Farbe je Buchstabe als Vertex-Attribut. Ein Zeichen = zusammenhaengende Flaeche (gleiche Eckpunkte), von links nach rechts;
 *  nur nach x trennen reicht nicht, die Serifen benachbarter Zeichen ueberlappen. */
function tintLetters(mesh) {
  const pos = mesh.geometry.attributes.position;
  const idx = mesh.geometry.index;
  const v = new THREE.Vector3();
  const parent = [];
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const ids = new Map(); // Ort (0.1 mm) -> Knoten
  const xs = [];
  const node = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    const key = [v.x, v.y, v.z].map((c) => Math.round(c * 1e4)).join();
    if (!ids.has(key)) { ids.set(key, parent.length); xs.push(v.x); parent.push(parent.length); }
    node[i] = ids.get(key);
  }
  const n = idx ? idx.count : pos.count;
  const at = (i) => node[idx ? idx.getX(i) : i];
  for (let i = 0; i < n; i += 3) for (const k of [1, 2]) parent[find(at(i + k))] = find(at(i));
  const span = new Map();
  for (let i = 0; i < parent.length; i++) {
    const r = find(i);
    const e = span.get(r) ?? span.set(r, [Infinity, -Infinity]).get(r);
    e[0] = Math.min(e[0], xs[i]); e[1] = Math.max(e[1], xs[i]);
  }
  const order = [...span].sort((a, b) => a[1][0] + a[1][1] - b[1][0] - b[1][1]).map(([r]) => r);
  const cols = LETTER_COLORS.map((c) => new THREE.Color(c));
  const tint = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) cols[order.indexOf(find(node[i])) % cols.length].toArray(tint, i * 3);
  mesh.geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  mesh.userData.letters = order.length;
}

export class Aussen {
  /** root: Raum-GLB-Szene VOR dem Buendeln (Aussenflaechen, Himmelswand und Lichterkette werden herausgeloest) */
  constructor({ scene, root, uf }) {
    this.scene = scene;
    this.hour = 10;
    this.dayMinutes = DAY_MINUTES;
    this.lightsOn = false;
    this.u = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() },
      uGlowColor: { value: new THREE.Color(1.0, 0.62, 0.30) }, uGlowPos: { value: new THREE.Vector3() }, uGlow: { value: 0 },
      uGlowK: { value: 0.35 / STATUE_SCALE ** 2 } };
    this.uSelf = { value: 0 }; // nur die Buchstaben
    root.updateMatrixWorld(true);
    root.getObjectByName('outside_sky')?.removeFromParent(); // Tageslicht-Wand (nur fuer den Bake) -> Sky
    const statue = uf?.garden?.statue;
    const far = new THREE.Group(); // Buchstaben + Sockel: verschieben und verkleinern um den Fusspunkt
    far.name = 'statue';
    if (statue) {
      far.position.set(statue[0], statue[1], statue[2]);
      scene.add(far);
      far.updateMatrixWorld(true);
      this.u.uGlowPos.value.set(STATUE_POS[0], STATUE_POS[1] + 1.0 * STATUE_SCALE, STATUE_POS[2] + 0.6 * STATUE_SCALE);
    }
    this.meshes = [];
    for (const name of OUTDOOR) {
      const o = root.getObjectByName(name);
      if (!o) continue;
      (statue && name.startsWith('statue_') ? far : scene).attach(o);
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
        if (name === 'statue_vonam') {
          m.material.defines = { LETTERS: 1 };
          m.material.uniforms.color.value.set(1, 1, 1);
          tintLetters(m);
        }
        m.material.name = `aussen_${src.name}`;
        this.meshes.push(m);
      });
    }
    if (statue) { far.position.set(...STATUE_POS); far.scale.setScalar(STATUE_SCALE); far.updateMatrixWorld(true); }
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
