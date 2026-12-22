// HD-Stufe (Plan v15 H2): zusaetzlicher, privater Asset-Satz mit denselben Nodes und Manifesten wie im Web.
// __HD_BASE__ ist leer, solange der Satz fehlt (jeder oeffentliche Build). Dev-Server: Ordner assets/hd, Build mit HD_ASSETS=1: ./hd
const BASE = typeof __HD_BASE__ === 'undefined' ? '' : __HD_BASE__; // eslint-disable-line no-undef
export const HD_BYTES = typeof __HD_BYTES__ === 'undefined' ? {} : __HD_BYTES__; // eslint-disable-line no-undef
/** HD-Paket dabei? Nur dann erscheint die Grafikstufe «HD». */
export const HD_DA = !!BASE;

/** Laedt diese Sitzung HD? Grafikstufe «HD» oder im Dev-Server ?hd=1 (?hd=0 schaltet aus) */
export function hdWanted(quality, query = typeof location === 'undefined' ? '' : location.search) {
  if (!HD_DA) return false;
  const q = import.meta.env?.DEV ? new URLSearchParams(query).get('hd') : null;
  return q ? q === '1' : quality === 'hd';
}

/** Adresse eines GLB (oder einer anderen Datei, ext): HD, sonst Web. */
export async function assetUrl(name, webUrl, wanted, ext = 'glb') {
  if (!wanted) return { url: webUrl, hd: false };
  const url = `${BASE}/${name}.${ext}`;
  if (!import.meta.env?.DEV) return { url, hd: true }; // der Build hat die Dateien geprueft; Tauri wuerde fuer HEAD alles entpacken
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
