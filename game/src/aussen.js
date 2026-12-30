// Aussenwelt (Plan v11 R2b, 2026-12-08): Himmel mit Sonne (three Sky), Tageslauf (Sonne geht auf und unter), Wiese, Terrasse und
// die Buchstaben-Statue «vonam.ch», deren Buchstaben von innen leuchten (Easter Egg: Schalter im Serverraum, linke Wand bei der
// Glasfront; User 2026-12-08: Leuchtbuchstaben statt Lichterkette).
// Innen bleibt das gebackene Raumlicht: die Aussenflaechen haben ein eigenes, einfaches Licht (Sonne + Himmel) im Shader, damit
// die Sonne nicht durch die Waende in den Raum scheint.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { aufWeg, GRAS_ANTEIL, grasFeld, himmelKuppel, himmelStellen, natur } from './aussen_natur.js';

const OUTDOOR = ['outside_paving', 'outside_meadow', 'statue_vonam', 'statue_vonam_base'];
// User 2026-12-15: weit draussen auf der Wiese und klein, jeder Buchstabe in eigenem Ton - lesbar erst mit Zoom (rechte Maustaste).
// Der Ort gilt absolut (das GLB hat die Statue noch nahe am Haus), ein neuer Raum-Export aendert hier nichts.
const STATUE_POS = [5.2, -0.02, -62];
const STATUE_SCALE = 0.55;
// Warme Metalltoene von Champagner bis Kupfer (User: stimmig statt Regenbogen), passend zu Beton, Holz und Abendlicht
const LETTER_COLORS = [0xf3d9a4, 0xf0c878, 0xecb355, 0xe79d42, 0xdf8638, 0xd47035, 0xc65c38, 0xb54c40];
const GLOW_COLORS = [0xffd890, 0xffcb70, 0xffbb52, 0xffa83c, 0xff942e, 0xff8028, 0xff6c2a, 0xff5a34]; // dieselbe Reihe als Licht
const GLOW_NODES = new Set(['statue_vonam_base']); // Schein auf den Sockel; die Buchstaben leuchten selbst (uSelf)
export const DAY_MINUTES = 24; // Echtzeit-Minuten fuer einen Tag (1 Minute = 1 Stunde)

