// Offline-Modus (Plan v10 P1): Service Worker anmelden (nur im Build, nur HTTPS/localhost) und Netz-Wechsel melden.
// Einzel-Levels laufen offline (Speichern als Datei); Klasse, Team und Verbund brauchen den Server.
export function initOffline(flash) {
  if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
    const register = () => navigator.serviceWorker.register('./sw.js').catch(() => { /* ohne Offline weiter */ });
    if (document.readyState === 'complete') register(); else window.addEventListener('load', register, { once: true });
  }
  window.addEventListener('offline', () => flash('Offline: Levels laufen weiter, Speichern geht als Datei. Klasse, Team und Verbund brauchen das Netz.', 6000, 'err'));
  window.addEventListener('online', () => flash('Wieder online.', 2600, 'ok'));
}
