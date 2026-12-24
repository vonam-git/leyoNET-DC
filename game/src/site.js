// Plan v13 B3: Standort = Serverraum (room_v3) + Buerotrakt (office_v1). Der Kern sieht EIN Manifest: die Plaetze des
// Raums und die des Bueros (Arbeitsplaetze, Datendosen, Docks). Die Bueroplaetze sind nur in Levels mit
// scenario.buero aktiv (feste Einrichtung wird sonst nicht aufgebaut, Arbeitsplaetze nehmen nichts an).
// Gemeinsam fuer Spiel, Server-Kern (server-kern.js) und die Checks.
import roomManifest from '../../assets/out/room_v3.manifest.json';
import officeV1 from '../../assets/out/office_v1.manifest.json';
import officeExt from '../../assets/out/office_ext.manifest.json'; // Plan v14 C3: Ostfluegel
import { DOSE_ORDER } from './kern.js'; // Plan v14 C3: gemeinsame Dosen-Reihenfolge

/** Sortierschluessel einer Dose: Bueros, Servicedesk, Besprechung, dann Nummer */
// Plan v14 C3: eine Reihenfolge fuer Kern und Standort (neue Raeume hinten, wd1..wd28 der Levels L28-L30 bleiben gleich)
const doseRank = DOSE_ORDER;

/** 'B-03' -> 'dose_B03' (Kern-Node der Datendose) */
export const doseNode = (id) => `dose_${id.replace('-', '')}`;
/** 'dose_B03' -> 'B-03' */
export const doseOfNode = (node) => { const m = /^dose_([A-Z])(\d\d)$/.exec(node ?? ''); return m ? `${m[1]}-${m[2]}` : null; };
/** 'slot_ws_B2' -> 'ws_B2' (Praefix der Geraete-Nodes am Arbeitsplatz) */
export const wsOf = (slot) => slot.replace(/^slot_/, '');

const DOCK_OFFSET = [0.30, 0.0, 0.02]; // Dock rechts neben dem Notebook (Slot-lokal, glTF)
// Plan v14 C4: Tischtelefon rechts vom PC/Dock (wie slot_phone_* im Ostfluegel), Konferenztelefon Tischmitte Besprechung
const PHONE_OFFSET = [0.55, 0.0, 0.0];
const WALLRACK_D = 0.465; // kit_wallrack: Tiefe 0.45 m + Wandschienen 12 mm + Luft
const CONF_SLOT = { node: 'slot_conf_K', kind: 'conf', index: 1, room: 'K', pos: [-2.3, 0.745, 2.75], yaw: 0 };
// Plan v17 K5: Tablet im Staender am Kopfende des Besprechungstisches (Blick zum Stuhl), Raum-Display an der Suedwand
// links vom Bildschirm (vom Raum aus gesehen) (Wand z = 5.4, Front in den Raum = -z), Dose K-03/K-04 darunter
const TABLET_SLOT = { node: 'slot_tablet_K', kind: 'tablet', index: 1, room: 'K', pos: [-2.3, 0.745, 1.75], yaw: Math.PI };
const PANEL_SLOT = { node: 'slot_panel_K', kind: 'panel', index: 1, room: 'K', pos: [-0.75, 1.45, 5.4], yaw: Math.PI };
// 2026-12-24: BLE-Sensor - im Serverraum vorne links auf dem Pult (neben den Notebook-Plaetzen), im Buero auf dem Besprechungstisch
const SENSOR_SLOTS = [{ node: 'slot_sensor_R', kind: 'sensor', index: 1, room: 'R', pos: [4.95, 0.74, -4.5], yaw: 0 }];
const SENSOR_SLOT_K = { node: 'slot_sensor_K', kind: 'sensor', index: 2, room: 'K', pos: [-1.95, 0.745, 1.95], yaw: Math.PI };
const PC_OFFSET = [0.27, 0.0, 0.0]; // kit_desktop_pc: Ursprung = Tower, Monitor 0.37 m links -> Monitor vor den Stuhl
/** Slot-lokal (glTF, Drehung um y) -> Welt */
const shift = (s, [ox, oy, oz]) => {
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  return [s.pos[0] + ox * c + oz * n, s.pos[1] + oy, s.pos[2] - ox * n + oz * c];
};

/**
 * Plan v14 C3: Bestand (office_v1) + Ostfluegel (office_ext) als EIN Buero-Manifest: Raeume, Dosen, Plaetze,
 * Durchgaenge (openings: Wandoeffnungen zwischen Gang Ost und den Raeumen).
 */
