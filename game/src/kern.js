// Spiel <-> leyonet-Kern (docs/SCENARIO_API.md, Entscheidungen E1-E3). Das Spiel sendet Intents und
// rendert den Zustand, den der Kern zurueckgibt. LocalKern ist ein In-Browser-Kern fuer
// Entwicklung/Offline mit denselben Regeln und demselben Protokoll; die WS-Bridge (WsKern)
// ersetzt ihn spaeter, ohne dass CableManager sich aendert.
//
// E1: Intents/Zustaende/Szenarien verwenden Kern-IDs (sw1/07). Die Abbildung auf GLB-Nodes
//     liefert das Raum-Manifest (assets/out/<raum>.manifest.json, beim Bake erzeugt), das der Kern
//     in der Antwort auf `hello` mitschickt.
// E2: modus 'katalog' -> Kabel nur aus dem Inventar (item), 'sandbox' -> freie Palette.
// E3: Entfernungen kommen als delta.links_remove[{ id, reason, by }].

import { RACK_TAUT, needFor } from './rackweg.js';
// Plan v13 B3: Arbeitsplatz-Praefix (slot_ws_B2 -> ws_B2) und Reihenfolge der Datendosen (Bueros, Servicedesk, Besprechung)
const wsOf = (slot) => slot.replace(/^slot_/, '');
/** Reihenfolge der Datendosen (Gebaeude-Ports «der Reihe nach», Kern-IDs wd1 ...): Bueros, Servicedesk, Besprechung, dann
 *  Plan v14 C3 Ostfluegel (Grossraumbuero 2, Leitung, Empfang, Druck) - neue Raeume immer hinten anhaengen. */
export const DOSE_ORDER = (id) => 'BSKCLED'.indexOf(id[0]) * 100 + Number(id.slice(2));

/** 0.5 -> «0.5 m», 1.37 -> «1.37 m» */
const fmtM = (m) => `${+m.toFixed(2)} m`;

export const PORT_CLASS = { rj45: 'copper', keystone: 'copper', sfp: 'sfp', lc: 'sfp', console: 'console', power: 'power' }; // lc: LWL-Panel (Glasfaser)

// Plan v3: Kern-Rolle je Geraetetyp (wie blender/lib/bake.py ROLE) und Node-Name je Bausatz-Vorlage
export const ROLE = [['inrow_cooler', 'ac'], ['isp_ont', 'isp'], ['coreswitch', 'cs'], ['poeswitch', 'sw'], ['switch', 'sw'], ['ipphone', 'ph'], // Plan v14 C4
  ['wlc', 'wc'], ['accesspoint', 'ap'], // Plan v14 C6
  ['patchpanel', 'pp'], ['lwl_panel', 'pp'], ['server', 'srv'], ['pdu', 'pdu'], // lwl_panel: Glasfaser-Steigleitung
  ['notebook', 'nb'], ['router', 'rt'], ['firewall', 'fw'], ['kvm', 'kvm'], ['desk_strip', 'sl'], ['table_outlet', 'td'], ['ups', 'ups'],
  ['desktop_pc', 'pc'], ['dock', 'dk'], ['wall_outlet', 'wd'], // Plan v13 B3: Buerotrakt
  ['printer', 'pr'], ['tablet', 'tb'], ['room_panel', 'dp'], // Plan v17 K5: Drucker, Tablet, Raum-Display
  ['ble_sensor', 'bs']]; // 2026-12-24: BLE-Sensor (leyoNET 'sensor')
export const roleOf = (type) => ROLE.find(([k]) => String(type).startsWith(k))?.[1] ?? null;
const NODE_KIND = { kit_switch: 'switch', kit_poeswitch: 'switch', kit_coreswitch: 'coreswitch', kit_patchpanel: 'patchpanel', kit_lwlpanel: 'patchpanel', kit_server: 'server',
  kit_router: 'router', kit_firewall: 'firewall', kit_kvm: 'kvm', kit_blank_1u: 'blank', kit_blank_2u: 'blank', kit_pdu_1u: 'pdu', kit_ups: 'ups', kit_isp: 'isp', kit_wlc: 'wlc' };
// Plan v4 D: feste Einrichtung des Pults (Raum-Manifest slots kind 'fixed'): Node-Name je Vorlage
const FIXED_NODE = { kit_bench: 'bench_1', kit_desk_strip: 't1_strip_1', kit_table_outlet: 't1_outlet_1' };
// Plan v13 B3: feste Einrichtung im Buero (Node je Platz: slot.device, z. B. dose_B03, ws_B2_dock)
const FIXED_OFFICE = new Set(['kit_wall_outlet', 'kit_dock', 'kit_wallrack']); // Plan v14 C4: Wandschrank im Etagenverteiler
/** Einbau-Gestell mit Hoeheneinheiten: Rack oder 19-Zoll-Gestell auf dem Pult */
export const isFrame = (p) => p.vorlage === 'kit_rack' || p.vorlage === 'kit_bench' || p.vorlage === 'kit_wallrack'; // Plan v14 C4

/** Raum-Manifest: GLB-Node <-> Kern-Ref (PortRef `sw1/07`, LedRef `sw1/led_p07`). */
export class RoomManifest {
  constructor(json) {
    this.json = json;
    this.byId = new Map(json.devices.map((d) => [d.id, d]));
    this.byNode = new Map(json.devices.map((d) => [d.node, d]));
  }

  portRef(node) {
    const m = /^(.*)_port_(\w+)$/.exec(node);
    const d = m && this.byNode.get(m[1]);
    return d ? `${d.id}/${m[2]}` : null;
  }

  portNode(ref) {
    const [id, port] = ref.split('/');
    const d = this.byId.get(id);
    return d ? `${d.node}_port_${port}` : null;
  }

  ledRef(node) {
    const m = /^(.*)_led_(\w+)$/.exec(node);
    const d = m && this.byNode.get(m[1]);
    return d ? `${d.id}/led_${m[2]}` : null;
  }

