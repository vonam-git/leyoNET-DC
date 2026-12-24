// Plan v17 Q3: Lightmaps als RGB kodieren. bake.py legt die Lightmap in den Slot occlusionTexture (UV1, das Spiel macht
// daraus lightMap). glTF liest Okklusion nur im Rotkanal, darum kodiert gltf-transform (toktx) eine Textur, die nur dort
// steckt, als R8_UNORM: das Spiel bekam ein graues Bild aus dem Rotkanal (warmes 3000-K-Licht weg, alles zu hell).
// Vor etc1s/uastc: jede Lightmap (Bildname LM_*) zusaetzlich als baseColorTexture eines unbenutzten Hilfsmaterials ->
// toktx kodiert R8G8B8_SRGB (bake.py schreibt mit sRGB-Kurve). Nach der Kodierung: --entfernen loescht die Hilfsmaterialien.
//   node game/scripts/lightmap-rgb.mjs datei.glb [--entfernen]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [file] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const entfernen = process.argv.includes('--entfernen');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(file);
const root = doc.getRoot();
const HILF = '_lightmap_rgb_';
let n = 0;
if (entfernen) {
  for (const m of root.listMaterials()) if (m.getName().startsWith(HILF)) { m.dispose(); n++; }
} else {
  const lm = root.listTextures().filter((t) => /^LM_/.test(t.getName()) || /(^|\/)LM_[^/]*$/.test(t.getURI()));
  for (const t of lm) {
    doc.createMaterial(`${HILF}${t.getName() || t.getURI()}`).setBaseColorTexture(t);
    n++;
  }
}
await io.write(file, doc);
console.log(`[lightmap-rgb] ${file}: ${n} ${entfernen ? 'Hilfsmaterialien entfernt' : 'Lightmaps als RGB markiert'}`);