export function mergeOffice(v1, ext) {
  if (!ext?.office) return v1;
  return { ...v1, office: { ...v1.office, rooms: { ...v1.office.rooms, ...ext.office.rooms }, outlets: [...v1.office.outlets, ...ext.office.outlets],
    openings: [...(v1.office.openings ?? []), ...(ext.office.openings ?? [])] }, slots: [...(v1.slots ?? []), ...(ext.slots ?? [])] };
}
const officeManifest = mergeOffice(officeV1, officeExt);

/** Buero-Plaetze fuer den Kern (glTF-Koordinaten, Drehung um y wie die Raum-Slots) */
export function officeSlots(om = officeManifest) {
  const out = [];
  const phones = new Set((om.slots ?? []).filter((s) => s.kind === 'phone').map((s) => s.ws));
  for (const s of om.slots ?? []) {
    if (s.kind === 'wallrack') { // Plan v14 C4: Wandschrank 12 HE im Etagenverteiler - fest eingebaut
      // Slot = Wandoberflaeche (Westwand, Raum liegt in +x); Ursprung des Schranks = Front -> Tiefe 450 mm + Wandschienen
      // davor, Front schaut in den Raum (yaw +90 Grad wie die Arbeitsplaetze an der Westwand)
      out.push({ ...s, kind: 'fixed', vorlage: 'kit_wallrack', buero: true, device: `wallrack_${s.index ?? 1}`, wallrack: true,
        pos: [s.pos[0] + WALLRACK_D, s.pos[1], s.pos[2]], yaw: Math.PI / 2 });
      continue;
    }
    if (s.kind === 'ap') { // Plan v14 C6: Montagepunkt 2 cm unter der Decke -> AP-Ursprung (Montageplatte) an die Deckenflaeche
      out.push({ ...s, buero: true, pos: [s.pos[0], s.pos[1] + 0.02, s.pos[2]] });
      continue;
    }
    out.push({ ...s, buero: true, ...(s.ws === 'desktop' ? { pos: shift(s, PC_OFFSET) } : {}) });
    if (s.kind === 'workstation' && s.room !== 'K' && !phones.has(s.node)) { // Bestand: Telefonplatz neben dem Arbeitsplatz
      out.push({ node: s.node.replace('slot_ws_', 'slot_phone_'), kind: 'phone', index: s.index, room: s.room, buero: true, ws: s.node,
        pos: shift(s, PHONE_OFFSET), yaw: s.yaw });
    }
    if (s.ws === 'notebook_dock') {
      out.push({ node: `${s.node}_dock`, kind: 'fixed', vorlage: 'kit_dock', index: s.index, room: s.room, buero: true, ws: s.node,
        device: `${wsOf(s.node)}_dock`, pos: shift(s, DOCK_OFFSET), yaw: s.yaw });
    }
  }
  if (om.office?.rooms?.K) out.push({ ...CONF_SLOT, buero: true }, { ...TABLET_SLOT, buero: true }, { ...PANEL_SLOT, buero: true }, { ...SENSOR_SLOT_K, buero: true });
  // Plan v13 B4: Reihenfolge wie die Gebaeude-Ports (B, S, K) -> wd1 = B-01 ... wd15 = S-01 ... wd23 = K-01
  for (const o of [...(om.office?.outlets ?? [])].sort((x, y) => doseRank(x.id) - doseRank(y.id))) {
    out.push({ node: o.node, kind: 'fixed', vorlage: 'kit_wall_outlet', index: 1, room: o.room, buero: true, dose: o.id,
      device: doseNode(o.id), pos: o.pos, yaw: o.yaw });
  }
  return out;
}

/** Standort-Manifest fuer den Kern: Raum + Buero */
export function siteManifest(rm = roomManifest, om = officeManifest) {
  // Raeume des Buerotrakts fuer den Kern (WLAN-Abdeckung als Ziel); Dosen und Plaetze stecken in den Slots
  return { ...rm, office: { rooms: { ...(om.office?.rooms ?? {}) } }, slots: [...(rm.slots ?? []), ...SENSOR_SLOTS, ...officeSlots(om)] };
}

/** Alle Dosen-IDs in fester Reihenfolge (B-01 … K-06) */
export const DOSEN = (officeManifest.office?.outlets ?? []).map((o) => o.id).sort((a, b) => doseRank(a) - doseRank(b));

export { roomManifest, officeManifest };
