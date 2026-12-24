// Plan v14 C2: Funktionsprofile wie in leyoNET (src/ui/features.ts, nur das Muster): Jede Funktion des Spiels laesst sich
// ausschalten, damit Lernende im ersten Lehrjahr nur sehen, was sie brauchen. Profile 1-5 schalten stufenweise frei,
// «eigene» erlaubt eine eigene Auswahl. Allein: Einstellungen -> Funktionen. In einer Klasse legt die Lehrperson das
// Profil fest; «fest» = die Lernenden koennen es nicht aendern. Ohne DOM (Spiel, Tests, Server-Bundle).

export const PROFILE_LEVELS = [1, 2, 3, 4, 5];
export const PROFILE_NAMES = { 1: 'Einstieg', 2: 'Grundlagen', 3: 'Fortgeschritten', 4: 'Profi', 5: 'Alles', eigene: 'Eigene Auswahl' };
export const DEFAULT_PROFILE = 5; // alles an: bestehende Spielstaende und Klassen aendern sich nicht

export const GROUPS = { netz: 'Netzwerk', dienste: 'Dienste', sicherheit: 'Sicherheit', infra: 'Infrastruktur', betrieb: 'Betrieb', spiel: 'Spiel' };

// id, Gruppe, ab Stufe, Name, Erklaerung, Level-Tags (ein Level mit einem dieser Tags braucht die Funktion)
const f = (id, group, level, name, hint, tags = []) => ({ id, group, level, name, hint, tags });
export const FEATURES = [
  f('net.routing', 'netz', 2, 'Routing', 'Router, Gateways, Subnetze, statische Routen.', ['Router', 'Gateway', 'Subnetze', 'Routing', 'Layer 3', 'WAN', 'Standorte', 'zwei Standorte']),
  f('net.ssh', 'netz', 2, 'Fernverwaltung (SSH)', 'Geräte über das Netz verwalten statt an der Konsole.', ['SSH']),
  f('net.fiber', 'netz', 2, 'Glasfaser und SFP', 'SFP-Module und Glasfaserkabel.', ['Glasfaser', 'SFP']),
  f('net.vlan', 'netz', 3, 'VLANs', 'VLANs, Trunks, Access-Ports.', ['VLAN', 'Trunk']),
  f('net.stp', 'netz', 3, 'Spanning Tree', 'Redundante Switch-Verbindungen, Broadcast-Sturm, RSTP.', ['Spanning Tree', 'RSTP', 'Broadcast-Sturm']),
  f('net.nat', 'netz', 3, 'NAT und Internet', 'Anschluss ans Internet, Adressübersetzung.', ['NAT', 'Internet']),
  f('net.firewall', 'netz', 3, 'Firewall und ACL', 'Firewall, DMZ, Regeln, Zugriffslisten.', ['Firewall', 'DMZ', 'Regeln', 'ACL']),
  f('net.redundanz', 'netz', 4, 'Hochverfügbarkeit', 'VRRP, Load Balancer und Reverse Proxy.', ['VRRP', 'Load Balancer', 'Reverse Proxy']),
  f('net.ipv6', 'netz', 5, 'IPv6', 'IPv6-Adressen und SLAAC.', ['IPv6', 'SLAAC']),
  f('net.vpn', 'netz', 5, 'VPN', 'IPsec-Tunnel zwischen Standorten.', ['VPN', 'IPsec']),
  f('svc.dhcp', 'dienste', 2, 'DHCP', 'Adressen automatisch verteilen.', ['DHCP']),
  f('svc.web', 'dienste', 2, 'Webserver', 'Webseiten auf Servern.', ['Webserver']),
  f('svc.dns', 'dienste', 3, 'DNS', 'Namen statt Adressen.', ['DNS']),
  f('svc.backup', 'dienste', 4, 'Backup und TFTP', 'Konfigurationen sichern und zurückspielen.', ['Backup', 'Restore', 'TFTP']),
  f('svc.monitoring', 'dienste', 4, 'NTP, SNMP, Syslog', 'Zeit, Überwachung und Protokolle der Geräte.', ['NTP', 'SNMP', 'Syslog']),
  f('infra.endgeraete', 'infra', 3, 'Drucker, Tablet, Raum-Display', 'Netzwerkdrucker, Tablet im WLAN und Raum-Display für die Raumbuchung.', ['Drucker', 'Tablet', 'Raum-Display']), // Plan v17 K5
  f('svc.nms', 'dienste', 4, 'Netzüberwachung (NMS)', 'LLDP, IP SLA, Port-Mirroring, Kennzahlen mit Alarmen, Telemetrie, Flussdaten, NETCONF.', ['NMS', 'LLDP', 'IP SLA', 'SPAN', 'Telemetrie', 'Kennzahlen', 'Alarm', 'NETCONF']), // Plan v17 K3
  f('sec.angriffe', 'sicherheit', 4, 'Angriffe (STRIDE)', 'Virtueller Angreifer und Abwehr am Gerät.', ['STRIDE', 'DoS', 'ARP', 'Snooping', 'Sicherheit']),
  f('sec.dot1x', 'sicherheit', 4, 'Portzugang 802.1X', 'Anmeldung an der Datendose mit RADIUS-Server.', ['802.1X', 'RADIUS']), // Plan v17 K4
  f('sec.pki', 'sicherheit', 4, 'Zertifikate und HTTPS', 'Eigene Zertifizierungsstelle, Server-Zertifikate, HTTPS mit Schloss, verschlüsseltes DNS (DoH/DoT).', ['HTTPS', 'Zertifikate', 'CA', 'DoH', 'DoT']), // leyoNET 1.23
  f('sec.zutritt', 'sicherheit', 3, 'Zutritt und Badges', 'Badge-Leser, Rack-Schlösser, physische Sicherheit.', ['Zutritt', 'Badge', 'Schloss', 'Least Privilege', 'Physische Sicherheit']),
  f('infra.strom', 'infra', 3, 'Strom-Redundanz', 'A/B-Speisung, USV, Strombudget je PDU.', ['Strom', 'USV', 'Strombudget']),
  f('infra.kuehlung', 'infra', 4, 'Kühlung', 'Wärme, Kühler, Einhausung.', ['Kühlung', 'Wärme', 'Einhausung']),
  f('infra.buero', 'infra', 3, 'Bürotrakt', 'Arbeitsplätze, Datendosen, Servicedesk.', ['Büro', 'Datendose', 'Servicedesk', 'Gäste']),
  f('infra.wlan', 'infra', 3, 'WLAN mit Controller', 'Access Points an der Decke, WLAN-Controller, Funkabdeckung (Taste V).', ['WLAN', 'WLC', 'CAPWAP']), // Plan v14 C6
  f('net.bluetooth', 'netz', 3, 'Bluetooth', 'Geräte direkt koppeln (PIN), drucken und Dateien senden ohne Netz; BLE-Sensoren lesen.', ['Bluetooth', 'BLE', 'Funk']), // leyoNET 1.24
  f('svc.telefonie', 'dienste', 3, 'Telefonie und PoE', 'IP-Telefone mit Strom über das Kabel, Telefonanlage (SIP), QoS für Sprache.', ['Telefonie', 'PoE', 'QoS', 'SIP']), // Plan v14 C4
  f('infra.hausplan', 'infra', 3, 'Hausinstallation', 'Hausinstallationsplan: Dosen und AP-Punkte planen, Elektriker beauftragen, Messprotokoll.', ['Hausinstallation', 'Elektriker']), // Plan v14 C3b
  f('ops.tickets', 'betrieb', 2, 'Störungen und Tickets', 'Störungen im Betrieb, Ticketsystem.', ['Tickets']),
  f('ops.betrieb', 'betrieb', 3, 'Betrieb und SLA', 'Kundendienste bringen Geld, Ausfälle kosten.', ['Betrieb', 'Monitoring', 'Geld']),
  f('ops.vorfaelle', 'betrieb', 3, 'Physische Vorfälle', 'Brand, fremder USB-Stick, defekte Festplatte.', ['BadUSB', 'Brand', 'RAID']),
  f('ops.fehlersuche', 'betrieb', 3, 'Fehlersuche', 'Zufällig verteilte Fehler finden.', ['Fehlersuche']),
  f('ops.change', 'betrieb', 4, 'Changes', 'Geplante Umbauten im Wartungsfenster.', ['Change']),
  f('ops.portdefekt', 'betrieb', 4, 'Port-Defekte', 'CRC-Fehler, Duplex-Konflikt und flackernde Links an Switch-Ports.', ['Port-Defekt', 'CRC', 'Duplex']), // Plan v17 K1
  f('game.physik', 'spiel', 1, 'Kabelphysik', 'Kabel hängen durch und stossen an.'),
  f('game.stolperfalle', 'spiel', 2, 'Stolperfallen', 'Kabel im Gang kosten CHF 50 Busse.'),
  f('game.hinweise', 'spiel', 1, 'Hinweise', 'Taste für einen Tipp zum nächsten Ziel bzw. Fehler.'),
  f('game.abzeichen', 'spiel', 1, 'Abzeichen-Meldungen', 'Meldung, wenn ein neues Abzeichen verdient ist.'),
];
export const FEATURE_BY_ID = new Map(FEATURES.map((x) => [x.id, x]));
const BY_TAG = new Map(FEATURES.flatMap((x) => x.tags.map((t) => [t, x.id])));

