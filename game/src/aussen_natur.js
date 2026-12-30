// Plan v17 A (User 2026-12-22): fotorealistische Aussenwelt - Himmel aus einer Poly-Haven-HDRI (CC0, «Kloofendal 48d Partly
// Cloudy, Pure Sky», als Bild ohne Boden) und 3D-Gras auf der Wiese. Die Kuppel dreht sich mit der Sonne des Tageslaufs, damit
// die Sonne im Bild dort steht, woher das Licht kommt; in Daemmerung und Nacht blendet sie auf den bisherigen Sky (three) ueber.
import * as THREE from 'three';

// Sonne im Bild (aus der HDR bestimmt): u 0.595, 47.8 Grad hoch. Bild: obere 2150 von 4096 Zeilen (Himmel bis knapp unter den Horizont)
const SKY_SUN_U = 0.5947;
const SKY_CROP = 2150 / 4096;

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // auf der Fernebene, hinter allem
}`;
const SKY_FRAG = /* glsl */`
uniform sampler2D uTex;
uniform float uOff;
uniform float uFade;
uniform vec3 uTint;
uniform vec3 uHorizon;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float u = atan(d.z, d.x) / 6.2831853 + 0.5 + uOff;
  float el = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265;          // -0.5 .. 0.5
  float vi = clamp((0.5 - el) / ${SKY_CROP.toFixed(6)}, 0.0, 0.995); // 0 = Zenit .. 1 = Bildunterkante
  vec3 c = texture2D(uTex, vec2(fract(u), 1.0 - vi)).rgb * uTint;
  c = mix(uHorizon, c, smoothstep(-0.008, 0.018, d.y));           // unten in den Dunst der Wiese
  gl_FragColor = vec4(c, uFade);
  #include <colorspace_fragment>
}`;

/** Himmelskuppel (Kugel um die Kamera). tex: equirektangulares Bild (sRGB), nur die obere Haelfte. */
export function himmelKuppel(tex) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.generateMipmaps = false; // Naht bei u = 0/1 ohne Mip-Sprung; das Bild wird ohnehin vergroessert gezeigt
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, toneMapped: false, fog: false,
    uniforms: { uTex: { value: tex }, uOff: { value: 0 }, uFade: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) },
      uHorizon: { value: new THREE.Color(0.8, 0.85, 0.9) } },
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat);
  m.name = 'himmel_kuppel';
  m.frustumCulled = false;
  m.renderOrder = -1;
  m.raycast = () => {};
  m.onBeforeRender = (r, s, cam) => { m.position.copy(cam.position); m.updateMatrixWorld(); };
  return m;
}

/** Kuppel zum Sonnenstand stellen: dir = Sonnenrichtung (Welt), day 0..1, low 0..1 (tiefe Sonne: warm) */
export function himmelStellen(m, dir, day, low, fog) {
  const u = m.material.uniforms;
  const az = Math.atan2(dir.z, dir.x) / (2 * Math.PI) + 0.5;
  u.uOff.value = SKY_SUN_U - az;
  u.uFade.value = THREE.MathUtils.smoothstep(dir.y, 0.10, 0.42) * day; // Morgen/Abend und Nacht: Sky mit Daemmerungsfarben
  u.uTint.value.setRGB(1.0, 1.0 - 0.12 * low, 1.0 - 0.25 * low);
  u.uHorizon.value.copy(fog);
  m.visible = u.uFade.value > 0.002;
}

// ------------------------------------------------------------------ Gras
const GRASS_VERT = /* glsl */`
uniform float uTime;
attribute float aT;          // 0 Fuss .. 1 Spitze
varying float vT;
varying vec3 vCol;
varying vec3 vN;
#include <fog_pars_vertex>
void main() {
  vT = aT;
  vCol = instanceColor;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  float sway = sin(uTime * 1.7 + w.x * 0.45 + w.z * 0.31) + 0.45 * sin(uTime * 3.1 + w.x * 1.3);
  w.xz += vec2(0.8, 0.45) * sway * 0.045 * aT * aT;               // Wind: nur die Spitzen
  vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const GRASS_FRAG = /* glsl */`
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
varying float vT;
varying vec3 vCol;
varying vec3 vN;
#include <fog_pars_fragment>
void main() {
  vec3 base = vec3(0.020, 0.042, 0.010);
  vec3 alb = mix(base, vCol, smoothstep(0.0, 0.85, vT));
  vec3 n = normalize(gl_FrontFacing ? vN : -vN);
  float occ = 0.45 + 0.55 * vT;                                    // unten im Buschel dunkler
  float sunL = 0.35 * max(dot(n, uSunDir), 0.0) + 0.45 * max(uSunDir.y, 0.0) + 0.20 * max(-dot(n, uSunDir), 0.0); // + Durchscheinen
  vec3 l = uAmbient * (0.75 + 0.25 * vT) + uSunColor * sunL;
  gl_FragColor = vec4(alb * l * occ, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Ein Grasbueschel: n gebogene Halme (je 4 Segmente, spitz), Ursprung am Boden. */
function bueschel(n = 16, seed = 7) {
  const r = rng(seed), pos = [], nor = [], t = [], idx = [];
  for (let b = 0; b < n; b++) {
    const a = r() * Math.PI * 2, lean = 0.15 + r() * 0.45, h = 0.16 + r() * 0.22, w = 0.006 + r() * 0.005;
    const ox = (r() - 0.5) * 0.22, oz = (r() - 0.5) * 0.22;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx; // Neigung, quer
    const base = pos.length / 3;
    for (let s = 0; s <= 4; s++) {
      const k = s / 4, bend = lean * k * k * h, y = h * k * (1 - 0.15 * lean * k);
      const half = w * (1 - k * 0.92);
      for (const side of [-1, 1]) {
        pos.push(ox + dx * bend + px * half * side, y, oz + dz * bend + pz * half * side);
        nor.push(dx * 0.5, 0.6, dz * 0.5); t.push(k);
      }
      if (s < 4) { const i = base + s * 2; idx.push(i, i + 1, i + 3, i, i + 3, i + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1));
  g.setIndex(idx);
  return g;
}

/** Grasfeld um das Gebaeude: dicht nah am Haus, nach aussen duenner bis r 45 m. frei(x, z) -> true, wo Gras wachsen darf. */
export function grasFeld({ max, uniforms, frei, mitte = [6, 1] }) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: GRASS_VERT, fragmentShader: GRASS_FRAG, side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
  });
  Object.assign(mat.uniforms, { uSunDir: uniforms.uSunDir, uSunColor: uniforms.uSunColor, uAmbient: uniforms.uAmbient });
  const mesh = new THREE.InstancedMesh(bueschel(), mat, max);
  mesh.name = 'aussen_gras';
  const r = rng(20261222), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  // G05: Toene wie der Wegsaum in landschaft.py (sRGB 86/117/46, 107/129/53, 75/100/39, trocken 174/153/88, linear), 10 % trocken
  const cols = [[0.093, 0.178, 0.027], [0.147, 0.219, 0.036], [0.071, 0.127, 0.020]], trocken = [0.42, 0.32, 0.097];
  let n = 0, tries = 0;
  while (n < max && tries < max * 20) {
    tries++;
    const d = 1 + 44 * Math.pow(r(), 2.2), a = r() * Math.PI * 2;          // naeher = dichter
    const x = mitte[0] + Math.cos(a) * d * 1.25, z = mitte[1] + Math.sin(a) * d;
    if (!frei(x, z)) continue;
    const s = 0.7 + r() * 0.8;
    const rand = !frei(x + 0.8, z) || !frei(x - 0.8, z) || !frei(x, z + 0.8) || !frei(x, z - 0.8); // Saum: kuerzer
    e.set((r() - 0.5) * 0.15, r() * Math.PI * 2, (r() - 0.5) * 0.15);
    m.compose(new THREE.Vector3(x, -0.02, z), q.setFromEuler(e), new THREE.Vector3(s, s * (0.8 + r() * 0.5) * (rand ? 0.55 : 1), s));
    mesh.setMatrixAt(n, m);
    const k = r() < 0.1 ? trocken : cols[Math.floor(r() * cols.length)];
    mesh.setColorAt(n, c.setRGB(k[0] * (0.85 + r() * 0.3), k[1] * (0.85 + r() * 0.3), k[2]));
    n++;
  }
  mesh.userData.total = n;
  mesh.count = n;
  mesh.frustumCulled = false; // Instanzen ueber die ganze Wiese; die Kugel um alle waere ohnehin immer sichtbar
  mesh.raycast = () => {};
  return mesh;
}

/** Anzahl Bueschel je Grafikstufe (Anteil des gebauten Maximums) */
export const GRAS_ANTEIL = { niedrig: 0.15, mittel: 0.4, hoch: 0.75, hd: 1 };

// ------------------------------------------------------------------ Baeume, Buesche, Weg (aussen_natur.glb, Blender lib/landschaft.py)
// Wegachse (Spiel x, z) - dieselben Punkte wie landschaft.WEG (Blender x, y = -z); Gras waechst nicht darauf
export const WEG = [[5.2, -12.0], [5.6, -18.0], [4.3, -26.0], [5.9, -35.0], [4.8, -44.0], [5.2, -52.0], [5.2, -56.5]];
const WEG_HALB = 0.75;
/** Liegt (x, z) auf dem Weg (inkl. Kante)? Abstand zur Polylinie (die Kurve weicht < 0.3 m davon ab) */
export function aufWeg(x, z, rand = 0.25) {
  for (let i = 0; i < WEG.length - 1; i++) {
    const [ax, az] = WEG[i], [bx, bz] = WEG[i + 1];
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) < WEG_HALB + rand) return true;
  }
  return false;
}

// Standorte (Spiel x, z, Drehung, Groesse; Plan v17 Q6: auch Pappel und Fichte): mind. 3 m vom Haus und von der Terrasse, 2.5 m vom Weg; Sicht zur Statue frei
// G05: jedes zweite Vorkommen als zweite Form (baum_1 Buche, baum_2 Ahorn, baum_3 Linde, Fichte)
const BAEUME = [['baum_2', -11, -16, 0.3, 1.0], ['baum_1', -15, -4, 1.2, 0.95], ['baum_3', -9, -30, 2.0, 1.0], ['baum_buche_2b', 19, -16, 0.8, 1.05],
  ['baum_linde_2b', 22, -4, 2.6, 0.9], ['baum_pappel', 25, 8, 4.0, 1.0], ['baum_1', -13, 14, 3.3, 1.0], ['baum_3', 2, 19, 1.7, 0.95], ['baum_ahorn_2b', 14, 20, 5.1, 0.9],
  ['baum_buche_2b', 16, -34, 0.2, 1.1], ['baum_fichte', -20, -44, 1.0, 1.1], ['baum_fichte_2b', 26, -48, 2.2, 1.0], ['baum_pappel', -4, 30, 4.4, 1.0], ['baum_fichte', -22, -20, 5.5, 0.9]];
const BUESCHE = [['busch_1', -7.6, -9, 0.2, 1.0], ['busch_2', -7.4, -3, 1.0, 1.1], ['busch_1', 15.6, -9, 2.1, 0.9], ['busch_2', 18.6, -2, 3.0, 1.0],
  ['busch_2', 2.6, -20, 0.5, 1.0], ['busch_1', 8.0, -27, 1.5, 0.9], ['busch_2', 2.4, -38, 2.5, 1.1], ['busch_1', 8.3, -46, 3.5, 1.0],
  ['busch_2', 2.8, -53, 4.5, 0.9], ['busch_1', 7.9, -55.5, 5.5, 1.0], ['busch_1', -6.6, 6, 0.8, 1.0], ['busch_2', 18.7, 6, 1.8, 1.0],
  ['busch_1', 6, 10.6, 2.8, 1.2], ['busch_2', -2, 10.4, 3.8, 1.0], ['busch_1', 12, 10.8, 4.8, 0.9]];

const NAT_VERT = /* glsl */`
uniform float uTime;
uniform float uWind;
uniform vec3 uCrown;   // Kronenmitte (lokal) und Radius in w
uniform float uCrownR;
varying vec2 vUv;
varying vec3 vN;
varying float vAo;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  float ph = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.23;
  w.xz += uWind * position.y * 0.012 * vec2(sin(uTime * 1.3 + ph + position.y * 0.5), cos(uTime * 1.1 + ph * 1.3));
  vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
  vAo = uCrownR > 0.0 ? 0.35 + 0.65 * smoothstep(0.35, 1.0, length(position - uCrown) / uCrownR) : 1.0;
  vAo *= 0.6 + 0.4 * smoothstep(0.0, 1.2, position.y);             // Fuss dunkler (Bodennaehe)
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const NAT_FRAG = /* glsl */`
uniform sampler2D map;
uniform float hasMap;
uniform vec3 color;
uniform float uLeaf;
uniform float uCut;   // MASK-Materialien (G05): Fragmente unter dem Schwellwert verwerfen
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
varying vec2 vUv;
varying vec3 vN;
varying float vAo;
#include <fog_pars_fragment>
void main() {
  vec4 tx = hasMap > 0.5 ? texture2D(map, vUv) : vec4(1.0);
  if (tx.a < uCut) discard;
  vec3 alb = color * tx.rgb;
  vec3 n = normalize(gl_FrontFacing ? vN : -vN);
  float nd = dot(n, uSunDir);
  float sunL = max(nd, 0.0) + uLeaf * 0.45 * max(-nd, 0.0);         // Blatt: Licht scheint durch
  vec3 l = uAmbient * (0.55 + 0.45 * (0.5 + 0.5 * n.y)) + uSunColor * sunL * mix(1.0, vAo, 0.7);
  gl_FragColor = vec4(alb * l * vAo, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

function rngN(seed) { const r = rng(seed); return r; }

/** Fernbaeume: Ring 95-175 m um das Gebaeude (Waldrand im Dunst), Luecke in Blickrichtung Statue bleibt nicht noetig (Statue bei 62 m) */
function fernStandorte(n) {
  const r = rngN(1222), out = [];
  const gruppen = Math.max(8, Math.round(n / 6));   // Waldstuecke statt gleichmaessig verteilter Einzelbaeume
  for (let g = 0; g < gruppen && out.length < n; g++) {
    const a = r() * Math.PI * 2, d = 100 + 70 * r() ** 0.8, k = 3 + Math.floor(r() * 7), sp = 5 + r() * 9;
    for (let i = 0; i < k && out.length < n; i++) {
      const x = 6 + Math.cos(a) * d + (r() - 0.5) * sp * 2, z = -2 + Math.sin(a) * d + (r() - 0.5) * sp * 2;
      out.push(['baum_fern', x, z, r() * 6.3, 1.1 + r() * 0.8]);
    }
  }
  return out;
}

/** Vorlagen aus dem GLB als Instanzen setzen. root: gltf.scene von aussen_natur.glb. Returns { group, update(dt) } */
export function natur(root, uniforms, { fern = 140 } = {}) {
  const group = new THREE.Group();
  group.name = 'aussen_natur';
  const time = { value: 0 };
  root.updateMatrixWorld(true);
  const place = (list) => {
    const by = new Map();
    for (const [n, x, z, yaw, s] of list) (by.get(n) ?? by.set(n, []).get(n)).push([x, z, yaw, s]);
    for (const [n, spots] of by) {
      const tpl = root.getObjectByName(n);
      if (!tpl) { console.warn(`[aussen] Vorlage ${n} fehlt`); continue; }
      const inv = new THREE.Matrix4().copy(tpl.matrixWorld).invert();
      const parts = [];   // gltf-transform optimize macht die Hierarchie flach: Laub ist ein eigener Knoten <name>_laub
      for (const t of [tpl, root.getObjectByName(`${n}_laub`)]) t?.traverse((o) => o.isMesh && !parts.includes(o) && parts.push(o));
      parts.forEach((o) => {
        const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        const g = o.geometry.clone().applyMatrix4(local);
        g.computeBoundingSphere();
        const leaf = /_laub/.test(o.name) || /_laub/.test(o.parent?.name ?? '') || /leaf/.test(o.material.name);
        const src = o.material;
        const mat = new THREE.ShaderMaterial({
          vertexShader: NAT_VERT, fragmentShader: NAT_FRAG, side: THREE.DoubleSide, fog: true,
          uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, hasMap: { value: 0 }, color: { value: new THREE.Color() },
            uLeaf: { value: leaf ? 1 : 0 }, uCut: { value: src.alphaTest ?? 0 }, uWind: { value: leaf ? 1 : 0.25 }, uCrown: { value: new THREE.Vector3() }, uCrownR: { value: 0 } }]),
        });
        Object.assign(mat.uniforms, { uSunDir: uniforms.uSunDir, uSunColor: uniforms.uSunColor, uAmbient: uniforms.uAmbient, uTime: time });
        mat.uniforms.map.value = src.map ?? null;
        mat.uniforms.hasMap.value = src.map ? 1 : 0;
        mat.uniforms.color.value.copy(src.color ?? new THREE.Color(1, 1, 1));
        if (leaf) { mat.uniforms.uCrown.value.copy(g.boundingSphere.center); mat.uniforms.uCrownR.value = g.boundingSphere.radius; }
        mat.name = `aussen_${src.name}`;
        const im = new THREE.InstancedMesh(g, mat, spots.length);
        const m = new THREE.Matrix4(), q = new THREE.Quaternion();
        spots.forEach(([x, z, yaw, s], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, -0.02, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
          new THREE.Vector3(s, s, s))));
        im.computeBoundingSphere();
        im.name = `natur_${o.name}`;
        im.raycast = () => {};
        group.add(im);
      });
    }
  };
  place([...BAEUME, ...BUESCHE, ...fernStandorte(fern)]);
  const weg = root.getObjectByName('aussen_weg');
  if (weg) {
    weg.traverse((o) => {
      if (!o.isMesh) return;
      const src = o.material;
      const mat = new THREE.ShaderMaterial({
        vertexShader: NAT_VERT.replace('instanceMatrix * ', '').replace('instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.23', '0.0')
          .replace('mat3(modelMatrix * instanceMatrix)', 'mat3(modelMatrix)'),
        fragmentShader: NAT_FRAG, side: THREE.DoubleSide, fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: src.map ?? null }, hasMap: { value: src.map ? 1 : 0 },
          color: { value: (src.color ?? new THREE.Color(1, 1, 1)).clone() }, uLeaf: { value: 0 }, uCut: { value: 0 }, uWind: { value: 0 }, uCrown: { value: new THREE.Vector3() },
          uCrownR: { value: 0 } }]),
      });
      Object.assign(mat.uniforms, { uSunDir: uniforms.uSunDir, uSunColor: uniforms.uSunColor, uAmbient: uniforms.uAmbient, uTime: time });
      mat.uniforms.map.value = src.map ?? null;
      o.material = mat;
      o.raycast = () => {};
    });
    group.attach(weg);
  }
  return { group, update(dt) { time.value += dt; } };
}
