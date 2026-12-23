// Bild wie in Blender (F2, 2026-12-22). Verglichen mit den Cycles-Ansichten des Raums (blender/render/room_v3_hd_pbr_view_*.png)
// aus derselben Kamera: Boden im Spiel 145-152 statt 111-127 (Grauwert), flacher und greller.
// 1. Flaechen mit gebackenem Licht (lightMap) bekommen von der Umgebung nur noch Spiegelungen, kein zusaetzliches Grundlicht: das
//    indirekte Licht steckt schon in der Lightmap, three zaehlte es ein zweites Mal (gleichmaessig -> flach und hell).
// 2. AgX wie Blender, mit dem Look «Medium High Contrast» genaehert (Kontrast 1.25, Saettigung 1.2 nach der AgX-Kurve, wie es
//    AgX fuer Looks vorsieht; three laesst den Look weg). Belichtung 1.3. Ergebnis: Boden 116-123, Saettigung wie Blender.
// Muss vor dem ersten Kompilieren eines Shaders geladen sein (main.js importiert es zuerst).
import * as THREE from 'three';

export const BELICHTUNG = 1.3;
export const LOOK = { kontrast: 1.25, saettigung: 1.2 };

const IBL = 'iblIrradiance += getIBLIrradiance( geometryNormal );';
// Plan v17 Q3: auch das Hemisphaerenlicht (Raumlicht fuer bewegliche Dinge) nicht auf gebackene Flaechen: es kam doppelt
// und kalt (#dfe6ff) dazu -> Bueros zu hell, zu kalt, zu flach (Messung scripts/qualitaet.mjs)
const HEMI = 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );';
const AGX = 'color = agxDefaultContrastApprox( color );';
const ok = { ibl: false, agx: false, hemi: false };

if (THREE.ShaderChunk.lights_fragment_maps.includes(IBL)) {
  THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(IBL, `#ifndef USE_LIGHTMAP\n\t\t${IBL}\n\t#endif`);
  ok.ibl = true;
}
if (THREE.ShaderChunk.lights_fragment_begin.includes(HEMI)) {
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(HEMI, `\n#ifndef USE_LIGHTMAP\n\t\t\t${HEMI}\n#endif\n`);
  ok.hemi = true;
}
if (THREE.ShaderChunk.tonemapping_pars_fragment.includes(AGX)) {
  const k = LOOK.kontrast.toFixed(3), s = LOOK.saettigung.toFixed(3);
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(AGX,
    `${AGX}\n\tcolor = pow( max( color, vec3( 0.0 ) ), vec3( ${k} ) );\n\tfloat agxLuma = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );\n\tcolor = agxLuma + ${s} * ( color - agxLuma );`);
  ok.agx = true;
}
if (!ok.ibl || !ok.agx || !ok.hemi) console.warn('[bild] three hat die Shader geaendert, Bild wie Blender nicht aktiv', ok);

/** fuer Tests: sind beide Eingriffe aktiv? */
export const bildAktiv = () => ({ ...ok });

/** Renderer einstellen */
export function bildWieBlender(renderer) {
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = BELICHTUNG;
}
