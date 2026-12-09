// Plan v14 C6: Funkmodell im DC - Signal eines Access Points an einem Ort (0-100), wie es das Spiel fuer die
// Zuordnung der Notebooks und die Abdeckungs-Heatmap nutzt. Der leyoNET-Kern rechnet nur mit der Entfernung
// (Zeichenflaeche); das DC zieht zusaetzlich Waende ab und meldet dem Kern Positionen, bei denen er nie strenger ist.
export const WLAN = {
  range: 16,   // m bis MIN im offenen Raum (5 GHz, Decken-AP, Buero)
  wall: 22,    // Prozentpunkte je Innenwand (Leichtbau / Glas)
  min: 15,     // darunter keine Verbindung (leyoNET MIN_SIGNAL)
  corePx: 20,  // Kern-Position: 1 m = 20 px (Kern-Reichweite 700 px = 35 m > range)
  roam: 35,    // Plan v14 C6b: unter diesem Signal sucht der Client einen anderen AP
  hyst: 12,    // ... sonst wechselt er erst, wenn ein anderer um so viel besser ist
};

/** Gaenge: Gang West (v1, 'gang') und Gang Ost ('G') */
const CORRIDOR = new Set(['gang', 'G']);
/** Gang West (v1) - nicht in office.rooms (eigenes Modell gang.js): Rechteck fuer die Heatmap (glTF x/z) */
export const GANG_WEST = { name: 'Gang', x0: -0.2, x1: 8.2, z0: 0.2, z1: 2.2 };

/** Waende zwischen zwei Raeumen: gleicher Raum 0; Gang <-> Raum 1; Raum <-> Raum 2 (ueber den Gang bzw. die Trennwand) */
export const wallsBetween = (a, b) => (a === b ? 0 : CORRIDOR.has(a) || CORRIDOR.has(b) ? 1 : 2);

/** Signal 0-100 von einem AP (pos [x, y, z] glTF, Raum) an einen Ort (pos, Raum) */
export function signalAt(apPos, apRoom, pos, room) {
  const d = Math.hypot(apPos[0] - pos[0], apPos[2] - pos[2]);
  const s = 100 - (d / WLAN.range) * (100 - WLAN.min) - wallsBetween(apRoom, room) * WLAN.wall;
  return Math.max(0, Math.min(100, Math.round(s)));
}

/** Farbe der Heatmap je Signal (RGBA 0-255): gut gruen, mittel gelb, schwach orange, keins rot */
export function heatColor(sig) {
  if (sig >= 65) return [34, 197, 94, 120];
  if (sig >= 40) return [234, 200, 30, 120];
  if (sig >= WLAN.min) return [245, 130, 30, 120];
  return [220, 38, 38, 90];
}