  ledNode(ref) {
    const [id, led] = ref.split('/');
    const d = this.byId.get(id);
    return d ? `${d.node}_${led}` : null;
  }

  /** Alle Ports als [{ ref, kind }] */
  ports() {
    return this.json.devices.flatMap((d) => Object.entries(d.ports).map(([p, kind]) => ({ ref: `${d.id}/${p}`, kind })));
  }

  /** Alle LEDs als LedRef */
  leds() {
    return this.json.devices.flatMap((d) => d.leds.map((l) => `${d.id}/led_${l}`));
  }

  /** E1-Validierung beim hello: fehlende GLB-Nodes (Ports) -> Liste, leer = ok. */
  validate(glbPortNodes) {
    const have = new Set(glbPortNodes);
    return this.ports().map((p) => this.portNode(p.ref)).filter((n) => !have.has(n));
  }
}

/** Zustand + Delta -> neuer Zustand (rein, testbar). */
/** Plan v8: Schritte, die das Spiel selbst schickt (zaehlen nicht als Fehlgriff) */
/** Betrag je Tastendruck (Absicht `cash`) */
export const CASH_CHF = 1000;
export const AUTO_ACTIONS = new Set(['hello', 'fault', 'betrieb_tick', 'fire_damage', 'trip', 'attack', 'puzzle']);

/** Plan v9: Geraete-Etiketten */
export const LABEL_ITEM = 'etikett-geraet';
export const LABEL_MAX = 16;
const LABEL_TEXT = new RegExp(`^[\\p{L}\\p{N} ._\\-/:]{1,${LABEL_MAX}}$`, 'u');
export const CABLE_LABEL_ITEM = 'etikett-kabel';
export const CABLE_LABEL_MAX = 20;
const CABLE_LABEL_TEXT = new RegExp(`^[\\p{L}\\p{N} ._\\-/:]{1,${CABLE_LABEL_MAX}}$`, 'u');
/** Datenkabel (zaehlen fuer «Dokumentiert», bekommen beim fertigen Aufbau eine Fahne) */
export const DATA_CABLE = new Set(['patchkabel', 'glasfaser']);
/** Vorschlag fuer eine Kabelfahne: beide Enden, z. B. «SW1/07-PP1/07» */
export const defaultCableLabel = (l) => `${l.a}-${l.b}`.toUpperCase().slice(0, CABLE_LABEL_MAX);
/** Aufdruck ab Werk bzw. beim fertigen Aufbau: Kern-IDs gross, z. B. «SW1» */
export const defaultLabel = (entry) => entry.ids.map((x) => x.toUpperCase()).join(' / ').slice(0, LABEL_MAX);

