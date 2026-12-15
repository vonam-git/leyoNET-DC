// HD-Stufe, Testschalter (Plan v15 H1): ?hd=1 laedt im Dev-Server assets/hd/<name>.glb statt der Web-Fassung, wenn die Datei da ist.
// Der HD-Satz ist privat: im Build ist __HD_DIR__ leer, es kommt nichts davon ins dist. Der Loader fuer Spieler folgt in H2.
const DIR = import.meta.env?.DEV ? __HD_DIR__ : '';
const WANTED = !!DIR && new URLSearchParams(location.search).get('hd') === '1';

/** Adresse eines GLB: HD, sonst Web. Gleiche Nodes und gleiches Manifest in beiden Stufen (CLAUDE.md «HD-Stufe»). */
export async function assetUrl(name, webUrl) {
  if (!WANTED) return { url: webUrl, hd: false };
  const url = `/@fs${DIR}/${name}.glb`;
  const r = await fetch(url, { method: 'HEAD' }).catch(() => null);
  const ok = !!r?.ok && !/html/.test(r.headers.get('content-type') ?? '');
  if (!ok) console.warn(`[hd] ${url} fehlt, Web-Fassung`);
  return ok ? { url, hd: true } : { url: webUrl, hd: false };
}

/** HD: Texturen auch im flachen Blickwinkel scharf (Boden) */
export function sharpen(root, max) {
  const seen = new Set();
  root.traverse((o) => { for (const m of [o.material].flat()) for (const t of Object.values(m ?? {})) if (t?.isTexture && !seen.has(t)) { seen.add(t); t.anisotropy = Math.min(16, max); } });
  return seen.size;
}
