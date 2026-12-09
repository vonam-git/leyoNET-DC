// Hausplan: Baustelle sichtbar machen - solange ein Auftrag beim Elektriker offen ist, steht beim ersten Ziel
// (Datendose, AP-Montagepunkt, Ende der Steigleitung) eine Stehleiter, darueber ist eine Deckenplatte offen.
// Nur Anzeige: der Kern weiss davon nichts (Auftraege und Ziele kommen aus kernState.haus).

/** Ort der Leiter zu einem Ziel: unter dem AP-Punkt; bei Dose/Panel 0.7 m von der naechsten Wand in den Raum hinein */
export function ladderSpot(pos, rooms) {
  const r = Object.values(rooms ?? {}).find((x) => pos[0] >= x.x0 - 0.05 && pos[0] <= x.x1 + 0.05 && pos[2] >= x.z0 - 0.05 && pos[2] <= x.z1 + 0.05);
  if (!r) return { x: pos[0], z: pos[2], yaw: 0 };
  if (pos[1] > 2.0) return { x: pos[0], z: pos[2], yaw: 0 }; // AP an der Decke: direkt darunter
  const walls = [[pos[0] - r.x0, 'x0'], [r.x1 - pos[0], 'x1'], [pos[2] - r.z0, 'z0'], [r.z1 - pos[2], 'z1']].sort((a, b) => a[0] - b[0]);
  const d = 0.7;
  const clamp = (v, lo, hi) => Math.min(hi - 0.4, Math.max(lo + 0.4, v));
  const side = walls[0][1];
  const x = side === 'x0' ? r.x0 + d : side === 'x1' ? r.x1 - d : clamp(pos[0], r.x0, r.x1);
  const z = side === 'z0' ? r.z0 + d : side === 'z1' ? r.z1 - d : clamp(pos[2], r.z0, r.z1);
  // Leiter mit den Stufen zur Wand hin (Blender -y = glTF +z): Drehung je Wand
  const yaw = { x0: Math.PI / 2, x1: -Math.PI / 2, z0: Math.PI, z1: 0 }[side];
  return { x, z, yaw };
}

/** Ziel-Positionen der offenen Auftraege: [{ order, pos }] (erste Leitung mit bekanntem Ort je Auftrag) */
export function openSites(haus) {
  if (!haus) return [];
  const where = new Map((haus.ziele ?? []).map((z) => [z.ziel, z.pos]));
  const panel = new Map((haus.panels ?? []).map((p) => [p.id, p.pos]));
  const out = [];
  for (const a of haus.auftraege ?? []) {
    if (a.status !== 'offen') continue;
    const zs = a.typ === 'neu' ? a.lines.map((l) => where.get(l.ziel) ?? panel.get(l.panel2)) : [where.get(a.ziel)];
    const pos = zs.find(Boolean);
    if (pos) out.push({ order: a.id, pos });
  }
  return out;
}

export class Baustelle {
  constructor({ scene, placement, rooms }) {
    Object.assign(this, { scene, placement, rooms });
    this.on = placement.templates.has('kit_baustelle');
    this.items = new Map(); // Auftrag -> Object3D
  }

  /** Bei jeder Kern-Aenderung: Leitern fuer offene Auftraege aufstellen, erledigte wegraeumen */
  update(haus) {
    if (!this.on) return;
    const want = new Map(openSites(haus).map((s) => [s.order, s]));
    for (const [id, o] of this.items) if (!want.has(id)) { this.scene.remove(o); this.items.delete(id); }
    for (const [id, s] of want) {
      if (this.items.has(id)) continue;
      const o = this.placement.propClone('kit_baustelle', `baustelle_${id}`);
      const p = ladderSpot(s.pos, this.rooms);
      o.position.set(p.x, 0, p.z);
      o.rotation.y = p.yaw;
      this.scene.add(o);
      this.items.set(id, o);
    }
  }

  clear() {
    for (const o of this.items.values()) this.scene.remove(o);
    this.items.clear();
  }
}