/** Stoerungsarten -> Funktion (ausgeschaltet = diese Stoerung kommt nicht automatisch) */
export const FAULT_FEATURE = { fire: 'ops.vorfaelle', badusb: 'ops.vorfaelle', disk: 'ops.vorfaelle', pdu_fail: 'infra.strom',
  blackout: 'infra.strom', cooling_fail: 'infra.kuehlung', vlan: 'net.vlan', webOff: 'svc.web',
  poe_phone: 'svc.telefonie', voice_qos: 'svc.telefonie', ap_down: 'infra.wlan', guest_vlan: 'infra.wlan',
  port_crc: 'ops.portdefekt', port_duplex: 'ops.portdefekt', port_flap: 'ops.portdefekt' };

/** Eingeschaltete Funktionen eines Profils: { profile: 1..5 | 'eigene', custom: { id: bool } } -> Set */
export function enabledSet(p = {}) {
  const prof = p?.profile ?? DEFAULT_PROFILE;
  if (prof === 'eigene') {
    const c = p.custom ?? {};
    return new Set(FEATURES.filter((x) => (x.id in c ? c[x.id] === true : true)).map((x) => x.id));
  }
  const n = PROFILE_LEVELS.includes(prof) ? prof : DEFAULT_PROFILE;
  return new Set(FEATURES.filter((x) => x.level <= n).map((x) => x.id));
}

