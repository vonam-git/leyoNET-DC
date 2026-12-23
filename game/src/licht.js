// Plan v17 Q4 (User 2026-12-23): jeder Lichtschalter schaltet nur das Licht seines Raums.
// Die Lightmaps decken mehrere Raeume ab (ein Bake pro GLB). Darum dimmt der Shader nach der Weltposition: jede
// gebackene Flaeche liest den Faktor der Zone (Raum-Rechteck aus den Manifesten), in der sie liegt; die Leuchten-Emission
// ebenso. Keine zusaetzlichen Texturen, Web und HD gleich.
import * as THREE from 'three';

export const MAX_ZONES = 12;
const AUS = 0.22;           // Licht aus: Rest wie Tageslicht durch die Fenster (wie bisher im Serverraum)
const AUS_LED = 0.005;      // Leuchtenflaeche aus: opal-grau (Staerke bis 40: 2 % leuchten noch, 0 % ist ein schwarzes Loch)
const RAND = 0.06;          // Wandflaechen liegen genau auf der Raumgrenze

/** Schaltername -> Zone: light_switch_1 = Serverraum, light_switch_gang = Gang, light_switch_<B|S|K|...> = Bueroraum */
export function zoneOfSwitch(name) {
  if (!name || /^light_switch_garden/.test(name)) return null;
  if (/^light_switch_1(_|$)/.test(name)) return 'raum';
  const m = /^light_switch_([A-Za-z]+)(_|$)/.exec(name);
  return m ? m[1] : null;
}

export class Licht {
  /** zones: [{ key, name, x0, x1, z0, z1 }] in Spielkoordinaten (x, z) */
  constructor(zones) {
    this.zones = zones.slice(0, MAX_ZONES);
    if (zones.length > MAX_ZONES) console.warn(`[licht] ${zones.length} Zonen, nur ${MAX_ZONES} unterstuetzt`);
    this.on = new Map(this.zones.map((z) => [z.key, true]));
    const rects = Array.from({ length: MAX_ZONES }, (_, i) => {
      const z = this.zones[i];
      return z ? new THREE.Vector4(z.x0 - RAND, z.x1 + RAND, z.z0 - RAND, z.z1 + RAND) : new THREE.Vector4(1e9, -1e9, 1e9, -1e9);
    });
    // geteilte Uniform-Objekte: ein set() wirkt auf alle gepatchten Materialien ohne Neukompilieren
    this.u = {
      uLzRect: { value: rects },
      uLzK: { value: new Float32Array(MAX_ZONES).fill(1) },
      uLzE: { value: new Float32Array(MAX_ZONES).fill(1) },
    };
    this.patched = new Set();
  }

  has(key) { return this.on.has(key); }
  isOn(key) { return key == null || !this.on.has(key) ? true : this.on.get(key); }
  name(key) { return this.zones.find((z) => z.key === key)?.name ?? key; }

  set(key, on) {
    const i = this.zones.findIndex((z) => z.key === key);
    if (i < 0) return false;
    this.on.set(key, on);
    this.u.uLzK.value[i] = on ? 1 : AUS;
    this.u.uLzE.value[i] = on ? 1 : AUS_LED;
    return true;
  }

  setAll(on) { for (const z of this.zones) this.set(z.key, on); }

  /** Gebackene Materialien (Lightmap) an die Zonen haengen; LED-Leuchtflaechen dimmen auch die Emission. */
  patch(materials) {
    for (const m of materials) {
      if (!m || !m.lightMap || this.patched.has(m)) continue;
      this.patched.add(m);
      const led = /led_diffuser/.test(m.name);
      const prev = m.onBeforeCompile;
      const prevKey = m.customProgramCacheKey;
      const u = this.u;
      m.onBeforeCompile = (shader, renderer) => {
        prev?.call(m, shader, renderer);
        Object.assign(shader.uniforms, u);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vLzXZ;')
          .replace('#include <project_vertex>', `#include <project_vertex>
	vec4 lzW = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		lzW = batchingMatrix * lzW;
	#endif
	#ifdef USE_INSTANCING
		lzW = instanceMatrix * lzW;
	#endif
	vLzXZ = ( modelMatrix * lzW ).xz;`);
        let maps = THREE.ShaderChunk.lights_fragment_maps;
        const LM = 'lightMapTexel.rgb * lightMapIntensity';
        if (!maps.includes(LM)) console.warn('[licht] lights_fragment_maps hat sich geaendert (three-Update?)');
        maps = maps.replace(LM, `${LM} * lzZone( uLzK )`);   // ausgeschaltetes Panel: opal-weiss im Restlicht, ohne Emission
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
varying vec2 vLzXZ;
uniform vec4 uLzRect[ ${MAX_ZONES} ];
uniform float uLzK[ ${MAX_ZONES} ];
uniform float uLzE[ ${MAX_ZONES} ];
float lzZone( const in float f[ ${MAX_ZONES} ] ) {
	for ( int i = 0; i < ${MAX_ZONES}; i ++ ) {
		vec4 r = uLzRect[ i ];
		if ( vLzXZ.x >= r.x && vLzXZ.x <= r.y && vLzXZ.y >= r.z && vLzXZ.y <= r.w ) return f[ i ];
	}
	return 1.0;
}`)
          .replace('#include <lights_fragment_maps>', maps)
          // erst vor der Beleuchtung: unify.js addiert die Emission je Vertex (vEm) nach emissivemap_fragment
          .replace('#include <lights_fragment_begin>', led ? 'totalEmissiveRadiance *= lzZone( uLzE );\n\t#include <lights_fragment_begin>' : '#include <lights_fragment_begin>');
      };
      m.customProgramCacheKey = () => `${prevKey ? prevKey.call(m) : ''}|lz${led ? 'e' : ''}`;
      m.needsUpdate = true;
    }
  }
}

/** Zonen aus den Manifesten: Serverraum (bounds), Gang, Bueroraeume */
export function zonesFrom({ bounds, corridor, office }) {
  const out = [];
  if (bounds) out.push({ key: 'raum', name: 'Serverraum', x0: bounds.min.x, x1: bounds.max.x, z0: bounds.min.z, z1: bounds.max.z });
  if (corridor) out.push({ key: 'gang', name: 'Gang', x0: corridor.x0, x1: corridor.x1, z0: corridor.z0, z1: corridor.z1 });
  for (const [key, r] of Object.entries(office?.rooms ?? {})) out.push({ key, name: r.name, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 });
  return out;
}
