// Offline-Modus (Plan v10 P1): Service Worker anmelden (nur im Build, nur HTTPS/localhost) und Netz-Wechsel melden.
// Einzel-Levels laufen offline (Speichern als Datei); Klasse, Team und Verbund brauchen den Server.
import { DESKTOP } from './desktop.js';

export function initOffline(flash) {
  // 24.12. (User: Desktop-App zeigte nach dem Update weiter 2.2): In der App liefert Tauri die Dateien aus dem Programm;
  // ein Service Worker erreicht diese Quelle in WebView2 nicht und blieb auf seinem alten Stand haengen. Darum dort keiner,
  // und ein frueher angemeldeter wird samt Cache entfernt (die App loescht ihn zusaetzlich beim Start, desktop lib.rs).
  if (DESKTOP) {
    navigator.serviceWorker?.getRegistrations?.().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    globalThis.caches?.keys().then((ks) => ks.filter((k) => k.startsWith('leyonet-dc-')).forEach((k) => caches.delete(k))).catch(() => {});
  } else if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
    const register = () => navigator.serviceWorker.register('./sw.js').catch(() => { /* ohne Offline weiter */ });
    if (document.readyState === 'complete') register(); else window.addEventListener('load', register, { once: true });
  }
  window.addEventListener('offline', () => flash('Offline: Levels laufen weiter, Speichern geht als Datei. Klasse, Team und Verbund brauchen das Netz.', 6000, 'err'));
  window.addEventListener('online', () => flash('Wieder online.', 2600, 'ok'));
}