/**
 * Was gilt: Klasse (Lehrperson) vor eigener Wahl. cls: { profile, custom, fest } oder null.
 * -> { on: Set, fixed: Lehrperson hat festgelegt, source: 'klasse' | 'eigene' }
 */
export function effective(personal, cls = null) {
  if (cls && cls.fest) return { on: enabledSet(cls), fixed: true, source: 'klasse' };
  return { on: enabledSet(personal ?? (cls ? cls : {})), fixed: false, source: personal ? 'eigene' : cls ? 'klasse' : 'eigene' };
}

/** Funktionen, die ein Level braucht (aus seinen Tags) */
export function levelFeatures(level) {
  return [...new Set((level?.tags ?? []).map((t) => BY_TAG.get(t)).filter(Boolean))];
}

/** Ausgeschaltete Funktionen, die ein Level braucht ([] = spielbar). Sandbox und Demo sind immer offen. */
export function levelMissing(level, on) {
  if (level?.sandbox || level?.demo) return [];
  return levelFeatures(level).filter((id) => !on.has(id));
}

/** Profil pruefen und saeubern (Datei-Import, Server). Wirft bei Unsinn. */
export function cleanProfile(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('invalid:features');
  const profile = x.profile === 'eigene' ? 'eigene' : PROFILE_LEVELS.includes(Number(x.profile)) ? Number(x.profile) : null;
  if (profile === null) throw new Error('invalid:features');
  const out = { profile };
  if (profile === 'eigene') {
    const c = x.custom ?? {};
    if (typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length > 100) throw new Error('invalid:features');
    out.custom = Object.fromEntries(Object.entries(c).filter(([k, v]) => FEATURE_BY_ID.has(k) && typeof v === 'boolean'));
  }
  if (x.fest !== undefined) out.fest = x.fest === true;
  return out;
}

/** Datei zum Weitergeben (wie leyoNET «Funktionsdatei») */
export const FILE_FORMAT = 'leyonet-dc-features';
export function toFile(p) {
  const on = enabledSet(p);
  return JSON.stringify({ format: FILE_FORMAT, version: 1, profile: p.profile ?? DEFAULT_PROFILE,
    custom: Object.fromEntries(FEATURES.map((x) => [x.id, on.has(x.id)])) }, null, 2);
}
export function fromFile(text) {
  const j = JSON.parse(text);
  if (j?.format !== FILE_FORMAT) throw new Error('Keine Funktionsdatei von leyoNET DC.');
  return cleanProfile({ profile: j.profile, custom: j.custom });
}
