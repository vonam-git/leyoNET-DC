// Plan v14 C8: Desktop-App (Tauri). Die App liefert game/dist lokal aus (tauri://localhost bzw. http://tauri.localhost);
// Klasse, Team und Verbund brauchen weiterhin einen Server - dessen Adresse traegt man in den Einstellungen ein.
const KEY = 'leyonet-dc-server';

/** Laeuft das Spiel in der Desktop-App? */
export const DESKTOP = typeof window !== 'undefined'
  && ('__TAURI_INTERNALS__' in window || location.protocol === 'tauri:' || location.hostname === 'tauri.localhost'
    // Plan v18 VR: die App oeffnet das Spiel fuer die Brille im Browser ueber ihren lokalen Server (desktop lib.rs)
    || (location.hostname === '127.0.0.1' && new URLSearchParams(location.search).get('app') === 'vr'));

/** Buerotrakt offen? Im Web gesperrt (Ladegroesse, Performance; User 2026-12-15), in der Desktop-App offen. ?buero=1 nur im Dev-Server. */
export const BUERO_OFFEN = DESKTOP || (!!import.meta.env?.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('buero') === '1');
export const BUERO_TEXT = 'Im Bau: Der Bürotrakt ist nur in der Desktop-App offen.';
/** Grund, warum ein Level in dieser Version nicht geht (null = spielbar) */
export const versionBlock = (level) => (!BUERO_OFFEN && level?.scenario?.buero ? BUERO_TEXT : null);

/** Server-Adresse pruefen und vereinheitlichen: 'dc.leyonet.ch' -> 'https://dc.leyonet.ch'; '' -> ''; ungueltig -> null */
export function cleanServer(text) {
  let s = String(text ?? '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.username || u.password || u.search || u.hash) return null;
    // ohne TLS nur im lokalen Netz (Schulserver), sonst nur https
    if (u.protocol === 'http:' && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)) return null;
    return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
  } catch { return null; }
}

/** Eingetragene Server-Adresse (nur in der App), sonst '' */
export function serverAddress() {
  if (!DESKTOP) return '';
  try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; }
}

export function setServerAddress(v) {
  try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* ohne Speicher */ }
}

/** Basis der Server-Schnittstelle: im Browser relativ, in der App die eingetragene Adresse */
export function apiBase() {
  if (!DESKTOP) return './api/';
  const s = serverAddress();
  return s ? `${s}/api/` : './api/';
}

/** fetch fuer Klasse/Team: in der App ohne Server-Adresse gar nicht erst anfragen (Menues bleiben grau) */
export const apiFetch = (...a) => (DESKTOP && !serverAddress() ? Promise.reject(new Error('offline')) : fetch(...a));

/** WebGL2 vorhanden? (alte Windows-Grafiktreiber in der WebView) */
export function hasWebGL2() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}