const ID_LIKE = /^[A-Z]{2,4}\d+$/;
const tokens = (text) => new Set(String(text ?? '').toUpperCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
/**
 * Plan v9 (Level Fehlersuche): stimmen die Etiketten? Jedes eingebaute Geraet (ohne Racks, feste Pult-Teile) traegt
 * ein Etikett, das eine seiner IDs nennt und keine andere Geraete-ID; mit cables jedes Datenkabel eine Fahne mit
 * beiden Endgeraeten und keinem dritten. kern: Kern (placed, labels, links, cableLabels, catalog).
 */
export function labelsTrue(kern, { cables = false } = {}) {
  for (const p of kern.placed ?? []) {
    if (!p.ids?.length || p.fixed || isFrame(p)) continue;
    if (!labelOk(kern, p)) return false;
  }
  if (!cables) return true;
  for (const l of kern.links ?? []) {
    if (!DATA_CABLE.has(kern.catalog?.get(l.item)?.typ ?? 'patchkabel')) continue;
    if (!flagOk(kern, l)) return false;
  }
  return true;
}
const foreignId = (tk, own) => [...tk].some((t) => ID_LIKE.test(t) && !own.has(t));
/** Etikett eines Geraets (Eintrag aus placed) nennt eine seiner IDs und keine fremde */
export function labelOk(kern, p) {
  const tk = tokens(kern.labels?.[p.node]);
  const own = new Set(p.ids.map((x) => x.toUpperCase()));
  return [...own].some((x) => tk.has(x)) && !foreignId(tk, own);
}
/** Fahne eines Kabels nennt beide Endgeraete und kein drittes */
export function flagOk(kern, l) {
  const tk = tokens(kern.cableLabels?.[l.id]);
  const own = new Set([l.a, l.b].map((r) => r.split('/')[0].toUpperCase()));
  return [...own].every((x) => tk.has(x)) && !foreignId(tk, own);
}

export function reduceState(prev, msg) {
  if (msg.type === 'state') return msg;
  if (msg.type !== 'delta' || msg.rev <= (prev?.rev ?? -1)) return prev;
  const removed = new Set((msg.links_remove ?? []).map((r) => r.id));
  return {
    type: 'state',
    rev: msg.rev,
    links: [...prev.links.filter((l) => !removed.has(l.id)), ...(msg.links_add ?? [])],
    leds: { ...prev.leds, ...(msg.leds ?? {}) },
    goals: msg.goals ?? prev.goals,
    inventory: msg.inventory ?? prev.inventory,
    budget: msg.budget ?? prev.budget,
    sfp: msg.sfp ?? prev.sfp,
    power: msg.power ?? prev.power,
    docked: msg.docked ?? prev.docked, // Plan v13 B3
    trunks: msg.trunks ?? prev.trunks,
    trips: msg.trips ?? prev.trips,
    puzzle: msg.puzzle !== undefined ? msg.puzzle : prev.puzzle,
    labels: msg.labels ?? prev.labels,
    cableLabels: msg.cableLabels ?? prev.cableLabels,
    plan: msg.plan ?? prev.plan,
    attack: msg.attack !== undefined ? msg.attack : prev.attack,
    tickets: msg.tickets ?? prev.tickets,
    incidents: msg.incidents ?? prev.incidents,
    betrieb: msg.betrieb !== undefined ? msg.betrieb : prev.betrieb,
    thermal: msg.thermal ?? prev.thermal, // Plan v10 B1
    pduLoad: msg.pduLoad ?? prev.pduLoad, // Plan v10 B2
    racksec: msg.racksec ?? prev.racksec, // Zutritt: Tueren/Schloesser je Rack
    zutritt: msg.zutritt ?? prev.zutritt, // Zutritt: Badges und Protokoll
    haus: msg.haus !== undefined ? msg.haus : prev.haus, // Plan v14 C3b: Hausinstallationsplan (fehlte: nach dem ersten Delta war der Plan leer)
    lastLoad: msg.lastLoad !== undefined ? msg.lastLoad : prev.lastLoad, // Plan v14 C4
    placed: prev.placed,
    devices: prev.devices,
    unlimited: prev.unlimited,
    modus: prev.modus,
  };
}

/**
 * Schnittstelle (Duck-Typing):
 *   send(intent) -> Promise<{ type: 'ack', seq, rev, manifest?, catalog? } | { type: 'reject', seq, code, reason }>
 *   onMessage(cb) -> cb(state | delta)  (nach hello: zuerst voller state, danach deltas)
 */
export class LocalKern {
  /**
   * manifest: Raum-Manifest-JSON (Kern-Seite), scenario: { id, modus, hardware_katalog, inventar, ziele }
   */
  constructor({ manifest, scenario, kit = null }) {
    this._setManifest(manifest);
    // Plan v3: Bausatz-Vorlagen (assets/out/kit.kit.json) + Einbau-Plaetze des Raums (manifest.slots)
    this.kit = new Map((kit?.templates ?? []).map((t) => [t.node, t]));
    this.slots = new Map((manifest.slots ?? []).map((sl) => [sl.node, sl]));
    this.placed = []; // { node, vorlage, item, slot, rack, u, he, ids }
    this.scenario = scenario;
    this.modus = scenario?.modus ?? 'sandbox';
    this.catalog = new Map((scenario?.hardware_katalog ?? []).map((c) => [c.item, c]));
    this.inventory = { ...(scenario?.inventar ?? {}) };
    this.unlimited = scenario?.budget === null || scenario?.budget === 'unbegrenzt'; // Sandbox
    this.budget = this.unlimited ? 0 : scenario?.budget ?? 0; // CHF, Shop (Intent buy)
    this.spent = 0; // Plan v8: insgesamt im Shop ausgegeben
    this.bought = {}; // Plan v8: gekaufte Stueckzahl je Artikel (Abzeichen «Sparfuchs»: nichts Unnoetiges uebrig)
    this.rejects = 0; // Plan v8: vom Kern abgelehnte Schritte der Spielenden (Abzeichen «Ohne Fehlgriff»)
    this.links = []; // { id, a, b, length, color, item }
    this.labels = {}; // Plan v9: Geraete-Etiketten, Knoten -> Text (fertig aufgebaut: schon beschriftet)
    this.cableLabels = {}; // Plan v9: Kabelfahnen, Link-ID -> Text
    this.labelsMade = 0; // Plan v9: selbst angebrachte Etiketten + Fahnen (Abzeichen «Dokumentiert»)
    this.rev = 0;
    this.seq = 0;
    this.nextId = 1;
    this.listeners = [];
    this.started = false;
  }

  _setManifest(json) {
    this.manifest = new RoomManifest(json);
    this.ports = new Map(this.manifest.ports().map((p) => [p.ref, { ...p, cls: PORT_CLASS[p.kind] ?? 'copper' }]));
    this.portLeds = new Set(this.manifest.leds().filter((l) => /\/led_p\d\d$/.test(l)));
  }

  /** Naechste freie Kern-ID einer Rolle (sw1, sw2 ... - Luecken nach Ausbau werden wieder belegt). */
  _nextId(role, taken) {
    for (let n = 1; ; n++) if (!taken.has(`${role}${n}`)) return `${role}${n}`;
  }

  /**
   * Plan v3: Geraet aus dem Bausatz einbauen. spec: { vorlage, item, slot? (Rack/Notebook-Platz),
   * rack? (Rack-Node), u? (unterste HE) }. Rueckgabe { entry, rows } oder { error: { code, reason } }.
   */
  _install(spec, { powered = false } = {}) {
    const err = (code, reason) => ({ error: { code, reason } });
    const tpl = this.kit.get(spec.vorlage);
    if (!tpl) return err('rule', `unbekannte Vorlage ${spec.vorlage}`);
    const devs = [...this.manifest.json.devices];
    const taken = new Set(devs.map((d) => d.id));
    const rows = [];
    const row = (t, node, rack) => {
      const role = roleOf(t.type);
      if (!role || !(Object.keys(t.ports).length || t.leds.length)) return null;
      const id = this._nextId(role, taken);
      taken.add(id);
      return { id, node, type: t.type, rack, ports: { ...t.ports }, leds: [...t.leds] };
    };
    let entry;
    if (spec.fixed) {
      const sl = this.slots.get(spec.slot);
      entry = { node: sl.device ?? FIXED_NODE[tpl.node], vorlage: tpl.node, item: null, slot: sl.node, rack: null, u: 0, he: 0, fixed: true };
      const r = row(tpl, entry.node, '');
      if (r && sl.dose) r.dose = sl.dose; // Plan v13 B3: Beschriftung der Datendose (B-03)
      if (r) rows.push(r);
    } else if (FIXED_NODE[tpl.node] || FIXED_OFFICE.has(tpl.node)) {
      return err('rule', FIXED_OFFICE.has(tpl.node) ? 'das gehört fest zum Arbeitsplatz' : 'das gehört fest zum Pult');
    } else if (tpl.type === 'rack') {
      const sl = this.slots.get(spec.slot);
      if (!sl || sl.kind !== 'rack') return err('rule', 'hier ist kein Rack-Platz');
      if (this.placed.some((p) => p.slot === sl.node)) return err('occupied', 'Rack-Platz ist schon belegt');
      const node = `rack_${sl.index}`;
      entry = { node, vorlage: tpl.node, item: spec.item ?? null, slot: sl.node, rack: null, u: 0, he: 0, row: sl.row };
      for (const part of [...(tpl.parts ?? [])].sort((a, b) => a.suffix.localeCompare(b.suffix))) { // L vor R
        const r = row(part, `r${sl.index}_${part.suffix}`, node);
        if (r) rows.push(r);
      }
    } else if (tpl.type === 'inrow_cooler') {
      // Plan v10 B1: In-Row-Kuehler steht wie ein Rack auf einem Rack-Platz (Kern-ID ac1, ac2 ...)
      const sl = this.slots.get(spec.slot);
      if (!sl || sl.kind !== 'rack') return err('rule', 'der Kühler gehört auf einen Rack-Platz in der Reihe');
      if (this.placed.some((p) => p.slot === sl.node)) return err('occupied', 'Rack-Platz ist schon belegt');
      entry = { node: `cooler_${sl.index}`, vorlage: tpl.node, item: spec.item ?? null, slot: sl.node, rack: null, u: 0, he: 0, row: sl.row };
      const r = row(tpl, entry.node, '');
      if (r) rows.push(r);
    } else if (tpl.type === 'containment') {
      // Plan v10 B1: Kaltgang-Einhausung - eine je Raum, ueber dem Gang zwischen den Reihen
      if (this.placed.some((p) => p.vorlage === tpl.node)) return err('occupied', 'der Kaltgang ist schon eingehaust');
      entry = { node: 'containment_1', vorlage: tpl.node, item: spec.item ?? null, slot: null, rack: null, u: 0, he: 0 };
    } else if (tpl.type === 'ipphone') {
      // Plan v14 C4: Tischtelefon neben dem PC (slot_phone_*), Konferenztelefon auf dem Besprechungstisch (slot_conf_*)
      const sl = this.slots.get(spec.slot);
      const conf = tpl.node === 'kit_confphone';
      if (!this.scenario?.buero || sl?.kind !== (conf ? 'conf' : 'phone')) {
        return err('rule', conf ? 'Das Konferenztelefon gehört auf den Besprechungstisch' : 'Das Telefon gehört an einen Arbeitsplatz im Büro');
      }
      if (this.placed.some((p) => p.slot === sl.node)) return err('occupied', 'Hier steht schon ein Telefon');
      const node = conf ? `conf_${sl.room}_phone` : `${wsOf(sl.ws ?? sl.node)}_phone`;
      entry = { node, vorlage: tpl.node, item: spec.item ?? null, slot: sl.node, rack: null, u: 0, he: 0 };
      const r = row(tpl, entry.node, '');
      if (r) rows.push(r);
    } else if (['printer', 'tablet', 'room_panel', 'ble_sensor'].includes(tpl.type)) {
      // Plan v17 K5: Drucker auf den Druckerplatz (Grossraumbuero, Druck/Kopie), Tablet auf den Besprechungstisch, Raum-Display an die Wand
      const sl = this.slots.get(spec.slot);
      const kind = { printer: 'printer', tablet: 'tablet', room_panel: 'panel', ble_sensor: 'sensor' }[tpl.type];
      if ((kind !== 'sensor' || sl?.buero) && !this.scenario?.buero || sl?.kind !== kind) { // BLE-Sensor: auch im Serverraum
        return err('rule', { printer: 'Der Drucker gehört auf einen Druckerplatz im Büro', tablet: 'Das Tablet gehört auf den Besprechungstisch', panel: 'Das Raum-Display gehört an die Wand neben dem Besprechungsbildschirm',
          sensor: 'Der Sensor gehört auf einen Sensorplatz (Pult im Serverraum oder Besprechungstisch)' }[kind]);
      }
      if (this.placed.some((p) => p.slot === sl.node)) return err('occupied', 'Der Platz ist schon belegt');
      entry = { node: `${kind}_${sl.room}`, vorlage: tpl.node, item: spec.item ?? null, slot: sl.node, rack: null, u: 0, he: 0 };
      const r = row(tpl, entry.node, '');
      if (r) rows.push(r);
    } else if (tpl.type === 'accesspoint') {
      // Plan v14 C6: Access Point nur an einem Montagepunkt an der Decke (slot_ap_*), den der Elektriker verkabelt hat
      const sl = this.slots.get(spec.slot);
      if (!this.scenario?.buero || sl?.kind !== 'ap') return err('rule', 'Der Access Point gehört an einen Montagepunkt an der Decke');
      if (this.placed.some((p) => p.slot === sl.node)) return err('occupied', 'Hier hängt schon ein Access Point');
      const k = sl.node.replace(/^slot_ap_/, '');
      if (this.haus && !this.haus.ap?.[k]) return err('rule', `Montagepunkt AP-${k} hat noch kein Kabel – beim Elektriker bestellen (Hausplan, Taste P)`);
      entry = { node: `ap_${k}`, vorlage: tpl.node, item: spec.item ?? null, slot: sl.node, rack: null, u: 0, he: 0 };
      const r = row(tpl, entry.node, '');
      if (r) rows.push(r);
    } else if (tpl.type === 'notebook' || tpl.type === 'desktop_pc') {
      const sl = this.slots.get(spec.slot);
      // Plan v13 B3: Arbeitsplatz im Buero - Notebook auf «notebook»/«notebook_dock», Desktop-PC auf «desktop»
      const ws = sl?.kind === 'workstation' && this.scenario?.buero;
      if (tpl.type === 'desktop_pc' && !(ws && sl.ws === 'desktop')) return err('rule', 'Der Desktop-PC gehört an einen PC-Arbeitsplatz im Büro');
      if (tpl.type === 'notebook' && !(sl?.kind === 'notebook' || (ws && sl.ws !== 'desktop'))) {
        return err('rule', ws ? 'An diesem Arbeitsplatz steht ein Desktop-PC, kein Notebook' : 'Notebooks gehören auf einen Platz am Tisch');
      }
      if (this.placed.some((p) => p.slot === sl.node)) return err('occupied', ws ? 'Der Arbeitsplatz ist schon belegt' : 'Platz am Tisch ist schon belegt');
      const node = ws ? `${wsOf(sl.node)}_${tpl.type === 'notebook' ? 'notebook' : 'pc'}` : `t1_notebook_${sl.index}`;
      entry = { node, vorlage: tpl.node, item: spec.item ?? null, slot: sl.node, rack: null, u: 0, he: 0 };
      const r = row(tpl, entry.node, '');
      if (r) rows.push(r);
    } else {
      const rack = this.placed.find((p) => p.node === spec.rack && isFrame(p));
      if (!rack) return err('rule', 'zuerst ein Rack aufstellen');
      const spec42 = this.kit.get(rack.vorlage)?.slots ?? 42;
      const he = Math.max(1, tpl.he);
      const u = Math.floor(spec.u ?? 0);
      if (u < 1 || u + he - 1 > spec42) return err('rule', `passt nicht: HE ${u}${he > 1 ? `-${u + he - 1}` : ''} liegt ausserhalb 1-${spec42}`);
      const clash = this.placed.find((p) => p.rack === rack.node && u <= p.u + p.he - 1 && p.u <= u + he - 1);
      if (clash) return err('occupied', `HE ${u} ist belegt`);
      const idx = rack.node.replace(/^wallrack_/, 'w').replace('rack_', 'r').replace('bench_', 'b'); // rack_3 -> r3, bench_1 -> b1, wallrack_1 -> w1
      entry = { node: `${idx}_${NODE_KIND[tpl.node] ?? 'device'}_U${u}`, vorlage: tpl.node, item: spec.item ?? null,
        slot: null, rack: rack.node, u, he };
      const r = row(tpl, entry.node, rack.node);
      if (r) rows.push(r);
    }
    // Plan v14 C4: PoE-Budget des Switches aus dem Katalog-Artikel (Watt), sonst 370 W (24 Port PoE+)
    if (String(tpl.type).startsWith('poeswitch') && rows[0]) rows[0].poe = this.catalog?.get(spec.item ?? '')?.poe_w ?? spec.poe_w ?? 370;
    entry.ids = rows.map((r) => r.id);
    this.placed.push(entry);
    this._setManifest({ ...this.manifest.json, devices: [...devs, ...rows] });
    this._onInstall(rows, { powered });
    return { entry, rows };
  }

  /** Geraet/Rack/Notebook ausbauen (nur ohne Kabel; Rack nur leer). Rueckgabe null oder Fehler. */
  _uninstall(target) {
    const entry = this.placed.find((p) => p.node === target || p.ids.includes(target));
    if (!entry) return { code: 'rule', reason: 'hier ist nichts zum Ausbauen' };
    if (entry.fixed) return { code: 'rule', reason: entry.vorlage === 'kit_wall_outlet' ? 'die Datendose gehört zum Gebäude' : entry.vorlage === 'kit_dock' ? 'gehört fest zum Arbeitsplatz' : 'gehört fest zum Pult' };
    if (entry.vorlage === 'kit_isp') return { code: 'rule', reason: 'der Übergabepunkt gehört dem Provider – nicht ausbauen' }; // Plan v10 N1
    if (entry.vorlage === 'kit_rack' && this.placed.some((p) => p.rack === entry.node)) {
      return { code: 'rule', reason: 'Rack ist nicht leer – zuerst die Geräte ausbauen' };
    }
    const ids = new Set(entry.ids);
    if (this.links.some((l) => ids.has(l.a.split('/')[0]) || ids.has(l.b.split('/')[0]))) {
      return { code: 'occupied', reason: 'zuerst alle Kabel abziehen' };
    }
    if ((this.trunks ?? []).some((t) => ids.has(t.a) || ids.has(t.b))) return { code: 'occupied', reason: 'zuerst den Trunk bzw. die Leitung der Tischdose lösen' };
    const rows = this.manifest.json.devices.filter((d) => ids.has(d.id));
    const broken = rows.some((d) => this.broken?.has(d.id)); // Plan v5 H: abgebranntes Geraet ist Schrott
    this._onUninstall(rows);
    delete this.labels[entry.node]; // das Etikett geht mit dem Geraet
    this.placed.splice(this.placed.indexOf(entry), 1);
    this._setManifest({ ...this.manifest.json, devices: this.manifest.json.devices.filter((d) => !ids.has(d.id)) });
    if (!broken && entry.item && this.catalog.has(entry.item) && this.modus === 'katalog') this.inventory[entry.item] = (this.inventory[entry.item] ?? 0) + 1;
    return null;
  }

  /** Hooks (EmbeddedKern legt die Geraete im Simulationskern an / entfernt sie). */
  _onInstall(_rows, _opts) {}
  _onUninstall(_rows) {}

  /** Szenario-Aufbau (Demo-RZ, Level-Vorgaben): Geraete + Kabel ohne Inventar/Budget, einmal bei hello. */
  _setup() {
    if (this._setupDone) return;
    this._setupDone = true;
    for (const sl of this.slots.values()) {
      if (sl.kind === 'fixed' && this.kit.has(sl.vorlage) && (!sl.buero || this.scenario?.buero)) this._install({ vorlage: sl.vorlage, slot: sl.node, fixed: true });
    }
    this._apMounts?.(); // Plan v14 C6: vorgegebene AP-Montagepunkte (scenario.gebaeude.ap) vor dem Aufbau
    for (const a of this.scenario?.aufbau ?? []) {
      const r = this._install(a, { powered: a.strom !== false });
      if (r.error) console.warn('[kern] Aufbau', a, r.error.reason);
      // Plan v9: bereits aufgebaut = bereits beschriftet (Name des Geraets, z. B. SW1)
      // eigener Text (a.etikett: 'SW2') z. B. fuer das Level Fehlersuche, false = unbeschriftet
      else if (a.etikett !== false && r.entry.ids.length && !isFrame(r.entry)) this.labels[r.entry.node] = typeof a.etikett === 'string' ? a.etikett : defaultLabel(r.entry);
    }
    for (const t of this.scenario?.trunks ?? []) {
      if (this.trunks) this.trunks.push({ id: `T${this.nextId++}`, a: t.a, b: t.b, item: t.item ?? null });
    }
    if (this.trunks && this.scenario?.buero) this._building();
    for (const k of this.scenario?.kabel ?? []) {
      const a = this.ports.get(k.from);
      const b = this.ports.get(k.to);
      if (!a || !b || this.linkAt(a.ref) || this.linkAt(b.ref)) { console.warn('[kern] Kabel', k.from, k.to, 'uebersprungen'); continue; }
      const c = this.catalog.get(k.item) ?? {};
      const link = { id: `L${this.nextId++}`, a: a.ref, b: b.ref, length: c.laenge ?? k.laenge ?? null, color: c.farbe ?? k.farbe ?? null, item: k.item ?? null, preset: true };
      const e = this._applyLink(link);
      if (e) { console.warn('[kern] Kabel', k.from, k.to, e.reason); continue; }
      this.links.push(link);
      // Plan v9: fertig verlegte Datenkabel tragen schon ihre Fahne (eigener Text: k.etikett, false = keine)
      if (k.etikett !== false && DATA_CABLE.has(c.typ ?? 'patchkabel')) this.cableLabels[link.id] = k.etikett || defaultCableLabel(link);
    }
  }

  /** Plan v13 B3: Gebaeudeverkabelung - jede Datendose ist fest mit einem Port des Gebaeude-Patchpanels im Serverraum
   *  verbunden (scenario.gebaeude: { panel: 'pp1', dosen: { 'B-01': 1, ... } }, ohne dosen: der Reihe nach B, S, K).
   *  Feste Leitungen wie die Tischdose (trunks mit first/ports, building: true); gepatcht wird am Panel. */
  _building() {
    const g = this.scenario.gebaeude;
    const panel = g?.panel && this.manifest.byId.get(g.panel);
    if (!panel) { if (g) console.warn('[kern] Gebaeude-Panel fehlt', g.panel); return; }
    const count = Object.keys(panel.ports).filter((p) => /^\d\d$/.test(p)).length;
    const byDose = new Map(this.manifest.json.devices.filter((d) => d.dose).map((d) => [d.dose, d.id]));
    const order = [...byDose.keys()].sort((a, b) => DOSE_ORDER(a) - DOSE_ORDER(b));
    const map = g.dosen ?? Object.fromEntries(order.slice(0, count).map((id, i) => [id, i + 1]));
    const apPorts = new Set(Object.values(this.haus?.ap ?? {}).filter((m) => m.panel === panel.id).map((m) => m.port)); // Plan v14 C6
    for (const [dose, port] of Object.entries(map)) {
      if (apPorts.has(port)) continue;
      const wd = byDose.get(dose);
      if (!wd || !(port >= 1 && port <= count)) { console.warn('[kern] Dose', dose, 'Port', port, 'uebersprungen'); continue; }
      this.trunks.push({ id: `T${this.nextId++}`, a: wd, b: panel.id, first: port, ports: 1, building: true, dose, item: null });
    }
  }

  /** Voller Zustand nach Ein-/Ausbau (Manifest hat sich geaendert). */
  _emitFull() {
    this.rev++;
    this._emit(this.state());
  }

  onMessage(cb) {
    this.listeners.push(cb);
    if (this.started) cb(this.state());
  }

  _emit(msg) {
    for (const cb of this.listeners) cb(msg);
  }

  linkAt(ref) {
    return this.links.find((l) => l.a === ref || l.b === ref);
  }

  _leds() {
    const leds = {};
    for (const l of this.portLeds) {
      const [dev, led] = l.split('/');
      leds[l] = this.linkAt(`${dev}/${led.slice(5)}`) ? 'on' : 'off'; // led_p07 -> Port 07
    }
    return leds;
  }

  state() {
    return { type: 'state', rev: this.rev, links: this.links.map((l) => ({ ...l })), leds: this._leds(),
      goals: this.goals(), inventory: { ...this.inventory }, budget: this.budget, modus: this.modus, unlimited: this.unlimited,
      placed: this.placed.map((p) => ({ ...p, ids: [...p.ids] })), devices: this.manifest.json.devices, labels: { ...this.labels }, cableLabels: { ...this.cableLabels }, ...this._extraState() };
  }

  /** Zusaetzliche Zustandsfelder (EmbeddedKern: eingesetzte SFP-Module). */
  _extraState() { return {}; }

  goals() {
    return (this.scenario?.ziele ?? []).map((g) => {
      let done = false;
      if (g.typ === 'link') done = this.links.some((l) => (l.a === g.a && l.b === g.b) || (l.a === g.b && l.b === g.a));
      if (g.typ === 'link_any') {
        const l = this.linkAt(g.a);
        const other = l && (l.a === g.a ? l.b : l.a);
        done = !!other && other.split('/')[0] === g.b_device;
      }
      if (g.typ === 'etiketten') done = labelsTrue(this, { cables: !!g.kabel });
      return { id: g.id, text: g.text, done };
    });
  }

  /** Delta nach einer Aenderung: nur geaenderte LEDs, Ziele + Inventar immer mit. */
  _delta(before, add, remove) {
    this.rev++;
    const after = this._leds();
    const leds = {};
    for (const [k, v] of Object.entries(after)) if (before[k] !== v) leds[k] = v;
    this._emit({ type: 'delta', rev: this.rev, links_add: add, links_remove: remove, leds,
      goals: this.goals(), inventory: { ...this.inventory }, budget: this.budget, labels: { ...this.labels }, cableLabels: { ...this.cableLabels }, ...this._extraState() });
  }

  // --- Hooks fuer EmbeddedKern (leyoNET-Kern): Standard = nichts tun ---------------------------
  /** Link im Simulationskern anlegen; Rueckgabe null = ok, sonst { code, reason } -> reject. */
  _applyLink(_link) { return null; }
  /** Link im Simulationskern entfernen. */
  _applyUnlink(_link) {}
  /** Weitere Intents (z.B. Konsole); Rueckgabe Antwort-Objekt oder null = unbekannt. */
  _handle(_intent, _seq) { return null; }

  _remove(link, reason, by) {
    const before = this._leds();
    this._applyUnlink(link);
    this.links.splice(this.links.indexOf(link), 1);
    delete this.cableLabels[link.id]; // die Fahne geht mit dem Kabel
    // nur abgezogene Kabel zurueck ins Inventar; defekte (fault) / vom Kern entzogene nicht
    if (by === 'player' && link.item && !link.defekt && this.catalog.has(link.item)) { // defektes Kabel: Abfall
      this.inventory[link.item] = (this.inventory[link.item] ?? 0) + 1;
    }
    this._delta(before, [], [{ id: link.id, reason, by }]);
  }

  /** Plan v10 E1: Startzustand eines eigenen Levels (scenario.start: Absichten, im 3D-Spiel gebaut) - beim ersten hello
   *  nachgespielt, kostet kein Budget, zaehlt nicht als Fehlgriff, gehoert nicht ins Protokoll (Spiel und Server gleich). */
  async _applyStart() {
    this._startDone = true;
    const list = Array.isArray(this.scenario?.start) ? this.scenario.start : [];
    if (!list.length) return;
    const ls = this.listeners;
    const quiet = this.quiet;
    const budget = this.budget;
    const unlimited = this.unlimited;
    this.listeners = [];
    this.quiet = true;
    this.unlimited = true; // Kaeufe des Startzustands gehen nicht aufs Budget
    this.startRejects = 0;
    for (const i of list) {
      if (!i || typeof i !== 'object' || typeof i.action !== 'string' || i.action === 'hello' || AUTO_ACTIONS.has(i.action)) continue;
      try { if ((await this._send(i))?.type === 'reject') this.startRejects++; } catch { this.startRejects++; }
    }
    this.unlimited = unlimited;
    this.budget = budget;
    this.quiet = quiet;
    this.listeners = ls;
    this.rev++;
  }

  async send(intent) {
    const r = await this._send(intent);
    // Plan v8: Fehlgriffe zaehlen - nicht die Schritte, die das Spiel selbst ausloest (Takt, Stoerung, Meldungen)
    if (r?.type === 'reject' && !AUTO_ACTIONS.has(intent?.action)) this.rejects++;
    return r;
  }

  /** Benoetigte Kabellaenge zwischen zwei Ports im selben Rack (Weg durch den Kabelkanal) oder null */
  cableNeed(refA, refB) {
    return needFor(refA, refB, { rows: this.manifest.json.devices, placed: this.placed, kit: this.kit });
  }

  async _send(intent) {
    const seq = intent.seq ?? ++this.seq;
    const reject = (code, reason) => ({ type: 'reject', seq, code, reason });
    if (intent.action === 'hello') {
      this._setup();
      this.started = true;
      if (!this._startDone) await this._applyStart();
      const ack = { type: 'ack', seq, rev: this.rev, manifest: this.manifest.json, modus: this.modus,
        catalog: [...this.catalog.values()] };
      queueMicrotask(() => this._emit(this.state()));
      return ack;
    }
    if (!this.started) return reject('rule', 'erst hello senden');
    // Zutritt (2026-12-08): an einem abgeschlossenen Rack geht nichts (Kabel, Ein-/Ausbau, Module, Etiketten)
    const locked = this._lockedFor?.(intent);
    if (locked) return reject('locked', locked);
    if (intent.action === 'link') {
      const a = this.ports.get(intent.from);
      const b = this.ports.get(intent.to);
      if (!a || !b) return reject('unknown_port', 'unbekannter Port');
      if (a.ref === b.ref) return reject('same_port', 'gleicher Port');
      if (a.cls !== b.cls) return reject('incompatible', `passt nicht: ${a.cls} -> ${b.cls}`);
      if (this.linkAt(a.ref) || this.linkAt(b.ref)) return reject('occupied', 'Port belegt');
      let { length = null, color = null } = intent.cable ?? {};
      const item = intent.cable?.item ?? null;
      if (this.modus === 'katalog') {
        const c = this.catalog.get(item);
        if (!c) return reject('rule', 'Kabel nicht im Katalog');
        if ((c.klasse ?? 'copper') !== a.cls) {
          return reject('rule', `falsches Kabel: ${c.name ?? c.item} passt nicht an ${{ console: 'Konsolports', power: 'Stromanschlüsse', sfp: 'SFP-Module' }[a.cls] ?? 'Netzwerkports'}`);
        }
        if (!(this.inventory[item] > 0)) return reject('budget', `kein ${c.name ?? `${c.laenge} m Kabel`} mehr im Inventar`);
        this.inventory[item]--;
        length = c.laenge; // Kern ist verbindlich: Laenge/Farbe aus dem Katalog
        color = c.farbe;
      }
      // Kabelweg im Rack (2026-12-08): seitlich in den Kabelkanal und hinten zum Port - so lang muss das Kabel mindestens sein
      const need = length ? this.cableNeed(a.ref, b.ref) : null;
      if (need !== null && length + 1e-9 < need) {
        if (item && this.modus === 'katalog') this.inventory[item]++;
        return reject('rule', `Kabel zu kurz: ${fmtM(length)} reicht nicht – im Rack läuft es durch den Kabelkanal und braucht mindestens ${fmtM(need)}`);
      }
      const before = this._leds();
      const link = { id: `L${this.nextId++}`, a: a.ref, b: b.ref, length, color, item };
      // Kollision 3: kaum Durchhang (Weg fast so lang wie das Kabel) = unter Zug. Im Rack rechnet der Kern den Weg selbst,
      // sonst meldet es das Spiel (Weg durch den Raum)
      const zug = need !== null ? need / length > RACK_TAUT : intent.cable?.zug === true;
      if (zug && a.cls !== 'power') Object.assign(link, { zug: true, zugSince: this.betrieb?.ticks ?? 0 });
      const err = this._applyLink(link);
      if (err) {
        if (item && this.modus === 'katalog') this.inventory[item]++; // Kabel zurueck, nichts passiert
        return reject(err.code, err.reason);
      }
      this.links.push(link);
      this._delta(before, [{ ...link }], []);
    } else if (intent.action === 'buy') {
      const c = this.catalog.get(intent.item);
      const qty = Math.max(1, Math.floor(intent.qty ?? 1));
      if (!c) return reject('rule', 'Artikel nicht im Katalog');
      const cost = (c.preis ?? 0) * qty;
      if (!this.unlimited && cost > this.budget + 1e-9) return reject('budget', `Budget reicht nicht (CHF ${cost.toFixed(2)} > ${this.budget.toFixed(2)})`);
      const before = this._leds();
      if (!this.unlimited) this.budget = +(this.budget - cost).toFixed(2);
      this.spent = +(this.spent + cost).toFixed(2);
      this.bought[c.item] = (this.bought[c.item] ?? 0) + qty;
      this.inventory[c.item] = (this.inventory[c.item] ?? 0) + qty;
      this._delta(before, [], []);
    } else if (intent.action === 'cash') {
      // Geld dazu (Tastenkombination, nur allein): das Level zaehlt dann ohne Abzeichen und Bestzeit, beim Nachspielen auf dem Server wirkt es nicht
      if (this.unlimited) return reject('rule', 'Das Budget ist hier schon unbeschränkt');
      const before = this._leds();
      this.budget = +(this.budget + CASH_CHF).toFixed(2);
      this.cash = (this.cash ?? 0) + CASH_CHF;
      this._delta(before, [], []);
    } else if (intent.action === 'install') {
      // Plan v3: { item, slot } (Rack / Notebook) oder { item, rack, u } (Geraet ins Rack)
      const c = this.catalog.get(intent.item);
      if (!c?.vorlage) return reject('rule', 'das lässt sich nicht einbauen');
      if (this.modus === 'katalog' && !(this.inventory[c.item] > 0)) return reject('budget', `kein ${c.name} im Inventar – im Shop kaufen (B)`);
      const r = this._install({ vorlage: c.vorlage, item: c.item, slot: intent.slot, rack: intent.rack, u: intent.u });
      if (r.error) return reject(r.error.code, r.error.reason);
      if (this.modus === 'katalog') this.inventory[c.item]--;
      this._emitFull();
      return { type: 'ack', seq, rev: this.rev, node: r.entry.node, ids: r.entry.ids };
    } else if (intent.action === 'uninstall') {
      const e = this._uninstall(intent.device);
      if (e) return reject(e.code, e.reason);
      this._emitFull();
    } else if (intent.action === 'label') {
      // Plan v9: Geraet beschriften { device: 'sw1', text }. Neues Etikett braucht eins aus dem Inventar, umschreiben nicht.
      const entry = this.placed.find((p) => p.ids.includes(intent.device) || p.node === intent.device);
      if (!entry?.ids.length || isFrame(entry)) return reject('rule', 'hier lässt sich kein Etikett anbringen');
      const text = String(intent.text ?? '').replace(/\s+/g, ' ').trim();
      if (!LABEL_TEXT.test(text)) return reject('rule', `Etikett: 1–${LABEL_MAX} Zeichen, Buchstaben, Ziffern, Leerzeichen und . _ - / :`);
      const fresh = !(entry.node in this.labels);
      if (fresh && this.modus === 'katalog' && !(this.inventory[LABEL_ITEM] > 0)) return reject('budget', 'kein Geräte-Etikett im Inventar – im Shop kaufen (B)');
      const before = this._leds();
      if (fresh && this.modus === 'katalog') this.inventory[LABEL_ITEM]--;
      this.labels[entry.node] = text;
      if (fresh) this.labelsMade++;
      this._delta(before, [], []);
    } else if (intent.action === 'cable_label') {
      // Plan v9: Kabelfahne { port: 'sw1/07', text } - am Kabel, das in diesem Port steckt
      const l = this.linkAt(intent.port);
      if (!l) return reject('not_linked', 'an diesem Port steckt kein Kabel');
      const text = String(intent.text ?? '').replace(/\s+/g, ' ').trim();
      if (!CABLE_LABEL_TEXT.test(text)) return reject('rule', `Kabelfahne: 1–${CABLE_LABEL_MAX} Zeichen, Buchstaben, Ziffern, Leerzeichen und . _ - / :`);
      const fresh = !(l.id in this.cableLabels);
      if (fresh && this.modus === 'katalog' && !(this.inventory[CABLE_LABEL_ITEM] > 0)) return reject('budget', 'keine Kabelfahne im Inventar – im Shop kaufen (B)');
      const before = this._leds();
      if (fresh && this.modus === 'katalog') this.inventory[CABLE_LABEL_ITEM]--;
      this.cableLabels[l.id] = text;
      if (fresh) this.labelsMade++;
      this._delta(before, [], []);
    } else if (intent.action === 'unlink') {
      const l = this.linkAt(intent.port);
      if (!l) return reject('not_linked', 'kein Kabel an diesem Port');
      this._remove(l, 'abgezogen', 'player');
    } else {
      const res = this._handle(intent, seq);
      return res ?? reject('rule', `unbekannte Aktion ${intent.action}`);
    }
    return { type: 'ack', seq, rev: this.rev };
  }

  /** Dev/Test (E3): Stoerung - der Kern entfernt ein Kabel mit Grund (by: fault). */
  injectFault(portRef, reason = `Stoerung: Kabel an ${portRef} defekt`) {
    const l = this.linkAt(portRef);
    if (!l) return false;
    this._remove(l, reason, 'fault');
    return true;
  }
}