const VERT = /* glsl */`
uniform mat3 mapTransform;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
#ifdef LETTERS
attribute vec3 tint;
attribute float letter;
varying vec3 vTint;
varying float vLetter;
#endif
#include <fog_pars_vertex>
void main() {
#ifdef LETTERS
  vTint = tint;
  vLetter = letter;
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
uniform vec3 uGround;
uniform vec3 uGlowColor;
uniform vec3 uGlowPos;
uniform float uGlow;
uniform float uSelf;
uniform float uGlowK;
#ifdef LETTERS
uniform vec3 uGlowTint[8];
varying float vLetter;
varying vec3 vTint;
#endif
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
#include <fog_pars_fragment>
#ifdef MEADOW
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
#endif
void main() {
  vec3 alb = color * (hasMap > 0.5 ? texture2D(map, vUv).rgb : vec3(1.0));
#ifdef MEADOW
  // Plan v17 A: natuerliches Wiesengruen statt Lindgruen, grosse Flecken (trockener / satter) gegen das Kachelmuster
  float n1 = vnoise(vW.xz * 0.045), n2 = vnoise(vW.xz * 0.21 + 17.0);
  alb *= vec3(0.40, 0.47, 0.30);
  alb = mix(alb, alb * vec3(1.25, 1.05, 0.62), smoothstep(0.55, 0.85, n1) * 0.7); // trockene Stellen
  alb *= 0.78 + 0.34 * n2;
  alb = mix(vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), alb, 0.78);          // weniger gesaettigt
#endif
#ifdef LETTERS
  // Textur nur als Helligkeit (Schliff, Kratzer), die Farbe kommt vom Buchstaben
  alb = vTint * (0.45 + 0.9 * dot(alb, vec3(0.2126, 0.7152, 0.0722)));
#endif
  vec3 n = normalize(vN);
  // Himmel von oben, Rueckstrahlung von Platz und Wiese von unten (G03: Schattenfassade sonst blaustichig)
  vec3 l = mix(uGround, uAmbient, 0.5 + 0.5 * n.y) + uSunColor * max(dot(n, uSunDir), 0.0);
  vec3 d = vW - uGlowPos;
  l += uGlowColor * uGlow * max(dot(n, normalize(-d)) * 0.5 + 0.5, 0.0) / (1.0 + dot(d, d) * uGlowK);
  // Leuchtbuchstaben: Front (Acryl, Blick zum Gebaeude = +z) hell, Flanken schwaecher; Farbe des Buchstabens
  vec3 self = vec3(0.0);
#ifdef LETTERS
  vec3 g = uGlowTint[int(vLetter + 0.5)];
  float front = smoothstep(0.3, 0.9, n.z);
  self = uSelf * mix(g * 0.45, mix(g, vec3(1.0, 0.90, 0.70), 0.12), front); // Front hell, Flanken satt
#endif
  gl_FragColor = vec4(alb * l, 1.0);
  #include <tonemapping_fragment>
  gl_FragColor.rgb = max(gl_FragColor.rgb, self); // Licht nach der Filmkurve: bleibt farbig statt grau-weiss
  #include <colorspace_fragment>
#ifndef LETTERS
  #include <fog_fragment>
#else
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth) * (1.0 - min(uSelf, 1.0))); // Licht dringt durch den Dunst
#endif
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
  const letter = new Float32Array(pos.count);
  const rank = new Map(order.map((r, k) => [r, k % cols.length]));
  for (let i = 0; i < pos.count; i++) { letter[i] = rank.get(find(node[i])); cols[letter[i]].toArray(tint, i * 3); }
  mesh.geometry.setAttribute('letter', new THREE.BufferAttribute(letter, 1));
  mesh.geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  mesh.userData.letters = order.length;
  return order.map((r) => span.get(r));
}

/** Lichthof: ein Rechteck hinter den Buchstaben (stehend) und eins auf der Wiese davor, additiv, weich um jede Buchstabenmitte */
function halo({ w, h, floor, centers, uHalo }) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    defines: floor ? { FLOOR: 1 } : {},
    uniforms: { uHalo, uC: { value: centers }, uCol: { value: GLOW_COLORS.map((c) => new THREE.Color(c)) }, uSize: { value: new THREE.Vector2(w, h) } },
    vertexShader: 'uniform vec2 uSize; varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
uniform float uHalo; uniform float uC[8]; uniform vec3 uCol[8]; uniform vec2 uSize; varying vec2 vP;
void main() {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    vec2 d = vP - vec2(uC[i], 0.0);
#ifdef FLOOR
    d.y = (vP.y - uSize.y * 0.5) * 0.22; // hellste Stelle am Fuss der Buchstaben
    c += uCol[i] * 0.07 * exp(-dot(d, d) * 0.8);
#else
    float r = dot(d, d);
    c += uCol[i] * (0.15 * exp(-r * 6.0) + 0.028 * exp(-r * 1.1)); // enger Saum + weiter Schimmer
#endif
  }
  vec2 e = smoothstep(vec2(0.5), vec2(0.32), abs(vP / uSize));
#ifdef FLOOR
  e.y = smoothstep(-0.5, -0.1, vP.y / uSize.y);
#endif
  gl_FragColor = vec4(c * uHalo * e.x * e.y, 1.0);
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.raycast = () => {};
  return m;
}

export class Aussen {
  /** root: Raum-GLB-Szene VOR dem Buendeln (Aussenflaechen, Himmelswand und Lichterkette werden herausgeloest) */
  constructor({ scene, root, uf, himmel = null, gras = 0, quality = 'hoch' }) {
    this.scene = scene;
    this.zeit = 0;
    this.hour = 10;
    this.dayMinutes = DAY_MINUTES;
    this.lightsOn = true; // leuchtet von selbst, sobald es dunkel wird; der Schalter «Garten» schaltet aus
    this.u = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uGlowColor: { value: new THREE.Color(1.0, 0.62, 0.30) }, uGlowPos: { value: new THREE.Vector3() }, uGlow: { value: 0 },
      uGlowK: { value: 0.35 / STATUE_SCALE ** 2 } };
    this.uSelf = { value: 0 }; // nur die Buchstaben
    this.uHalo = { value: 0 };
    let spans = null, letters = null;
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
        if (name === 'outside_meadow') m.material.defines = { MEADOW: 1 };
        if (name === 'statue_vonam') {
          m.material.defines = { LETTERS: 1 };
          m.material.uniforms.color.value.set(1, 1, 1);
          m.material.uniforms.uGlowTint = { value: GLOW_COLORS.map((c) => new THREE.Color(c)) };
          spans = tintLetters(m);
          letters = m;
        }
        m.material.name = `aussen_${src.name}`;
        this.meshes.push(m);
      });
    }
    if (statue) { far.position.set(...STATUE_POS); far.scale.setScalar(STATUE_SCALE); far.updateMatrixWorld(true); }
    if (spans?.length === 8) {
      const box = new THREE.Box3().setFromObject(letters);
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const centers = spans.map(([a, b]) => STATUE_POS[0] + ((a + b) / 2 - statue[0]) * STATUE_SCALE - mid.x);
      this.halos = [halo({ w: size.x + 7, h: 6, floor: false, centers, uHalo: this.uHalo }), halo({ w: size.x + 7, h: 18, floor: true, centers, uHalo: this.uHalo })];
      this.halos[0].position.set(mid.x, mid.y, box.min.z - 0.05);
      this.halos[1].position.set(mid.x, 0.06, box.max.z + 9 - 0.3);
      this.halos[1].rotation.x = -Math.PI / 2;
      for (const x of this.halos) { x.name = 'statue_schein'; scene.add(x); }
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
    this.fog = new THREE.Fog(0xb8c8da, 60, 200); // Plan v17 Q6: duenner (ab 60 statt 35 m); Kamera sieht 200 m weit: am Ende ganz im Dunst
    // Plan v17 A: HDRI-Himmel ueber dem Sky (Tag), 3D-Gras auf der Wiese
    if (himmel) new THREE.TextureLoader().loadAsync(himmel).then((t) => { this.kuppel = himmelKuppel(t); scene.add(this.kuppel); this.update(0); })
      .catch((e) => console.warn('[aussen] Himmelsbild fehlt', e));
    if (gras > 0) {
      // frei: nicht unter dem Gebaeude (x -4.8..16.8, z -6.2..8.6) und nicht auf der Terrasse (x -6.1..14.1, z -12.1..0.5)
      const frei = (x, z) => !(x > -4.9 && x < 16.9 && z > -6.3 && z < 8.7) && !(x > -6.2 && x < 14.2 && z > -12.2 && z < 0.6)
        && !aufWeg(x, z);
      this.gras = grasFeld({ max: gras, uniforms: this.u, frei });
      this.setQuality(quality);
      scene.add(this.gras);
    }
    this.update(0);
  }

  /** Sonnenstand 0..1 (Tag) aus der Uhrzeit: Aufgang 6 Uhr, Untergang 18 Uhr, Mittag 60 Grad hoch */
  get sunElevation() { return Math.sin(((this.hour - 6) / 12) * Math.PI) * (Math.PI / 3); }

  setStatueLights(on) { this.lightsOn = on; this.update(0); }

  /** Plan v17 A: Baeume, Buesche, Kiesweg aus aussen_natur.glb (laedt nach) */
  setNatur(root, { fern = 140 } = {}) {
    this.natur = natur(root, this.u, { fern });
    this.scene.add(this.natur.group);
  }

  /** Grafikstufe: Anteil der Grasbueschel */
  setQuality(q) { if (this.gras) this.gras.count = Math.round(this.gras.userData.total * (GRAS_ANTEIL[q] ?? 0.75)); }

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
    this.u.uGround.value.setRGB(0.03 + 0.40 * day, 0.035 + 0.41 * day, 0.04 + 0.36 * day); // Platz/Wiese, leicht warm
    // Plan v17 A: Dunst wie der Horizont der HDRI (~0.35/0.38/0.45 linear), nicht weiss
    this.fog.color.setRGB(0.03 + 0.44 * day + 0.12 * low * day, 0.04 + 0.48 * day, 0.08 + 0.52 * day - 0.15 * low * day);
    const night = 1 - day;
    this.uHalo.value = this.lightsOn ? night * night : 0;
    for (const x of this.halos ?? []) x.visible = this.uHalo.value > 0.01;
    this.u.uGlow.value = this.lightsOn ? 2.4 * night : 0; // Schein auf Sockel und Buchstaben-Flanken
    this.uSelf.value = this.lightsOn ? night : 0; // am Tag wirkt das Metall, nachts das Licht
    this.zeit += dt;
    if (this.gras) this.gras.material.uniforms.uTime.value = this.zeit;
    this.natur?.update(dt);
    if (this.kuppel) himmelStellen(this.kuppel, dir, day, low, this.fog.color);
  }

  /** Nebel nur fuer die Weite draussen (Horizont ohne Kante); innen liegt alles naeher als 35 m */
  attach(scene) { scene.fog = this.fog; }
}
