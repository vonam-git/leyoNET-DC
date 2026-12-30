// EmbeddedKern: das Spiel-Protokoll (LocalKern, docs/SCENARIO_API.md) auf dem echten leyoNET-Kern
// (vendor/leyonet/src/core, AGPL-3.0-or-later). Kabel, Link-LEDs, Ziele (inkl. Ping) und die
// Switch-Konsole (CLI) laufen im leyoNET-Simulationskern; Protokoll, Inventar und Katalog erbt
// EmbeddedKern von LocalKern.
//
// Abbildung Spiel -> leyoNET:
//   sw<n> (switch_24)  -> leyoNET 'switch' mit 24 Kupfer-Ports + 4 SFP-Einschueben
//                         Port 01..24 -> Index 0..23, 25..28 -> SFP-Slot (Index 24..27, Glasfaser
//                         braucht ein SFP-Modul), con -> Konsole (keine Netzverbindung),
//                         mgmt -> vorerst nicht verbindbar (leyoNET verwaltet in-band: interface vlan 1)
//   nb<n> (Notebook)   -> leyoNET 'notebook' (Port 01 = Ethernet), con = USB-Konsole (Konsolkabel)
//   cs<n> (Core-Switch)-> leyoNET 'l3switch' (24 + 4 SFP): VLANs, interface vlan N, ip routing, SSH
//   rt<n> (Router 1U)  -> leyoNET 'router', Port 01..04 = eth0..eth3; SSH moeglich (ip ssh)
//   fw<n> (Firewall)   -> leyoNET 'firewall', 01 WAN, 02 LAN, 03 DMZ, 04 OPT1 (ab Werk default deny,
//                         von innen erlaubt); SSH moeglich
//   pp<n> (Patchpanel) -> KEIN leyoNET-Geraet (passiv). Jede Dose fuehrt laut Szenario
//                         (`dosen: { 'pp1/07': { name, type, ip, mask } }`) zu einem Endgeraet;
//                         ein Kabel Switch <-> Dose wird zu Switch <-> Endgeraet. Dose ohne
//                         Endgeraet: Kabel liegt, aber kein Link (LED aus) - wie in echt.
import * as core from '../../vendor/leyonet/src/core/index.ts';
import { LocalKern } from './kern.js';
import { OVERHEAT_TICKS, PDU_KW, RECOVER_T, T_CRIT, T_SUPPLY as T_SUPPLY_ROOM, WATT, computeThermal, elecOf } from './thermal.js';
import { UEBERGABE, partnerGoal, verbundTopology } from './verbund.js';
import { nextHint, puzzleFixed, rollPuzzle } from './fehlersuche.js';
import { DOSE_ABSTAND, PREISE, apTarget, doseAnKanal, doseBuchsen, isAp, isSteig, kanaele, messung, neueDosenIds, offerte, panelPos, rollFault, routeLength, steigZiel } from './hausplan.js';
import { WLAN, signalAt } from './wlan.js';
import { leyoosAktion } from './leyoos-kern.js';

const SIM_BOOT_MS = 10_000; // wie leyoNET tasks.ts: Netz hochfahren (STP, DHCP, OSPF/BGP), dann die Aktion
const SIM_ACTION_MS = 15_000;
const CHANGE_GRACE = 2; // Plan v10 B4: so viele Takte nach dem Fenster gilt ein Change noch als planmaessig
/** Meldungen der Simulation im Geraetestil (wie leyoNET CliTerminal) */
function pingLine(code, p = {}) {
  switch (code) {
    case 'ping.reply': return `Reply from ${p.from}: bytes=${p.size} time=${p.time}ms TTL=${p.ttl}`;
    case 'ping.timeout': return 'Request timed out.';
    case 'ping.summary': return `Success rate is ${p.sent ? Math.round((Number(p.received) / Number(p.sent)) * 100) : 0} percent (${p.received}/${p.sent})`;
    case 'ping.noRoute': return '% Network unreachable (no route)';
    case 'ping.hostUnreachable': case 'ping.gatewayUnreachable': return '% Host unreachable (no ARP reply)';
    case 'ping.ttlExpired': return `TTL expired in transit (from ${p.from})`;
    case 'ping.hostUnreachableFrom': case 'ping.netUnreachableFrom': return `Destination unreachable (from ${p.from})`;
    default: return code.startsWith('ping.') && !code.startsWith('ping.start') ? `% ${code}` : null;
  }
}
const SWITCH_PORTS = 24;
const SWITCH_SFP = 4;
const val = (r) => {
  if (!r.ok) throw new Error(`leyoNET: ${r.error.code} ${JSON.stringify(r.error.params ?? {})}`);
  return r.value;
};

/** Geraete mit Netzteil, die erst mit Stromkabel laufen (Anschluesse im Kern sonst shutdown) */
const NET_POWER = /^(sw|cs|rt|fw|srv|isp|wc)/; // Plan v14 C6: WLAN-Controller mit Netzteil
/** Plan v10 N1: Provider-Netz hinter dem Uebergabepunkt (ONT). Kundenanschluss LAN1 = 203.0.113.0/30 (Provider .1, Kunde .2),
 *  LAN2 = 203.0.113.4/30; dahinter (unsichtbar) das «Internet» 198.51.100.0/24 mit einer Webseite. Kein Weg zurueck in
 *  private Netze - ohne NAT am Kunden-Router kommt keine Antwort an.
 *  Plan v10 N4: jeder weitere ONT (zweiter Standort) bekommt den naechsten /29 (isp2: LAN1 203.0.113.8/30, LAN2 .12/30)
 *  und haengt am selben Provider-Netz (198.51.100.2, .3 ...). */
export const ispLines = (k) => [0, 4].map((o) => ({ ip: `203.0.113.${8 * k + o + 1}`, mask: '255.255.255.252', customer: `203.0.113.${8 * k + o + 2}` }));
export const INTERNET = {
  lines: ispLines(0),
  net: { ip: '198.51.100.1', mask: '255.255.255.0' },
  sites: [{ name: 'web', ip: '198.51.100.10', page: '<h1>Willkommen im Internet</h1><p>Diese Seite liegt beim Provider (198.51.100.10). Wenn du sie siehst, funktionieren Route und NAT.</p>' }],
  // Plan v10 N2: Resolver des Providers (Forwarder fuer eigene DNS-Server, oder direkt am Notebook)
  dns: { name: 'dns', ip: '198.51.100.53', records: [{ name: 'www.provider.example', type: 'A', value: '198.51.100.10', ttl: 3600 }] },
};
// Plan v5 F: Abwehr am Rechner (leyoNET-Kern) und Texte der Waechter-Warnungen
const PROTECT = ['arpGuard', 'synCookies', 'syslogServer'];
/** Plan v7: Busse je Kabel, das im Gang auf dem Boden liegt (Stolperfalle, Arbeitssicherheit) */
export const TRIP_FINE = 50;
// Stoerungen als Tickets (Plan v5 I): Art, Name, Praemie (CHF) beim Loesen
/** IPv4-Adresse im Netz «a.b.c.d/n»? */
function inNet(ip, cidr) {
  const num = (x) => x.split('.').reduce((n, o) => n * 256 + Number(o), 0);
  const [net, p] = cidr.split('/');
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip ?? '')) return false;
  const mask = p === '0' ? 0 : (0xffffffff << (32 - Number(p))) >>> 0;
  return ((num(ip) & mask) >>> 0) === ((num(net) & mask) >>> 0);
}

/** Plan v13 B4: Mitarbeitende an den Bueroplaetzen (Tickets nennen Name und Platz; scenario.personen ueberschreibt) */
export const PERSONEN = { B1: 'Lea Brunner', B2: 'Jonas Keller', B3: 'Mia Huber', B4: 'Noah Frei', B5: 'Sara Graf', B6: 'Luca Steiner',
  S1: 'Elif Kaya', S2: 'Timo Baumann', S3: 'Nina Roth', K1: 'Besprechungsraum',
  // Plan v14 C3: Ostfluegel
  B7: 'Anna Meier', B8: 'David Weber', B9: 'Lara Schmid', B10: 'Elias Fischer', B11: 'Sofia Moser', B12: 'Nico Wyss',
  L1: 'Claudia Bachmann (Leitung)', E1: 'Empfang' };

export const FAULTS = {
  cable: { name: 'Kabel defekt', bonus: 150 },
  power: { name: 'Stromkabel herausgezogen', bonus: 100 },
  shutdown: { name: 'Port abgeschaltet', bonus: 200 },
  vlan: { name: 'Port im falschen VLAN', bonus: 200 }, // Plan v13 B4: nur in Levels mit Buerotrakt
  webOff: { name: 'Webdienst gestoppt', bonus: 120 },
  // Plan v5 H: physische Vorfaelle
  badusb: { name: 'Unbekannter USB-Stick', bonus: 200 },
  fire: { name: 'Brand im Rack', bonus: 250 },
  disk: { name: 'Festplatte defekt', bonus: 150 },
  // Plan v9: Strom - kommen im Betrieb, enden von selbst; Praemie nur, wenn kein Dienst ausgefallen ist (ueberbrueckt)
  pdu_fail: { name: 'Stromausfall PDU', bonus: 200 },
  blackout: { name: 'Netzausfall (Blackout)', bonus: 300 },
  // Plan v10 B1: ein Kuehler faellt aus (Kompressor), endet von selbst; Praemie nur ohne Ueberhitzung (N+1)
  cooling_fail: { name: 'Kühlung ausgefallen', bonus: 250 },
  // Plan v10 B2: Sicherung einer PDU hat wegen Ueberlast ausgeloest (kommt von selbst, nicht als Stoerung waehlbar)
  overload: { name: 'Überlast PDU', bonus: 100 },
  // Plan v10 B4: geplanter Change (Geraetetausch im Wartungsfenster), kommt aus scenario.betrieb.changes
  change: { name: 'Change', bonus: 300 },
  // Kollision 3: Kabel unter Zug - der Stecker rutscht im Betrieb nach ZUG_TICKS Takten heraus (nicht waehlbar)
  zug: { name: 'Stecker herausgerutscht', bonus: 80 },
  // Zutritt: ein Badge wurde nachts an einem Rack benutzt (scenario.zutritt.vorfall) - geloest, wenn der Badge gesperrt ist
  zutritt: { name: 'Unbekannter Zutritt', bonus: 200 },
  // Plan v14 C6: Stoerungen in Telefonie und WLAN (nur, wenn es Telefone, QoS, Access Points bzw. ein Gaeste-WLAN gibt)
  poe_phone: { name: 'Telefon dunkel', bonus: 150 },
  voice_qos: { name: 'Gespräch abgehackt', bonus: 200 },
  ap_down: { name: 'WLAN weg', bonus: 180 },
  guest_vlan: { name: 'Gäste sehen das Büro-Netz', bonus: 250 },
  // Plan v17 K1: Hardware-Stoerung an einem Switch-Port (leyoNET 1.22, NetInterface.fault)
  port_crc: { name: 'CRC-Fehler am Port', bonus: 200 },
  port_duplex: { name: 'Duplex-Konflikt', bonus: 220 },
  port_flap: { name: 'Link flackert', bonus: 200 },
};
/** Plan v17 K1: Stoerungsart -> Port-Defekt im Kern (crc = Rahmen kaputt, duplex = Teilverlust, flap = Link auf/ab alle 4 s) */
export const PORT_FAULT = { port_crc: 'crc', port_duplex: 'duplex', port_flap: 'flap' };

/** Plan v14 C6: Raeume im Buero (Tickets «WLAN im … weg») */
export const RAEUME = { B: 'Grossraumbüro', S: 'Servicedesk', K: 'Sitzungszimmer', gang: 'Gang', G: 'Gang Ost', V: 'Etagenverteiler',
  D: 'Druck/Kopie', L: 'Büro der Leitung', C: 'Grossraumbüro 2', E: 'Empfang' };
const GAST = /g(ä|ae|a)st|guest/i;

// Plan v14 C1: Ticketsystem - Prioritaet (P1 sofort ... P4 geplant) und Kategorie je Art
export const TICKET_PRIO = { fire: 1, blackout: 1, pdu_fail: 2, cooling_fail: 2, overload: 2, disk: 2, badusb: 2, zutritt: 2,
  cable: 3, power: 3, shutdown: 3, vlan: 3, webOff: 3, zug: 3, change: 4, poe_phone: 3, voice_qos: 3, ap_down: 2, guest_vlan: 2,
  port_crc: 3, port_duplex: 3, port_flap: 3 };
export const TICKET_CAT = { cable: 'netz', shutdown: 'netz', vlan: 'netz', webOff: 'dienste', power: 'strom', pdu_fail: 'strom',
  blackout: 'strom', overload: 'strom', zug: 'strom', cooling_fail: 'kuehlung', fire: 'sicherheit', badusb: 'sicherheit',
  zutritt: 'sicherheit', disk: 'hardware', change: 'change', poe_phone: 'strom', voice_qos: 'dienste', ap_down: 'netz',
  guest_vlan: 'sicherheit', port_crc: 'hardware', port_duplex: 'netz', port_flap: 'hardware' };
export const TICKET_NOTE_MAX = 500;
export const TICKET_NOTES = 20;
/** Abzug je Rueckfrage an die meldende Person (CHF, von der Praemie) */
export const ASK_COST = 30;
/** Zutritt: Uhrzeit eines Protokolleintrags (Betriebstakt -> Tageszeit, Takt 0 = 07:00, 1 Takt = 15 min) */
const accessTime = (n, night = false) => (night ? '02:14' : `${String(7 + Math.floor(n / 4)).padStart(2, '0')}:${String((n % 4) * 15).padStart(2, '0')}`);
const ZUG_TICKS = 3;
/** Plan v10 B4: Meldungen der TFTP-Uebertragung im Geraetestil */
function tftpLine(code, p = {}) {
  if (code === 'tftp.copied') return `!!\n${p.bytes} bytes copied in ${(Number(p.ms) / 1000).toFixed(3)} secs`;
  if (code === 'tftp.failed') return `%Error ${p.error === 'notFound' ? 'opening' : 'writing'} tftp://${p.server}/${p.file} (${{ timeout: 'Timed out', notFound: 'No such file or directory', accessViolation: 'Permission denied', noRoute: 'No route to host', diskFull: 'No space left on device' }[p.error] ?? 'Error'})`;
  return null;
}
const HOST_SERVICES = ['tftpServer', 'ntpServer', 'backupServer', 'flowCollector', 'metricsExporter', 'telemetryCollector']; // Plan v17 K3: NMS-Dienste
/** Plan v17 K3: so lange laeuft die Simulation fuer Ueberwachungs-Werte (Metrik-Abfrage alle 15 s, Telemetrie alle 10 s, IP SLA) */
const NMS_MS = 45_000;
const V6_ERR = { invalidIp6: 'keine gültige IPv6-Adresse (z. B. 2001:db8:10::80/64)', invalidPrefix6: 'Präfixlänge fehlt oder ist ungültig (z. B. /64)',
  invalidGateway6: 'ungültiges Gateway (IPv6-Adresse des Routers)', invalidDns6: 'ungültiger DNS-Server (IPv6-Adresse)' };
const DNS_ERR = { serviceDisabled: 'zuerst den DNS-Server einschalten', invalidIp: 'keine gültige IP-Adresse', duplicateRecord: 'diesen Eintrag gibt es schon',
  invalidDnsName: 'ungültiger Name (Buchstaben, Ziffern, Punkte, Bindestriche)', invalidAaaa: 'keine gültige IPv6-Adresse', unknownRecord: 'Eintrag nicht gefunden' };
/** Abschnitt|Zeile einer Konfiguration (ohne Kommentare), um eine zurueckgespielte Konfiguration zu vergleichen */
const configPairs = (lines) => {
  let sec = '';
  const out = [];
  for (const l of lines) {
    if (!l.trim() || l.startsWith('!') || l === 'end') continue;
    if (!l.startsWith(' ')) sec = l;
    out.push(`${sec}|${l.trim()}`);
  }
  return out;
};
/** Plan v9: so viele Betriebstakte dauert ein Stromausfall (Elektriker / Netz zurueck) */
export const OUTAGE_TICKS = { pdu_fail: 3, blackout: 2, cooling_fail: 3 };
export const CO2_ITEM = 'co2-loescher';
export const DISK_ITEM = 'disk-2tb';
const SLA_GRACE = 2; // Betrieb (Plan v5 J): so viele Takte darf ein Dienst ausfallen, danach SLA-Strafe

// Live-Angriffe (Plan v5 F/G): STRIDE-Kategorie, Name und Abwehr-Hinweis fuer die Anzeige
export const ATTACKS = {
  arpSpoof: { stride: 'S', name: 'ARP-Spoofing', defense: 'ARP-Wächter auf den Notebooks einschalten (Notebook → Sicherheit)' },
  dhcpRogue: { stride: 'T', name: 'Falscher DHCP-Server', defense: 'Am Switch: ip dhcp snooping, Router-Port trust, übrige Ports switchport port-security' },
  portScan: { stride: 'I', name: 'Portscan', defense: 'Nur nötige Dienste offen lassen (Webserver: Port 80)' },
  synFlood: { stride: 'D', name: 'SYN-Flood (DoS)', defense: 'SYN-Cookies auf dem Webserver einschalten (Server → Sicherheit)' },
  sshGuess: { stride: 'E', name: 'SSH-Passwort raten', defense: 'Langes Passwort am Router/Switch (username … password …) oder SSH aus' },
};
const ALERT_TEXT = {
  arpChange: 'ARP: Die MAC-Adresse einer bekannten IP hat gewechselt (ARP-Spoofing?)',
  arpBlocked: 'ARP-Wächter: gefälschte ARP-Angabe abgewiesen',
  arpFlood: 'ARP: viele ungefragte ARP-Angaben (ARP-Spoofing)',
  arpRejected: 'ARP-Wächter: falsche ARP-Angabe nicht übernommen',
  synFlood: 'SYN-Flood: viele halb offene Verbindungen (DoS)',
  portScan: 'Portscan: ein Gerät probiert viele Ports durch',
};
/** Ping-Ziel, das der Spieler selbst ausfuehren kann (vom Notebook aus), nicht noPing und nicht von festen PCs */
const needsPing = (c) => c?.type === 'ping' && /^(nb|pc)\d+$/i.test(String(c.from ?? '')); // Plan v13 B3: auch vom Arbeitsplatz-PC
const pingKey = (from, to) => `${String(from).toLowerCase()}>${String(to).toLowerCase()}`;
/** Webseiten-Ziel vom Notebook: zaehlt erst, wenn die Seite im Browser (oder mit curl) wirklich geoeffnet wurde */
const needsBrowse = (c) => c?.type === 'http' && /^(nb|pc)\d+$/i.test(String(c.from ?? ''));
/** http://192.168.1.80:80/index.html -> http://192.168.1.80/ (gleiche Seite, gleicher Schluessel) */
function urlKey(from, url) {
  let u = String(url ?? '').trim();
  if (!/^[a-z]+:\/\//i.test(u)) u = `http://${u}`;
  try {
    const x = new URL(u);
    const path = x.pathname === '/index.html' ? '/' : x.pathname;
    return `${String(from).toLowerCase()}>${x.protocol}//${x.hostname.toLowerCase()}${x.port && x.port !== '80' ? `:${x.port}` : ''}${path}`;
  } catch { return `${String(from).toLowerCase()}>${u.toLowerCase()}`; }
}

/** Ablauf des Seitenabrufs (leyoNET HttpClient-Schritte) auf Deutsch - wie leyoNET de.json «console.browser.*» */
const BROWSER_TEXT = {
  'browser.resolve': 'DNS: Frage den DNS-Server nach der Adresse von «{host}» …',
  'browser.resolved': 'DNS: «{host}» hat die Adresse {ip} (Antwort von {server}).',
  'browser.resolvedCached': 'DNS: «{host}» hat die Adresse {ip} (aus dem eigenen DNS-Cache).',
  'browser.connect': 'TCP: Baue Verbindung zu {ip}:{port} auf (SYN) …',
  'browser.connected': 'TCP: Verbindung steht (SYN, SYN-ACK, ACK), eigener Port {localPort}.',
  'browser.request': 'HTTP: Sende «GET {path}» an {host}.',
  'browser.response': 'HTTP: Antwort {status} {reason}, {size} Zeichen Inhalt.',
  'browser.closed': 'TCP: Verbindung abgebaut (FIN).',
  'browser.incomplete': 'HTTP: Der Server hat die Verbindung ohne vollständige Antwort geschlossen.',
  'browser.noAddress': 'Dieses Gerät hat keine Adresse oder keine Route zum Ziel.',
  'browser.invalidUrl': '«{url}» ist keine gültige Adresse. Beispiel: 192.168.1.80/index.html',
  'browser.httpsUnsupported': 'HTTPS (Verschlüsselung) wird nicht simuliert. Verwende http://',
  // leyoNET 1.23: HTTPS mit Zertifikat (Nachtsitzung 2026-12-23)
  'browser.tls': 'TLS: {host} zeigt sein Zertifikat vor – prüfe die Vertrauenskette …',
  'browser.ocsp': 'TLS: frage per OCSP, ob Zertifikat {serial} widerrufen ist …',
  'browser.secure': 'TLS: Zertifikat für {subject} gültig und vertraut – Verbindung ist sicher (Schloss).',
  'browser.cert.none': 'TLS: {host} hat kein gültiges Zertifikat vorgezeigt. Abgebrochen.',
  'browser.cert.untrusted': 'TLS-Warnung: Das Zertifikat für {host} stammt von einer CA ({issuer}), der dieses Gerät nicht vertraut.',
  'browser.cert.expired': 'TLS-Warnung: Das Zertifikat für {host} ist abgelaufen.',
  'browser.cert.notYet': 'TLS-Warnung: Das Zertifikat für {host} ist noch nicht gültig.',
  'browser.cert.nameMismatch': 'TLS-Warnung: Das Zertifikat passt nicht zum Namen {host}.',
  'browser.cert.revoked': 'TLS-Warnung: Das Zertifikat für {host} wurde widerrufen (OCSP: revoked).',
  'browser.dns.invalidName': 'DNS: «{host}» ist kein gültiger Name.',
  'browser.dns.noDnsServer': 'DNS: Kein DNS-Server eingetragen, «{host}» kann nicht aufgelöst werden.',
  'browser.dns.nxdomain': 'DNS: Der Server {server} kennt «{host}» nicht.',
  'browser.dns.timeout': 'DNS: Der Server {server} antwortet nicht.',
  'browser.dns.servfail': 'DNS: Der Server {server} konnte «{host}» nicht auflösen (SERVFAIL).',
  'browser.dns.noRoute': 'DNS: Keine Route zum DNS-Server {server}.',
  'browser.dns.hostUnreachable': 'DNS: DNS-Server {server} nicht erreichbar (keine ARP-Antwort).',
  'browser.dns.gatewayUnreachable': 'DNS: Standardgateway antwortet nicht; DNS-Server {server} nicht erreichbar.',
  'browser.tcp.refused': 'TCP: {ip}:{port} hat die Verbindung abgewiesen (RST). Läuft dort ein Webserver?',
  'browser.tcp.timeout': 'TCP: Keine Bestätigung von {ip} trotz Wiederholungen; Verbindung abgebrochen.',
  'browser.tcp.reset': 'TCP: Die Verbindung wurde von {ip} zurückgesetzt.',
  'browser.tcp.noRoute': 'TCP: Keine Route zu {ip}.',
  'browser.tcp.hostUnreachable': 'TCP: {ip} nicht erreichbar (keine ARP-Antwort).',
  'browser.tcp.gatewayUnreachable': 'TCP: Standardgateway antwortet nicht; {ip} nicht erreichbar.',
};
/** leyoNET 1.23: Konsolen-Ausgaben der Namensaufloesung (nslookup, DoH/DoT, TLS) - Texte wie im leyoNET-Kern (de.json) */
const CONSOLE_TEXT = {
  'cmd.usage.ble': 'Syntax: ble list · ble read <Sensor> · ble notify <Sensor>', 'ble.reading': '{sensor}: Temperatur {temperature}, Batterie {battery}',
  'ble.noSensor': 'Kein verbundener BLE-Sensor «{sensor}» (im Reiter «Bluetooth» verbinden).', 'ble.notify.on': 'Benachrichtigungen von {sensor} abonniert (Notify).',
  'ble.list': 'BLE-Sensoren verbunden: {peers}', 'ble.list.empty': 'Kein BLE-Sensor verbunden (Reiter «Bluetooth» → Sensoren).',
  'ble.cli.on': 'Bluetooth LE eingeschaltet.', 'ble.cli.off': 'Bluetooth LE ausgeschaltet.',
  'cmd.usage.nslookup': 'Syntax: nslookup <Name> [DNS-Server]', 'cmd.usage.doh': 'Syntax: doh <DNS-Server> <Name>', 'cmd.usage.dot': 'Syntax: dot <DNS-Server> <Name>',
  'nslookup.server': 'Server: {server}', 'nslookup.answer': 'Name: {name}   Adresse: {ip}', 'nslookup.nxdomain': '*** {server} kennt «{name}» nicht (NXDOMAIN).',
  'nslookup.failed': '*** Keine Antwort von {server} für «{name}».', 'nslookup.noServer': 'Kein DNS-Server eingetragen.',
  'nslookup.badServer': '«{server}» ist keine IP-Adresse eines DNS-Servers.', 'nslookup.nonAuthoritative': 'Nicht autorisierende Antwort (weitergeleitet oder aus dem Cache des Servers):',
  'nslookup.nodata': '*** {server} kennt «{name}», hat aber keinen Eintrag vom Typ {type}.', 'nslookup.servfail': '*** {server} konnte «{name}» nicht auflösen (SERVFAIL).',
  'nslookup.cname': '{name}   Alias für {value}', 'nslookup.aliases': 'Aliase: {names}', 'nslookup.reverse': 'Rückwärtsauflösung: {address} → {name}',
  'doh.connecting': 'Frage {name} verschlüsselt bei {server} an (DoH, TLS auf 443) …', 'dot.connecting': 'Frage {name} verschlüsselt bei {server} an (DoT, TLS auf 853) …',
  'doh.answer': '{name} → {value} (verschlüsselt über DoH)', 'dot.answer': '{name} → {value} (verschlüsselt über DoT)',
  'doh.nxdomain': '{name} ist unbekannt (NXDOMAIN).', 'dot.nxdomain': '{name} ist unbekannt (NXDOMAIN).',
  'doh.servfail': 'Keine Antwort für {name} (Serverfehler).', 'dot.servfail': 'Keine Antwort für {name} (Serverfehler).',
  'doh.noHost': 'DoH-Server {target} nicht erreichbar.', 'dot.noHost': 'DoT-Server {target} nicht erreichbar.',
  'doh.off': '{target} bietet kein DNS over HTTPS an (Dienst aus).', 'dot.off': '{target} bietet kein DNS over TLS an (Dienst aus).',
  'encdns.secure': 'TLS: Zertifikat von {server} geprüft ({subject}) – Verbindung ist sicher.',
  'encdns.cert.none': 'TLS: {server} hat kein gültiges Zertifikat vorgezeigt. Abgebrochen.',
  'encdns.cert.untrusted': 'TLS-Warnung: Das Zertifikat von {server} stammt von einer nicht vertrauten CA. Abgebrochen.',
  'encdns.cert.expired': 'TLS-Warnung: Das Zertifikat von {server} ist abgelaufen. Abgebrochen.',
  'encdns.cert.notYet': 'TLS-Warnung: Das Zertifikat von {server} ist noch nicht gültig. Abgebrochen.',
  'encdns.cert.nameMismatch': 'TLS-Warnung: Das Zertifikat von {server} passt nicht zum Namen. Abgebrochen.',
  'encdns.cert.revoked': 'TLS-Warnung: Das Zertifikat von {server} wurde widerrufen (OCSP). Abgebrochen.',
  'ocsp.asking': 'OCSP: frage CA {target} nach Zertifikat {serial} …', 'ocsp.good': 'OCSP: Zertifikat {serial} ist gültig (good).',
  'ocsp.revoked': 'OCSP: Zertifikat {serial} ist widerrufen (revoked).',
};
function consoleLine(code, p = {}) {
  const t = CONSOLE_TEXT[code];
  if (!t) return /served$|^cmd\.echo$/.test(code) ? null : `[${code}]`;
  return t.replace(/\{(\w+)\}/g, (m, k) => (p[k] ?? m));
}

/** leyoNET 1.24: Bluetooth-Gruende als Satz */
function btWhy(code) {
  return { btOff: 'Bluetooth ist auf einem der beiden Geräte aus.', bluetoothOff: 'Bluetooth ist auf einem der beiden Geräte aus.',
    btNotPaired: 'Die Geräte sind nicht gekoppelt.', bluetoothPinMismatch: 'Falsche PIN – die PIN steht am Gerät (beim Drucker im Display).',
    outOfRange: 'Ausser Reichweite: Bluetooth reicht nur etwa 7 m.', bluetoothSameDevice: 'Ein Gerät kann sich nicht mit sich selbst koppeln.',
    bluetoothUnsupported: 'Dieses Gerät kann kein Bluetooth.' }[code] ?? `nicht möglich (${code})`;
}

/** leyoNET 1.23: Pruefung der WLAN-Profile als Satz */
const WLC_ISSUE = { invalidPassword: 'Personal (WPA2/WPA3) braucht einen Schlüssel mit 8–63 Zeichen; offen und Enterprise haben keinen.',
  invalidRadius: 'Enterprise braucht die IP-Adresse des RADIUS-Servers (z.B. 192.168.10.80); die anderen Verfahren keine.', invalidSecurity: 'unbekanntes Sicherheitsverfahren',
  duplicateSsid: 'Diese SSID gibt es schon in einem anderen Profil.', duplicateWlanId: 'Diese WLAN-ID ist doppelt.', duplicateProfileName: 'Dieser Profilname ist doppelt.' };

/** leyoNET-Fehlercodes der Zertifikate als Satz */
function certError(code) {
  return { caUnsupported: 'nur ein Server kann Zertifizierungsstelle sein', noCa: 'zuerst die Zertifizierungsstelle (CA) einschalten',
    certSubjectInvalid: 'Name fehlt oder ist zu lang (z.B. www.firma.example oder die IP-Adresse des Servers)',
    certValidityInvalid: 'Gültigkeit 1 bis 3650 Tage', tooManyCerts: 'zu viele Zertifikate auf dieser CA', unknownSerial: 'diese Seriennummer gibt es nicht',
    notAComputer: 'nur auf einem Rechner', tooManyTrusted: 'zu viele vertrauenswürdige CAs' }[code] ?? `nicht möglich (${code})`;
}

function browserLine(code, p = {}) {
  const t = BROWSER_TEXT[code];
  if (!t) return code.startsWith('browser.image') ? null : `% ${code}`;
  return t.replace(/\{(\w+)\}/g, (m, k) => (p[k] ?? m));
}

export class EmbeddedKern extends LocalKern {
  constructor({ manifest, scenario, kit = null }) {
    super({ manifest, scenario, kit });
    this.t = core.emptyTopology();
    // Plan v10 N3: IPv6-Level schalten den Doppelbetrieb ein (IPv4 + IPv6); alle anderen bleiben reines IPv4
    if (scenario?.ip_modus === 'dual' || scenario?.ip_modus === 'ipv6') this.t = val(core.setIpMode(this.t, scenario.ip_modus));
    this.coreId = new Map(); // Kern-ID (sw1) -> leyoNET-Geraete-ID (d1)
    this.dosen = new Map(); // 'pp1/07' -> leyoNET-ID des Endgeraets hinter der Dose
    this.sessions = new Map(); // Konsole: Sitzungs-ID -> { session, device }
    this.sshLogins = new Set(); // Kern-IDs, auf die ein SSH-Login gelungen ist (Zieltyp ssh_login)
    // Gelungene Pings vom Notebook: 'nb1>192.168.1.2', 'nb1>nb2' (Ziel per IP und per Geraetename). Ein Ping-Ziel
    // von einem Notebook zaehlt erst, wenn der Ping auch wirklich ausgefuehrt wurde (sonst nur «bereit»).
    this.pings = new Set();
    // Plan v5 I/J: Tickets (Stoerungen) und Betrieb (Kundendienste bringen pro Takt Geld)
    this.tickets = [];
    // Plan v7 Stolperfalle: gemeldete Kabel im Gang (Link-IDs) und schon gebuesste (je Link einmal)
    this.trips = [];
    this.tripFined = new Set();
    this.tripFines = 0;
    // Plan v8: Stolperfalle beobachtet? on = jetzt, watched = je eingeschaltet, off = je ausgeschaltet (Abzeichen «sauber»)
    this.tripState = { on: false, watched: false, off: false };
    // Plan v5 H: Stick auf dem Tisch (null | { state: 'liegt'|'gemeldet'|'eingesteckt', nb }), Braende (Geraet -> true),
    // abgebrannte Geraete (nicht mehr einschaltbar, Ausbau = Schrott), RAID 1 je Server ['ok'|'defekt', ...]
    this.usb = null;
    this.fires = new Set();
    this.alarmSeen = new Set(); // Plan v17 K3: Server, deren Metrik-Alarm schon einmal ausgeloest hat (Ziel «alarm»)
    this.broken = new Set();
    this.disks = new Map();
    this.compromised = new Set();
    this.racksec = {}; // Zutritt: { rack_8: { front: true (offen), rear: true, locked: false } }
    this.zutritt = this.scenario?.zutritt ? { badges: (this.scenario.zutritt.badges ?? []).map((b) => ({ active: true, ...structuredClone(b) })), log: [] } : null;
    this.outages = []; // Plan v9: Stromausfaelle { kind: 'pdu_fail'|'blackout'|'cooling_fail', target, until (Betriebstakt) }
    // Plan v10 B1: Ueberhitzung - Takte ueber T_CRIT je Rack, abgeschaltete Racks (Geraete aus, bis kuehl genug)
    this.hotTicks = new Map();
    this.overheated = new Set();
    this.puzzle = null; // Plan v9: Fehlersuche { seed, faults: [{ kind, t, shown }], hints: [Text] }
    this.hintsUsed = 0;
    this.betrieb = scenario?.betrieb ? { ticks: 0, income: 0, penalty: 0, bonus: 0,
      services: scenario.betrieb.dienste.map((d) => ({ ...d, up: null, down: 0, upTicks: 0 })) } : null;
    // Strom: eingeschaltete Geraete (Kern-IDs). Notebooks per Einschaltknopf (Akku), Netzgeraete
    // (sw/cs/rt/fw) per Stromkabel PSU <-> PDU-Steckdose. Aus = alle Anschluesse im leyoNET-Kern shutdown.
    this.powered = new Set();
    this.hardwired = new Set(); // Netzgeraete, die im Level schon fest am Strom haengen (nicht in scenario.ohne_strom)
    this.savedShut = new Map(); // Kern-ID -> shutdown-Flags der Anschluesse vor dem Ausschalten
    this.sessionDev = new Map(); // Sitzungs-ID -> Kern-ID (Konsole endet, wenn das Geraet ausgeht)
    this.nextSession = 1;
    this.trunks = []; // { id, a: 'pp1', b: 'pp3', item } - Patchpanel <-> Patchpanel ueber die Gitterrinnen; Tischdose (Plan v4 D):
    // { id, a: 'td1', b: 'pp1', first: 9, ports: 8, desk: true } - Dose 1..8 <-> Patchpanel-Port 9..16
    this.calls = new Map(); // Plan v14 C4: letzter Anruf je Telefon (Anzeige)
    this.wifi = new Map(); // Plan v14 C6: Notebook -> { ssid, password } (WLAN-Profil des Geraets)
    this.measured = new Set(); // Plan v17 K6: defekte Ports, an denen mit dem Oszilloskop gemessen wurde (Ziel «gemessen»)
    this.printJobs = new Map(); // Plan v17 K5: Drucker -> [{ n, from, doc }] (angekommene Druckauftraege)
    this.panels = new Map(); // Plan v17 K5: Raum-Display -> Adresse der Seite, die es anzeigt
    this._panelCache = null;
    // Plan v14 C3b: Hausinstallationsplan - Leitungen Dose/AP-Punkt -> Patchpanel, gezogen vom Elektriker
    // (nur in Buero-Levels mit scenario.elektriker; sonst ist die Gebaeudeverkabelung vorgegeben und nur lesbar)
    const el = scenario?.elektriker;
    this.haus = { erlaubt: !!(el && scenario?.buero), fehler: !(el && el.fehler === false), entwurf: [], auftraege: [], ap: {}, n: 0,
      neu: [] }; // 2026-12-24: neue Doppeldosen { id, ids: [a, b], room, mitte, yaw, langs, status: plan|bestellt|gesetzt, order }
    this.stash = new Map(); // Plan v4 D: Geraetetyp -> [leyoNET-Geraet ...] ausgebaute Geraete behalten ihre Konfiguration
    this._x = 0;
    for (const d of this.manifest.json.devices) this._coreAdd(d);
    this._handyAdd(); // Plan v14 C6b: Smartphone, das man im Buero dabei hat
    const noPower = new Set(scenario?.ohne_strom ?? []);
    for (const id of this.coreId.keys()) {
      if (!NET_POWER.test(id)) continue;
      if (noPower.has(id)) this._setPower(id, false, true);
      else { this.hardwired.add(id); this.powered.add(id); }
    }
    for (const [ref, ep] of Object.entries(scenario?.dosen ?? {})) {
      const r = val(core.addDevice(this.t, ep.type ?? 'pc', ep.name, { x: (this._x += 120), y: 200 }));
      this.t = r.topology;
      if (ep.gateway || ep.dhcp) this.t = val(core.configureHost(this.t, r.id, { ip: ep.ip ?? '', mask: ep.mask ?? '', gateway: ep.gateway ?? '', dns: '', dhcp: !!ep.dhcp }));
      else if (ep.ip) this.t = val(core.setInterfaceAddress(this.t, r.id, 0, ep.ip, ep.mask ?? '255.255.255.0'));
      if (ep.web) this.t = val(core.setWebServerEnabled(this.t, r.id, true, [{ path: '/index.html', content: ep.web }]));
      if (ep.voip) this.t = val(core.setVoip(this.t, r.id, { ...ep.voip })); // Plan v17 K7: Telefon hinter der Dose (Strom per PoE vom Switch)
      this.dosen.set(ref, r.id);
    }
  }

  /** Plan v5 J: Szenario «laufendes Rechenzentrum» - nach Aufbau und Kabeln die Konfiguration (scenario.konfig: Absichten).
   *  Laeuft im Spiel und beim Nachspielen auf dem Server gleich, gehoert nicht ins Protokoll. */
  _setup() {
    const first = !this._setupDone;
    super._setup();
    if (!first) return;
    const ls = this.listeners; // noch kein Zustand gesendet: keine Deltas
    this.listeners = [];
    this._inSetup = true;
    for (const i of this.scenario?.konfig ?? []) {
      const r = this._handle(i, 0);
      if (r?.type === 'reject') console.warn('[kern] Konfig', i.action, i.device, r.reason);
    }
    this._inSetup = false;
    this.listeners = ls;
  }

  /** Ein Manifest-Geraet im leyoNET-Kern anlegen (Patchpanels/Server/PDUs: kein Kern-Geraet). */
  _coreAdd(d) {
    const pos = () => ({ x: (this._x += 120), y: d.id.startsWith('nb') ? 100 : 0 });
    let r = null;
    if (d.id.startsWith('sw')) {
      r = val(core.addDevice(this.t, 'switch', d.id, pos(), { ports: SWITCH_PORTS, sfpSlots: SWITCH_SFP }));
      // Plan v14 C4: PoE+-Switch (IEEE 802.3at) mit Budget aus dem Katalog
      if (String(d.type).startsWith('poeswitch')) r = { ...r, topology: val(core.setPoe(r.topology, r.id, { standard: 'at', budget: d.poe ?? 370 })) };
    } else if (d.id.startsWith('ph')) {
      // Plan v14 C4: IP-Telefon (leyoNET 'ipphone'): Strom nur per PoE ueber Port 01; Konferenztelefon Klasse 3
      r = val(core.addDevice(this.t, 'ipphone', d.id, pos()));
      if (/^conf_/.test(d.node)) r = { ...r, topology: val(core.setPoeClass(r.topology, r.id, 3)) };
    } else if (d.id.startsWith('ap')) {
      // Plan v14 C6: Access Point, vom WLAN-Controller verwaltet (CAPWAP), Strom nur per PoE (Klasse 4)
      r = val(core.addDevice(this.t, 'accesspoint', d.id, pos()));
      let t = val(core.setApMode(r.topology, r.id, { mode: 'managed' }));
      t = val(core.setPowerSource(t, r.id, 'poe'));
      r = { ...r, topology: t };
    } else if (d.id.startsWith('wc')) {
      r = val(core.addDevice(this.t, 'wlc', d.id, pos(), { ports: 4 })); // Plan v14 C6: WLAN-Controller (MGMT = eth0)
    } else if (d.id.startsWith('cs')) {
      // Core-Switch = leyoNET 'l3switch': VLAN-Routing (ip routing, interface vlan N) und SSH
      r = val(core.addDevice(this.t, 'l3switch', d.id, pos(), { ports: SWITCH_PORTS, sfpSlots: SWITCH_SFP }));
    } else if (d.id.startsWith('nb')) {
      r = val(core.addDevice(this.t, 'notebook', d.id, pos()));
      // Notebooks starten AUS: Netzwerkanschluss im Kern abgeschaltet, bis jemand sie einschaltet
      r.topology = val(core.setInterfaceShutdown(r.topology, r.id, 0, true));
    } else if (/^(pr|tb|dp)\d/.test(d.id)) {
      // Plan v17 K5: Drucker (leyoNET 'printer', Kabel), Tablet (WLAN-Client wie das Handy: Kern-Typ 'smartphone', seit
      // leyoNET 1.23 darf es ins WLAN), Raum-Display ('display', Kabel). Strom aus Steckdose/Akku: immer an
      r = val(core.addDevice(this.t, { pr: 'printer', tb: 'smartphone', dp: 'display' }[d.id.slice(0, 2)], d.id, pos()));
      r.topology = val(core.configureHost(r.topology, r.id, { ip: '', mask: '', gateway: '', dns: '', dhcp: true })); // ab Werk: DHCP
      this.powered.add(d.id);
      this.hardwired.add(d.id);
    } else if (/^bs\d/.test(d.id)) {
      // 2026-12-24: BLE-Sensor (leyoNET 'sensor'): Knopfzelle, immer an; BLE ab Werk eingeschaltet (sendet Advertising), keine IP
      r = val(core.addDevice(this.t, 'sensor', d.id, pos()));
      r.topology = val(core.setBle(r.topology, r.id, { on: true }));
      this.powered.add(d.id);
      this.hardwired.add(d.id);
    } else if (d.id.startsWith('pc')) {
      // Plan v13 B3: Desktop-PC am Arbeitsplatz im Buero (leyoNET 'pc'), haengt am Strom der Steckdose: immer an
      r = val(core.addDevice(this.t, 'pc', d.id, pos()));
      this.powered.add(d.id);
      this.hardwired.add(d.id); // Plan v13 B4: Strom aus der Buerosteckdose, nicht von einer PDU (sonst schaltet _powerSync ihn ab)
    } else if (d.id.startsWith('rt')) {
      r = val(core.addDevice(this.t, 'router', d.id, pos(), { ports: 4 }));     // eth0..eth3
    } else if (d.id.startsWith('fw')) {
      r = val(core.addDevice(this.t, 'firewall', d.id, pos(), { ports: 4 }));   // WAN LAN DMZ OPT1
    } else if (d.id.startsWith('srv') && d.ports?.['01']) {
      // Plan v5 D: Server = leyoNET 'server' (eine Schnittstelle = NIC1): IP, Webserver, Load Balancer
      r = val(core.addDevice(this.t, 'server', d.id, pos()));
    }
    else if (d.id.startsWith('isp')) {
      // Plan v10 N1: Provider (leyoNET 'internet'): Anschluesse LAN1/LAN2 + eine unsichtbare Schnittstelle ins Internet
      r = val(core.addDevice(this.t, 'internet', d.id, pos(), { ports: 3 }));
      let t = r.topology;
      const k = this._isp ? this._isp.count : 0;
      ispLines(k).forEach((l, n) => { t = val(core.setInterfaceAddress(t, r.id, n, l.ip, l.mask)); });
      if (this._isp) {
        // weiterer Standort: am bestehenden Provider-Netz, Routen in beide Richtungen
        const own = `198.51.100.${1 + k}`;
        t = val(core.setInterfaceAddress(t, r.id, 2, own, INTERNET.net.mask));
        t = val(core.connect(t, this._isp.net, r.id, 'tp', { a: 2 + k, b: 2 })).topology;
        t = val(core.addStaticRoute(t, r.id, { network: '0.0.0.0', mask: '0.0.0.0', gateway: INTERNET.net.ip }));
        t = val(core.addStaticRoute(t, this._isp.first, { network: `203.0.113.${8 * k}`, mask: '255.255.255.248', gateway: own }));
        this._isp.count++;
        r = { ...r, topology: t };
        this.t = r.topology;
        this.coreId.set(d.id, r.id);
        return;
      }
      t = val(core.setInterfaceAddress(t, r.id, 2, INTERNET.net.ip, INTERNET.net.mask));
      // unsichtbarer Switch im Provider-Netz: Webseite und DNS-Resolver dahinter
      const hs = val(core.addDevice(t, 'switch', `${d.id}-net`, { x: (this._x += 120), y: -200 }, { ports: 8 }));
      t = val(core.connect(hs.topology, r.id, hs.id, 'tp', { a: 2, b: 0 })).topology;
      this._isp = { first: r.id, net: hs.id, count: 1 };
      const host = (name, ip, port) => {
        const h = val(core.addDevice(t, 'server', `${d.id}-${name}`, { x: (this._x += 120), y: -100 }));
        t = val(core.configureHost(h.topology, h.id, { ip, mask: INTERNET.net.mask, gateway: INTERNET.net.ip, dns: '', dhcp: false }));
        t = val(core.connect(t, hs.id, h.id, 'tp', { a: port, b: 0 })).topology;
        return h.id;
      };
      INTERNET.sites.forEach((site, k) => {
        const id = host(site.name, site.ip, 1 + k);
        t = val(core.setWebServerEnabled(t, id, true));
        t = val(core.saveWebFile(t, id, { path: '/index.html', content: site.page }));
      });
      const dnsId = host(INTERNET.dns.name, INTERNET.dns.ip, 7);
      t = val(core.setDnsServerEnabled(t, dnsId, true));
      for (const rec of INTERNET.dns.records) t = val(core.addDnsRecord(t, dnsId, rec));
      r = { ...r, topology: t };
    }
    if (!r) return; // Patchpanels passiv, PDU ohne Netz (alte Server-Vorlage ohne NIC-Port ebenso)
    this.t = r.topology;
    this.coreId.set(d.id, r.id);
  }

  /** Plan v3: gekaufte Geraete zur Laufzeit. Netzgeraete brauchen ein Stromkabel (powered = Szenario-Aufbau). */
  _onInstall(rows, { powered = false } = {}) {
    for (const d of rows) {
      this._coreAdd(d);
      this._restore(d);
      if (/^(kvm|srv|ups|ac)/.test(d.id) && !this.coreId.has(d.id)) { if (powered) { this.hardwired.add(d.id); this.powered.add(d.id); } continue; }
      if (!NET_POWER.test(d.id) || !this.coreId.has(d.id)) continue;
      if (powered) { this.hardwired.add(d.id); this.powered.add(d.id); } else this._setPower(d.id, false, true);
    }
    for (const d of rows) if (d.id.startsWith('ap')) this._apTrunk(d.id); // Plan v14 C6: Kabel aus der Decke
    if (rows.some((d) => (d.id.startsWith('nb') && this._dockOf(d.id)) || d.id.startsWith('ap'))) this._relink(); // Plan v13 B3: Notebook ins Dock gestellt
    if (rows.some((d) => /^(nb|ap)/.test(d.id))) this._wifiSync();
  }

  /** Plan v13 B3: Datenkabel ohne Kern-Verbindung neu pruefen (Notebook ins Dock gestellt bzw. herausgenommen) */
  _relink() {
    const cables = new Set(this.t.cables.map((c) => c.id));
    for (const l of this.links) if (l.coreCable && !cables.has(l.coreCable)) { l.coreCable = null; l.viaTrunk = null; }
    for (const l of this.links) if (!l.coreCable && !l.power && !l.console) this._applyLink(l);
  }

  _onUninstall(rows) {
    for (const d of rows) {
      this.fires.delete(d.id);
      this.disks.delete(d.id);
      const cid = this.coreId.get(d.id);
      if (this.broken.delete(d.id)) { // Schrott: Konfiguration ist weg (ein neues Geraet beginnt leer)
        if (cid) { const r = core.removeDevice(this.t, cid); if (r.ok) this.t = r.value; this.coreId.delete(d.id); }
        this.powered.delete(d.id); this.hardwired.delete(d.id); this.savedShut.delete(d.id);
        continue;
      }
      if (!cid) continue;
      this._stash(d, core.getDevice(this.t, cid));
      const r = core.removeDevice(this.t, cid);
      if (r.ok) this.t = r.value;
      this.coreId.delete(d.id);
      this.powered.delete(d.id);
      this.hardwired.delete(d.id);
      this.savedShut.delete(d.id);
      for (const [sid, dev] of this.sessionDev) if (dev === d.id) { this.sessions.delete(sid); this.sessionDev.delete(sid); }
    }
    for (const d of rows) if (d.id.startsWith('ap')) this.trunks = this.trunks.filter((t) => t.a !== d.id); // Plan v14 C6
    for (const d of rows) this.wifi.delete(d.id);
    if (rows.some((d) => /^(nb|ap)/.test(d.id))) this._relink(); // Kabel zum entfernten Notebook sind im Kern weg
    if (rows.some((d) => d.id.startsWith('ap'))) this._wifiSync();
  }

  // ---------- Plan v14 C6: WLAN ----------
  /** Vorgegebene AP-Montagepunkte eines Levels (scenario.gebaeude.ap: { B: 23 } = AP-B an Port 23 des Gebaeude-Panels) */
  _apMounts() {
    const g = this.scenario?.gebaeude;
    if (!g?.ap || !this.scenario?.buero) return;
    for (const [k, port] of Object.entries(g.ap)) this.haus.ap[k] = { panel: g.panel, port, line: null };
  }

  /** Feste Leitung Access Point -> Patchpanel-Port des Montagepunkts (wie eine Datendose, nur ohne Dose dazwischen) */
  _apTrunk(id) {
    const e = this.placed.find((p) => p.ids.includes(id));
    const k = e?.slot?.replace(/^slot_ap_/, '');
    const m = k && this.haus.ap[k];
    if (!m || this.trunks.some((t) => t.a === id)) return;
    this.trunks.push({ id: `T${this.nextId++}`, a: id, b: m.panel, first: m.port, ports: 1, building: true, ap: k, item: null, ...(m.line ? { haus: m.line } : {}) });
  }

  /** PoE-Strom eines gespeisten Geraets (Kern-ID); Bericht je Kern-Stand zwischengespeichert */
  _poeOn(cid) {
    if (this._poeT !== this.t) { this._poeT = this.t; this._poeRep = core.poeReport(this.t).devices; }
    return !!this._poeRep.get(cid)?.powered;
  }

  /** Plan v14 C6b: Handy (Kern: WLAN-Client wie ein Notebook, DHCP), kein Geraet im Raum - es ist dort, wo man steht */
  _handyAdd() {
    this.handy = null;
    if (!this.scenario?.buero) return;
    const r = val(core.addDevice(this.t, 'smartphone', 'hd1', { x: 0, y: 0 })); // seit leyoNET 1.23 ein echtes Smartphone
    this.t = val(core.configureHost(r.topology, r.id, { ip: '', mask: '', gateway: '', dns: '', dhcp: true }));
    this.coreId.set('hd1', r.id);
    this.powered.add('hd1');
    this.hardwired.add('hd1');
    this.handy = { pos: [4, 1.3, 1.2], room: 'gang', roam: [], n: 0 };
  }

  /** Ort (Position glTF, Raum) eines eingebauten Geraets */
  _where(id) {
    if (id === 'hd1') return this.handy ? { pos: this.handy.pos, room: this.handy.room } : null;
    const e = this.placed.find((p) => p.ids.includes(id));
    const sl = e?.slot && this.slots.get(e.slot);
    return sl?.pos ? { pos: sl.pos, room: sl.room ?? null } : null;
  }

  /** WLAN-Abdeckung der Buero-Raeume g.raeume (leer = alle): Rasterpunkte (1 m, 1.2 m hoch) mit Signal >= g.min_signal
   *  eines AP, der g.ssid (bzw. irgendein Netz) ausstrahlt -> { n, good, share } */
  _abdeckung(g) {
    const rooms = this.manifest.json.office?.rooms ?? {};
    const keys = Array.isArray(g.raeume) && g.raeume.length ? g.raeume : Object.keys(rooms);
    let n = 0;
    let good = 0;
    for (const k of keys) {
      const r = rooms[k];
      if (!r) continue;
      for (let x = r.x0 + 0.5; x < r.x1; x += 1) for (let z = r.z0 + 0.5; z < r.z1; z += 1) {
        n++;
        const ap = this._apsAt({ pos: [x, 1.2, z], room: k }).find((a) => (g.ssid ? a.ssids.includes(g.ssid) : a.ssids.length > 0));
        if (ap && ap.signal >= (g.min_signal ?? 40)) good++;
      }
    }
    return { n, good, share: n ? good / n : 0 };
  }

  /** Access Points mit Strom (PoE) und ihr Signal an einem Ort: [{ id, cid, signal, ssids }] staerkstes zuerst */
  _apsAt(where) {
    const poe = core.poeReport(this.t).devices;
    const out = [];
    for (const d of this.manifest.json.devices) {
      if (!d.id.startsWith('ap')) continue;
      const cid = this.coreId.get(d.id);
      const w = this._where(d.id);
      if (!cid || !w || !poe.get(cid)?.powered) continue;
      const ap = core.getDevice(this.t, cid);
      const served = core.servedWlans(this.t, ap);
      out.push({ id: d.id, cid, signal: signalAt(w.pos, w.room, where.pos, where.room), ssids: served.map((x) => x.ssid),
        sec: Object.fromEntries(served.map((x) => [x.ssid, core.wlanSecurity(x)])) }); // leyoNET 1.23: WPA3/Enterprise
    }
    return out.sort((a, b) => b.signal - a.signal || a.id.localeCompare(b.id));
  }

  /** Funkverbindungen der Notebooks neu bestimmen: staerkster AP, der die SSID ausstrahlt (Kabel hat Vorrang) */
  _wifiSync() {
    for (const [nb, cfg] of this.wifi) {
      const id = this.coreId.get(nb);
      if (!id) continue;
      const mine = this.t.cables.filter((c) => c.a.device === id || c.b.device === id);
      const radio = mine.find((c) => c.medium === 'wireless');
      const wired = mine.some((c) => c.medium !== 'wireless');
      const where = this._where(nb);
      const cands = cfg.ssid && !wired && where ? this._apsAt(where).filter((a) => a.signal >= WLAN.min && a.ssids.includes(cfg.ssid)) : [];
      const peer = radio && (radio.a.device === id ? radio.b.device : radio.a.device);
      // Plan v14 C6b: Roaming mit Hysterese - der Client bleibt beim AP, bis ein anderer deutlich besser ist (wie echte Clients)
      const cur = peer && cands.find((a) => a.cid === peer);
      const best = cur && cur.signal >= WLAN.roam && !(cands[0].signal >= cur.signal + WLAN.hyst) ? cur : cands[0] ?? null;
      if (radio && peer === best?.cid) continue;
      if (nb === 'hd1' && this.handy && best && radio) {
        const from = [...this.coreId].find(([, c]) => c === peer)?.[0] ?? '?';
        this.handy.roam = [...this.handy.roam, { n: ++this.handy.n, from, to: best.id, signal: best.signal, room: this.handy.room }].slice(-8);
      }
      if (radio) this.t = val(core.removeCable(this.t, radio.id));
      if (!best) continue;
      let t = this.t;
      for (const [dev, w] of [[id, where], [best.cid, this._where(best.id)]]) t = val(core.moveDevice(t, dev, { x: w.pos[0] * WLAN.corePx, y: w.pos[2] * WLAN.corePx }));
      const r = core.connect(t, id, best.cid, 'wireless');
      if (r.ok) this.t = r.value.topology;
    }
  }

  /** Plan v17 K5: Adresse eines Endgeraets - fest eingetragen oder per DHCP bezogen (laufende Simulation) */
  _hostIp(id) {
    const d = this._dev(id);
    if (!d) return '';
    if (!d.dhcp) return d.interfaces[0]?.ip ?? '';
    return this._liveSim().getDeviceState(d.id)?.address?.ip ?? '';
  }

  /** Plan v17 K5: Raum-Display - eingestellte Seite und ob sie geladen wird (je Stand des Netzes einmal gerechnet) */
  _panelState(id) {
    const url = this.panels.get(id) ?? '';
    if (!url) return { url: '', ok: false, ip: this._hostIp(id) };
    const key = `${this.rev}|${id}|${url}`;
    if (this._panelCache?.key !== key) {
      const r = core.evaluateGoal(this._simT(), { id: 'panel', text: '', check: { type: 'http', from: id, url } });
      this._panelCache = { key, ok: !!r.passed, reason: r.reason?.code ?? '' };
    }
    return { url, ok: this._panelCache.ok, reason: this._panelCache.reason, ip: this._hostIp(id) };
  }

  /** Anzeige: WLAN eines Notebooks (Profil, verbundener AP, Signal, Netze in Reichweite) */
  _wifiInfo(nb) {
    const id = this.coreId.get(nb);
    const cfg = this.wifi.get(nb) ?? null;
    const where = this._where(nb);
    const aps = where ? this._apsAt(where).filter((a) => a.signal >= WLAN.min) : [];
    const radio = id && this.t.cables.find((c) => c.medium === 'wireless' && (c.a.device === id || c.b.device === id));
    const peer = radio && (radio.a.device === id ? radio.b.device : radio.a.device);
    const up = !!radio && core.linkUpAt(this.t, { device: id, iface: 0 }); // falscher Schluessel: Funkstrecke, aber kein Link
    const ap = peer && up ? aps.find((a) => a.cid === peer) : null;
    const nets = [...new Set(aps.flatMap((a) => a.ssids))].map((ssid) => ({ ssid, signal: Math.max(...aps.filter((a) => a.ssids.includes(ssid)).map((a) => a.signal)),
      security: aps.find((a) => a.ssids.includes(ssid))?.sec?.[ssid] ?? 'wpa2' }));
    const cur = peer && aps.find((a) => a.cid === peer); // Signal am aktuellen Ort (Handy unterwegs)
    const why = radio && !up ? core.linkStatus(this.t, radio).reason ?? null : null; // wrongPassword | radiusReject | outOfRange ...
    return { ssid: cfg?.ssid ?? '', saved: !!cfg?.password, user: cfg?.user ?? '', ap: ap ? { id: ap.id, signal: cur?.signal ?? ap.signal } : null, nets, wrongKey: !!radio && !up && !!peer,
      why, security: nets.find((n) => n.ssid === cfg?.ssid)?.security ?? null,
      ...(nb === 'hd1' && this.handy ? { roam: this.handy.roam.map((x) => ({ ...x })), room: this.handy.room } : {}) };
  }

  // ---------- leyoNET 1.24: Bluetooth (Nachtsitzung 2026-12-24) ----------
  /** Kern-Position eines Geraets aus seinem Ort im Raum (wie beim WLAN: 1 m = WLAN.corePx) */
  _corePos(id) {
    const w = this._where(id);
    return w ? { x: w.pos[0] * WLAN.corePx, y: w.pos[2] * WLAN.corePx } : null;
  }

  /** Geraete im Kern an ihren Ort im Raum setzen (Reichweite der Funkverbindung) */
  _place(ids) {
    for (const id of ids) {
      const cid = this.coreId.get(id), pos = this._corePos(id);
      if (cid && pos) this.t = val(core.moveDevice(this.t, cid, pos));
    }
  }

  /** Bluetooth-Verbindung zweier Geraete im Kern (oder undefined) */
  _btCable(a, b) {
    const ca = this.coreId.get(a), cb = this.coreId.get(b);
    return this.t.cables.find((c) => c.medium === 'bluetooth' && ((c.a.device === ca && c.b.device === cb) || (c.a.device === cb && c.b.device === ca)));
  }

  /** Freier Funk-Anschluss fuer Bluetooth ab Index 1 (Anschluss 0 bleibt fuer Kabel und WLAN); bei Bedarf einer mehr */
  _btPort(cid, medium = 'bluetooth') {
    const dev = () => core.getDevice(this.t, cid);
    const free = () => dev().interfaces.find((i) => (i.index > 0 || dev().type === 'sensor') && !core.cableAt(this.t, { device: cid, iface: i.index }) && core.portAccepts(dev(), i.index, medium));
    if (dev().type === 'sensor') return free()?.index ?? null; // Sensor: genau ein BLE-Anschluss (eine Zentrale)
    let f = free();
    if (!f) {
      const r = core.setInterfaceCount(this.t, cid, core.getDevice(this.t, cid).interfaces.filter((i) => !i.sfpSlot).length + 1);
      if (!r.ok) return null;
      this.t = r.value;
      f = free();
    }
    return f?.index ?? null;
  }

  /** 2026-12-24: BLE - Zentrale (Notebook, PC, Tablet/Handy): Sensoren in Reichweite; Sensor: an/aus und verbundene Zentrale */
  _bleInfo(id) {
    const d = this._dev(id);
    if (!d || !core.canBle(d.type)) return null;
    const cid = d.id;
    const links = core.cablesOf(this.t, cid).filter((c) => c.medium === 'ble');
    const other = (c) => (c.a.device === cid ? c.b.device : c.a.device);
    const gid = (c) => [...this.coreId].find(([, x]) => x === c)?.[0];
    if (d.type === 'sensor') {
      const c = links[0];
      return { sensor: true, on: !!d.ble?.on, peer: c ? gid(other(c)) ?? null : null, up: c ? core.linkStatus(this.t, c).up : false, temperature: '21.5 °C', battery: '87 %' };
    }
    const me = this._corePos(id);
    const near = [...this.coreId].filter(([x, c]) => x !== id && core.getDevice(this.t, c)?.type === 'sensor').map(([x, c]) => {
      const o = core.getDevice(this.t, c), pos = this._corePos(x);
      const signal = me && pos ? core.bluetoothSignal({ ...d, position: me }, { ...o, position: pos }) : 0;
      const cab = links.find((l) => other(l) === c);
      const busy = !cab && core.cablesOf(this.t, c).some((l) => l.medium === 'ble');
      const st = cab ? core.linkStatus(this.t, cab) : null;
      return { id: x, on: !!o.ble?.on, signal, connected: !!cab, busy, up: !!st?.up, why: st && !st.up ? st.reason ?? null : null };
    }).filter((x) => x.connected || (x.on && x.signal >= core.MIN_SIGNAL));
    return { on: !!d.ble?.on, near };
  }

  /** Bluetooth eines Geraets fuer das Fenster: ein/aus, PIN (nur Drucker zeigt sie an), Geraete in der Naehe, Kopplungen */
  _btInfo(id) {
    const d = this._dev(id);
    if (!d || !core.canBluetooth(d.type)) return null;
    const me = this._corePos(id);
    const near = [...this.coreId].filter(([x, c]) => x !== id && core.canBluetooth(core.getDevice(this.t, c)?.type)).map(([x, c]) => {
      const o = core.getDevice(this.t, c), pos = this._corePos(x);
      const signal = me && pos ? core.bluetoothSignal({ ...d, position: me }, { ...o, position: pos }) : 0;
      const cab = this._btCable(id, x);
      const st = cab ? core.linkStatus(this.t, cab) : null;
      return { id: x, type: o.type, on: !!o.bluetooth?.on, signal, paired: core.bluetoothBonded(d, o), up: !!st?.up, why: st && !st.up ? st.reason ?? null : null };
    }).filter((x) => x.paired || (x.on && x.signal >= core.MIN_SIGNAL));
    return { on: !!d.bluetooth?.on, ...(d.type === 'printer' ? { pin: core.bluetoothPin(d) } : {}), near };
  }

  /** Vorkonfigurieren (Plan v4 D): Konfiguration + SFP-Module bleiben im ausgebauten Geraet, das zuletzt ausgebaute
   *  Geraet eines Typs wird zuerst wieder eingebaut. */
  _stash(row, dev) {
    if (!dev) return;
    const shut = row.id.startsWith('nb') ? null : this.savedShut.get(row.id);
    const list = this.stash.get(row.type) ?? [];
    list.push({ id: row.id, dev: { ...dev, interfaces: dev.interfaces.map((i, k) => (shut && !this.powered.has(row.id) ? { ...i, shutdown: shut[k] } : i)) } });
    this.stash.set(row.type, list);
  }

  _restore(row) {
    const cid = this.coreId.get(row.id);
    const old = cid && this.stash.get(row.type)?.pop();
    if (!old) return;
    const fresh = core.getDevice(this.t, cid);
    const dev = { ...old.dev, id: cid, x: fresh.x, y: fresh.y, name: old.dev.name === old.id ? fresh.name : old.dev.name };
    if (row.id.startsWith('nb')) dev.interfaces = dev.interfaces.map((i) => ({ ...i, shutdown: true })); // startet aus
    this.t = { ...this.t, devices: this.t.devices.map((d) => (d.id === cid ? dev : d)) };
    this.savedShut.delete(row.id);
  }

  /** Geraet ein-/ausschalten. Aus: alle Anschluesse shutdown (Konfiguration bleibt), an: alter Zustand. */
  _setPower(id, on, force = false) {
    if (on && this.broken.has(id)) return; // abgebrannt: bleibt aus
    if (!force && this.powered.has(id) === on) return;
    const cid = this.coreId.get(id);
    if (!cid) { // KVM, Server: kein Netz im leyoNET-Kern, nur Strom an/aus
      if (on) this.powered.add(id); else this.powered.delete(id);
      return;
    }
    const d = core.getDevice(this.t, cid);
    if (on) {
      const saved = this.savedShut.get(id) ?? d.interfaces.map(() => false);
      saved.forEach((sh, k) => { this.t = val(core.setInterfaceShutdown(this.t, cid, k, sh)); });
      this.powered.add(id);
    } else {
      if (!force || !this.savedShut.has(id)) this.savedShut.set(id, d.interfaces.map((i) => !!i.shutdown));
      d.interfaces.forEach((_, k) => { this.t = val(core.setInterfaceShutdown(this.t, cid, k, true)); });
      this.powered.delete(id);
      for (const [sid, dev] of this.sessionDev) if (dev === id) { this.sessions.delete(sid); this.sessionDev.delete(sid); }
    }
  }

  // ---------- Plan v9: berechneter Strom (A/B-Speisung, USV) ----------
  /** Steckdose liefert Strom? PDU/Pult-Leiste: Netz da und PDU nicht ausgefallen. USV-Ausgang: USV am Eingang
   *  verkabelt (der Akku ueberbrueckt jeden Ausfall, der im Spiel vorkommt). */
  _outletLive(ref, links = this.links, outages = this.outages) {
    const dev = ref.split('/')[0];
    if (dev.startsWith('ups')) return !this.broken.has(dev) && links.some((l) => l.power === dev);
    if (outages.some((o) => o.kind === 'blackout' || ((o.kind === 'pdu_fail' || o.kind === 'overload') && o.target === dev))) return false;
    return true;
  }

  // ---------- Plan v10 B2: Strombudget je PDU ----------
  _pduLimit() { return this.scenario?.strom?.pdu_kw ?? PDU_KW; }

  /** Last je Quelle in kW: jedes gespeiste Geraet teilt seine Leistung auf seine lebenden Steckdosen auf (A/B je halb);
   *  eine USV gibt Ausgangslast + Eigenbedarf an die Quelle(n) ihres Eingangs weiter. */
  _pduLoads(links = this.links, outages = this.outages) {
    const load = new Map();
    const add = (src, kw) => load.set(src, (load.get(src) ?? 0) + kw);
    const feeds = (id) => links.filter((l) => l.power === id && l.outlet && this._outletLive(l.outlet, links, outages)).map((l) => l.outlet.split('/')[0]);
    const ids = new Set(links.filter((l) => l.power && !l.power.startsWith('ups')).map((l) => l.power));
    for (const id of ids) {
      if (this.broken.has(id) || this.overheated.has(this._rackOf(id)) || this.outages.some((o) => o.kind === 'change' && o.target === id)) continue;
      const src = feeds(id);
      for (const x of src) add(x, elecOf(id) / 1000 / src.length);
    }
    for (const ups of new Set(links.filter((l) => l.power?.startsWith('ups')).map((l) => l.power))) {
      const src = feeds(ups);
      const kw = (load.get(ups) ?? 0) + elecOf(ups) / 1000;
      for (const x of src) add(x, kw / src.length);
    }
    return load;
  }

  /** Sicherungen: PDU ueber dem Budget loest aus (auch als Kaskade: faellt A, traegt B alles); eine ausgeloeste PDU
   *  geht wieder ein, sobald ihre Last wieder passt (die Elektrikerin drueckt die Sicherung). */
  _overloadSync(links) {
    const lim = this._pduLimit();
    for (let pass = 0; pass < 8; pass++) {
      let changed = false;
      for (const o of this.outages.filter((x) => x.kind === 'overload')) {
        const trial = this.outages.filter((x) => x !== o);
        if ((this._pduLoads(links, trial).get(o.target) ?? 0) <= lim + 1e-9) { this.outages = trial; changed = true; }
      }
      for (const [pdu, kw] of this._pduLoads(links)) {
        if (!/^pdu\d/.test(pdu) || kw <= lim + 1e-9 || this.outages.some((o) => o.kind === 'overload' && o.target === pdu)) continue;
        this.outages.push({ kind: 'overload', target: pdu, until: Infinity });
        if (!this.tickets.some((t) => t.kind === 'overload' && t.target === pdu && t.solved === null)) {
          this._addTicket({ id: `T${this.tickets.length + 1}`, kind: 'overload', name: FAULTS.overload.name, target: pdu, opened: this.betrieb?.ticks ?? 0, solved: null, bonus: 0,
            text: `Sicherung von ${pdu.toUpperCase()} ausgelöst: ${kw.toFixed(2)} kW angeschlossen, erlaubt sind ${lim} kW (16 A). Last auf die andere PDU verteilen oder Geräte abhängen – dann geht sie wieder ein.` });
        }
        changed = true;
      }
      if (!changed) break;
    }
  }

  /** Last und Budget je PDU fuer Anzeige und Ziele */
  pduLoad() {
    const lim = this._pduLimit();
    const loads = this._pduLoads();
    const out = {};
    for (const d of this.manifest.json.devices) {
      if (!/^pdu\d/.test(d.id)) continue;
      const hypo = this.outages.some((o) => o.kind === 'overload' && o.target === d.id) ? this._pduLoads(this.links, this.outages.filter((o) => !(o.kind === 'overload' && o.target === d.id))) : loads;
      const kw = Math.round((hypo.get(d.id) ?? 0) * 100) / 100;
      out[d.id] = { kw, limit: lim, pct: Math.round((100 * kw) / lim), tripped: this.outages.some((o) => o.kind === 'overload' && o.target === d.id) };
    }
    return out;
  }
  /** USV am Netz (Eingang an einer lebenden Steckdose) - sonst laeuft sie auf Akku */
  upsOnLine(id) { return this.links.some((l) => l.power === id && this._outletLive(l.outlet)); }

  /** Alle Geraete mit Netzteil-Buchse neu bewerten: an, wenn fest verdrahtet oder ein Netzteil an einer lebenden
   *  Steckdose steckt. extra: Kabel, das gerade dazukommt; skip: Kabel, das gerade wegfaellt. */
  _powerSync(extra = null, skip = null) {
    const links = [...this.links.filter((l) => l !== skip), ...(extra ? [extra] : [])];
    this._overloadSync(links); // Plan v10 B2
    const fed = new Set();
    for (const l of links) if (l.power && l.outlet && this._outletLive(l.outlet, links)) fed.add(l.power);
    const ids = new Set([...links.filter((l) => l.power).map((l) => l.power), ...this.powered]);
    for (const id of ids) {
      if (id.startsWith('nb') || !this.manifest.byId.has(id)) continue; // Notebooks: Akku + Einschaltknopf
      const on = (this.hardwired.has(id) || (id.startsWith('ups') ? links.some((l) => l.power === id) : fed.has(id)))
        && !this.overheated.has(this._rackOf(id)) // Plan v10 B1: ueberhitztes Rack schaltet ab
        && !this.outages.some((o) => o.kind === 'change' && o.target === id); // Plan v10 B4: im Wartungsfenster ausgebaut
      if (on !== this.powered.has(id)) this._setPower(id, on);
    }
  }

  /** Rack-Node eines Geraets (Kern-ID), sonst null */
  _rackOf(id) { return this.placed.find((p) => p.ids.includes(id))?.rack ?? null; }

  /** Plan v10 B1: Waerme - Racks mit ihren Geraeten, Kuehler (laufen = Strom und nicht ausgefallen), Einhausung */
  thermal(extraOn = null) {
    const powered = extraOn ? new Set([...this.powered, ...extraOn]) : this.powered;
    const pos = (slot) => this.slots.get(slot)?.pos?.[0] ?? 0;
    const racks = this.placed.filter((p) => p.vorlage === 'kit_rack').map((r) => ({ node: r.node, row: r.row, x: pos(r.slot),
      ids: this.placed.filter((p) => p.rack === r.node).flatMap((p) => p.ids) }));
    const coolers = this.placed.filter((p) => p.vorlage === 'kit_cooler').map((c) => {
      const id = c.ids[0];
      return { id, node: c.node, row: c.row, x: pos(c.slot), on: this.powered.has(id) && !this.outages.some((o) => o.kind === 'cooling_fail' && o.target === id) };
    });
    return { ...computeThermal({ racks, coolers, powered, containment: this.placed.some((p) => p.vorlage === 'kit_containment'),
      raumKw: this.scenario?.kuehlung?.raum_kw ?? 6 }), coolers: Object.fromEntries(coolers.map((c) => [c.id, c.on])), overheated: [...this.overheated] };
  }

  /** Quellen, aus denen ein Geraet Strom bekommt (je PDU bzw. USV eine) */
  powerSources(id) {
    return new Set(this.links.filter((l) => l.power === id && l.outlet).map((l) => l.outlet.split('/')[0]));
  }

  /** Netzgeraet hat Strom: fest verdrahtet oder Stromkabel an einer PDU-Steckdose */
  _hasPowerLink(id) {
    return this.hardwired.has(id) || this.links.some((l) => l.power === id);
  }

  /** Spiel-PortRef -> leyoNET-Endpunkt { device, iface } | { passive } | { error } */
  _endpoint(ref) {
    const [dev, port] = ref.split('/');
    if (/^(pdu|sl)\d/.test(dev)) return { outlet: ref }; // PDU im Rack, Steckdosenleiste am Pult
    if (/^ups\d/.test(dev) && port !== 'psu') return { outlet: ref, ups: dev }; // Plan v9: USV-Ausgang
    // Plan v4: Strom fuer jedes Geraet mit Netzteil-Buchse (Netzgeraete, KVM, Server); Plan v9: Server mit PSU2
    if (port === 'psu' || port === 'psu2') return this.manifest.byId.get(dev)?.ports?.[port] ? { psu: dev } : { error: { code: 'rule', reason: `${dev} braucht hier keinen Strom` } };
    // Plan v13 B3: Dockingstation - das eingesteckte Notebook ist am Netz, sonst liegt das Kabel nur
    if (/^dk\d/.test(dev)) {
      const nb = this._dockedNb(dev);
      const id = nb && this.coreId.get(nb);
      return id ? { device: id, iface: 0, dock: dev } : { passive: true };
    }
    if (/^nb\d/.test(dev) && port === '01' && this._dockOf(dev)) return { error: { code: 'rule', reason: `${dev.toUpperCase()} steckt im Dock – das Netzkabel gehört an die Dockingstation` } };
    if (/^(pp|td|wd)\d/.test(dev)) {
      const id = this.dosen.get(ref);
      if (id) return { device: id, iface: 0, via: ref };
      // Trunk: Port k dieses Patchpanels ist mit Port k des Partners durchgeschaltet -> Geraet am anderen Ende
      const far = this._trunkFar(ref);
      if (far && /^ap\d/.test(far)) { // Plan v14 C6: Access Point direkt an der festen Leitung
        const ap = this.coreId.get(far.split('/')[0]);
        return ap ? { device: ap, iface: 0 } : { passive: true };
      }
      if (far) {
        const l = this.linkAt(far);
        const other = l && (l.a === far ? l.b : l.a);
        const e = other && !/^(pp|td|wd)\d/.test(other) ? this._endpoint(other) : null;
        if (e?.device) return { ...e, trunkVia: l.id };
      }
      return { passive: true };
    }
    const id = this.coreId.get(dev);
    if (!id) return { error: { code: 'unknown_port', reason: `${dev} ist nicht im Simulationskern` } };
    if (port === 'con') return { console: dev }; // Konsolkabel: keine Netzverbindung im Kern
    if (port === 'mgmt') return { error: { code: 'rule', reason: 'Management-Port folgt mit SSH (leyoNET: interface vlan 1)' } };
    const n = Number(port);
    return { device: id, iface: n - 1, sfp: /^(sw|cs)/.test(dev) && n > SWITCH_PORTS };
  }

  /** Anderes Ende einer festen Leitung: Trunk 'pp1/07' -> 'pp3/07', Tischdose 'td1/02' <-> 'pp1/10' (first 9); sonst null */
  _trunkFar(ref) {
    const [dev, port] = ref.split('/');
    if (!/^\d\d$/.test(port)) return null;
    const n = Number(port);
    const pad = (k) => String(k).padStart(2, '0');
    // Plan v13 B3: ein Gebaeude-Panel hat viele feste Leitungen (je Dose ein Port) -> alle Leitungen des Geraets pruefen
    for (const t of this.trunks) {
      if (t.a !== dev && t.b !== dev) continue;
      const first = t.first ?? 1;
      const count = t.ports ?? 24;
      if (t.a === dev && n <= count) return `${t.b}/${pad(first - 1 + n)}`;
      if (t.b === dev && n >= first && n < first + count) return `${t.a}/${pad(n - first + 1)}`;
    }
    return null;
  }

  /** Plan v13 B3: Notebook im Dock (gleicher Arbeitsplatz) -> Kern-ID, sonst null */
  _dockedNb(dk) {
    const e = this.placed.find((p) => p.ids.includes(dk));
    const ws = e && this.slots.get(e.slot)?.ws;
    return (ws && this.placed.find((p) => p.slot === ws && p.vorlage === 'kit_notebook')?.ids[0]) ?? null;
  }

  /** Plan v13 B3: Dock, in dem das Notebook steckt -> Kern-ID, sonst null */
  _dockOf(nb) {
    const e = this.placed.find((p) => p.ids.includes(nb));
    if (!e?.slot?.startsWith('slot_ws_')) return null;
    return this.placed.find((p) => p.slot === `${e.slot}_dock`)?.ids[0] ?? null;
  }

  _applyLink(link) {
    const a = this._endpoint(link.a);
    const b = this._endpoint(link.b);
    link.viaTrunk = a.trunkVia ?? b.trunkVia ?? null; // Verbindung haengt am Kabel auf der anderen Seite
    for (const e of [a, b]) if (e.error) return e.error;
    if (a.outlet || b.outlet || a.psu || b.psu) {
      // Stromkabel: PDU-Steckdose (C13) <-> Netzteil (C14) eines Geraets
      const psu = (a.psu ?? b.psu);
      if (!(a.outlet || b.outlet) || !psu) return { code: 'rule', reason: 'Stromkabel gehört zwischen eine PDU-Steckdose und das Netzteil (PSU) eines Geräts' };
      const out = a.outlet ? a : b;
      if (out.ups && psu.startsWith('ups')) return { code: 'rule', reason: 'USV nicht hintereinander schalten – der USV-Eingang gehört an eine PDU' };
      link.power = psu;
      link.outlet = out.outlet;
      this._powerSync(link);
      return null;
    }
    if (a.console || b.console) {
      // Konsolkabel: Notebook (USB) <-> Switch (CON); die Klasse "console" ist schon geprueft
      const nb = [a, b].find((e) => e.console.startsWith('nb'));
      const sw = [a, b].find((e) => /^(sw|cs|rt|fw)/.test(e.console));
      if (!nb || !sw) return { code: 'rule', reason: 'Konsolkabel gehoert zwischen Laptop (USB) und den CON-Port eines Switches, Routers oder einer Firewall' };
      link.console = { from: nb.console, to: sw.console };
      return null;
    }
    if (a.passive || b.passive) return null; // Dose ohne Endgeraet: liegt, aber kein Link
    const medium = a.sfp || b.sfp ? 'fiber' : 'tp';
    for (const [e, ref] of [[a, link.a], [b, link.b]]) {
      if (e.sfp && !core.getDevice(this.t, e.device).interfaces[e.iface].sfp) {
        return { code: 'rule', reason: `zuerst ein SFP-Modul in ${ref} einsetzen (E auf den leeren Einschub)` };
      }
    }
    // Plan v14 C6: Kabel hat Vorrang vor WLAN (Notebook hat einen Netzwerkanschluss im Kern)
    for (const e of [a, b]) {
      const w = this.t.cables.find((c) => c.medium === 'wireless' && [c.a, c.b].some((x) => x.device === e.device && x.iface === e.iface));
      if (w) this.t = val(core.removeCable(this.t, w.id));
    }
    const r = core.connect(this.t, a.device, b.device, medium, { a: a.iface, b: b.iface });
    if (!r.ok) return { code: 'rule', reason: `leyoNET: ${r.error.code}` };
    this.t = r.value.topology;
    link.coreCable = r.value.id;
    // Plan v17 K2: echte Laenge der Strecke (Laufzeit 0.01 ms/m, Daempfung im Oszilloskop)
    const m = this._cableMetres(link, a, b);
    if (m > 0) { const s = core.setCableLength(this.t, link.coreCable, m); if (s.ok) this.t = s.value; }
    return null;
  }

  /**
   * Plan v17 K2: Laenge einer Verbindung im Kern = dieses Patchkabel, bei einer festen Leitung dazu das Patchkabel am anderen
   * Ende und die vom Elektriker gemessene Hausleitung (Hausinstallationsplan). Unbekannte feste Leitungen zaehlen 0 m.
   */
  _cableMetres(link, a, b) {
    let m = Number(link.length) || 0;
    for (const [e, ref] of [[a, link.a], [b, link.b]]) {
      if (e.trunkVia) m += (Number(this.links.find((x) => x.id === e.trunkVia)?.length) || 0) + this._fixedMetres(ref);
      else if (e.via) m += this._fixedMetres(e.via);
    }
    return m;
  }

  /** Plan v17 K2: gemessene Laenge der Hausleitung an einem Panel-Port bzw. an der Dose dahinter (0 = unbekannt) */
  _fixedMetres(ref) {
    const refs = [ref, this._trunkFar(ref)].filter(Boolean);
    for (const x of this.haus?.auftraege ?? []) {
      for (const l of x.lines ?? []) if (l.m && l.port && refs.includes(`${l.panel}/${String(l.port).padStart(2, '0')}`)) return l.m;
    }
    return 0;
  }

  _applyUnlink(link) {
    if (link.power) {
      // _remove ruft uns vor dem Entfernen aus this.links: andere Stromkabel desselben Geraets (und hinter einer USV) zaehlen
      this._powerSync(null, link);
      return;
    }
    // Trunk: wer ueber dieses Kabel verbunden war, verliert die Verbindung im Kern
    for (const l of this.links) {
      if (l !== link && l.viaTrunk === link.id && l.coreCable) {
        const r = core.removeCable(this.t, l.coreCable);
        if (r.ok) this.t = r.value;
        l.coreCable = null;
        l.viaTrunk = null;
      }
    }
    if (!link.coreCable) return;
    const r = core.removeCable(this.t, link.coreCable);
    if (r.ok) this.t = r.value;
    if (this.wifi.size) this._wifiSync(); // Plan v14 C6: Kabel gezogen -> wieder ins WLAN
  }

  _leds() {
    const leds = {};
    this._ledThermal = null;
    // Plan v17 K1: flackernder Link - beide Enden blinken (orange) statt ruhig gruen
    const flap = new Set();
    for (const c of this.t.cables) {
      if ([c.a, c.b].some((x) => core.getDevice(this.t, x.device)?.interfaces[x.iface]?.fault === 'flap')) for (const x of [c.a, c.b]) flap.add(`${x.device}:${x.iface}`);
    }
    for (const l of this.portLeds) {
      const [dev, led] = l.split('/');
      const id = this.coreId.get(dev);
      const n = Number(led.slice(5)); // led_p07 -> 7
      leds[l] = id && core.linkUpAt(this.t, { device: id, iface: n - 1 }) ? (flap.has(`${id}:${n - 1}`) ? 'act' : 'on') : 'off';
    }
    // Betriebs-LEDs (pwr, sys, ...) der Netzgeraete folgen dem Strom
    for (const d of this.manifest.json.devices) {
      if (d.id.startsWith('dk')) { // Plan v13 B3: Dock - Betrieb an, Link-LED folgt dem eingesteckten Notebook
        const nb = this._dockedNb(d.id), id = nb && this.coreId.get(nb);
        for (const led of d.leds) leds[`${d.id}/led_${led}`] = led === 'pwr' ? 'on' : id && core.linkUpAt(this.t, { device: id, iface: 0 }) ? 'on' : 'off';
        continue;
      }
      if (d.id.startsWith('ap')) { // Plan v14 C6: LED-Ring - blau = Controller bekannt, blinkt = sucht, aus = kein PoE
        const id = this.coreId.get(d.id);
        const powered = !!(id && this._poeOn(id));
        const known = powered && !!core.controllerOf(this.t, core.getDevice(this.t, id));
        for (const led of d.leds) if (led === 'pwr') leds[`${d.id}/led_${led}`] = known ? 'on' : powered ? 'act' : 'off';
        continue;
      }
      if (/^bs\d/.test(d.id)) { // BLE-Sensor: blinkt beim Senden (Advertising), leuchtet mit Verbindung, aus = BLE aus
        const cid = this.coreId.get(d.id);
        const dev = cid && core.getDevice(this.t, cid);
        const up = !!dev && core.cablesOf(this.t, cid).some((c) => core.linkStatus(this.t, c).up);
        leds[`${d.id}/led_pwr`] = !dev?.ble?.on ? 'off' : up ? 'on' : 'act';
        continue;
      }
      if (!/^(sw|cs|rt|fw|nb|kvm|srv|pc|wc|pr\d|tb\d|dp\d)/.test(d.id)) continue; // Plan v17 K5: Drucker, Tablet (Lade-LED), Raum-Display
      for (const led of d.leds) if (!/^p\d\d$/.test(led)) leds[`${d.id}/led_${led}`] = this.powered.has(d.id) ? 'on' : 'off';
      // Plan v5 H: Server-Einschuebe 1 + 2 = RAID 1 (gruen ok, gelb defekt), die uebrigen leer
      if (d.id.startsWith('srv') && this.powered.has(d.id)) {
        const disks = this.disks.get(d.id) ?? ['ok', 'ok'];
        for (const led of d.leds) {
          const m = /^bay(\d\d)$/.exec(led);
          if (m) leds[`${d.id}/led_${led}`] = Number(m[1]) <= 2 ? (disks[Number(m[1]) - 1] === 'ok' ? 'on' : 'act') : 'off';
        }
      }
      if (this.broken.has(d.id)) for (const led of d.leds) if (/^(fault|health)$/.test(led)) leds[`${d.id}/led_${led}`] = 'off';
    }
    // Plan v9: USV - Netz (gruen) oder Akku (orange), Lastbalken = belegte Ausgaenge; PDU-LED aus bei Ausfall
    for (const d of this.manifest.json.devices) {
      if (d.id.startsWith('ups')) {
        const on = this.powered.has(d.id);
        const line = on && this.upsOnLine(d.id);
        const load = this.links.filter((l) => l.outlet?.startsWith(`${d.id}/`)).length;
        for (const led of d.leds) {
          const m = /^load(\d)$/.exec(led);
          leds[`${d.id}/led_${led}`] = m ? (on && Number(m[1]) <= load ? 'on' : 'off')
            : led === 'line' ? (line ? 'on' : 'off') : led === 'batt' ? (on && !line ? 'act' : 'off') : 'off';
        }
      } else if (d.id.startsWith('ac')) { // Plan v10 B1: Kuehler - Betrieb gruen, Alarm rot (ausgefallen oder Rack zu warm)
        const th = this._ledThermal ?? (this._ledThermal = this.thermal());
        const on = !!th.coolers[d.id];
        const row = this.placed.find((p) => p.ids.includes(d.id))?.row;
        const warm = Object.entries(th.racks).some(([n, r]) => r.state !== 'ok' && this.placed.find((p) => p.node === n)?.row === row);
        const failed = this.outages.some((o) => o.kind === 'cooling_fail' && o.target === d.id);
        for (const led of d.leds) leds[`${d.id}/led_${led}`] = led === 'run' ? (on ? 'on' : 'off') : (this.powered.has(d.id) && (failed || warm) ? 'on' : 'off');
      } else if (/^(pdu|sl)\d/.test(d.id)) {
        for (const led of d.leds) if (led === 'ok' || led === 'switch') leds[`${d.id}/led_${led}`] = this._outletLive(`${d.id}/01`) ? 'on' : 'off';
      }
    }
    return leds;
  }

  /** Verbundsaufgabe: Geraet an der Uebergabe-Dose { device, iface } oder null */
  uplink() {
    const l = this.linkAt(UEBERGABE);
    if (!l?.coreCable) return null;
    const e = this._endpoint(l.a === UEBERGABE ? l.b : l.a);
    const d = e.device && core.getDevice(this.t, e.device);
    return d && ['router', 'firewall'].includes(d.type) ? { device: d.id, iface: e.iface } : null;
  }

  /** Verbundsaufgabe: Zustand des Partners laut Server ('online' | 'services' | null = Referenz-Standort antwortet) */
  setPartner(level) {
    if (this.partner === level) return;
    this.partner = level;
    this._sim = null;
    if (this.started) this._delta(this._leds(), [], []);
  }

  /** Netz fuer Simulation und Ziele: im Verbund eigener Standort + Provider + Zentrale + Partner, sonst das eigene Netz */
  _simT() {
    const v = this.scenario?.verbund;
    if (!v) return this.t;
    const up = this.uplink();
    const key = up ? `${up.device}/${up.iface}` : '';
    const partner = this.partner ?? null;
    if (this._sim?.t !== this.t || this._sim.key !== key || this._sim.partner !== partner) {
      const names = new Map([...this.coreId].map(([k, c]) => [c, k]));
      this._sim = { t: this.t, key, partner, net: verbundTopology({ task: v.task, seat: v.seat, own: this.t, uplink: up, names, partner }) };
    }
    return this._sim.net;
  }

  /** Gelungenen Ping vom Notebook merken: Ziel als IP und als Name(n) aller Geraete mit dieser Adresse */
  _notePing(from, target) {
    const before = this._leds();
    const keys = [pingKey(from, target)];
    const net = this._simT();
    let dyn = null;
    for (const d of net.devices) {
      let own = d.interfaces.some((x) => x.ip === target) || (d.svis ?? []).some((x) => x.ip === target);
      if (!own && d.dhcp) { // per DHCP bezogene Adresse: aus der laufenden Simulation
        dyn ??= this._liveSim();
        own = dyn.getDeviceState(d.id)?.address?.ip === target;
      }
      if (!own) continue;
      keys.push(pingKey(from, d.name));
      const kid = [...this.coreId].find(([, c]) => c === d.id)?.[0];
      if (kid) keys.push(pingKey(from, kid));
    }
    const fresh = keys.some((k) => !this.pings.has(k));
    for (const k of keys) this.pings.add(k);
    if (fresh) this._delta(before, [], []); // Ziele neu bewerten
  }

  /** leyoNET 1.23: Router-Fenster - Schnittstellen, Routen, VPN-Einwahl und eingewaehlte Clients (laufende Simulation) */
  _routerInfo(id, d) {
    const on = this.powered.has(id);
    const cabled = new Set(this.t.cables.flatMap((c) => [c.a, c.b]).filter((e) => e.device === d.id).map((e) => e.iface));
    const st = on && d.vpnServer ? this._liveSim().getDeviceState(d.id)?.raServer ?? null : null;
    return { on, kind: d.type, hostname: d.hostname ?? d.name,
      ifaces: d.interfaces.slice(0, 8).map((x, n) => ({ name: core.cliIfaceName(d, n), port: String(n + 1).padStart(2, '0'), ip: x.ip ?? '', mask: x.mask ?? '', cable: cabled.has(n), up: x.enabled !== false })),
      routes: (d.routes ?? []).map((r) => ({ ...r })), gateway: d.gateway ?? '',
      vpn: d.vpnServer ? { name: d.vpnServer.name, pool: d.vpnServer.pool, network: d.vpnServer.network, users: d.vpnServer.users.map((u) => ({ ...u })) } : null,
      clients: (st?.clients ?? []).map((c) => ({ user: c.user, address: c.address, peer: c.peer })) };
  }

  /** Laufende Simulation fuer die Konsole (ping, show): einmal hochgefahren, bis sich das Netz aendert.
   *  Plan v5 F: Laeuft ein Live-Angriff, steckt der virtuelle Angreifer mit im Netz (nur in dieser Simulation). */
  _liveSim() {
    const net = this._simT();
    if (this._live?.net !== net || this._live.attack !== this.attack) {
      const placed = this.attack ? core.withAttacker(net, this.attack) : null;
      const sim = new core.Simulation(placed?.topology ?? net);
      sim.runUntil(SIM_BOOT_MS);
      this._live = { net, sim, attack: this.attack, attacker: placed?.attacker ?? null };
    }
    return this._live.sim;
  }

  /** Plan v17 K3: laufende Simulation lang genug fuer Abfragen, Telemetrie und Messproben (gleiches Netz = gleiche Simulation) */
  _nmsSim() {
    const sim = this._liveSim();
    if (sim.now < NMS_MS) sim.runUntil(NMS_MS);
    return sim;
  }

  /**
   * Plan v17 K3: Ueberwachung im Ueberblick (Wandbildschirm, Fenster): Metrik-Ziele, Alarme, IP-SLA-Proben, Telemetrie, Flussdaten.
   * Leer, solange nichts eingerichtet ist (dann rechnet auch keine Simulation).
   */
  nmsStatus() {
    const devs = [...this.coreId].map(([id, cid]) => [id, core.getDevice(this.t, cid)]).filter(([id, d]) => d && (this.powered.has(id) || !NET_POWER.test(id)));
    const any = devs.some(([, d]) => d.metricsServer || d.slaProbes?.length || d.telemetryCollector || d.flowCollector || d.lldp);
    const out = { targets: [], alerts: [], sla: [], telemetry: [], flows: [], lldp: [] };
    if (!any) return out;
    const sim = this._nmsSim();
    for (const [id, d] of devs) {
      const st = sim.getDeviceState(d.id) ?? {};
      if (d.metricsServer) {
        for (const x of st.metricsServer?.targets ?? []) out.targets.push({ server: id, address: x.address, up: !!x.up });
        for (const a of st.metricsServer?.alerts ?? []) out.alerts.push({ server: id, rule: a.rule, target: a.target, severity: a.severity, state: a.state });
      }
      for (const p of st.sla ?? []) out.sla.push({ device: id, id: p.id, target: p.target, up: !!p.up, rtt: p.lastRtt ?? null });
      if (d.telemetryCollector) for (const x of st.telemetryCollector?.targets ?? []) out.telemetry.push({ collector: id, target: x.target, values: x.samples.length });
      if (d.flowCollector) for (const x of (st.flowCollector?.flows ?? []).slice().sort((a, b) => b.bytes - a.bytes).slice(0, 5)) out.flows.push({ collector: id, src: x.src, dst: x.dst, dstPort: x.dstPort, bytes: x.bytes });
      if (d.lldp) out.lldp.push({ device: id, n: (st.lldp ?? []).length });
    }
    // Nachtsitzung 2026-12-24 (leyoNET lldpMap): Netzkarte aus LLDP - welche Leitungen sieht die Ueberwachung, welche fehlen (Luecke)?
    if (out.lldp.length) {
      const back = new Map([...this.coreId].map(([g, c]) => [c, g]));
      const m = core.lldpMap(this._simT(), (cid) => sim.getDeviceState(cid)?.lldp ?? []);
      // nur Leitungen zwischen Netzgeraeten: LLDP schaltet man im Spiel an Switch, Router und Firewall ein (Server/Notebooks haben keine Konsole)
      const net = (cid) => ['switch', 'l3switch', 'router', 'firewall'].includes(core.getDevice(this.t, cid)?.type);
      const pairs = (list) => list.filter((e) => net(e.a) && net(e.b)).map((e) => [back.get(e.a), back.get(e.b)]).filter(([a, b]) => a && b).map(([a, b]) => (a < b ? [a, b] : [b, a]));
      out.lldpMap = { found: pairs(m.discovered), missing: pairs(m.missing), expected: m.expected.filter((e) => net(e.a) && net(e.b)).length };
    }
    return out;
  }

  /** Plan v5 F/G: Live-Angriff starten (kind aus core.ATTACK_KINDS) oder beenden (null). Kein Teil des Protokolls:
   *  Ziele und das Nachspiel auf dem Server sehen ihn nicht, er wirkt nur auf Browser, Warnungen und die Anzeige. */
  setAttack(kind) {
    const k = kind && ATTACKS[kind] ? kind : null;
    if (k === (this.attack ?? null)) return;
    this.attack = k;
    this._attackMemo = null;
    if (this.started) this._delta(this._leds(), [], []);
  }

  /** Zustand des Live-Angriffs: { kind, stride, effect: 'effective'|'blocked'|'noTarget', defense, sent, captured } oder null */
  attackStatus() {
    if (!this.attack) return null;
    const net = this._simT();
    if (this._attackMemo?.net !== net || this._attackMemo.kind !== this.attack) {
      let effect = 'noTarget';
      try { effect = core.attackEffect(net, this.attack); } catch { /* Netz noch unvollstaendig */ }
      this._attackMemo = { net, kind: this.attack, effect };
    }
    const sim = this._liveSim();
    const a = this._live.attacker ? sim.getDeviceState(this._live.attacker)?.attack : null;
    return { kind: this.attack, ...ATTACKS[this.attack], effect: this._attackMemo.effect, sent: a?.sent ?? 0, captured: a?.captured ?? 0, compromised: a?.compromised ?? null };
  }

  /** Plan v5 G: Angriff, der in diesem Netz gerade wirken wuerde (fuer den automatischen Angriff nach schnellem Abschluss) */
  effectiveAttack(order = Object.keys(ATTACKS)) {
    const net = this._simT();
    for (const kind of order) {
      try { if (core.attackEffect(net, kind) === 'effective') return kind; } catch { /* weiter */ }
    }
    return null;
  }

  /** «ping» an der Konsole: im Netz wirklich ausfuehren -> Ausgabezeilen */
  _consolePing(cid, { target, vrf }) {
    const sim = this._liveSim();
    const from = sim.getDeviceState(cid).console.length;
    sim.ping(cid, target, 1, vrf);
    sim.runUntil(sim.now + SIM_ACTION_MS);
    return sim.getDeviceState(cid).console.slice(from).map((l) => pingLine(l.code, l.params)).filter(Boolean);
  }

  /** Spiel: Ziele erst pruefen, wenn kurz nichts mehr passiert (Verbund: bis 20 Simulationen je Pruefung) */
  deferGoals(ms = 600) {
    const calc = () => this._goalsNow();
    let last = (this.scenario.ziele ?? []).map((g) => ({ id: g.id, text: g.text, done: false }));
    let timer = null;
    let fresh = false;
    this.goals = () => {
      if (!fresh && !this.quiet) {
        clearTimeout(timer);
        timer = setTimeout(() => { last = calc(); fresh = true; this._delta(this._leds(), [], []); fresh = false; }, ms);
      }
      return last;
    };
    this.stopGoals = () => { clearTimeout(timer); this.goals = () => last; };
  }

  /** Protokoll wieder einspielen (Seite neu geladen, anderes Geraet): ohne Meldungen, danach voller Zustand ueber state() */
  async resume(intents) {
    const ls = this.listeners;
    this.listeners = [];
    this.quiet = true;
    for (const i of intents) { try { await EmbeddedKern.prototype.send.call(this, i); } catch { /* zaehlt nicht */ } }
    this.quiet = false;
    this.listeners = ls;
    this.rev++;
  }

  goals() { return this._goalsNow(); }

  _goalsNow() {
    if (this.quiet) return []; // Nachspielen auf dem Server: Ziele erst am Schluss (sonst je Absicht eine Simulation)
    const list = this._goalsRaw();
    const byId = new Map(list.map((g) => [g.id, g]));
    // `requires`: Ziel zaehlt erst, wenn das andere erfuellt ist (z.B. noPing erst bei funktionierendem Netz)
    return list.map((g, i) => {
      const req = this.scenario.ziele[i].requires;
      return req && !byId.get(req)?.done ? { ...g, done: false } : g;
    });
  }

  _goalsRaw() {
    const base = super.goals();
    return (this.scenario?.ziele ?? []).map((g, i) => {
      if (g.typ === 'power') return { id: g.id, text: g.text, done: g.devices.every((d) => this.powered.has(d)) };
      // Plan v9: A/B-Speisung - jedes Geraet an zwei verschiedenen Quellen (zwei PDUs oder PDU + USV), und es laeuft
      if (g.typ === 'redundant') {
        const ok = g.devices.filter((d) => this.powered.has(d) && this.powerSources(d).size >= 2);
        return { id: g.id, text: g.text, done: ok.length === g.devices.length, progress: `${ok.length} von ${g.devices.length}` };
      }
      // Plan v9: an der USV - mindestens ein Netzteil an einem USV-Ausgang, die USV selbst am Netz
      if (g.typ === 'usv') {
        const ok = g.devices.filter((d) => [...this.powerSources(d)].some((x) => x.startsWith('ups') && this.upsOnLine(x)));
        return { id: g.id, text: g.text, done: ok.length === g.devices.length, progress: `${ok.length} von ${g.devices.length}` };
      }
      // Plan v10 B1: alle Racks mit laufenden Geraeten hoechstens g.max Grad Zuluft (und es laeuft etwas)
      if (g.typ === 'temperatur') {
        const th = this.thermal();
        const hot = Object.values(th.racks).filter((r) => r.kw > 0);
        const ok = hot.filter((r) => r.t <= (g.max ?? 27));
        return { id: g.id, text: g.text, done: hot.length > 0 && ok.length === hot.length, progress: `${ok.length} von ${hot.length} Racks` };
      }
      // Plan v10 N6: Monitoring aus der laufenden Simulation - Uhr per NTP, SNMP-Abfrage, Syslog-Eingang
      if (g.typ === 'ntp' || g.typ === 'snmp' || g.typ === 'syslog' || g.typ === 'trap') {
        const sim = this._liveSim();
        const stOf = (x) => { const cid = this.coreId.get(x); return cid ? sim.getDeviceState(cid) ?? {} : {}; };
        let list = [];
        if (g.typ === 'ntp') list = (g.devices ?? []).map((x) => !!stOf(x).clock?.synchronized && !!stOf(x).clock?.ntp);
        if (g.typ === 'snmp') { const m = stOf(g.server).snmpManager?.devices ?? []; list = (g.targets ?? []).map((ip) => m.some((x) => x.target === ip && x.status === 'ok')); }
        if (g.typ === 'syslog' || g.typ === 'trap') list = (g.devices ?? []).map((x) => this._eventProbe(x, g.server, g.typ));
        return { id: g.id, text: g.text, done: list.length > 0 && list.every(Boolean), progress: `${list.filter(Boolean).length} von ${list.length}` };
      }
      // Plan v17 K5: Druckauftrag ist angekommen / Raum-Display zeigt seine Seite
      if (g.typ === 'printed') {
        const ok = (this.printJobs.get(g.printer) ?? []).some((j) => (!g.from || j.from === g.from) && (!g.via || j.via === g.via));
        return { id: g.id, text: g.text, done: ok, ...(ok ? {} : { hint: `Drucken: ${String(g.from ?? 'Rechner').toUpperCase()} öffnen, Reiter «Drucken»` }) };
      }
      if (g.typ === 'gemessen') return { id: g.id, text: g.text, done: this.measured.size >= (g.min ?? 1) }; // Plan v17 K6
      if (g.typ === 'panel') return { id: g.id, text: g.text, done: !!this._panelState(g.device).ok };
      // Plan v17 K3: Metrik-Server erreicht seine Ziele / Alarm ausgeloest und wieder behoben
      if (g.typ === 'metrics' || g.typ === 'alarm') {
        const d = this._dev(g.server);
        const st = d?.metricsServer && this.powered.has(g.server) ? this._nmsSim().getDeviceState(d.id)?.metricsServer : null;
        if (g.typ === 'metrics') {
          const list = (g.targets ?? []).map((ip) => !!st?.targets.some((x) => x.address === ip && x.up));
          return { id: g.id, text: g.text, done: list.length > 0 && list.every(Boolean), progress: `${list.filter(Boolean).length} von ${list.length}` };
        }
        const firing = (st?.alerts ?? []).some((a) => a.state === 'firing');
        const rule = !!d?.metricsServer?.rules?.some((x) => x.metric === 'up');
        if (firing) this.alarmSeen.add(g.server);
        return { id: g.id, text: g.text, done: rule && this.alarmSeen.has(g.server) && !firing, progress: !rule ? 'keine Alarmregel' : firing ? 'Alarm aktiv' : this.alarmSeen.has(g.server) ? 'behoben' : 'noch kein Alarm' };
      }
      // Plan v10 N5: Sicherung der Server liegt auf einem Sicherungsserver
      if (g.typ === 'backup') {
        const names = (g.devices ?? []).map((x) => [x, core.getDevice(this.t, this.coreId.get(x))?.name]);
        const ok = names.filter(([, n]) => this.t.devices.some((x) => x.backupServer && (x.files ?? []).some((f) => f.kind === 'backup' && f.from === n)));
        return { id: g.id, text: g.text, done: ok.length === names.length, progress: `${ok.length} von ${names.length}` };
      }
      // Plan v10 B4: Konfiguration der Geraete liegt auf einem TFTP-Server
      if (g.typ === 'config_backup') {
        const ok = (g.devices ?? []).filter((x) => this._hasConfigBackup(x));
        return { id: g.id, text: g.text, done: ok.length === (g.devices ?? []).length, progress: `${ok.length} von ${(g.devices ?? []).length}` };
      }
      // Plan v10 B2: jede belegte PDU hoechstens g.max (Anteil) ihres Budgets, keine ausgeloest
      if (g.typ === 'strombudget') {
        const pl = Object.values(this.pduLoad()).filter((x) => x.kw > 0 || x.tripped);
        const ok = pl.filter((x) => !x.tripped && x.kw <= (g.max ?? 0.8) * x.limit + 1e-9);
        return { id: g.id, text: g.text, done: pl.length > 0 && ok.length === pl.length, progress: `${ok.length} von ${pl.length} PDUs` };
      }
      // Zutritt: alle Racks mit Geraeten abgeschlossen / Badge hat genau diese Zonen / Badge gesperrt
      if (g.typ === 'racks_locked') {
        const racks = this.placed.filter((p) => p.vorlage === 'kit_rack' && this.placed.some((q) => q.rack === p.node));
        return { id: g.id, text: g.text, done: racks.length > 0 && racks.every((r) => this.racksec[r.node]?.locked), progress: `${racks.filter((r) => this.racksec[r.node]?.locked).length} von ${racks.length}` };
      }
      if (g.typ === 'badge_rights') {
        const b = this.zutritt?.badges.find((x) => x.id === g.badge);
        const want = [...(g.zones ?? [])].sort().join(','), have = [...(b?.zones ?? [])].sort().join(',');
        return { id: g.id, text: g.text, done: !!b?.active && want === have };
      }
      if (g.typ === 'badge_inactive') return { id: g.id, text: g.text, done: !!this.zutritt?.badges.some((x) => x.id === g.badge && !x.active) };
      if (g.typ === 'einhausung') return { id: g.id, text: g.text, done: this.placed.some((p) => p.vorlage === 'kit_containment') };
      if (g.typ === 'ssh_login') return { id: g.id, text: g.text, done: this.sshLogins.has(g.device) };
      if (g.typ === 'fiber_link') {
        // Glasfaser-Uplink zwischen zwei Geraeten, der im leyoNET-Kern auch wirklich "up" ist
        const done = this.links.some((l) => {
          const [da, pa] = l.a.split('/');
          const [db, pb] = l.b.split('/');
          const pair = (da === g.a_device && db === g.b_device) || (da === g.b_device && db === g.a_device);
          const ea = this._endpoint(l.a);
          return pair && ea.sfp && this._endpoint(l.b).sfp && l.coreCable
            && core.linkUpAt(this.t, { device: ea.device, iface: ea.iface }) && pa && pb;
        });
        return { id: g.id, text: g.text, done };
      }
      if (g.typ === 'mgmt_address') {
        // Verwaltungsadresse (interface vlan N). leyoNETs Pruefbaustein 'address' sieht SVIs nicht.
        const d = this._dev(g.device);
        const done = !!d && (d.svis ?? []).some((v) => v.vlan === (g.vlan ?? 1) && v.ip === g.ip && v.mask === g.mask);
        return { id: g.id, text: g.text, done };
      }
      // Plan v14 C6: Hausinstallation abgenommen (Ziele, optional an ein bestimmtes Panel), AP beim Controller, Notebook im WLAN
      if (g.typ === 'haus') {
        const ok = new Set(this.haus.auftraege.filter((x) => x.typ === 'neu' && x.status === 'abgenommen')
          .flatMap((x) => x.lines).filter((l) => !g.panel || l.panel === g.panel).map((l) => l.ziel));
        const n = g.ziele.filter((z) => ok.has(z)).length;
        return { id: g.id, text: g.text, done: n === g.ziele.length, progress: `${n}/${g.ziele.length}` };
      }
      if (g.typ === 'ble') { // 2026-12-24: BLE-Sensor im Terminal gelesen (ble read), bleibt erfuellt
        return { id: g.id, text: g.text, done: this.pings.has(`ble:${g.from}>${g.sensor}`) };
      }
      if (g.typ === 'vpn') { // leyoNET 1.23: Remote-Access-VPN steht (Client hat eine Adresse aus dem Bereich)
        const cid = this.coreId.get(g.device);
        const st = cid && this.powered.has(g.device) ? this._liveSim().getDeviceState(cid)?.raClient : null;
        return { id: g.id, text: g.text, done: st?.status === 'up' };
      }
      if (g.typ === 'ap') {
        const ap = this.placed.find((x) => x.slot === `slot_ap_${g.mount}`)?.ids[0];
        const cid = ap && this.coreId.get(ap);
        const c = cid && this._poeOn(cid) ? this._liveSim().getDeviceState(cid)?.capwap : null;
        return { id: g.id, text: g.text, done: c?.phase === 'run' && !!c.connected };
      }
      if (g.typ === 'abdeckung') { // Level-Editor: WLAN-Abdeckung - Anteil der Flaeche (1-m-Raster) mit Signal >= min_signal
        const c = this._abdeckung(g);
        return { id: g.id, text: g.text, done: c.n > 0 && c.share >= (g.anteil ?? 0.9), progress: `${Math.round(c.share * 100)} %` };
      }
      if (g.typ === 'wlan') {
        const w = this._wifiInfo(g.device);
        return { id: g.id, text: g.text, done: !!w.ap && w.ssid === g.ssid };
      }
      if (g.typ === 'tickets') { // optional nur eine Art (kind) und wie geloest (how, z.B. 'gemeldet')
        const n = this.tickets.filter((t) => t.solved !== null && (!g.kind || t.kind === g.kind) && (!g.how || t.how === g.how)).length;
        return { id: g.id, text: g.text, done: n >= g.min, progress: `${Math.min(n, g.min)}/${g.min}` };
      }
      if (g.typ === 'fehler') { // Verbundaufgabe im Modus «Fehlersuche»
        const fs = this.puzzle?.faults ?? [];
        const ok = fs.filter((f) => puzzleFixed(this, f)).length;
        return { id: g.id, text: g.text, done: fs.length > 0 && ok === fs.length, progress: `${ok} von ${fs.length}` };
      }
      if (g.typ === 'verdient') {
        const b = this.betrieb;
        const sum = b ? b.income - b.penalty + b.bonus : 0;
        return { id: g.id, text: g.text, done: sum >= g.min, progress: `CHF ${Math.max(0, Math.round(sum))} / ${g.min}` };
      }
      if (g.typ === 'no_default') {
        const d = this._dev(g.device);
        return { id: g.id, text: g.text, done: !!d && !(d.routes ?? []).some((r) => r.network === '0.0.0.0' && r.mask === '0.0.0.0') };
      }
      if (g.typ !== 'core') return base[i];
      // Plan v13 B4: «im Netz» bei DHCP-Geraeten mit der bezogenen Adresse (der leyoNET-Check kennt nur feste Adressen)
      if (g.check.type === 'inNetwork' && this._dev(g.check.device)?.dhcp) {
        const ip = this._liveSim().getDeviceState(this._dev(g.check.device).id)?.address?.ip ?? '';
        return { id: g.id, text: g.text, done: inNet(ip, g.check.network) };
      }
      const v = this.scenario.verbund;
      const r = core.evaluateGoal(this._simT(), { id: g.id, text: g.text, check: v ? partnerGoal(g.check, v.seat, this.partner ?? null) : g.check });
      if (r.passed && needsPing(g.check) && !this.pings.has(pingKey(g.check.from, g.check.to))) {
        return { id: g.id, text: g.text, done: false, ready: true, hint: `Netz bereit – jetzt im Terminal von ${g.check.from.toUpperCase()} pingen: ping ${g.check.to}` };
      }
      if (r.passed && needsBrowse(g.check) && !this.pings.has(urlKey(g.check.from, g.check.url))) {
        return { id: g.id, text: g.text, done: false, ready: true, hint: `Seite bereit – jetzt im Browser von ${g.check.from.toUpperCase()} öffnen: ${g.check.url.replace(/^http:\/\//, '')}` };
      }
      return { id: g.id, text: g.text, done: r.passed, reason: r.reason?.code };
    });
  }

  /** Eingesetzte SFP-Module: { 'sw1/25': '1G-SX', ... } (aus dem leyoNET-Kern) */
  _extraState() {
    const power = {};
    for (const d of this.manifest.json.devices) if (/^(nb|sw|cs|rt|fw|kvm|srv|ups|ac|pc)/.test(d.id)) power[d.id] = this.powered.has(d.id) ? 'on' : 'off';
    const docked = {}; // Plan v13 B3: Dock -> eingestecktes Notebook
    for (const d of this.manifest.json.devices) if (d.id.startsWith('dk')) { const nb = this._dockedNb(d.id); if (nb) docked[d.id] = nb; }
    const sfp = {};
    for (const [id, coreId] of this.coreId) {
      const d = core.getDevice(this.t, coreId);
      d?.interfaces.forEach((i, k) => { if (i.sfpSlot && i.sfp) sfp[`${id}/${String(k + 1).padStart(2, '0')}`] = i.sfp; });
    }
    return { sfp, power, docked, thermal: this.thermal(), pduLoad: this.pduLoad(), racksec: structuredClone(this.racksec), zutritt: this.zutritt ? structuredClone(this.zutritt) : null, trunks: this.trunks.map((t) => ({ ...t })), trips: { links: [...this.trips], fines: this.tripFines, watch: this.tripState.on }, plan: this._plan(), attack: this.attack ?? null,
      haus: this.scenario?.buero ? this._hausState() : null, // Plan v14 C3b
      lastLoad: this.scenario?.last ? `${this.scenario.last.from.toUpperCase()} → ${this.scenario.last.to}, ${(this.scenario.last.kbps ?? 3000) / 1000} Mbit/s` : null, // Plan v14 C4
      tickets: this.tickets.map(({ snapshot, ...t }) => ({ ...t, notes: (t.notes ?? []).map((x) => ({ ...x })) })), // Plan v10 B4: Konfig-Vergleich bleibt im Kern
      puzzle: this.puzzle ? { count: this.puzzle.faults.length, open: this.puzzle.faults.filter((f) => !puzzleFixed(this, f)).length, hints: [...this.puzzle.hints] } : null,
      incidents: { usb: this.usb ? { ...this.usb } : null, fires: [...this.fires], broken: [...this.broken], disks: Object.fromEntries(this.disks),
        compromised: [...this.compromised] }, betrieb: this.betrieb ? { ...this.betrieb, takt_s: this.scenario.betrieb.takt_s,
        services: this.betrieb.services.map((x) => ({ ...x })) } : null };
  }

  /** Plan v5 F: Schutz-Schalter, Warnungen des Rechners und (Syslog-Server) empfangene Meldungen aus der laufenden Simulation */
  _security(d, on) {
    const protect = Object.fromEntries(PROTECT.map((k) => [k, !!d[k]]));
    if (!on) return { protect, alerts: [], syslog: [] };
    const st = this._liveSim().getDeviceState(d.id) ?? {};
    const alerts = (st.alerts ?? []).slice(-20).map((a) => ({ kind: a.kind, text: ALERT_TEXT[a.kind] ?? a.kind, ...(a.params ?? {}) }));
    const syslog = d.syslogServer ? (st.syslog ?? []).slice(-30).map((m) => ({ host: m.host ?? '', msgid: m.msgid, text: m.text ?? '' })) : [];
    return { protect, alerts, syslog };
  }

  /** Netzplan (Plan v4): Adressen je Geraet, Endgeraete hinter Dosen, Kabelstatus aus dem leyoNET-Kern */
  _plan() {
    const ips = {};
    for (const [id, cid] of this.coreId) {
      const d = core.getDevice(this.t, cid);
      const list = [...(d?.interfaces ?? []), ...(d?.svis ?? [])].filter((i) => i.ip).map((i) => i.ip);
      if (list.length) ips[id] = list;
    }
    const dosen = {};
    for (const [ref, cid] of this.dosen) {
      const d = core.getDevice(this.t, cid);
      if (d) dosen[ref] = { name: d.name, type: d.type, ip: d.interfaces[0]?.ip ?? '' };
    }
    const up = {};
    for (const l of this.links) {
      const c = l.coreCable && this.t.cables.find((x) => x.id === l.coreCable);
      if (c) up[l.id] = core.linkUpAt(this.t, c.a);
      // Kabel am anderen Ende eines Trunks: der Link haengt am Partner-Kabel
      if (l.viaTrunk && c) up[l.viaTrunk] = up[l.id];
    }
    return { ips, dosen, up };
  }

  /** Warum laesst sich die Tischdose nicht auf diesen 8er-Block auflegen? null = geht (auch fuer den Dialog) */
  deskPatchBlock(pp, first) {
    if (!pp || !pp.id.startsWith('pp')) return 'das ist kein Patchpanel';
    if (pp.rack?.startsWith('bench')) return 'Patchpanel zuerst ins Rack einbauen';
    if (![1, 9, 17].includes(first)) return 'Block 1–8, 9–16 oder 17–24 wählen';
    if (this.trunks.some((t) => t.a === pp.id || t.b === pp.id)) return 'hier liegt schon ein Trunk';
    const refs = Array.from({ length: 8 }, (_, k) => `${pp.id}/${String(first + k).padStart(2, '0')}`);
    if (refs.some((r) => this.dosen.has(r))) return 'hier hängen Wanddosen';
    if (refs.some((r) => this.linkAt(r))) return 'hier stecken Patchkabel';
    return null;
  }

  _dev(ref) {
    // Plan v17 K7: Endgeraet hinter einer Wanddose ('dose:pp1/11'), z. B. Telefone der Verbundaufgabe V6
    const id = typeof ref === 'string' && ref.startsWith('dose:') ? this.dosen.get(ref.slice(5)) : this.coreId.get(ref);
    return id ? core.getDevice(this.t, id) : null;
  }

  /** Konsolkabel des Laptops `nb` -> Switch-Kern-ID oder null */
  consoleOf(nb) {
    return this.links.find((l) => l.console?.from === nb)?.console.to ?? null;
  }

  /**
   * Notebook + Konsole (leyoNET-Kern):
   *   device_info { device }                      -> ack { ip, mask, gateway, console }
   *   set_ip { device, ip, mask, gateway? }        -> ack + delta (Ziele)
   *   host_ping { device, target }                 -> ack { lines, ok }
   *   console_open { device, from? }               -> ack { session, lines, prompt } (from = Laptop mit Konsolkabel)
   *   ssh { from, target, user, password }         -> ack { session, lines, prompt }
   *   console { session, line }                    -> ack { lines, prompt, close } (+ delta bei Konfig-Aenderung)
   */
  // ---------- Stoerungen + Tickets (Plan v5 I) ----------
  /** Moegliche Stoerungen im aktuellen Aufbau: [{ kind, target, about }] (about = betroffene Geraete) */
  faultCandidates() {
    const open = new Set(this.tickets.filter((t) => t.solved === null).map((t) => `${t.kind}:${t.target}`));
    const out = [];
    const dev = (ref) => ref.split('/')[0];
    for (const l of this.links) {
      const host = this.scenario?.buero ? [this._officeHost(l.a), this._officeHost(l.b)].filter(Boolean) : []; // Plan v13 B4
      if (l.coreCable && !l.defekt) out.push({ kind: 'cable', target: l.id, about: [dev(l.a), dev(l.b), ...host] });
      if (l.coreCable) for (const ref of [l.a, l.b]) {
        const e = this._endpoint(ref);
        const d = e.device && core.getDevice(this.t, e.device);
        if (d && ['switch', 'l3switch'].includes(d.type) && this.powered.has(dev(ref)) && !d.interfaces[e.iface]?.shutdown) {
          out.push({ kind: 'shutdown', target: ref, about: [dev(l.a), dev(l.b)] });
          // Plan v13 B4: Access-Port eines Arbeitsplatzes ins falsche VLAN verschoben
          const far = this._officeHost(ref === l.a ? l.b : l.a);
          if (this.scenario?.buero && far && !d.interfaces[e.iface]?.trunk) out.push({ kind: 'vlan', target: ref, about: [dev(l.a), dev(l.b), far] });
          // Plan v17 K1: Port-Defekt (nur an einem Port ohne Defekt, der gerade ein Kabel hat)
          if (!d.interfaces[e.iface]?.fault) for (const kind of Object.keys(PORT_FAULT)) out.push({ kind, target: ref, about: [dev(l.a), dev(l.b), ...host] });
        }
      }
      if (l.power && this.powered.has(l.power) && !this.hardwired.has(l.power)) out.push({ kind: 'power', target: l.power, about: [l.power] });
    }
    for (const [id, cid] of this.coreId) {
      if (core.getDevice(this.t, cid)?.webServer && this.powered.has(id)) out.push({ kind: 'webOff', target: id, about: [id] });
    }
    // Plan v9: Stromausfaelle nur im Betrieb (sie enden mit den Takten): eine PDU, an der etwas haengt, oder das ganze Netz
    if (this.betrieb) {
      const fed = new Set(this.links.filter((l) => l.outlet && /^pdu\d/.test(l.outlet)).map((l) => l.outlet.split('/')[0]));
      for (const p of fed) if (!this.outages.some((o) => o.target === p)) out.push({ kind: 'pdu_fail', target: p, about: [] });
      if (fed.size && !this.outages.some((o) => o.kind === 'blackout')) out.push({ kind: 'blackout', target: 'netz', about: [] });
      // Plan v10 B1: ein laufender Kuehler faellt aus
      for (const p of this.placed) if (p.vorlage === 'kit_cooler' && this.powered.has(p.ids[0]) && !this.outages.some((o) => o.target === p.ids[0])) out.push({ kind: 'cooling_fail', target: p.ids[0], about: [] });
    }
    // Plan v5 H: Stick (wenn keiner liegt und es ein Notebook gibt), Brand an einem Geraet mit Strom, Disk eines Servers
    if (!this.usb && [...this.coreId.keys()].some((id) => id.startsWith('nb'))) out.push({ kind: 'badusb', target: 'tisch', about: [] });
    for (const id of this.powered) {
      if (/^(sw|cs|rt|fw|srv)/.test(id) && !this.fires.has(id) && !this.broken.has(id)) out.push({ kind: 'fire', target: id, about: [id] });
      if (id.startsWith('srv') && this.coreId.has(id) && this._disks(id).includes('ok')) out.push({ kind: 'disk', target: id, about: [id] });
    }
    // Plan v14 C6: Telefon/AP ohne PoE (Port am Switch abgeschaltet), QoS-Vertrauen weg, Gaeste-WLAN im Buero-VLAN
    const cidOf = new Map([...this.coreId].map(([id, c]) => [c, id]));
    const poe = core.poeReport(this.t).devices;
    for (const [cid, st] of poe) {
      const id = cidOf.get(cid);
      if (!id || !st.powered || !st.source || !cidOf.has(st.source.device)) continue;
      if (/^ph\d/.test(id)) out.push({ kind: 'poe_phone', target: id, about: [id, cidOf.get(st.source.device)] });
      if (/^ap\d/.test(id)) out.push({ kind: 'ap_down', target: id, about: [id, cidOf.get(st.source.device)] });
    }
    if (this.t.devices.some((d) => d.type === 'ipphone')) {
      for (const d of this.t.devices) if (d.qos && d.qos.trust !== false && cidOf.has(d.id)) out.push({ kind: 'voice_qos', target: cidOf.get(d.id), about: [cidOf.get(d.id)] });
    }
    for (const d of this.t.devices) {
      const id = cidOf.get(d.id);
      if (d.type !== 'wlc' || !id || !this.powered.has(id)) continue;
      const ps = d.wlc?.profiles ?? [];
      if (ps.some((p) => GAST.test(`${p.ssid} ${p.name}`)) && ps.some((p) => !GAST.test(`${p.ssid} ${p.name}`) && p.vlan !== ps.find((g) => GAST.test(`${g.ssid} ${g.name}`)).vlan)) {
        out.push({ kind: 'guest_vlan', target: id, about: [id] });
      }
    }
    const seen = new Set();
    // Disk: auch ein schon degradierter Server kann die zweite verlieren (dasselbe Ticket wird ernster)
    return out.filter((c) => { const k = `${c.kind}:${c.target}`; if ((open.has(k) && c.kind !== 'disk') || seen.has(k)) return false; seen.add(k); return true; });
  }

  /** Plan v13 B4: Arbeitsplatz eines Buero-Geraets -> { place: 'B2', person } oder null */
  _workplace(dev) {
    const e = this.placed.find((p) => p.ids.includes(dev));
    const slot = e?.slot?.endsWith('_dock') ? this.slots.get(e.slot)?.ws : e?.slot;
    const m = /^slot_(?:ws|phone)_([A-Z]\d+)$/.exec(slot ?? '') ?? (slot === 'slot_conf_K' ? [slot, 'K1'] : null); // Plan v14 C6: auch Telefone
    if (!m) return null;
    return { place: m[1], person: this.scenario?.personen?.[m[1]] ?? PERSONEN[m[1]] ?? `Platz ${m[1]}` };
  }

  /** Plan v13 B4: Buero-Geraet (pc/nb/dk) hinter einem Port: direkt, ueber die Datendose oder ueber das Gebaeude-Panel */
  _officeHost(ref) {
    const isHost = (x) => /^(pc|nb|dk|pr|dp)\d/.test(x);
    let r = ref;
    for (let hop = 0; hop < 3 && r; hop++) {
      const d = r.split('/')[0];
      if (isHost(d)) return /^dk\d/.test(d) ? (this._dockedNb(d) ?? d) : d;
      if (/^pp\d/.test(d)) { r = this._trunkFar(r); continue; }
      if (/^wd\d/.test(d)) { const l = this.linkAt(r); r = l ? (l.a === r ? l.b : l.a) : null; continue; }
      return null;
    }
    return null;
  }

  /** Text des Tickets: was der Kunde bzw. das Monitoring meldet (die Ursache muss man selbst finden) */
  _ticketText(kind, target) {
    const up = (x) => x.toUpperCase();
    // Plan v13 B4: Meldung von Mitarbeitenden im Buero (Name, Platz) statt vom Monitoring
    const office = this.scenario?.buero ? this._officeTicket(kind, target) : null;
    if (office) return office;
    // Endgeraet einer Verbindung (Server/Notebook vor Switch), sonst das andere Ende
    const host = (a, b) => (/^(srv|nb)/.test(b.split('/')[0]) || !/^(srv|nb)/.test(a.split('/')[0]) ? b : a).split('/')[0];
    if (kind === 'cable') {
      const l = this.links.find((x) => x.id === target);
      return `${up(host(l.a, l.b))} hat keine Netzwerkverbindung mehr, Strom ist da. Seit dem Umbau gestern wackelt etwas …`;
    }
    if (kind === 'power') return `${up(target)} ist nicht mehr erreichbar, am Gerät leuchtet nichts mehr.`;
    if (kind === 'shutdown') {
      const l = this.linkAt(target);
      const other = l ? (l.a === target ? l.b : l.a).split('/')[0] : target.split('/')[0];
      return `${up(other)} ist nicht mehr erreichbar. Kabel und Strom sind in Ordnung – hat jemand am Switch etwas geändert?`;
    }
    if (kind === 'pdu_fail') return `Stromausfall: Die Sicherung von ${up(target)} hat ausgelöst. Der Elektriker ist unterwegs (ca. ${OUTAGE_TICKS.pdu_fail} Takte). Was nur an dieser PDU hängt, ist jetzt aus – zwei Netzteile an zwei PDUs hätten das überbrückt.`;
    if (kind === 'blackout') return `Netzausfall im ganzen Gebäude! Nur was an der USV hängt, läuft weiter. Der Strom kommt in ca. ${OUTAGE_TICKS.blackout} Takten zurück.`;
    if (kind === 'cooling_fail') return `Alarm vom Klimagerät ${up(target)}: Kompressor ausgefallen, der Techniker kommt in ca. ${OUTAGE_TICKS.cooling_fail} Takten. Reicht die übrige Kühlung, bleibt alles kühl – sonst wird es in den Racks heiss.`;
    if (kind === 'badusb') return 'Auf dem Tisch liegt ein USB-Stick mit der Aufschrift «Lohnliste 2026 – vertraulich». Niemand weiss, wem er gehört.';
    if (kind === 'fire') return `Rauchmelder im Rack: Rauch an ${up(target)}! Sofort mit CO₂ löschen (kein Wasser, kein Pulver), sonst ist das Gerät verloren.`;
    if (PORT_FAULT[kind]) { // Plan v17 K1: das Endgeraet am defekten Port meldet sich
      const l = this.linkAt(target);
      const other = l ? up((l.a === target ? l.b : l.a).split('/')[0]) : up(target.split('/')[0]);
      if (kind === 'port_crc') return `${other} ist nicht mehr erreichbar, obwohl Kabel und Strom stecken und die Link-LED am Switch leuchtet. Das Monitoring meldet viele kaputte Rahmen.`;
      if (kind === 'port_duplex') return `${other} ist seit heute sehr langsam: Seiten laden halb, Kopieren bricht ab. Ping geht manchmal, manchmal nicht.`;
      return `${other} verliert immer wieder kurz die Verbindung – ein paar Sekunden geht es, dann wieder nicht. Die Lampe am Switch-Port blinkt komisch.`;
    }
    if (kind === 'poe_phone') return `Das Telefon ${up(target)} ist dunkel: kein Display, kein Freizeichen. Das Kabel steckt.`;
    if (kind === 'voice_qos') return 'Telefonie: «Bei Gesprächen fehlen immer wieder Silben, besonders wenn jemand gerade etwas Grosses herunterlädt. Letzte Woche ging es noch.»';
    if (kind === 'ap_down') {
      const w = this._where(target);
      return `${w?.room && RAEUME[w.room] ? `Im ${RAEUME[w.room]}` : 'In einem Raum'} ist das WLAN weg – Notebooks und Handys finden kein Netz mehr, in den anderen Räumen geht es.`;
    }
    if (kind === 'guest_vlan') return 'Empfang: «Ein Besucher im Gäste-WLAN hat mir gezeigt, dass er unseren Drucker und den Intranet-Server sieht. Das sollte doch nicht gehen?»';
    if (kind === 'disk') return `${up(target)} meldet: RAID 1 degradiert, eine Festplatte ist ausgefallen. Der Server läuft noch – fällt die zweite aus, sind die Daten weg.`;
    return `Die Webseite auf ${up(target)} antwortet nicht mehr, der Server selbst läuft.`;
  }

  /** Plan v14 C1: Arbeitsplatz der meldenden Person (nur Netz-Stoerungen an einem Buero-Geraet) -> { place, person, host } */
  _officeWho(kind, target) {
    let host = null;
    if (kind === 'cable') {
      const l = this.links.find((x) => x.id === target);
      host = l && (this._officeHost(l.a) ?? this._officeHost(l.b));
    } else if (kind === 'shutdown' || kind === 'vlan' || PORT_FAULT[kind]) {
      const l = this.linkAt(target);
      host = l && this._officeHost(l.a === target ? l.b : l.a);
    } else if (kind === 'poe_phone') host = target; // Plan v14 C6

    const w = host && this._workplace(host);
    return w ? { ...w, host } : null;
  }

  _officeTicket(kind, target) {
    const w = this._officeWho(kind, target);
    if (!w) return null;
    const host = w.host;
    const what = /^nb/.test(host) ? 'mein Notebook' : 'mein PC';
    if (kind === 'cable') return `${w.person} (Platz ${w.place}): «Seit heute Morgen hat ${what} kein Netz mehr. Gestern hat es noch funktioniert.»`;
    if (kind === 'port_duplex') return `${w.person} (Platz ${w.place}): «${what[0].toUpperCase()}${what.slice(1)} ist seit heute furchtbar langsam, Dateien kopieren bricht ständig ab.»`;
    if (kind === 'port_flap') return `${w.person} (Platz ${w.place}): «Das Netz an ${what} kommt und geht alle paar Sekunden. Videocalls brechen dauernd ab.»`;
    if (kind === 'poe_phone') return `${w.person} (Platz ${w.place}): «Mein Telefon ist ganz dunkel, kein Display, kein Ton. Das Kabel steckt.»`;
    if (kind === 'shutdown') return `${w.person} (Platz ${w.place}): «${what[0].toUpperCase()}${what.slice(1)} findet kein Netz, das Kabel steckt aber. Die Lampe am Anschluss ist aus.»`;
    return `${w.person} (Platz ${w.place}): «Ich komme nicht mehr auf den Server, aber das Netzwerkkabel ist eingesteckt und die Lampe leuchtet. Gestern hat jemand im Serverraum umgebaut.»`;
  }

  /** RAID 1 eines Servers (zwei Disks, Einschub 1 + 2) */
  _disks(id) {
    if (!this.disks.has(id)) this.disks.set(id, ['ok', 'ok']);
    return this.disks.get(id);
  }

  _applyFault(kind, target) {
    if (kind === 'cable') {
      const l = this.links.find((x) => x.id === target);
      const r = core.removeCable(this.t, l.coreCable);
      if (r.ok) this.t = r.value;
      l.coreCable = null;
      l.defekt = true;
      return { ports: [l.a, l.b] };
    }
    if (kind === 'power') {
      for (const l of this.links.filter((x) => x.power === target)) {
        if (l.item) this.inventory[l.item] = (this.inventory[l.item] ?? 0) + 1; // Kabel liegt im Inventar
        this._remove(l, `Stromkabel an ${target.toUpperCase()} herausgerutscht`, 'fault');
      }
      return {};
    }
    if (kind === 'shutdown') {
      const e = this._endpoint(target);
      this.t = val(core.setInterfaceShutdown(this.t, e.device, e.iface, true));
      return {};
    }
    if (PORT_FAULT[kind]) { // Plan v17 K1: Buchse/Port defekt; far = Gegenstelle (sie muss wieder an einen heilen Port)
      const e = this._endpoint(target);
      this.t = val(core.setPortFault(this.t, e.device, e.iface, PORT_FAULT[kind]));
      const l = this.linkAt(target);
      return { far: l ? (l.a === target ? l.b : l.a) : null };
    }
    if (kind === 'vlan') { // Plan v13 B4: Port in ein VLAN ohne Router verschoben; geloest, wenn er wieder im alten VLAN ist
      const e = this._endpoint(target);
      const vlan = core.getDevice(this.t, e.device)?.interfaces[e.iface]?.vlan ?? 1;
      this.t = val(core.setPortVlan(this.t, e.device, e.iface, vlan === 99 ? 98 : 99));
      return { vlan };
    }
    if (kind === 'poe_phone' || kind === 'ap_down') { // Plan v14 C6: jemand hat am Switch-Port PoE abgeschaltet (power inline never)
      const src = core.poeReport(this.t).devices.get(this.coreId.get(target))?.source;
      this.t = val(core.setPortPoe(this.t, src.device, src.iface, false));
      this._wifiSync?.();
      return { port: `${[...this.coreId].find(([, c]) => c === src.device)?.[0]}/${String(src.iface + 1).padStart(2, '0')}` };
    }
    if (kind === 'voice_qos') { // «no mls qos trust»: DSCP wird auf 0 gesetzt, Sprache hat keinen Vorrang mehr
      this.t = val(core.setQos(this.t, this.coreId.get(target), { trust: false }));
      return {};
    }
    if (kind === 'guest_vlan') { // Gaeste-SSID im VLAN des Bueros
      const d = core.getDevice(this.t, this.coreId.get(target));
      const cfg = structuredClone(d.wlc);
      const g = cfg.profiles.find((p) => GAST.test(`${p.ssid} ${p.name}`));
      const vlan = g.vlan;
      g.vlan = cfg.profiles.find((p) => !GAST.test(`${p.ssid} ${p.name}`) && p.vlan !== vlan).vlan;
      this.t = val(core.setWlcConfig(this.t, d.id, cfg));
      this._wifiSync?.();
      return { profile: g.id, vlan };
    }
    if (kind === 'badusb') { this.usb = { state: 'liegt' }; return {}; }
    if (kind === 'cooling_fail') { this.outages.push({ kind, target, until: (this.betrieb?.ticks ?? 0) + OUTAGE_TICKS[kind] }); return {}; }
    if (kind === 'pdu_fail' || kind === 'blackout') {
      this.outages.push({ kind, target, until: (this.betrieb?.ticks ?? 0) + OUTAGE_TICKS[kind] });
      this._powerSync();
      return {};
    }
    if (kind === 'fire') { this.fires.add(target); return {}; }
    if (kind === 'disk') {
      const d = this._disks(target);
      d[d.indexOf('ok')] = 'defekt';
      if (!d.includes('ok')) this._dataLost(target);
      return {};
    }
    const cid = this.coreId.get(target);
    this.t = val(core.setWebServerEnabled(this.t, cid, false));
    return {};
  }

  /** Beide Disks defekt: Daten weg (Webserver und Load Balancer aus, Seiten geloescht) */
  _dataLost(id) {
    const cid = this.coreId.get(id);
    if (!cid) return;
    this.t = val(core.setWebServerEnabled(this.t, cid, false));
    const r = core.setLoadBalancer(this.t, cid, null);
    if (r.ok) this.t = r.value;
    // Plan v10 N5: alles auf den Platten ist weg - DNS-Zone, abgelegte Dateien, Sicherungsjob (die IP-Einstellung bleibt)
    const d = core.getDevice(this.t, cid);
    if (d) {
      const { dnsServer: _a, files: _b, backupJob: _c, ...rest } = d;
      this.t = { ...this.t, devices: this.t.devices.map((x) => (x.id === cid ? rest : x)) };
    }
  }

  /** Ist die Stoerung behoben? Kabel: defektes raus, beide Ports wieder mit funktionierendem Kabel. */
  _fixed(t) {
    if (t.kind === 'cable') return !this.links.some((l) => l.id === t.target) && t.ports.every((p) => this.linkAt(p)?.coreCable);
    if (t.kind === 'power') return this.powered.has(t.target);
    if (t.kind === 'shutdown') {
      const e = this._endpoint(t.target);
      const d = e.device && core.getDevice(this.t, e.device);
      return !!d && this.powered.has(t.target.split('/')[0]) && !d.interfaces[e.iface]?.shutdown;
    }
    if (PORT_FAULT[t.kind]) return this._portFaultFixed(t);
    if (t.kind === 'vlan') {
      const e = this._endpoint(t.target);
      const d = e.device && core.getDevice(this.t, e.device);
      return !!d && (d.interfaces[e.iface]?.vlan ?? 1) === t.vlan;
    }
    if (t.kind === 'poe_phone' || t.kind === 'ap_down') return this.coreId.has(t.target) && this._poeOn(this.coreId.get(t.target)); // Plan v14 C6
    if (t.kind === 'voice_qos') { const q = core.getDevice(this.t, this.coreId.get(t.target))?.qos; return !!q && q.trust !== false; }
    if (t.kind === 'guest_vlan') {
      const p = core.getDevice(this.t, this.coreId.get(t.target))?.wlc?.profiles?.find((x) => x.id === t.profile);
      return !p || p.vlan === t.vlan;
    }
    if (t.kind === 'change') return t.phase === 'zurück' && this._configRestored(t); // Plan v10 B4
    if (t.kind === 'zutritt') return !!this.zutritt?.badges.some((b) => b.id === t.target && !b.active);
    if (t.kind === 'zug') return t.ports.every((p) => this.linkAt(p) && !this.linkAt(p).zug);
    if (t.kind === 'cooling_fail' || t.kind === 'overload') return !this.outages.some((o) => o.kind === t.kind && o.target === t.target);
    if (t.kind === 'pdu_fail' || t.kind === 'blackout') return !this.outages.some((o) => o.kind === t.kind && o.target === t.target);
    if (t.kind === 'badusb') return this.usb?.state === 'gemeldet' || (this.usb?.state === 'eingesteckt' && !this.compromised.has(this.usb.nb));
    if (t.kind === 'fire') return !this.fires.has(t.target) && !this.broken.has(t.target);
    if (t.kind === 'disk') return !this.disks.has(t.target) || this._disks(t.target).every((x) => x === 'ok');
    const cid = this.coreId.get(t.target);
    return !!cid && !!core.getDevice(this.t, cid)?.webServer;
  }

  /**
   * Plan v17 K1: Port-Defekt behoben, wenn der Defekt weg ist (Duplex per Konsole) oder der defekte Port leer ist und die
   * Gegenstelle wieder an einem heilen Port mit Link haengt (umgesteckt). Wie leyoNET faultFixed: nur verkabelte Ports zaehlen.
   */
  _portFaultFixed(t) {
    const e = this._endpoint(t.target);
    const d = e.device && core.getDevice(this.t, e.device);
    if (!d) return false;
    if (!d.interfaces[e.iface]?.fault) return true;
    if (this.linkAt(t.target)?.coreCable) return false;
    const l = t.far && this.linkAt(t.far);
    const c = l?.coreCable && this.t.cables.find((x) => x.id === l.coreCable);
    return !!c && core.linkUpAt(this.t, c.a) && ![c.a, c.b].some((x) => core.getDevice(this.t, x.device)?.interfaces[x.iface]?.fault);
  }

  /** Plan v14 C1: neues Ticket mit Prioritaet, Kategorie, meldender Person (Buero) und leerem Verlauf */
  /**
   * Plan v14 C4: QoS in der Konsole (der leyoNET-Kern hat die Funktion, aber keinen Befehl dafuer): «mls qos» (global) schaltet
   * Prioritaets-Warteschlangen ein, «mls qos trust dscp» uebernimmt die DSCP-Markierung (Standard), «no mls qos trust» setzt sie
   * auf 0, «no mls qos» schaltet aus; «show mls qos». Rueckgabe { lines, t } oder null (kein QoS-Befehl).
   */
  _consoleQos(session, cid, line) {
    const show = /^\s*(do\s+)?sh(o|ow)?\s+mls\s+qos\s*$/i.test(line);
    const m = /^\s*(no\s+)?mls\s+qos(\s+trust(\s+(dscp|cos))?)?\s*$/i.exec(line);
    if (!show && !m) return null;
    const d = cid && this.t.devices.find((x) => x.id === cid);
    if (!d || !['switch', 'l3switch', 'router', 'firewall'].includes(d.type)) return { lines: ['% Invalid input detected'] };
    if (show) {
      return { lines: d.qos ? ['QoS is enabled', `QoS trust: ${d.qos.trust === false ? 'none (DSCP reset to 0)' : 'dscp'}`, 'Queues: 4, strict priority (EF first)']
        : ['QoS is disabled', 'All traffic uses one queue (first in, first out)'] };
    }
    if (!['config', 'if'].includes(session.mode)) return { lines: ['% Invalid input detected (configure terminal)'] };
    const no = !!m[1];
    const trust = !!m[2];
    let cfg;
    if (!trust) cfg = no ? null : (d.qos ?? {});
    else if (!d.qos) return { lines: ['% QoS is disabled - first: mls qos'] };
    else cfg = no ? { trust: false } : {};
    const r = core.setQos(this.t, cid, cfg);
    return r.ok ? { lines: [], t: r.value } : { lines: [`% ${r.error.code}`] };
  }

  /**
   * Plan v17 K1: Fehlersuche an Ports. «show interfaces counters errors» (Fehlerzaehler je Port, wie Cisco IOS, gekuerzt) und im
   * Interface-Modus «duplex auto|full» / «speed auto|100|1000»: behebt einen Duplex-Konflikt. Rueckgabe { lines, t } oder null.
   */
  /** show environment (Spiel: Rechenzentrum): Zuluft des Racks, Netzteile mit Stromquelle, Luefter, Leistung - Werte aus Waerme und Strom des Spiels */
  _consoleEnv(session, cid, line) {
    if (!/^\s*(do\s+)?sh(o|ow)?\s+env(i|ir|iro|iron|ironm|ironme|ironmen|ironment)?(\s+all)?\s*$/i.test(line)) return null;
    const d = cid && this.t.devices.find((x) => x.id === cid);
    if (!d || !['switch', 'l3switch', 'router', 'firewall'].includes(d.type)) return { lines: ['% Invalid input detected'] };
    const id = [...this.coreId].find(([, c]) => c === cid)?.[0];
    const pad = (x, w) => String(x).padEnd(w);
    const W = 12;
    const rack = id && this._rackOf(id);
    const th = rack ? this.thermal().racks[rack] : null;
    const t = th ? Math.round(th.t) : T_SUPPLY_ROOM;
    const tState = t >= T_CRIT ? 'KRITISCH' : t > 32 ? 'WARNUNG' : t > 27 ? 'erhöht' : 'OK';
    const psus = this.links.filter((l) => l.power === id && l.outlet).map((l) => ({ port: [l.a, l.b].find((r) => r.startsWith(`${id}/`))?.split('/')[1] ?? 'psu', outlet: l.outlet, live: this._outletLive(l.outlet) }));
    const kit = this.manifest.json.devices.find((x) => x.id === id);
    const slots = Object.keys(kit?.ports ?? {}).filter((p) => /^psu\d?$/.test(p));
    const psuRows = (slots.length ? slots : ['psu']).map((p, n) => {
      const c = psus.find((x) => x.port === p);
      const src = c ? c.outlet.split('/')[0].toUpperCase() : '';
      return `${pad(`PSU${n + 1}`, W)}${pad(this.hardwired.has(id) && !c ? 'fest verdrahtet' : c ? `an ${src} (${c.outlet.split('/')[1]})` : 'kein Kabel', 24)}${!c && !this.hardwired.has(id) ? 'nicht vorhanden' : c && !c.live ? 'AUSFALL (keine Spannung)' : 'OK'}`;
    });
    const watt = WATT[id.replace(/\d+$/, '')] ?? 60;
    const on = this.powered.has(id);
    return { lines: [
      `Umgebung ${id.toUpperCase()}${rack ? ` (Rack ${rack.replace(/^rack_/, '')})` : ''}`,
      `${pad('Temperatur', W)}${pad(`Einlass ${t} °C`, 24)}${tState}${th ? '' : ' (Raumluft)'}`,
      ...psuRows,
      `${pad('Lüfter', W)}${pad(on ? (t > 27 ? 'hohe Drehzahl' : 'normal') : 'steht', 24)}${on ? 'OK' : '–'}`,
      `${pad('Leistung', W)}${on ? `${watt} W` : '0 W'}`,
      ...(psuRows.length > 1 && psus.filter((x) => x.live).length < 2 && on ? ['% Keine Redundanz: nur ein Netzteil hat Strom (A/B-Speisung fehlt)'] : []),
      ...(th && t > 27 ? ['% Zuluft über 27 °C (ASHRAE A1 empfohlen): Kühlung oder Einhausung prüfen'] : []),
    ] };
  }

  _consolePortErr(session, cid, line) {
    const show = /^\s*(do\s+)?sh(o|ow)?\s+int(e|er|erf|erfa|erface|erfaces)?\s+count(e|er|ers)?\s+err(o|or|ors)?\s*$/i.test(line);
    const set = /^\s*(duplex\s+(auto|full)|speed\s+(auto|10|100|1000))\s*$/i.test(line);
    if (!show && !set) return null;
    const d = cid && this.t.devices.find((x) => x.id === cid);
    if (!d || !['switch', 'l3switch'].includes(d.type)) return { lines: ['% Invalid input detected'] };
    if (show) {
      const n = (this.betrieb?.ticks ?? 0) + 1 + (this.rev % 7);
      const pad = (x, w) => String(x).padEnd(w);
      const rows = d.interfaces.filter((p) => this.t.cables.some((c) => [c.a, c.b].some((x) => x.device === d.id && x.iface === p.index))).map((p) => {
        const f = p.fault;
        const fcs = f === 'crc' ? 1200 * n + 347 : f === 'duplex' ? 85 * n + 12 : 0;
        return `${pad(core.cliIfaceName(d, p.index), 12)}${pad(f === 'crc' ? 40 * n + 3 : 0, 11)}${pad(fcs, 10)}${pad(f === 'duplex' ? 230 * n + 41 : 0, 10)}${f === 'flap' ? 3 * n + 2 : 0}`;
      });
      return { lines: [`${pad('Port', 12)}${pad('Align-Err', 11)}${pad('FCS-Err', 10)}${pad('Late-Col', 10)}Link-Flaps`, ...rows] };
    }
    if (session.mode !== 'if') return { lines: ['% Invalid input detected (interface …)'] };
    let t = this.t;
    for (const iface of session.targets ?? []) {
      if (d.interfaces[iface]?.fault !== 'duplex') continue;
      const r = core.setPortFault(t, d.id, iface, null);
      if (r.ok) t = r.value;
    }
    return { lines: [], t };
  }

  /**
   * Plan v17 K3: Streaming-Telemetrie und Konfiguration per API am Router/an der Firewall (der leyoNET-Kern hat die Funktionen,
   * aber keine Befehle dafuer). Schreibweise angelehnt an Cisco IOS XE: «telemetry destination <ip> [tls] [interval <s>]»,
   * «no telemetry», «netconf-yang», «restconf» (je mit «no»), «show telemetry», «show netconf-yang status».
   */
  _consoleNms(session, cid, line) {
    const tel = /^\s*telemetry\s+destination\s+(\S+)((?:\s+(?:tls|tcp|interval\s+\d+))*)\s*$/i.exec(line);
    const noTel = /^\s*no\s+telemetry(\s+destination)?\s*$/i.test(line);
    const api = /^\s*(no\s+)?(netconf-yang|restconf)\s*$/i.exec(line);
    const showTel = /^\s*(do\s+)?sh(o|ow)?\s+telemetry\s*$/i.test(line);
    const showApi = /^\s*(do\s+)?sh(o|ow)?\s+netconf-yang(\s+status)?\s*$/i.test(line);
    if (!tel && !noTel && !api && !showTel && !showApi) return null;
    const d = cid && this.t.devices.find((x) => x.id === cid);
    if (!d || !['router', 'firewall'].includes(d.type)) return { lines: ['% Invalid input detected (nur Router und Firewall)'] };
    if (showTel) {
      if (!d.telemetry) return { lines: ['Telemetry: disabled (telemetry destination <ip>)'] };
      const st = this.quiet ? null : this._nmsSim().getDeviceState(cid)?.telemetry;
      return { lines: [`Telemetry: streaming to ${d.telemetry.collector} port ${d.telemetry.transport === 'tls' ? '57400 (TLS)' : '57400 (TCP)'}`,
        `  Interval: ${d.telemetry.interval ?? 10} s, paths: ${(d.telemetry.paths ?? ['/interfaces', '/system']).join(', ')}`,
        ...(st ? [`  Updates sent: ${st.sent ?? st.updates ?? 0}`] : [])] };
    }
    if (showApi) return { lines: [`netconf-yang: ${d.netconf ? 'enabled (SSH port 830)' : 'disabled'}`, `restconf: ${d.restconf ? 'enabled (HTTPS port 443)' : 'disabled'}`] };
    if (session.mode !== 'config') return { lines: ['% Invalid input detected (configure terminal)'] };
    let r;
    if (noTel) r = core.setTelemetry(this.t, cid, null);
    else if (tel) {
      const opts = tel[2] ?? '';
      const iv = /interval\s+(\d+)/i.exec(opts);
      r = core.setTelemetry(this.t, cid, { collector: tel[1], transport: /tls/i.test(opts) ? 'tls' : 'tcp', ...(iv ? { interval: Number(iv[1]) } : {}) });
    } else r = core.setMgmtApi(this.t, cid, api[2].toLowerCase() === 'restconf' ? 'restconf' : 'netconf', !api[1]);
    if (!r.ok) return { lines: [r.error.code === 'invalidIp' ? '% Invalid IP address' : `% ${r.error.code}`] };
    return { lines: [], t: r.value };
  }

  // ---------- Plan v14 C3b: Hausinstallationsplan ----------
  /** Ziele (Datendosen, AP-Montagepunkte) mit Position: Map ziel -> { ziel, room, pos, wd } */
  _hausZiele() {
    const out = new Map();
    for (const sl of this.slots.values()) {
      if (sl.dose) {
        const wd = this.placed.find((p) => p.slot === sl.node)?.ids[0];
        if (wd || sl.neu) out.set(sl.dose, { ziel: sl.dose, room: sl.room, pos: sl.pos, wd: wd ?? null, neu: sl.neu ?? null }); // neu: Doppeldose noch nicht gesetzt
      } else if (sl.kind === 'ap' && this.scenario?.buero) out.set(apTarget(sl.node), { ziel: apTarget(sl.node), room: sl.room, pos: sl.pos, wd: null });
    }
    return out;
  }

  /** Patchpanels im Rack (nicht am Pult): [{ id, ports, pos }] */
  _hausPanels() {
    const out = [];
    for (const d of this.manifest.json.devices) {
      if (!d.id.startsWith('pp')) continue;
      const e = this.placed.find((p) => p.ids.includes(d.id));
      const rack = e?.rack && this.placed.find((p) => p.node === e.rack && (p.vorlage === 'kit_rack' || p.vorlage === 'kit_wallrack'));
      const rp = rack && this.slots.get(rack.slot)?.pos;
      if (!rp) continue;
      // Plan v14 C6: Wandschrank im Etagenverteiler - Hoehe aus dem Bausatz (HE 1 ueber dem Ursprung des Schranks)
      const wm = rack.vorlage === 'kit_wallrack' && this.kit.get('kit_wallrack');
      const pos = wm ? [rp[0], rp[1] + (wm.z_u1 ?? 0) + (e.u + e.he / 2 - 1) * (wm.u ?? 0.04445), rp[2]] : panelPos(rp, e.u, e.he);
      out.push({ id: d.id, ports: Object.keys(d.ports).filter((x) => /^\d\d$/.test(x)).length, pos, rack: rack.node,
        lwl: e.vorlage === 'kit_lwlpanel' }); // Hausplan: LWL-Panel (Glasfaser) nur fuer Steigleitungen
    }
    return out;
  }

  /** Belegte Panel-Ports: 'pp1/05' -> ziel (feste Leitungen, beauftragte Leitungen, AP-Punkte) */
  _hausBelegt() {
    const pad = (n) => String(n).padStart(2, '0');
    const m = new Map();
    const steig = (a, b, n, ziel) => { for (let k = 1; k <= n; k++) { m.set(`${a}/${pad(k)}`, ziel); m.set(`${b}/${pad(k)}`, ziel); } };
    for (const t of this.trunks) {
      if (t.steig) steig(t.a, t.b, t.ports, t.steig);
      else if (t.building) m.set(`${t.b}/${pad(t.first)}`, t.dose);
    }
    for (const a of this.haus.auftraege) for (const l of a.lines ?? []) {
      if (isSteig(l.ziel)) steig(l.panel, l.panel2, l.fasern, l.ziel);
      else m.set(`${l.panel}/${pad(l.port)}`, l.ziel);
    }
    return m;
  }

  /** Status eines Ziels: frei | verkabelt | bestellt | fehler (+ Panel/Port) */
  _hausStatus(ziel) {
    for (const a of this.haus.auftraege) {
      const l = a.lines?.find((x) => x.ziel === ziel);
      if (l) return { status: a.status === 'offen' ? 'bestellt' : l.fehler === 'durchgang' ? 'fehler' : 'verkabelt' /* vertauschte Etiketten sieht man im Plan nicht */, panel: l.panel, port: l.port, line: l.id };
    }
    const t = this.trunks.find((x) => x.building && (x.dose === ziel || x.steig === ziel));
    return t ? { status: 'verkabelt', panel: t.steig ? t.a : t.b, port: t.first } : { status: 'frei' };
  }

  /** Leitungen pruefen und mit Laenge versehen (Entwurf) - Fehlertext oder { lines } */
  _hausCheck(raw) {
    if (!Array.isArray(raw) || raw.length > 64) return 'höchstens 64 Leitungen je Plan';
    const ziele = this._hausZiele();
    const panels = new Map(this._hausPanels().map((p) => [p.id, p]));
    const belegt = this._hausBelegt();
    const seenZ = new Set();
    const seenP = new Set();
    const lines = [];
    for (const r of raw) {
      if (r?.typ === 'steig' || isSteig(r?.ziel)) { // Glasfaser-Steigleitung: LWL-Panel <-> LWL-Panel an einem anderen Standort
        const a = panels.get(String(r.panel ?? ''));
        const b = panels.get(String(r.panel2 ?? ''));
        if (!a || !b || a === b) return 'Steigleitung: zwei verschiedene LWL-Panels wählen';
        if (!a.lwl || !b.lwl) return 'Steigleitung nur zwischen LWL-Panels (Glasfaser, LC-Duplex)';
        if (a.rack === b.rack) return 'Steigleitung verbindet zwei Standorte – das zweite LWL-Panel muss in einem anderen Rack oder Wandschrank sitzen';
        const n = Number(r.fasern ?? Math.min(a.ports, b.ports));
        if (!(Number.isInteger(n) && n >= 1 && n <= Math.min(a.ports, b.ports))) return `Steigleitung: 1–${Math.min(a.ports, b.ports)} Fasern (Duplex-Paare)`;
        const ziel = steigZiel(a.id, b.id);
        if (this._hausStatus(ziel).status !== 'frei' || seenZ.has(ziel)) return `${ziel} ist schon verkabelt, bestellt oder doppelt im Plan`;
        for (let k = 1; k <= n; k++) for (const pp of [a, b]) {
          const ref = `${pp.id}/${String(k).padStart(2, '0')}`;
          if (belegt.has(ref) || seenP.has(ref)) return `${pp.id.toUpperCase()} Port ${k} ist schon belegt`;
          seenP.add(ref);
        }
        seenZ.add(ziel);
        lines.push({ ziel, panel: a.id, port: 1, panel2: b.id, fasern: n, m: routeLength(a.pos, b.pos) });
        continue;
      }
      const z = ziele.get(String(r?.ziel ?? ''));
      if (!z) return `unbekannte Dose oder Montagepunkt: ${r?.ziel}`;
      if (this._hausStatus(z.ziel).status !== 'frei') return `${z.ziel} ist schon verkabelt oder bestellt`;
      if (z.neu && this.haus.neu.find((f) => f.id === z.neu)?.status === 'bestellt') return `${z.ziel}: Die Doppeldose setzt der Elektriker gerade – danach die Leitung planen`;
      const pp = panels.get(String(r.panel ?? ''));
      if (!pp) return 'Patchpanel im Rack wählen';
      if (pp.lwl) return `${pp.id.toUpperCase()} ist ein LWL-Panel (Glasfaser) – Dosen und AP-Punkte gehören auf ein Kupfer-Patchpanel`;
      const port = Number(r.port);
      if (!(Number.isInteger(port) && port >= 1 && port <= pp.ports)) return `${pp.id.toUpperCase()} hat die Ports 1–${pp.ports}`;
      const ref = `${pp.id}/${String(port).padStart(2, '0')}`;
      if (belegt.has(ref) || seenP.has(ref)) return `${pp.id.toUpperCase()} Port ${port} ist schon belegt`;
      if (seenZ.has(z.ziel)) return `${z.ziel} steht doppelt im Plan`;
      seenZ.add(z.ziel); seenP.add(ref);
      lines.push({ ziel: z.ziel, panel: pp.id, port, m: routeLength(z.pos, pp.pos) });
    }
    return { lines };
  }

  /** Leitung im Kern herstellen (Dose: feste Leitung wie Plan v13 B3; AP-Punkt: Montagepunkt bereit fuer C6) */
  _hausWire(l) {
    if (l.fehler === 'durchgang') return;
    if (isSteig(l.ziel)) { // Faser n am einen Panel = Faser n am anderen (wie ein Trunk zwischen zwei Racks)
      this.trunks.push({ id: `T${this.nextId++}`, a: l.panel, b: l.panel2, first: 1, ports: l.fasern, building: true, steig: l.ziel, item: null, haus: l.id });
      this._relink();
      return;
    }
    const port = l.ist ?? l.port;
    if (isAp(l.ziel)) {
      const k = l.ziel.slice(3);
      this.haus.ap[k] = { panel: l.panel, port, line: l.id };
      const ap = this.placed.find((p) => p.slot === `slot_ap_${k}`)?.ids[0]; // Plan v14 C6: AP haengt schon
      if (ap) { this._apTrunk(ap); this._relink(); this._wifiSync(); }
      return;
    }
    const wd = this._hausZiele().get(l.ziel)?.wd;
    if (wd) this.trunks.push({ id: `T${this.nextId++}`, a: wd, b: l.panel, first: port, ports: 1, building: true, dose: l.ziel, item: null, haus: l.id });
  }

  /** Kern-Verbindungen ueber die Ports einer Leitung loesen (vor dem Umpatchen durch den Elektriker) */
  _hausUnwire(l) {
    const pad = (n) => String(n).padStart(2, '0');
    const refs = new Set([`${l.panel}/${pad(l.ist ?? l.port)}`]);
    const t = this.trunks.find((x) => x.haus === l.id);
    if (t?.steig) for (let k = 1; k <= t.ports; k++) { refs.add(`${t.a}/${pad(k)}`); refs.add(`${t.b}/${pad(k)}`); }
    if (t) { refs.add(`${t.a}/01`); this.trunks.splice(this.trunks.indexOf(t), 1); }
    if (isAp(l.ziel)) delete this.haus.ap[l.ziel.slice(3)];
    const hit = this.links.filter((x) => refs.has(x.a) || refs.has(x.b));
    for (const x of this.links) if (hit.some((h) => x === h || x.viaTrunk === h.id || h.viaTrunk === x.id) && x.coreCable) {
      const r = core.removeCable(this.t, x.coreCable);
      if (r.ok) this.t = r.value;
      x.coreCable = null; x.viaTrunk = null;
    }
  }

  /** Kanalwaende fuer neue Doppeldosen (aus den festen Dosen des Standorts) */
  _kanal() {
    return (this._kanalCache ??= kanaele([...this.slots.values()], this.manifest.json.office?.rooms ?? {}));
  }

  /** Slots der beiden Buchsen einer neuen Doppeldose (wie die festen Dosen in site.js) */
  _doseSlots(f) {
    doseBuchsen(f).forEach((pos, k) => {
      const id = f.ids[k];
      this.slots.set(`outlet_${id}`, { node: `outlet_${id}`, kind: 'fixed', vorlage: 'kit_wall_outlet', index: 1, room: f.room, buero: true,
        dose: id, device: `dose_${id.replace('-', '')}`, pos, yaw: f.yaw, neu: f.id }); // wie site.js doseNode
    });
  }

  /** Elektriker hat die Doppeldose gesetzt: Keystones einbauen (Kern-Geraete wie bei den festen Dosen) */
  _doseSetzen(f) {
    f.status = 'gesetzt';
    for (const id of f.ids) {
      const r = this._install({ vorlage: 'kit_wall_outlet', slot: `outlet_${id}`, fixed: true });
      if (r.error) console.warn('[kern] Dose', id, r.error.reason);
    }
  }

  _hausState() {
    const ziele = [...this._hausZiele().values()].map((z) => ({ ziel: z.ziel, room: z.room, pos: z.pos, neu: z.neu, ...this._hausStatus(z.ziel) }));
    const belegt = this._hausBelegt();
    const panels = this._hausPanels().map((p) => ({ id: p.id, ports: p.ports, pos: p.pos, lwl: p.lwl, rack: p.rack,
      belegt: Object.fromEntries([...belegt].filter(([r]) => r.startsWith(`${p.id}/`)).map(([r, z]) => [Number(r.split('/')[1]), z])) }));
    return { erlaubt: this.haus.erlaubt, preise: PREISE, entwurf: this.haus.entwurf.map((x) => ({ ...x })),
      offerte: offerte(this.haus.entwurf, this.haus.neu.filter((f) => f.status === 'plan').length),
      neu: this.haus.neu.map((f) => ({ ...f, ids: [...f.ids], buchsen: doseBuchsen(f) })), kanal: this.haus.erlaubt ? this._kanal() : [],
      auftraege: this.haus.auftraege.map((a) => ({ ...a, lines: a.lines?.map(({ ist, ...l }) => ({ ...l })),
        protokoll: a.status !== 'offen' && a.typ === 'neu' ? a.lines.map(messung) : null })), ap: { ...this.haus.ap }, ziele, panels,
      // Glasfaser-Steigleitungen (gezogen oder beauftragt): [{ ziel, a, b, fasern, status }]
      steig: this.haus.auftraege.flatMap((x) => (x.lines ?? []).filter((l) => isSteig(l.ziel)).map((l) => ({ ziel: l.ziel, a: l.panel, b: l.panel2, fasern: l.fasern, ...this._hausStatus(l.ziel) }))) };
  }

  _addTicket(t) {
    const w = this.scenario?.buero ? this._officeWho(t.kind, t.target) : null;
    this.tickets.push({ prio: TICKET_PRIO[t.kind] ?? 3, category: w ? 'buero' : (TICKET_CAT[t.kind] ?? 'netz'),
      reporter: w ? `${w.person} (Platz ${w.place})` : null, taken: false, asks: 0, notes: [], ...t });
  }

  /** Plan v14 C1: Antwort der meldenden Person bzw. des Monitorings auf eine Rueckfrage (ein Hinweis, wo man suchen soll) */
  _ticketAnswer(t) {
    const up = (x) => String(x ?? '').split('/')[0].toUpperCase();
    const ends = (l) => (l ? `${l.a.toUpperCase()} ↔ ${l.b.toUpperCase()}` : '');
    switch (t.kind) {
      case 'cable': { const l = this.links.find((x) => x.id === t.target) ?? null; return `«Ich habe das Kabel am Platz schon neu eingesteckt, hilft nicht.» – Die Verbindung ${ends(l)} prüfen: leuchten an beiden Enden die Link-LEDs?`; }
      case 'shutdown': return `«Die Lampe am Switch-Port ist aus, obwohl das Kabel steckt.» – Am Switch ${up(t.target)} die Konfiguration von Port ${t.target.split('/')[1]} ansehen (show interfaces status).`;
      case 'vlan': return `«Andere am gleichen Switch kommen auf den Server, ich nicht.» – Am Switch ${up(t.target)} das VLAN von Port ${t.target.split('/')[1]} mit den Nachbarports vergleichen (show vlan brief).`;
      case 'power': return `«Am Gerät leuchtet gar nichts.» – Stromkabel von ${up(t.target)} bis zur PDU verfolgen.`;
      case 'webOff': return `«Ping geht, die Webseite nicht.» – Auf ${up(t.target)} läuft der Webdienst nicht mehr (Einstellungen des Servers).`;
      case 'disk': return `Monitoring: Einschub mit roter LED an ${up(t.target)} – Ersatz-Disk aus dem Shop einsetzen.`;
      case 'badusb': return '«Ich habe ihn nicht eingesteckt.» – Nie an einem Gerät ausprobieren: melden (Sicherheitsvorfall).';
      case 'fire': return 'Sofort: CO₂-Löscher nehmen und am brennenden Gerät löschen.';
      case 'poe_phone': return `«Ich habe es schon aus- und eingesteckt.» – Das Telefon bekommt den Strom über das Kabel: am Switch mit «show power inline» Port ${String(t.port ?? '').split('/')[1] ?? ''} ansehen.`;
      case 'voice_qos': return `Monitoring: Bei Last geht Sprache unter. Auf ${up(t.target)} «show mls qos» prüfen – werden die DSCP-Markierungen der Telefone noch übernommen?`;
      case 'ap_down': return `«Der Access Point an der Decke leuchtet nicht mehr.» – Strom kommt per PoE vom Switch ${up(t.port)}: «show power inline».`;
      case 'guest_vlan': return `Monitoring: Im WLAN-Controller ${up(t.target)} das VLAN des Gäste-WLANs mit dem Büro-WLAN vergleichen.`;
      case 'port_crc': return `Monitoring: Port ${String(t.target).toUpperCase()} zählt laufend FCS-Fehler («show interfaces counters errors»). Die Buchse ist defekt – die Gegenstelle auf einen freien, heilen Port umstecken (und den Port gleich konfigurieren).`;
      case 'port_duplex': return `Monitoring: An ${String(t.target).toUpperCase()} steigen FCS-Fehler und späte Kollisionen («show interfaces counters errors») – typisch für einen Duplex-Konflikt. Am Port «duplex auto» setzen.`;
      case 'port_flap': return `Monitoring: Der Link an ${String(t.target).toUpperCase()} geht alle paar Sekunden auf und ab («show interfaces counters errors», Spalte Link-Flaps). Gegenstelle an einen anderen Port umstecken.`;
      case 'zug': return `Monitoring: Das Kabel an ${up(t.target)} war zu straff gespannt und ist herausgerutscht – mit längerem Kabel neu stecken.`;
      default: return 'Keine weiteren Angaben – Monitoring und Geräte-LEDs prüfen.';
    }
  }

  /** Nach jeder Aenderung: geloeste Tickets abschliessen, Praemie gutschreiben (im Betrieb schneller = mehr) */
  _checkTickets() {
    const now = this.betrieb?.ticks ?? 0;
    for (const t of this.tickets) {
      if (t.solved !== null || !this._fixed(t)) continue;
      let base = FAULTS[t.kind].bonus;
      if (t.kind === 'badusb') { t.how = this.usb.state === 'gemeldet' ? 'gemeldet' : 'neu aufgesetzt'; if (t.how !== 'gemeldet') base = 40; }
      if (t.kind === 'fire') { t.how = t.damage ? 'Gerät ersetzt' : 'rechtzeitig gelöscht'; if (t.damage) base = Math.round(base / 3); }
      t.solved = now;
      t.bonus = this.betrieb ? Math.max(Math.round(base / 2), base - 10 * (now - t.opened)) : base;
      if (t.kind === 'pdu_fail' || t.kind === 'blackout') { t.how = t.hit ? 'Dienste ausgefallen' : 'überbrückt'; t.bonus = t.hit ? 0 : base; }
      if (t.kind === 'cooling_fail') { t.how = t.hit ? 'überhitzt' : 'überbrückt'; t.bonus = t.hit ? 0 : base; }
      if (t.kind === 'change') { const late = now - t.end > CHANGE_GRACE; t.how = late ? 'verspätet' : 'planmässig'; t.bonus = late ? Math.round(base / 3) : base; t.phase = 'erledigt'; }
      if (t.asks) t.bonus = Math.max(0, t.bonus - ASK_COST * t.asks); // Plan v14 C1: Rueckfragen kosten Praemie
      if (!this.unlimited) this.budget = +(this.budget + t.bonus).toFixed(2);
      if (this.betrieb) this.betrieb.bonus += t.bonus;
      if (t.kind === 'badusb') this.usb = null; // erledigt: der naechste Stick kann kommen
    }
  }

  _delta(before, add, remove) {
    this._checkTickets();
    this._trackAlarm();
    super._delta(before, add, remove);
  }

  /** Plan v17 K3: Ziel «alarm» - nach jeder Aenderung merken, ob der Metrik-Alarm ausgeloest hat (auch beim stillen Nachspielen) */
  _trackAlarm() {
    for (const g of this.scenario?.ziele ?? []) {
      if (g.typ !== 'alarm' || this.alarmSeen.has(g.server)) continue;
      const d = this._dev(g.server);
      if (!d?.metricsServer || !this.powered.has(g.server)) continue;
      if ((this._nmsSim().getDeviceState(d.id)?.metricsServer?.alerts ?? []).some((a) => a.state === 'firing')) this.alarmSeen.add(g.server);
    }
  }

  _emitFull() { // Ein-/Ausbau (z.B. abgebranntes Geraet raus) kann ein Ticket loesen
    this._checkTickets();
    super._emitFull();
  }

  /** Plan v5 J: ein Betriebstakt - Kundendienste pruefen, Einnahmen und SLA-Strafen verbuchen */
  /** Leistung (Plan v17): eine Dienst-Pruefung des naechsten Takts im Voraus rechnen (Leerlauf). Aendert keinen Zustand, nur den
   *  Merker je Netz - der Takt selbst rechnet bei gleichem Netz nicht mehr. -> true, solange noch etwas offen ist */
  prewarmTick() {
    const b = this.betrieb;
    if (!b?.services?.length) return false;
    const net = this._simT();
    if (this._svcNet !== net) { this._svcNet = net; this._svcUp = new Map(); }
    const x = b.services.find((s) => !this._svcUp.has(`${s.from} ${s.url}`));
    if (!x) return false;
    this._svcUp.set(`${x.from} ${x.url}`, core.evaluateGoal(net, { id: 'svc', text: '', check: { type: 'http', from: x.from, url: x.url } }).passed);
    return true;
  }

  _tick() {
    const b = this.betrieb;
    b.ticks++;
    // Plan v9: Stromausfaelle enden (Sicherung wieder drin, Netz zurueck)
    const ended = this.outages.filter((o) => o.until <= b.ticks);
    if (ended.length) { this.outages = this.outages.filter((o) => o.until > b.ticks); this._powerSync(); }
    this._heatTick();
    this._changeTick(b.ticks);
    this._zugTick(b.ticks);
    this._zutrittTick(b.ticks);
    const net = this._simT();
    const window = this.outages.some((o) => o.kind === 'change'); // Plan v10 B4: angekuendigtes Wartungsfenster - keine SLA-Strafe
    // Leistung (HD-Ruckler): jede Pruefung bootet eine Simulation (~10-40 ms je Dienst). Bei gleichem Netz gleiches Ergebnis -
    // Ergebnis je Netz merken (deterministisch, beim Nachspielen identisch)
    if (this._svcNet !== net) { this._svcNet = net; this._svcUp = new Map(); }
    for (const x of b.services) {
      const key = `${x.from} ${x.url}`;
      if (!this._svcUp.has(key)) this._svcUp.set(key, core.evaluateGoal(net, { id: 'svc', text: '', check: { type: 'http', from: x.from, url: x.url } }).passed);
      x.up = this._svcUp.get(key);
      let delta = 0;
      if (x.up) { x.down = 0; x.upTicks++; delta = x.chf; b.income += x.chf; } else if (window) { x.down = 0; } else {
        x.down++;
        if (x.down > SLA_GRACE) { const pen = Math.round(x.chf / 2); b.penalty += pen; delta = -pen; }
      }
      if (!this.unlimited) this.budget = +(this.budget + delta).toFixed(2);
    }
    // Plan v9: faellt waehrend eines Stromausfalls ein Dienst aus, war er nicht ueberbrueckt
    if (b.services.some((x) => !x.up)) for (const t of this.tickets) if (t.solved === null && /^(pdu_fail|blackout)$/.test(t.kind)) t.hit = true;
  }

  /** Kollision 3: straffe Kabel (link.zug) rutschen nach ZUG_TICKS Takten aus dem Port - Ticket, Kabel ins Inventar */
  _zugTick(n) {
    for (const l of this.links.filter((x) => x.zug && n - (x.zugSince ?? 0) >= ZUG_TICKS)) {
      const host = [l.a, l.b].map((p) => p.split('/')[0]).find((d) => /^(srv|nb)/.test(d)) ?? l.b.split('/')[0];
      if (l.item) this.inventory[l.item] = (this.inventory[l.item] ?? 0) + 1;
      this._remove(l, 'Stecker herausgerutscht (Kabel unter Zug)', 'fault');
      this._addTicket({ id: `T${this.tickets.length + 1}`, kind: 'zug', name: FAULTS.zug.name, target: l.a, ports: [l.a, l.b], opened: n, solved: null, bonus: 0,
        text: `${host.toUpperCase()} ist plötzlich offline. Am Rack hängt ein Stecker lose heraus – das Kabel war zu straff gespannt. Wieder einstecken, diesmal mit einem längeren Kabel (Durchhang).` });
    }
  }

  // ---------- Zutritt (2026-12-08): Rack-Tueren, Schloesser, Badges, Protokoll ----------
  _rackSec(rack) { return (this.racksec[rack] ??= { front: true, rear: true, locked: false }); }
  /** Rack eines Geraets (Id) oder eines Ports (sw1/03); ein Rack selbst (rack_8) */
  _secRackOf(ref) {
    if (typeof ref !== 'string') return null;
    if (/^rack_\d+$/.test(ref)) return ref;
    const id = ref.split('/')[0];
    const e = this.placed.find((p) => p.ids?.includes(id) || p.node === id);
    return e?.rack ?? (e?.vorlage === 'kit_rack' ? e.node : null);
  }
  /** Grund, warum diese Absicht an einem abgeschlossenen Rack nicht geht, sonst null */
  _lockedFor(i) {
    if (this._inSetup || !Object.values(this.racksec).some((r) => r.locked)) return null;
    const refs = { link: [i.from, i.to], unlink: [i.port], sfp_insert: [i.port], sfp_remove: [i.port], cable_label: [i.port],
      install: [i.rack], uninstall: [i.device], label: [i.device], extinguish: [i.device], disk_swap: [i.device] }[i.action] ?? [];
    const rack = refs.map((r) => this._secRackOf(r)).find((r) => r && this.racksec[r]?.locked);
    return rack ? `${rack.replace('rack_', 'Rack ')} ist abgeschlossen – zuerst mit dem Badge aufschliessen` : null;
  }
  _accessLog(badge, zone, ok, n = this.betrieb?.ticks ?? 0, night = false) {
    if (!this.zutritt) return;
    this.zutritt.log.push({ n, time: accessTime(n, night), badge, zone, ok });
    if (this.zutritt.log.length > 200) this.zutritt.log.shift();
  }
  /** scenario.zutritt.vorfall { tick, badge, zone }: nachts benutzt jemand einen Badge -> Protokoll + Ticket */
  _zutrittTick(n) {
    const v = this.scenario?.zutritt?.vorfall;
    if (!v || n !== v.tick || !this.zutritt) return;
    const b = this.zutritt.badges.find((x) => x.id === v.badge);
    const ok = !!b?.active && (b.zones ?? []).includes(v.zone);
    this._accessLog(v.badge, v.zone, ok, n, true);
    this._addTicket({ id: `T${this.tickets.length + 1}`, kind: 'zutritt', name: FAULTS.zutritt.name, target: v.badge, opened: n, solved: null, bonus: 0,
      text: `Der Sicherheitsdienst meldet: Heute Nacht um 02:14 hat jemand ${v.zone === 'raum' ? 'den Serverraum' : v.zone.replace('rack_', 'Rack ')} geöffnet${ok ? '' : ' (versucht)'}. Im Zutrittsprotokoll (Badge-Leser an der Tür) nachsehen, wessen Badge das war, und ihn sperren, wenn die Person keinen Zutritt mehr braucht.` });
  }

  // ---------- Plan v10 B4: Change-Management ----------
  /** scenario.betrieb.changes: [{ id, target, ankuendigung, start, dauer }] - Ticket bei der Ankuendigung, im Fenster ist
   *  das Geraet ausgebaut, danach kommt ein neues mit Werkseinstellungen: Konfiguration zurueckspielen (TFTP) */
  _changeTick(n) {
    for (const c of this.scenario?.betrieb?.changes ?? []) {
      const cid = this.coreId.get(c.target);
      if (!cid) continue;
      const end = c.start + (c.dauer ?? 3);
      let t = this.tickets.find((x) => x.kind === 'change' && x.change === c.id);
      if (n === (c.ankuendigung ?? 1) && !t) {
        this._addTicket({ id: `T${this.tickets.length + 1}`, kind: 'change', change: c.id, name: `${FAULTS.change.name} ${c.id}`, target: c.target,
          opened: n, solved: null, bonus: 0, phase: 'angekündigt', start: c.start, end, backup: false, text: '' });
        t = this.tickets.at(-1);
      }
      if (!t || t.solved !== null) continue;
      const name = c.target.toUpperCase();
      if (n === c.start) {
        t.backup = this._hasConfigBackup(c.target);
        t.snapshot = configPairs(core.runningConfig(core.getDevice(this.t, cid)));
        this.outages.push({ kind: 'change', target: c.target, until: end });
        t.phase = 'läuft';
        this._powerSync();
      }
      if (n === end && t.phase === 'läuft') {
        this._factoryReset(c.target);
        t.phase = 'zurück';
        this._powerSync();
      }
      t.text = {
        angekündigt: `Geplant: ${name} wird in Takt ${c.start}–${end} getauscht (Wartungsfenster, ${end - n} Takte ab jetzt). Das neue Gerät kommt mit Werkseinstellungen. Jetzt die Konfiguration sichern: TFTP-Server auf einem Server einschalten, dann an der Konsole von ${name}: copy running-config tftp://<Server-IP>/${c.target}-confg`,
        läuft: `Wartungsfenster läuft: ${name} ist ausgebaut (bis Takt ${end}). Keine SLA-Strafe im Fenster.${t.backup ? ' Die Konfiguration ist gesichert.' : ' Achtung: Es gibt keine Sicherung – die Konfiguration muss danach von Hand neu eingegeben werden.'}`,
        zurück: `Neuer ${name} eingebaut (Werkseinstellungen). Konfiguration zurückspielen – zuerst eine Adresse im Netz des TFTP-Servers (interface vlan 1), dann copy tftp://<Server-IP>/${c.target}-confg running-config. Bis Takt ${end + CHANGE_GRACE} gilt der Change als planmässig.`,
      }[t.phase] ?? t.text;
    }
  }

  /** Liegt auf einem Server mit TFTP-Dienst eine Konfiguration dieses Geraets? */
  _hasConfigBackup(dev) {
    const cid = this.coreId.get(dev);
    const name = cid && core.getDevice(this.t, cid)?.name;
    const re = new RegExp(`^hostname ${name}$`, 'm'); // f.from ist die IP-Adresse des Absenders
    return this.t.devices.some((d) => d.tftpServer && (d.files ?? []).some((f) => f.kind === 'config' && re.test(f.content)));
  }

  /** Laufende Konfiguration enthaelt wieder alles, was vor dem Tausch drin war */
  _configRestored(t) {
    const cid = this.coreId.get(t.target);
    const d = cid && core.getDevice(this.t, cid);
    if (!d || !this.powered.has(t.target)) return false;
    const now = new Set(configPairs(core.runningConfig(d)));
    return (t.snapshot ?? []).every((x) => now.has(x));
  }

  /** Neues Geraet gleichen Typs mit Werkseinstellungen an derselben Stelle (Kabel und SFP-Module bleiben) */
  _factoryReset(dev) {
    const cid = this.coreId.get(dev);
    const old = core.getDevice(this.t, cid);
    const opts = ['switch', 'l3switch'].includes(old.type) ? { ports: SWITCH_PORTS, sfpSlots: SWITCH_SFP } : ['router', 'firewall'].includes(old.type) ? { ports: 4 } : undefined;
    const r = val(core.addDevice(core.emptyTopology(), old.type, old.name, old.position ?? { x: 0, y: 0 }, opts));
    const fresh = core.getDevice(r.topology, r.id);
    const dev2 = { ...fresh, id: old.id, name: old.name, position: old.position,
      interfaces: fresh.interfaces.map((i, k) => ({ ...i, mac: old.interfaces[k]?.mac ?? i.mac, ...(old.interfaces[k]?.sfp ? { sfp: old.interfaces[k].sfp } : {}) })) };
    this.t = { ...this.t, devices: this.t.devices.map((d) => (d.id === cid ? dev2 : d)) };
    this.savedShut.delete(dev);
    for (const [sid, x] of this.sessionDev) if (x === dev) { this.sessions.delete(sid); this.sessionDev.delete(sid); }
  }

  /** Plan v10 N6: Kommt eine Meldung von `dev` beim Server an (kind 'trap': SNMP-Trap linkDown/linkUp beim Manager;
   *  'syslog': Eintrag im Syslog)? Deterministisch: Netz booten, an `dev` einen verbundenen Port kurz ab- und wieder
   *  einschalten, dann beim Server nach dem Geraet suchen (Name oder eine seiner Adressen). */
  _eventProbe(dev, server, kind) {
    const cid = this.coreId.get(dev);
    const sid = this.coreId.get(server);
    const d = cid && core.getDevice(this.t, cid);
    if (!d || !sid || !this.powered.has(dev)) return false;
    const key = `${kind}:${dev}>${server}`;
    this._probeMemo ??= new Map();
    const memo = this._probeMemo.get(key);
    if (memo && memo.t === this.t) return memo.ok;
    const k = d.interfaces.findIndex((i, n) => !i.shutdown && this.t.cables.some((c) => (c.a.device === cid && c.a.iface === n) || (c.b.device === cid && c.b.iface === n)));
    let ok = false;
    if (k >= 0) {
      const sim = new core.Simulation(this.t);
      sim.runUntil(SIM_BOOT_MS);
      sim.updateTopology(val(core.setInterfaceShutdown(this.t, cid, k, true)));
      sim.runUntil(sim.now + 2000);
      sim.updateTopology(this.t);
      sim.runUntil(sim.now + 3000);
      const n = d.name.toLowerCase();
      const ips = new Set([...(d.interfaces ?? []), ...(d.svis ?? [])].map((i) => String(i.ip ?? '').split('/')[0]).filter(Boolean));
      const st = sim.getDeviceState(sid) ?? {};
      ok = kind === 'trap' ? (st.snmpManager?.traps ?? []).some((x) => ips.has(x.from) && /^link/.test(x.trap))
        : (st.syslog ?? []).some((e) => String(e.host ?? '').toLowerCase() === n);
    }
    this._probeMemo.set(key, { t: this.t, ok });
    return ok;
  }

  /** Plan v10 N5: Aktion in der laufenden Simulation (Sicherung, Wiederherstellung) - Meldungen + bleibende Aenderungen */
  _simAction(cid, act) {
    const sim = this._liveSim();
    const from = sim.getDeviceState(cid).console.length;
    act(sim);
    sim.runUntil(sim.now + SIM_ACTION_MS);
    const codes = sim.getDeviceState(cid).console.slice(from).map((l) => l.code);
    let t = this.t;
    for (const f of sim.takePersisted()) t = f(t);
    if (t !== this.t) this.t = t;
    return codes;
  }

  /** Konsole: TFTP-Uebertragung in der Simulation; abgelegte Dateien bzw. geholte Konfiguration bleiben (auch beim Nachspielen) */
  _consoleTftp(cid, action) {
    if (this.scenario?.verbund) return { lines: ['% TFTP ist in der Verbundaufgabe nicht verfügbar'] };
    const sim = this._liveSim();
    const from = sim.getDeviceState(cid).console.length;
    sim.tftp(cid, action);
    sim.runUntil(sim.now + SIM_ACTION_MS);
    const lines = sim.getDeviceState(cid).console.slice(from).map((l) => tftpLine(l.code, l.params)).filter(Boolean).flatMap((l) => l.split('\n'));
    let t = this.t;
    for (const f of sim.takePersisted()) t = f(t);
    return { lines, t: t !== this.t ? t : null };
  }

  /** Plan v10 B1: je Betriebstakt - Rack ueber T_CRIT zaehlt hoch, nach OVERHEAT_TICKS schaltet es ab (Schutzabschaltung);
   *  abgeschaltet und unter RECOVER_T laeuft es wieder. Waehrend eines Kuehlungsausfalls: kritisch = nicht ueberbrueckt. */
  _heatTick() {
    const th = this.thermal();
    let change = false;
    for (const [node, r] of Object.entries(th.racks)) {
      if (this.overheated.has(node)) {
        // wie warm waere das Rack, wenn seine Geraete wieder liefen?
        const ids = this.placed.filter((p) => p.rack === node).flatMap((p) => p.ids).filter((id) => this.hardwired.has(id) || this.links.some((l) => l.power === id));
        if (this.thermal(ids).racks[node].t < RECOVER_T) { this.overheated.delete(node); this.hotTicks.delete(node); change = true; }
        for (const t of this.tickets) if (t.solved === null && t.kind === 'cooling_fail') t.hit = true;
        continue;
      }
      if (r.t > T_CRIT && r.kw > 0) {
        const n = (this.hotTicks.get(node) ?? 0) + 1;
        this.hotTicks.set(node, n);
        if (n >= OVERHEAT_TICKS) { this.overheated.add(node); change = true; }
      } else this.hotTicks.delete(node);
      if (r.state === 'kritisch') for (const t of this.tickets) if (t.solved === null && t.kind === 'cooling_fail') t.hit = true;
    }
    if (change) this._powerSync();
  }

  _handle(intent, seq) {
    const reject = (code, reason) => ({ type: 'reject', seq, code, reason });
    const leyoos = leyoosAktion(this, intent, seq); // leyoOS-Weboberflaeche (leyoos-kern.js)
    if (leyoos) return leyoos;
    if (intent.action === 'trip') {
      // Plan v7: das Spiel meldet die Kabel, die im Gang auf dem Boden liegen (Geometrie kennt nur das Spiel).
      // Jede Meldung ersetzt die vorige; neu gemeldete Kabel kosten je TRIP_FINE (einmal je gestecktem Kabel).
      if (!Array.isArray(intent.links) || intent.links.length > 500) return reject('rule', 'ungueltige Meldung');
      const known = new Set(this.links.map((l) => l.id));
      const links = [...new Set(intent.links.filter((id) => typeof id === 'string' && known.has(id)))].sort();
      // vom Szenario verlegte Kabel (fertiges RZ) kosten keine Busse - die hat nicht der Spieler hingelegt
      const preset = new Set(this.links.filter((l) => l.preset).map((l) => l.id));
      const fresh = links.filter((id) => !this.tripFined.has(id) && !preset.has(id));
      for (const id of fresh) this.tripFined.add(id);
      const fine = fresh.length * TRIP_FINE;
      this.tripFines += fine;
      if (fine && !this.unlimited) this.budget = +(this.budget - fine).toFixed(2);
      if (fine && this.betrieb) this.betrieb.penalty += fine;
      this.trips = links;
      if (typeof intent.watch === 'boolean') {
        this.tripState.on = intent.watch;
        if (intent.watch) this.tripState.watched = true; else if (this.tripState.watched) this.tripState.off = true;
      }
      this._delta(this._leds(), [], []);
      return { type: 'ack', seq, rev: this.rev, fine, fresh };
    }
    // ---------- Plan v9: Fehlersuche (zufaellige Fehler + Hinweise) ----------
    if (intent.action === 'puzzle') {
      const n = this.scenario?.fehlersuche?.anzahl;
      if (!n) return reject('rule', 'hier gibt es keine Fehlersuche');
      if (this.puzzle) return reject('rule', 'die Fehler sind schon verteilt');
      const seed = Number(intent.seed) >>> 0;
      const before = this._leds();
      const { faults, add } = rollPuzzle(this, seed, n, this.scenario.fehlersuche.arten ?? null);
      this.puzzle = { seed, faults, hints: [] };
      this._delta(before, add, []);
      return { type: 'ack', seq, rev: this.rev, count: faults.length };
    }
    if (intent.action === 'hint') {
      if (!this.puzzle) return reject('rule', 'hier gibt es keine Hinweise');
      const text = nextHint(this, this.puzzle);
      if (!text) return reject('rule', 'Alle Fehler sind behoben – prüfe die Ziele oben links.');
      const before = this._leds();
      this.puzzle.hints.push(text);
      this.hintsUsed++;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev, hint: text };
    }
    // Plan v14 C1: Ticketsystem - uebernehmen, Notiz (Loesungsweg), Rueckfrage. Geloest wird nur durch den Kern (Ursache behoben).
    if (intent.action === 'ticket_take' || intent.action === 'ticket_note' || intent.action === 'ticket_ask') {
      const t = this.tickets.find((x) => x.id === intent.ticket);
      if (!t) return reject('rule', 'Ticket nicht gefunden');
      const before = this._leds();
      const tick = this.betrieb?.ticks ?? 0;
      let answer;
      if (intent.action === 'ticket_take') {
        if (t.solved !== null) return reject('rule', 'Ticket ist schon gelöst');
        if (t.taken) return reject('rule', 'Ticket ist schon übernommen');
        t.taken = true;
        t.notes.push({ at: tick, kind: 'take', text: 'Übernommen' });
      } else if (intent.action === 'ticket_note') {
        const text = String(intent.text ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, TICKET_NOTE_MAX);
        if (!text) return reject('rule', 'Notiz ist leer');
        if (t.notes.filter((x) => x.kind === 'note').length >= TICKET_NOTES) return reject('rule', `höchstens ${TICKET_NOTES} Notizen je Ticket`);
        t.notes.push({ at: tick, kind: 'note', text });
      } else {
        if (t.solved !== null) return reject('rule', 'Ticket ist schon gelöst');
        if (t.asks >= 1) return reject('rule', 'Die Rückfrage ist schon beantwortet (siehe Verlauf)');
        t.asks++;
        answer = this._ticketAnswer(t);
        t.notes.push({ at: tick, kind: 'answer', text: answer });
      }
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev, ticket: t.id, ...(answer ? { answer } : {}) };
    }
    if (/^install_(plan|order|done|claim|accept|dose|dose_remove)$/.test(intent.action ?? '')) { // Plan v14 C3b: Hausinstallationsplan
      const h = this.haus;
      if (!h.erlaubt) return reject('rule', 'In diesem Level ist die Gebäudeverkabelung vorgegeben – kein Elektriker');
      const before = this._leds();
      const tick = this.betrieb?.ticks ?? 0;
      let extra = {};
      let full = false; // Doppeldosen gesetzt -> neue Geraete (voller Zustand)
      if (intent.action === 'install_dose') { // 2026-12-24: neue Doppeldose im Bruestungskanal planen
        const room = String(intent.room ?? '');
        const [x, z] = [Number(intent.x), Number(intent.z)];
        if (!Number.isFinite(x) || !Number.isFinite(z)) return reject('rule', 'Lage der Dose fehlt');
        const lage = doseAnKanal(this._kanal(), room, x, z);
        if (!lage) return reject('rule', 'In diesem Raum gibt es keinen Brüstungskanal');
        if (h.neu.length >= 24) return reject('rule', 'höchstens 24 neue Doppeldosen');
        const m = lage.mitte;
        const nah = [...this.slots.values()].find((sl) => sl.dose && sl.room === room && Math.hypot(sl.pos[0] - m[0], sl.pos[2] - m[2]) < DOSE_ABSTAND - 0.02); // Buchse der Nachbardose 2 cm neben ihrer Mitte
        if (nah) return reject('rule', `Zu nah an der Dose ${nah.dose} – mindestens ${Math.round(DOSE_ABSTAND * 100)} cm Abstand`);
        const ids = neueDosenIds(room, [...this.slots.values()].filter((sl) => sl.dose).map((sl) => sl.dose));
        const f = { id: ids[0], ids, room, mitte: m, yaw: lage.yaw, langs: lage.langs, status: 'plan', order: null };
        h.neu.push(f);
        this._doseSlots(f);
        extra = { dose: f.id, ids };
      } else if (intent.action === 'install_dose_remove') {
        const f = h.neu.find((x) => x.id === intent.dose || x.ids.includes(intent.dose));
        if (!f) return reject('rule', 'keine neue Doppeldose');
        if (f.status !== 'plan') return reject('rule', `${f.ids.join('/')} ist schon beim Elektriker bestellt`);
        h.entwurf = h.entwurf.filter((l) => !f.ids.includes(l.ziel));
        h.neu.splice(h.neu.indexOf(f), 1);
        for (const id of f.ids) this.slots.delete(`outlet_${id}`);
      } else if (intent.action === 'install_plan') {
        const r = this._hausCheck(intent.lines);
        if (typeof r === 'string') return reject('rule', r);
        h.entwurf = r.lines;
      } else if (intent.action === 'install_order') {
        const rahmen = h.neu.filter((f) => f.status === 'plan');
        if (!h.entwurf.length && !rahmen.length) return reject('rule', 'der Plan ist leer – zuerst Dosen oder Montagepunkte wählen');
        const r = this._hausCheck(h.entwurf);
        if (typeof r === 'string') return reject('rule', r);
        const { total } = offerte(r.lines, rahmen.length);
        if (!this.unlimited && this.budget < total) return reject('budget', `Offerte CHF ${total.toFixed(2)} – Budget reicht nicht`);
        if (!this.unlimited) this.budget = +(this.budget - total).toFixed(2);
        const id = `A${++h.n}`;
        h.auftraege.push({ id, typ: 'neu', status: 'offen', at: tick, chf: total, lines: r.lines.map((l, i) => ({ id: `${id}-${i + 1}`, ...l, fehler: null })),
          ...(rahmen.length ? { rahmen: rahmen.map((f) => f.id) } : {}) });
        for (const f of rahmen) { f.status = 'bestellt'; f.order = id; }
        h.entwurf = [];
        extra = { order: id, chf: total };
      } else if (intent.action === 'install_done') {
        const a = h.auftraege.find((x) => x.id === intent.order);
        if (!a || a.status !== 'offen') return reject('rule', 'kein offener Auftrag');
        if (a.typ === 'neu') {
          const f = h.fehler ? rollFault(`${this.scenario?.id ?? ''}:${a.id}`, a.lines) : null;
          if (f?.kind === 'durchgang') a.lines.find((l) => l.id === f.lines[0]).fehler = 'durchgang';
          if (f?.kind === 'etikett') {
            const [x, y] = f.lines.map((id) => a.lines.find((l) => l.id === id));
            x.fehler = y.fehler = 'etikett';
            x.ist = y.port; y.ist = x.port;
          }
          for (const f of h.neu.filter((x) => x.order === a.id)) { this._doseSetzen(f); full = true; } // zuerst die neuen Dosen, dann die Leitungen
          for (const l of a.lines) this._hausWire(l);
          a.status = 'ausgefuehrt';
        } else { // Reklamation
          const src = h.auftraege.find((x) => x.id === a.von);
          const l = src.lines.find((x) => x.id === a.line);
          const group = l.fehler === 'etikett' ? src.lines.filter((x) => x.fehler === 'etikett') : l.fehler ? [l] : [];
          for (const x of group) { this._hausUnwire(x); x.fehler = null; delete x.ist; this._hausWire(x); }
          a.befund = group.length ? `behoben: ${group.map((x) => x.ziel).join(', ')}` : 'Leitung in Ordnung – Anfahrt verrechnet';
          if (!group.length && !this.unlimited) { a.chf = PREISE.anfahrt; this.budget = +(this.budget - PREISE.anfahrt).toFixed(2); }
          a.status = 'erledigt';
        }
        this._relink();
        a.done = tick;
      } else if (intent.action === 'install_claim') {
        const src = h.auftraege.find((x) => x.typ === 'neu' && x.lines.some((l) => l.id === intent.line));
        if (!src || src.status !== 'ausgefuehrt') return reject('rule', 'nur Leitungen aus einem ausgeführten, noch nicht abgenommenen Auftrag');
        if (h.auftraege.some((x) => x.typ === 'reklamation' && x.status === 'offen' && x.von === src.id)) return reject('rule', 'zu diesem Auftrag läuft schon eine Reklamation');
        const l = src.lines.find((x) => x.id === intent.line);
        const id = `A${++h.n}`;
        h.auftraege.push({ id, typ: 'reklamation', status: 'offen', at: tick, chf: 0, von: src.id, line: l.id, ziel: l.ziel, text: String(intent.text ?? '').slice(0, 200) });
        extra = { order: id };
      } else {
        const a = h.auftraege.find((x) => x.id === intent.order);
        if (!a || a.typ !== 'neu' || a.status !== 'ausgefuehrt') return reject('rule', 'nur ein ausgeführter Auftrag lässt sich abnehmen');
        if (h.auftraege.some((x) => x.typ === 'reklamation' && x.status === 'offen' && x.von === a.id)) return reject('rule', 'zuerst die offene Reklamation abwarten');
        if (a.lines.some((l) => !messung(l).ok)) return reject('rule', 'das Messprotokoll zeigt Mängel – zuerst reklamieren');
        a.status = 'abgenommen';
        a.accepted = tick;
      }
      this._delta(before, [], []);
      if (full) this._emitFull();
      return { type: 'ack', seq, rev: this.rev, ...extra };
    }
    if (intent.action === 'fault') {
      // Plan v5 I: Stoerung (vom Spiel im Betrieb oder von der Lehrperson ausgeloest) -> Ticket. Nur, was im Aufbau moeglich ist.
      const c = this.faultCandidates().find((x) => x.kind === intent.kind && x.target === intent.target);
      if (!c) return reject('rule', 'diese Stoerung ist hier nicht moeglich');
      const before = this._leds();
      const same = this.tickets.find((t) => t.kind === c.kind && t.target === c.target && t.solved === null);
      if (same) { // zweite Disk im selben Server
        this._applyFault(c.kind, c.target);
        same.text = `${c.target.toUpperCase()}: Auch die zweite Festplatte ist ausgefallen – die Daten sind weg. Beide Disks tauschen, dann Webseite und Load Balancer neu einrichten (Backup!).`;
        this._delta(before, [], []);
        return { type: 'ack', seq, rev: this.rev, ticket: same.id };
      }
      const text = this._ticketText(c.kind, c.target);
      const extra = this._applyFault(c.kind, c.target);
      this._addTicket({ id: `T${this.tickets.length + 1}`, kind: c.kind, name: FAULTS[c.kind].name, target: c.target, text,
        opened: this.betrieb?.ticks ?? 0, solved: null, bonus: 0, ...extra });
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev, ticket: this.tickets.at(-1).id };
    }
    // ---------- Plan v5 H: physische Vorfaelle ----------
    if (intent.action === 'usb_report' || intent.action === 'usb_plug') {
      if (this.usb?.state !== 'liegt') return reject('rule', 'hier liegt kein USB-Stick');
      const before = this._leds();
      if (intent.action === 'usb_report') this.usb = { state: 'gemeldet' };
      else {
        const d = this._dev(intent.device);
        if (!d || d.type !== 'notebook' || !this.powered.has(intent.device)) return reject('rule', 'nur in ein eingeschaltetes Notebook');
        // BadUSB: gibt sich als Tastatur aus und tippt in Sekunden Befehle - hier: Netzwerk verstellt, Hintertuer offen
        this.usb = { state: 'eingesteckt', nb: intent.device };
        this.compromised.add(intent.device);
        this.t = val(core.configureHost(this.t, d.id, { ip: '', mask: '', gateway: '', dns: '' }));
        const t = this.tickets.find((x) => x.kind === 'badusb' && x.solved === null);
        if (t) t.text = `Der Stick war eine «Rubber Ducky»: Er hat sich als Tastatur ausgegeben und auf ${intent.device.toUpperCase()} Befehle getippt – Netzwerk verstellt, Hintertür offen. ${intent.device.toUpperCase()} neu aufsetzen (Notebook → Sicherheit) und neu einrichten.`;
      }
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'host_reset') {
      if (!this.compromised.has(intent.device)) return reject('rule', 'dieses Notebook ist nicht kompromittiert');
      const before = this._leds();
      this.compromised.delete(intent.device);
      const d = this._dev(intent.device);
      this.t = val(core.configureHost(this.t, d.id, { ip: '', mask: '', gateway: '', dns: '' }));
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'extinguish') {
      if (!this.fires.has(intent.device)) return reject('rule', 'hier brennt nichts');
      if (this.modus === 'katalog' && !(this.inventory[CO2_ITEM] > 0)) return reject('budget', 'kein CO₂-Löscher im Inventar – im Shop kaufen (B)');
      const before = this._leds();
      if (this.modus === 'katalog') this.inventory[CO2_ITEM]--; // leer gesprueht
      this.fires.delete(intent.device);
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'fire_damage') {
      // vom Spiel nach 30 s ohne Loeschen: das Geraet ist verloren (aus, nicht mehr einschaltbar)
      if (!this.fires.has(intent.device)) return reject('rule', 'hier brennt nichts');
      const before = this._leds();
      this.fires.delete(intent.device);
      this._setPower(intent.device, false, true);
      this.broken.add(intent.device);
      const t = this.tickets.find((x) => x.kind === 'fire' && x.target === intent.device && x.solved === null);
      if (t) { t.damage = true; t.text = `${intent.device.toUpperCase()} ist ausgebrannt. Kabel abziehen, Gerät ausbauen (R) – es ist Schrott –, ein neues kaufen, einbauen und neu einrichten.`; }
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'disk_replace') {
      const d = this.disks.get(intent.device);
      const k = Number(intent.slot);
      if (!d || d[k] !== 'defekt') return reject('rule', 'in diesem Einschub steckt keine defekte Festplatte');
      if (this.modus === 'katalog' && !(this.inventory[DISK_ITEM] > 0)) return reject('budget', 'keine Ersatz-Festplatte im Inventar – im Shop kaufen (B)');
      const before = this._leds();
      if (this.modus === 'katalog') this.inventory[DISK_ITEM]--;
      d[k] = 'ok'; // Hot-Swap, RAID baut den Spiegel neu auf
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    // ---------- Zutritt ----------
    if (intent.action === 'rack_door') {
      const rack = this._secRackOf(intent.rack);
      if (!rack || !this.placed.some((p) => p.node === rack)) return reject('rule', 'dieses Rack gibt es nicht');
      if (!['front', 'rear'].includes(intent.side)) return reject('rule', 'Tür vorne oder hinten');
      const s = this._rackSec(rack);
      if (s.locked) return reject('locked', `${rack.replace('rack_', 'Rack ')} ist abgeschlossen`);
      s[intent.side] = !!intent.open;
      this._delta(this._leds(), [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'rack_lock') {
      const rack = this._secRackOf(intent.rack);
      if (!rack || !this.placed.some((p) => p.node === rack)) return reject('rule', 'dieses Rack gibt es nicht');
      const s = this._rackSec(rack);
      if (intent.locked && (s.front || s.rear)) return reject('rule', 'zuerst beide Türen schliessen (vorne und hinten)');
      s.locked = !!intent.locked;
      this._accessLog('B-001', rack, true);
      this._delta(this._leds(), [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'badge_set') {
      if (!this.zutritt) return reject('rule', 'in diesem Level gibt es kein Zutrittssystem');
      const b = this.zutritt.badges.find((x) => x.id === intent.badge);
      if (!b) return reject('rule', 'diesen Badge gibt es nicht');
      if (b.id === 'B-001') return reject('rule', 'deinen eigenen Badge kannst du hier nicht ändern');
      if (intent.zones !== undefined) {
        const racks = new Set(this.placed.filter((p) => p.vorlage === 'kit_rack').map((p) => p.node));
        if (!Array.isArray(intent.zones) || intent.zones.some((z) => z !== 'raum' && !racks.has(z))) return reject('rule', 'unbekannte Zone');
        b.zones = [...new Set(intent.zones)];
      }
      if (intent.active !== undefined) b.active = !!intent.active;
      this._delta(this._leds(), [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'betrieb_tick') {
      if (!this.betrieb) return reject('rule', 'kein Betrieb in diesem Level');
      const before = this._leds();
      this._tick();
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'power') {
      // Notebook ein-/ausschalten (Akku): aus = Anschluss shutdown, keine Bedienung
      const d = this._dev(intent.device);
      if (!d || d.type !== 'notebook') return reject('rule', 'Netzgeräte bekommen Strom über ein Stromkabel an der PDU');
      const on = intent.on ?? !this.powered.has(intent.device);
      const before = this._leds();
      this.t = val(core.setInterfaceShutdown(this.t, d.id, 0, !on));
      if (on) this.powered.add(intent.device); else this.powered.delete(intent.device);
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev, power: on ? 'on' : 'off' };
    }
    const offNb = ['set_ip', 'host_ping', 'host_http'].includes(intent.action) ? intent.device : intent.action === 'ssh' ? intent.from : null;
    if (offNb?.startsWith('nb') && !this.powered.has(offNb)) return reject('rule', `${offNb.toUpperCase()} ist ausgeschaltet`);
    if (intent.action === 'console_open' && intent.from?.startsWith('nb') && !this.powered.has(intent.from)) {
      return reject('rule', `${intent.from.toUpperCase()} ist ausgeschaltet`);
    }
    if (intent.action === 'sfp_insert' || intent.action === 'sfp_remove') {
      // SFP-Modul aus dem Inventar in einen leeren Einschub (bzw. zurueck ins Inventar)
      const e = this._endpoint(intent.port);
      if (!e.device || !e.sfp) return reject('rule', 'kein SFP-Einschub');
      const port = core.getDevice(this.t, e.device).interfaces[e.iface];
      if (this.linkAt(intent.port)) return reject('occupied', 'erst das Glasfaserkabel abziehen');
      const before = this._leds();
      if (intent.action === 'sfp_insert') {
        const c = this.catalog.get(intent.item);
        if (!c || c.typ !== 'sfp') return reject('rule', 'kein SFP-Modul');
        if (port.sfp) return reject('occupied', `Einschub belegt (${port.sfp})`);
        if (this.modus === 'katalog') {
          if (!(this.inventory[c.item] > 0)) return reject('budget', `kein ${c.name} im Inventar`);
          this.inventory[c.item]--;
        }
        this.t = val(core.setSfpModule(this.t, e.device, e.iface, c.modul));
      } else {
        if (!port.sfp) return reject('rule', 'Einschub ist leer');
        const c = [...this.catalog.values()].find((x) => x.typ === 'sfp' && x.modul === port.sfp);
        if (c && this.modus === 'katalog') this.inventory[c.item] = (this.inventory[c.item] ?? 0) + 1;
        this.t = val(core.setSfpModule(this.t, e.device, e.iface, null));
      }
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'trunk' || intent.action === 'untrunk') {
      // Trunk-Kabel (24 Adernpaare) Patchpanel A <-> Patchpanel B ueber die Gitterrinnen
      const pp = (id) => this.manifest.byId.get(id);
      const ppHasCables = (id) => this.links.some((l) => l.a.startsWith(`${id}/`) || l.b.startsWith(`${id}/`));
      if (intent.action === 'untrunk') {
        const t = this.trunks.find((x) => x.a === intent.device || x.b === intent.device);
        if (!t) return reject('rule', 'an diesem Patchpanel hängt kein Trunk');
        if (t.desk) return reject('rule', 'das ist die Leitung der Tischdose – an der Tischdose lösen');
        if (ppHasCables(t.a) || ppHasCables(t.b)) return reject('occupied', `zuerst die Patchkabel an ${t.a.toUpperCase()} und ${t.b.toUpperCase()} abziehen`);
        this.trunks.splice(this.trunks.indexOf(t), 1);
        if (t.item && this.modus === 'katalog') this.inventory[t.item] = (this.inventory[t.item] ?? 0) + 1;
        this._delta(this._leds(), [], []);
        return { type: 'ack', seq, rev: this.rev };
      }
      const A = pp(intent.a);
      const B = pp(intent.b);
      if (!A || !B || !A.id.startsWith('pp') || !B.id.startsWith('pp')) return reject('rule', 'ein Trunk verbindet zwei Patchpanels');
      if ([A, B].some((d) => d.rack?.startsWith('bench'))) return reject('rule', 'vom Pult geht kein Trunk weg – Patchpanel ins Rack einbauen');
      if (A.rack === B.rack) return reject('rule', 'beide Patchpanels sind im selben Rack – ein Trunk verbindet zwei Racks');
      if (this.trunks.some((x) => [x.a, x.b].includes(A.id) || [x.a, x.b].includes(B.id))) return reject('occupied', 'an einem der Patchpanels hängt schon ein Trunk');
      if (ppHasCables(A.id) || ppHasCables(B.id)) return reject('occupied', 'Trunk zuerst legen, dann patchen (Patchkabel abziehen)');
      const c = this.catalog.get(intent.item);
      if (this.modus === 'katalog') {
        if (!c || c.typ !== 'trunk') return reject('rule', 'dafür braucht es ein Trunk-Kabel');
        if (!(this.inventory[c.item] > 0)) return reject('budget', `kein ${c.name} im Inventar`);
        this.inventory[c.item]--;
      }
      this.trunks.push({ id: `T${this.nextId++}`, a: A.id, b: B.id, item: c?.item ?? null });
      this._delta(this._leds(), [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'desk_patch' || intent.action === 'desk_unpatch') {
      // Plan v4 D: feste Leitung Tischdose (8 Ports) ueber Saeule + Gitterrinnen -> 8er-Block eines Patchpanels
      const td = this.manifest.byId.get(intent.device);
      if (!td || !td.id.startsWith('td')) return reject('rule', 'das ist keine Tischdose');
      const cur = this.trunks.find((x) => x.a === td.id);
      const used = (id, from, to) => this.links.some((l) => [l.a, l.b].some((r) => {
        const [d, p] = r.split('/');
        return d === id && Number(p) >= from && Number(p) <= to;
      }));
      if (used(td.id, 1, 8)) return reject('occupied', 'zuerst die Kabel an der Tischdose abziehen');
      if (intent.action === 'desk_unpatch') {
        if (!cur) return reject('rule', 'die Tischdose ist nicht aufgelegt');
        if (used(cur.b, cur.first, cur.first + cur.ports - 1)) return reject('occupied', `zuerst die Patchkabel an ${cur.b.toUpperCase()} Port ${cur.first}–${cur.first + cur.ports - 1} abziehen`);
        this.trunks.splice(this.trunks.indexOf(cur), 1);
      } else {
        const pp = this.manifest.byId.get(intent.pp);
        const first = Number(intent.first);
        const why = this.deskPatchBlock(pp, first);
        if (cur) return reject('occupied', `die Tischdose ist schon auf ${cur.b.toUpperCase()} aufgelegt`);
        if (why) return reject('rule', why);
        this.trunks.push({ id: `T${this.nextId++}`, a: td.id, b: pp.id, first, ports: 8, desk: true, item: null });
      }
      this._delta(this._leds(), [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'wifi') {
      // Plan v14 C6: WLAN-Profil am Notebook (SSID, WPA2-Schluessel); leere SSID = WLAN aus
      const d = this._dev(intent.device);
      if (!d || !['notebook', 'smartphone'].includes(d.type)) return reject('rule', 'WLAN gibt es hier nur am Notebook, Tablet und am Handy');
      const ssid = String(intent.ssid ?? '').trim();
      const password = String(intent.password ?? '');
      const user = String(intent.user ?? '').trim(); // leyoNET 1.23: Enterprise (802.1X) - eigene Anmeldung je Person
      if (ssid.length > 32 || password.length > 63 || user.length > 64) return reject('rule', 'SSID höchstens 32, Schlüssel höchstens 63, Benutzer höchstens 64 Zeichen');
      const before = this._leds();
      const r = core.setWifiClient(this.t, d.id, ssid ? { ssid, ...(password ? { password } : {}), ...(user ? { user } : {}) } : null);
      if (!r.ok) return reject('rule', `ungültige Eingabe (${r.error.code})`);
      this.t = r.value;
      if (ssid) this.wifi.set(intent.device, { ssid, password, ...(user ? { user } : {}) }); else this.wifi.delete(intent.device);
      if (!ssid) { const w = this.t.cables.find((c) => c.medium === 'wireless' && (c.a.device === d.id || c.b.device === d.id)); if (w) this.t = val(core.removeCable(this.t, w.id)); }
      this._wifiSync();
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev, wifi: this._wifiInfo(intent.device) };
    }
    if (intent.action === 'wifi_aps') { // Plan v14 C6: Access Points fuer die Abdeckungs-Heatmap (nur lesen)
      const aps = this.manifest.json.devices.filter((d) => d.id.startsWith('ap')).map((d) => {
        const w = this._where(d.id), cid = this.coreId.get(d.id);
        return w && { id: d.id, pos: [...w.pos], room: w.room, on: !!(cid && this._poeOn(cid)) };
      }).filter(Boolean);
      // Plan v14 C6b: Clients im WLAN (Notebooks, Handy) mit Ort und AP - fuer den Grundriss im WLAN-Controller
      const clients = [];
      for (const nb of this.wifi.keys()) {
        const id = this.coreId.get(nb), w = this._where(nb);
        const c = id && this.t.cables.find((x) => x.medium === 'wireless' && (x.a.device === id || x.b.device === id));
        if (!c || !w || !core.linkUpAt(this.t, { device: id, iface: 0 })) continue;
        const peer = c.a.device === id ? c.b.device : c.a.device;
        clients.push({ id: nb, pos: [...w.pos], ap: [...this.coreId].find(([, x]) => x === peer)?.[0] ?? null });
      }
      return { type: 'ack', seq, rev: this.rev, aps, clients };
    }
    if (intent.action === 'handy_move') { // Plan v14 C6b: Standort des Handys (Spieler) - Roaming zwischen den Access Points
      if (!this.handy) return reject('rule', 'kein Handy in diesem Level');
      const p = intent.pos;
      if (!Array.isArray(p) || p.length !== 3 || !p.every((x) => Number.isFinite(x) && Math.abs(x) < 500)) return reject('rule', 'ungültiger Ort');
      const room = typeof intent.room === 'string' && intent.room.length <= 8 ? intent.room : 'aussen';
      const before = this._leds();
      const was = this._wifiInfo('hd1').ap?.id ?? null;
      this.handy.pos = [p[0], p[1], p[2]];
      this.handy.room = room;
      if (this.wifi.has('hd1')) this._wifiSync();
      const wifi = this._wifiInfo('hd1');
      if ((wifi.ap?.id ?? null) !== was) this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev, wifi, roamed: (wifi.ap?.id ?? null) !== was };
    }
    if (intent.action === 'wlc_config') {
      // Plan v14 C6: WLAN-Controller - Profile (SSID, Schluessel, VLAN, Band), AP-Gruppen, Zuordnungen
      const d = this._dev(intent.device);
      if (!d || d.type !== 'wlc') return reject('rule', 'nur am WLAN-Controller');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      const cfg = { profiles: Array.isArray(intent.profiles) ? intent.profiles.slice(0, 16).map((p) => ({ id: Number(p.id), name: String(p.name ?? ''), ssid: String(p.ssid ?? ''),
        ...(p.password ? { password: String(p.password) } : {}), vlan: Number(p.vlan ?? 1), band: ['2.4', '5', 'both'].includes(p.band) ? p.band : 'both', ...(p.hidden ? { hidden: true } : {}),
        // leyoNET 1.23: Sicherheitsverfahren (WPA2/WPA3 Personal oder Enterprise mit RADIUS), Gaeste-Isolation
        ...(core.WLAN_SECURITY_MODES.includes(p.security) ? { security: p.security } : {}), ...(p.radius ? { radius: String(p.radius).trim() } : {}), ...(p.guest ? { guest: true } : {}) })) : [],
      ...(Array.isArray(intent.groups) && intent.groups.length ? { groups: intent.groups.slice(0, 16).map((g) => ({ name: String(g.name ?? ''), profiles: (g.profiles ?? []).map(Number) })) } : {}),
      ...(Array.isArray(intent.aps) && intent.aps.length ? { aps: intent.aps.slice(0, 200).map((a) => ({ ap: String(a.ap ?? ''), group: String(a.group ?? 'default') })) } : {}) };
      const issue = core.checkWlcConfig(cfg);
      if (issue) return reject('rule', `WLAN-Controller: ${WLC_ISSUE[issue.code] ?? `${issue.code}${issue.params ? ` ${JSON.stringify(issue.params)}` : ''}`}`);
      const before = this._leds();
      const r = core.setWlcConfig(this.t, d.id, cfg.profiles.length || cfg.groups ? cfg : null);
      if (!r.ok) return reject('rule', `ungültige Eingabe (${r.error.code}${r.error.field ? `: ${r.error.field}` : ''})`);
      this.t = r.value;
      this._wifiSync();
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'server_pbx') {
      // Plan v17 K7: Telefonanlage - SIP-Trunk zum Provider (Anmeldung, Durchwahl-Praefix) und Waehlplan nach aussen
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'die Telefonanlage läuft auf einem Server');
      if (!d.sipServer) return reject('rule', 'zuerst die Telefonanlage einschalten');
      const tr = intent.trunk ?? null;
      const trunk = tr && String(tr.provider ?? '').trim() ? { provider: String(tr.provider).trim(), user: String(tr.user ?? '').trim(), password: String(tr.password ?? ''),
        ddi: String(tr.ddi ?? '').trim(), ...(tr.main ? { main: String(tr.main).trim() } : {}) } : null;
      const dialPlan = (intent.dialPlan ?? []).map((x) => ({ pattern: String(x.pattern ?? '').trim(), action: x.action === 'block' ? 'block' : 'trunk' })).filter((x) => x.pattern);
      const { trunk: _t, dialPlan: _p, ...rest } = d.pbx ?? {};
      const r = core.setPbx(this.t, d.id, { ...rest, ...(trunk ? { trunk } : {}), ...(dialPlan.length ? { dialPlan } : {}) });
      if (!r.ok) return reject('rule', `ungültige Eingabe (${r.error.code}${r.error.params ? ` ${JSON.stringify(r.error.params)}` : ''})`);
      const before = this._leds();
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (/^(phone_voip|phone_call|server_sip|qos|port_rate)$/.test(intent.action ?? '')) { // Plan v14 C4: Telefonie, QoS
      const d = this._dev(intent.device);
      if (!d) return reject('unknown_port', 'unbekanntes Gerät');
      const before = this._leds();
      let r = null;
      let extra = {};
      if (intent.action === 'phone_voip') {
        if (d.type !== 'ipphone') return reject('rule', 'nur für Telefone');
        const number = String(intent.number ?? '').trim();
        const server = String(intent.server ?? '').trim();
        r = core.setVoip(this.t, d.id, number ? { number, ...(server ? { server } : {}), ...(intent.marking === false ? { marking: false } : {}) } : null);
      } else if (intent.action === 'server_sip') {
        if (d.type !== 'server') return reject('rule', 'die Telefonanlage läuft auf einem Server');
        if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
        r = core.setSipServer(this.t, d.id, !!intent.enabled);
      } else if (intent.action === 'qos') {
        // an: Prioritaets-Warteschlangen, DSCP wird uebernommen (trust); trust false: DSCP auf 0 setzen; aus: eine Warteschlange
        if (!['switch', 'l3switch', 'router', 'firewall'].includes(d.type)) return reject('rule', 'QoS gibt es auf Switches, Routern und Firewalls');
        r = core.setQos(this.t, d.id, intent.enabled ? (intent.trust === false ? { trust: false } : {}) : null);
      } else if (intent.action === 'port_rate') {
        // Engpass (z. B. WAN-Leitung 1 Mbit/s) - nur im Szenario-Aufbau (konfig)
        if (!this._inSetup) return reject('rule', 'die Bandbreite legt das Level fest');
        r = core.setPortRate(this.t, d.id, Number(intent.port) - 1, intent.kbps ? Number(intent.kbps) : null);
      } else { // phone_call: Anruf in einer frischen Simulation (gleich wie die Ziel-Pruefung, also auch beim Nachspielen gleich)
        if (d.type !== 'ipphone') return reject('rule', 'anrufen kann nur ein Telefon');
        const target = String(intent.target ?? '').trim();
        if (!/^[0-9.]{2,15}$/.test(target)) return reject('rule', 'Rufnummer oder IP-Adresse eingeben');
        const sim = new core.Simulation(this._simT());
        sim.runUntil(SIM_BOOT_MS);
        // mit Last: erst waehlen, nach dem Verbindungsaufbau (1.5 s) startet der Download - so zeigt die Statistik das
        // abgehackte Gespraech statt eines verlorenen Anrufs
        const last = intent.last && this.scenario?.last;
        sim.call(d.id, target, 5);
        if (last) {
          sim.runUntil(sim.now + 1500);
          const src = this.coreId.get(last.from);
          if (src) sim.iperf(src, last.to, last.kbps ?? 3000, 10);
        }
        const end = sim.now + 9000;
        while (sim.now < end && sim.runUntil(end) > 0);
        const c = sim.getDeviceState(d.id).voip?.call ?? null;
        const call = { target, last: !!last, phase: c?.phase ?? 'failed', reason: c?.reason ?? (c ? null : 'noPower'),
          stats: c?.stats ? { ...c.stats } : null };
        this.calls.set(intent.device, call);
        this._delta(before, [], []);
        return { type: 'ack', seq, rev: this.rev, call };
      }
      if (!r.ok) return reject('rule', `ungültige Eingabe (${r.error.code}${r.error.field ? `: ${r.error.field}` : ''})`);
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev, ...extra };
    }
    if (intent.action === 'device_info') {
      const d = this._dev(intent.device);
      if (!d) return reject('unknown_port', 'unbekanntes Geraet');
      const i = d.interfaces[0] ?? {};
      const srv = d.type === 'server' ? { web: d.webServer ? { files: d.webServer.files.map((f) => ({ ...f })) } : null, lb: d.loadBalancer ?? null,
        proxy: d.reverseProxy ? { rules: d.reverseProxy.rules.map((x) => ({ host: x.host ?? '', path: x.pathPrefix ?? '', backend: x.backend })) } : null } : {};
      const pd = d.type === 'ipphone' || d.type === 'accesspoint'; // Plan v14 C4/C6: Strom per PoE
      const poeSt = pd ? core.poeReport(this.t).devices.get(d.id) ?? { powered: false, reason: 'noCable' } : null;
      const on = pd ? !!poeSt.powered : !['notebook', 'server'].includes(d.type) || this.powered.has(intent.device);
      // Plan v5 F: Schutz (ARP-Waechter, SYN-Cookies, Syslog-Server), Warnungen und empfangene Syslog-Meldungen
      const sec = ['notebook', 'server'].includes(d.type) ? this._security(d, on) : {};
      if (d.type === 'server') sec.disks = [...this._disks(intent.device)];
      // leyoNET 1.23: Zertifizierungsstelle, Server-Zertifikat, Trust Store (Nachtsitzung 2026-12-23)
      if (d.type === 'server') {
        sec.ca = d.ca ? { root: d.ca.root.subject, until: d.ca.root.notAfter, issued: d.ca.issued.map((x) => ({ subject: x.cert.subject, serial: x.cert.serial,
          until: x.cert.notAfter, revoked: !!x.revoked })) } : null;
        sec.servers = [...this.coreId].filter(([, c]) => core.getDevice(this.t, c)?.type === 'server').map(([id]) => id);
        sec.serverCert = d.serverCert ? { subject: d.serverCert.subject, issuer: d.serverCert.issuer, until: d.serverCert.notAfter, serial: d.serverCert.serial } : null;
      }
      if (core.canBluetooth(d.type)) sec.bt = this._btInfo(intent.device); // leyoNET 1.24
      if (core.canBle(d.type)) sec.ble = this._bleInfo(intent.device); // 2026-12-24: BLE-Sensoren
      if (core.isRouterLike(d.type)) sec.router = this._routerInfo(intent.device, d); // leyoNET 1.23: Router-Fenster
      if (core.canVpnClient(d.type)) { // leyoNET 1.23: VPN-Client am Endgeraet
        const st = d.vpnClient && on ? this._liveSim().getDeviceState(d.id)?.raClient ?? null : null;
        sec.vpn = { avail: !!d.vpnClient || this.t.devices.some((x) => x.vpnServer), client: d.vpnClient ? { ...d.vpnClient } : null, state: st ? { status: st.status, error: st.error ?? null, address: st.address ?? '', network: st.network ?? '' } : null };
      }
      if (['notebook', 'server', 'pc', 'smartphone'].includes(d.type)) {
        sec.trusted = [...(d.trustedCas ?? [])];
        sec.cas = this.t.devices.filter((x) => x.ca).map((x) => ({ id: [...this.coreId].find(([, c]) => c === x.id)?.[0] ?? x.name, root: x.ca.root.subject }));
      }
      if (d.type === 'server') { // Plan v10 B4: Dienste und abgelegte Dateien
        sec.services = Object.fromEntries(HOST_SERVICES.map((k) => [k, !!d[k]]));
        sec.backupJob = d.backupJob ? { ...d.backupJob } : null; // Plan v10 N5
        // Plan v10 N6: SNMP-Ueberwachung (Einstellung + was die Abfragen ergeben)
        const mon = on && d.snmpManager ? this._liveSim().getDeviceState(d.id)?.snmpManager ?? null : null;
        sec.snmpManager = d.snmpManager ? { ...d.snmpManager, devices: (mon?.devices ?? []).map((x) => ({ target: x.target, status: x.status, name: x.name ?? '', uptime: x.uptime ?? null,
          location: x.location ?? '', up: (x.interfaces ?? []).filter((i) => i.up).length, ifs: (x.interfaces ?? []).length })),
          traps: (mon?.traps ?? []).slice(-10).map((x) => ({ ...x })) } : null;
        // Plan v17 K3: Metrik-Server (Einstellung + Zustand), Telemetrie-Collector, Flussanalyse
        if (on && (d.metricsServer || d.telemetryCollector || d.flowCollector)) {
          const st = this._nmsSim().getDeviceState(d.id) ?? {};
          sec.nms = { targets: (st.metricsServer?.targets ?? []).map((x) => ({ address: x.address, up: !!x.up })),
            alerts: (st.metricsServer?.alerts ?? []).map((a) => ({ rule: a.rule, target: a.target, severity: a.severity, state: a.state })),
            telemetry: (st.telemetryCollector?.targets ?? []).map((x) => ({ target: x.target, from: x.from, samples: x.samples.slice(0, 6).map((v) => ({ ...v })) })),
            flows: (st.flowCollector?.flows ?? []).slice().sort((a, b) => b.bytes - a.bytes).slice(0, 8).map((x) => ({ src: x.src, dst: x.dst, dstPort: x.dstPort, protocol: x.protocol, bytes: x.bytes, exporter: x.exporter })) };
        }
        sec.metricsServer = d.metricsServer ? structuredClone(d.metricsServer) : null;
        sec.backups = this.t.devices.flatMap((x) => (x.backupServer ? (x.files ?? []).filter((f) => f.kind === 'backup' && f.from === d.name).map((f) => ({ name: f.name, server: x.name, bytes: f.content.length })) : []));
        sec.files = (d.files ?? []).map((f) => ({ name: f.name, kind: f.kind, from: f.from ?? '', time: f.time ?? '', bytes: f.content.length, content: f.content.slice(0, 4000) }));
      }
      if (this.compromised.has(intent.device)) sec.compromised = true;
      // DHCP: bezogene Adresse aus der laufenden Simulation
      // Plan v17 K4: 802.1X - Anmeldung am Geraet (ohne Passwort) und ob der Switch-Port freigeschaltet ist; RADIUS-Dienst am Server
      if (['notebook', 'pc', 'server'].includes(d.type)) {
        let port = null;
        if (on && d.dot1x) {
          const c = this.t.cables.find((x) => [x.a, x.b].some((e) => e.device === d.id));
          const far = c && (c.a.device === d.id ? c.b : c.a);
          const sw = far && core.getDevice(this.t, far.device);
          if (sw?.interfaces[far.iface]?.dot1x) {
            const ses = (this._liveSim().getDeviceState(sw.id)?.dot1x ?? []).find((x) => x.port === far.iface);
            port = { protected: true, authorized: !!ses?.authorized, vlan: ses?.vlan ?? null };
          } else if (sw) port = { protected: false };
        }
        sec.dot1x = { user: d.dot1x?.user ?? '', port };
      }
      if (d.type === 'server') sec.radius = d.radiusServer ? { secret: d.radiusServer.secret, users: d.radiusServer.users.map((u) => ({ ...u })) } : null;
      const lease = d.dhcp && on ? this._liveSim().getDeviceState(d.id)?.address ?? null : null;
      // Plan v10 N3: IPv6 - fest eingetragen oder automatisch bezogen (aus der laufenden Simulation)
      const v6 = on && d.ipv6Auto ? this._liveSim().getDeviceState(d.id)?.ipv6 ?? null : null;
      if (this.t.ipMode === 'dual' || this.t.ipMode === 'ipv6') sec.ipv6 = { auto: !!d.ipv6Auto, address: i.ipv6 ?? '', gateway: d.gateway6 ?? '', dns: d.dns6 ?? '',
        learned: (v6?.addresses ?? []).filter((a) => a.origin === 'slaac' || a.origin === 'dhcpv6').map((a) => `${a.address}/${a.prefix}`), router: v6?.gateway ?? '', state: v6?.config ?? '' };
      if (d.type === 'ipphone') { // Plan v14 C4: PoE-Strom, Rufnummer, Anmeldung an der Telefonanlage, letzter Anruf
        const v = on ? this._liveSim().getDeviceState(d.id)?.voip ?? null : null;
        const src = poeSt.source ? [...this.coreId].find(([, c]) => c === poeSt.source.device)?.[0] : null;
        sec.phone = { poe: { powered: !!poeSt.powered, reason: poeSt.reason ?? null, watts: poeSt.watts ?? 0, source: src ? `${src}/${String(poeSt.source.iface + 1).padStart(2, '0')}` : null },
          poeClass: core.poeClassOf(d), voip: d.voip ? { ...d.voip } : null, registered: !!v?.registered, call: this.calls.get(intent.device) ?? null };
      }
      if (d.type === 'accesspoint') { // Plan v14 C6: PoE, Beitritt beim Controller (CAPWAP), ausgestrahlte Netze
        const c = on ? this._liveSim().getDeviceState(d.id)?.capwap ?? null : null;
        const src = poeSt.source ? [...this.coreId].find(([, x]) => x === poeSt.source.device)?.[0] : null;
        const wc = core.controllerOf(this.t, d);
        sec.ap = { poe: { powered: !!poeSt.powered, reason: poeSt.reason ?? null, watts: poeSt.watts ?? 0, source: src ? `${src}/${String(poeSt.source.iface + 1).padStart(2, '0')}` : null },
          phase: c?.phase ?? (on ? 'discovery' : 'idle'), joined: c?.phase === 'run' && !!c?.connected, ip: c?.ip ?? '', controller: wc ? [...this.coreId].find(([, x]) => x === wc.id)?.[0] ?? null : null,
          ssids: core.servedWlans(this.t, d).map((x) => x.ssid), mount: this.placed.find((p) => p.ids.includes(intent.device))?.slot?.replace(/^slot_ap_/, 'AP-') ?? null };
      }
      if (d.type === 'wlc') { // Plan v14 C6: Profile, Gruppen, verwaltete APs und Clients (leyoNET wlcReport)
        const rep = this.powered.has(intent.device) ? core.wlcReport(this.t, this._liveSim(), d.id) : null;
        const name = (cid) => [...this.coreId].find(([, x]) => x === cid)?.[0] ?? null;
        sec.wlc = { config: d.wlc ? structuredClone(d.wlc) : { profiles: [] },
          aps: (rep?.aps ?? []).map((a) => ({ ...a, ssids: [...a.ssids], dc: a.id ? name(a.id) : null })),
          clients: (rep?.clients ?? []).map((c) => ({ ...c, dc: c.id ? name(c.id) : null, apDc: c.apId ? name(c.apId) : null })) };
      }
      if (['notebook', 'smartphone'].includes(d.type) && this.scenario?.buero) sec.wifi = this._wifiInfo(intent.device); // Plan v14 C6 (auch Handy hd1)
      if (d.type === 'printer') sec.printer = { jobs: (this.printJobs.get(intent.device) ?? []).map((j) => ({ ...j })) }; // Plan v17 K5
      if (d.type === 'display') sec.panel = this._panelState(intent.device);
      if (['notebook', 'pc', 'smartphone'].includes(d.type) && this.t.devices.some((x) => x.type === 'printer')) {
        sec.printers = [...this.coreId].filter(([, c]) => core.getDevice(this.t, c)?.type === 'printer').map(([id]) => id); // Druckziele
      }
      if (d.type === 'server') { // Plan v14 C4: Telefonanlage (SIP-Registrar)
        sec.sipServer = !!d.sipServer;
        sec.sipRegistrations = d.sipServer && on ? (this._liveSim().getDeviceState(d.id)?.sipRegistrations ?? []).map((x) => ({ ...x })) : [];
        sec.pbx = d.pbx ? structuredClone(d.pbx) : null; // Plan v17 K7: Trunk + Waehlplan, Zustand des Trunks
        sec.sipTrunk = d.sipServer && on && d.pbx?.trunk ? this._liveSim().getDeviceState(d.id)?.sipTrunk ?? null : null;
      }
      if (d.type === 'server') sec.dnsServer = d.dnsServer ? { records: d.dnsServer.records.map((x) => ({ ...x })), forwarder: d.dnsServer.forwarder ?? '',
        doh: !!d.dnsServer.doh, dot: !!d.dnsServer.dot } : null; // Plan v10 N2, leyoNET 1.23: DoH/DoT
      return { type: 'ack', seq, rev: this.rev, ip: i.ip ?? '', mask: i.mask ?? '', gateway: d.gateway ?? '', dns: d.dns ?? '',
        ...(d.dhcp ? { dhcp: true, lease: lease?.ip ? { ip: lease.ip, mask: lease.mask ?? '', gateway: lease.gateway ?? '' } : null } : {}),
        console: this.consoleOf(intent.device), power: on ? 'on' : 'off', ...srv, ...sec };
    }
    if (intent.action === 'backup_job' || intent.action === 'backup_now' || intent.action === 'backup_restore') {
      // Plan v10 N5: Datensicherung - Job (Sicherungsserver), jetzt sichern, Sicherung zurueckholen (laeuft auch beim Nachspielen)
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'nur für Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      if (this.scenario?.verbund) return reject('rule', 'in der Verbundaufgabe nicht verfügbar');
      const before = this._leds();
      if (intent.action === 'backup_job') {
        const server = String(intent.server ?? '').trim();
        const r = core.setBackupJob(this.t, d.id, server ? { server, interval: 60, keep: 5 } : null);
        if (!r.ok) return reject('rule', r.error.code === 'invalidIp' ? 'keine gültige IP-Adresse' : `nicht möglich (${r.error.code})`);
        this.t = r.value;
      } else {
        if (!d.backupJob) return reject('rule', 'zuerst den Sicherungsserver eintragen');
        const codes = this._simAction(d.id, (sim) => (intent.action === 'backup_now' ? sim.backupNow(d.id) : sim.restoreBackup(d.id, String(intent.name ?? ''))));
        const ok = codes.includes(intent.action === 'backup_now' ? 'backup.done' : 'backup.restored');
        if (!ok) {
          this._delta(before, [], []);
          return reject('rule', codes.includes('backup.nothing') ? 'nichts zu sichern (kein Dienst eingerichtet)'
            : 'Sicherungsserver antwortet nicht – Dienst «Sicherungsserver» an? Adresse erreichbar?');
        }
      }
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'snmp_manager') {
      // Plan v10 N6: Ueberwachung per SNMP am Server - { device, community, targets: [ip] } (leere Liste = aus)
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'nur für Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      const targets = (intent.targets ?? []).map((x) => String(x).trim()).filter(Boolean);
      const r = core.setSnmpManager(this.t, d.id, targets.length ? { community: String(intent.community ?? '').trim(), targets, interval: 30 } : null);
      if (!r.ok) return reject('rule', { invalidIp: 'eine Adresse ist ungültig', invalidCommunity: 'Community: Buchstaben und Ziffern, ohne Leerzeichen' }[r.error.code] ?? `nicht möglich (${r.error.code})`);
      const before = this._leds();
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'server_dns') {
      // Plan v10 N2: DNS-Server am Server - { device, enabled } | { device, add: { name, type, value } } | { device, remove: index } | { device, forwarder }
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'nur für Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      const before = this._leds();
      let r;
      if ('enabled' in intent) r = core.setDnsServerEnabled(this.t, d.id, !!intent.enabled);
      else if (intent.add) r = core.addDnsRecord(this.t, d.id, { name: String(intent.add.name ?? '').trim().toLowerCase(), type: intent.add.type ?? 'A', value: String(intent.add.value ?? '').trim(), ttl: 3600 });
      else if (Number.isInteger(intent.remove)) r = core.removeDnsRecord(this.t, d.id, intent.remove);
      else if ('forwarder' in intent) r = core.setDnsForwarder(this.t, d.id, String(intent.forwarder ?? ''));
      else if (intent.encrypted === 'doh' || intent.encrypted === 'dot') r = core.setDnsEncrypted(this.t, d.id, intent.encrypted, !!intent.on); // leyoNET 1.23: DoH/DoT
      else return reject('rule', 'nichts zu tun');
      if (!r.ok) return reject('rule', DNS_ERR[r.error.code] ?? `nicht möglich (${r.error.code})`);
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'metrics_server') {
      // Plan v17 K3: Metrik-Server - Ziele (Adressen mit «Kennzahlen anbieten») und optional der Alarm «Ziel nicht erreichbar»
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'nur für Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      const targets = (Array.isArray(intent.targets) ? intent.targets : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 16);
      const rules = intent.alarm ? [{ name: 'Ziel nicht erreichbar', metric: 'up', op: '<', threshold: 1, severity: 'critical' }] : [];
      const r = core.setMetricsServer(this.t, d.id, targets.length ? { targets, rules } : null);
      if (!r.ok) return reject('rule', r.error.code === 'invalidIp' ? `keine gültige Adresse: ${r.error.params?.value ?? ''}` : `leyoNET: ${r.error.code}`);
      const before = this._leds();
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'radius_server') {
      // Plan v17 K4: RADIUS-Server (802.1X) - gemeinsames Geheimnis und Benutzer (optional mit VLAN); ohne Geheimnis aus
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'nur für Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      const users = (Array.isArray(intent.users) ? intent.users : []).slice(0, 32).map((u) => ({ user: String(u?.user ?? '').trim().slice(0, 32), pass: String(u?.pass ?? '').slice(0, 64),
        ...(Number.isInteger(u?.vlan) && u.vlan >= 1 && u.vlan <= 4094 ? { vlan: u.vlan } : {}) })).filter((u) => u.user && u.pass);
      const secret = String(intent.secret ?? '').trim().slice(0, 64);
      const r = core.setRadiusServer(this.t, d.id, secret ? { secret, users } : null);
      if (!r.ok) return reject('rule', `leyoNET: ${r.error.code}`);
      const before = this._leds();
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'dot1x_login') {
      // Plan v17 K4: 802.1X-Anmeldung am Endgeraet (Benutzer + Passwort); leerer Benutzer entfernt sie
      const d = this._dev(intent.device);
      if (!d || !['notebook', 'pc', 'server'].includes(d.type)) return reject('rule', 'nur für Notebooks, PCs und Server');
      const user = String(intent.user ?? '').trim().slice(0, 32);
      const r = core.setDot1xSupplicant(this.t, d.id, user ? { user, pass: String(intent.pass ?? '').slice(0, 64) } : null);
      if (!r.ok) return reject('rule', `leyoNET: ${r.error.code}`);
      const before = this._leds();
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'scope') {
      // Plan v17 K6: Oszilloskop am Port - Leitung dahinter (Laenge, Link, Port-Defekte an beiden Enden), nur lesen
      const ref = String(intent.port ?? '');
      const e = this._endpoint(ref);
      if (!e?.device) return { type: 'ack', seq, rev: this.rev, scope: { port: ref, cable: false, why: e?.psu || e?.outlet ? 'power' : 'none' } };
      const c = this.t.cables.find((x) => [x.a, x.b].some((y) => y.device === e.device && y.iface === e.iface));
      if (!c || c.medium === 'wireless') return { type: 'ack', seq, rev: this.rev, scope: { port: ref, cable: false, why: 'none' } };
      const far = c.a.device === e.device && c.a.iface === e.iface ? c.b : c.a;
      const name = (cid) => [...this.coreId].find(([, x]) => x === cid)?.[0] ?? '?';
      const fault = (x) => core.getDevice(this.t, x.device)?.interfaces[x.iface]?.fault ?? null;
      const powered = (x) => this.powered.has(name(x.device)) || this._poeOn(x.device);
      // Ziel «gemessen»: nur mit dem Oszilloskop im Inventar, und nur, solange an einem der beiden Enden ein Defekt ist
      if ((this.inventory.oszilloskop ?? 0) > 0) for (const x of [e, far]) if (fault(x)) this.measured.add(`${name(x.device)}/${String(x.iface + 1).padStart(2, '0')}`);
      return { type: 'ack', seq, rev: this.rev, scope: { port: ref, cable: true, medium: c.medium, metres: c.length ?? 0, up: core.linkUpAt(this.t, e),
        near: { device: name(e.device), iface: e.iface, fault: fault(e), powered: powered(e) }, far: { device: name(far.device), iface: far.iface, fault: fault(far), powered: powered(far) } } };
    }
    if (intent.action === 'bt' || intent.action === 'bt_pair' || intent.action === 'bt_send') {
      // leyoNET 1.24: Bluetooth ein/aus (Drucker mit PIN), Koppeln mit PIN, Datei senden (OBEX)
      const d = this._dev(intent.device);
      if (!d || !core.canBluetooth(d.type)) return reject('rule', 'Bluetooth gibt es an Notebook, PC, Tablet, Handy und Drucker');
      if (d.type === 'notebook' && !this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} ist aus`);
      const before = this._leds();
      if (intent.action === 'bt') {
        const pin = intent.pin == null ? d.bluetooth?.pin : String(intent.pin).trim();
        if (pin && !/^\d{4,6}$/.test(pin)) return reject('rule', 'PIN: 4 bis 6 Ziffern');
        const r = core.setBluetooth(this.t, d.id, { on: !!intent.on, ...(pin ? { pin } : {}) });
        if (!r.ok) return reject('rule', `ungültige Eingabe (${r.error.code})`);
        this.t = r.value;
      } else {
        const peer = this._dev(intent.peer);
        if (!peer || peer === d || !core.canBluetooth(peer.type)) return reject('rule', 'Gegenstelle unbekannt');
        this._place([intent.device, intent.peer]);
        const cab = this._btCable(intent.device, intent.peer);
        if (intent.action === 'bt_send') {
          const st = cab ? core.linkStatus(this.t, cab) : { up: false, reason: 'btNotPaired' };
          this._delta(before, [], []);
          return { type: 'ack', seq, rev: this.rev, ok: !!st.up, reason: st.up ? '' : btWhy(st.reason) };
        }
        if (intent.unpair) {
          this.t = val(core.unpairBluetooth(this.t, d.id, peer.id));
          if (cab) this.t = val(core.removeCable(this.t, cab.id));
        } else {
          // Die eingegebene PIN gilt fuer dieses Geraet (wie beim Koppeln am Handy: Code der Gegenstelle eintippen)
          const pin = String(intent.pin ?? '').trim() || '0000';
          if (!/^\d{4,6}$/.test(pin)) return reject('rule', 'PIN: 4 bis 6 Ziffern');
          if (!d.bluetooth?.on || !peer.bluetooth?.on) return reject('rule', btWhy('bluetoothOff'));
          if (pin !== core.bluetoothPin(peer)) return reject('rule', btWhy('bluetoothPinMismatch'));
          const t0 = this.t;
          this.t = val(core.setBluetooth(this.t, d.id, { ...d.bluetooth, pin }));
          const r = core.pairBluetooth(this.t, d.id, peer.id, pin);
          if (!r.ok) { this.t = t0; return reject('rule', btWhy(r.error.code)); }
          this.t = r.value;
          if (!cab) {
            const pa = this._btPort(d.id), pb = this._btPort(peer.id);
            const c = pa != null && pb != null ? core.connect(this.t, d.id, peer.id, 'bluetooth', { a: pa, b: pb }) : { ok: false };
            if (!c.ok) { this.t = t0; return reject('rule', `Bluetooth-Verbindung nicht möglich${c.error ? ` (${c.error.code})` : ''}`); }
            this.t = c.value.topology;
          }
        }
      }
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev, bt: this._btInfo(intent.device) };
    }
    if (intent.action === 'ble' || intent.action === 'sensor_cfg') {
      // 2026-12-24: Bluetooth Low Energy - Zentrale verbindet sich mit einem Sensor (ohne Pairing, nur in Reichweite); Sensor ein/aus
      const d = this._dev(intent.device);
      if (!d || !core.canBle(d.type)) return reject('rule', 'BLE gibt es an Notebook, PC, Tablet, Handy und am Sensor');
      if (d.type === 'notebook' && !this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} ist aus`);
      const before = this._leds();
      if (intent.action === 'sensor_cfg') {
        if (d.type !== 'sensor') return reject('rule', 'nur am Sensor');
        this.t = val(core.setBle(this.t, d.id, { ...(d.ble ?? {}), on: !!intent.on }));
      } else {
        const s = this._dev(intent.sensor);
        if (!s || s.type !== 'sensor' || d.type === 'sensor') return reject('rule', 'Verbinden geht von Notebook, PC oder Tablet zu einem Sensor');
        this._place([intent.device, intent.sensor]);
        const cab = this.t.cables.find((c) => c.medium === 'ble' && [c.a.device, c.b.device].includes(d.id) && [c.a.device, c.b.device].includes(s.id));
        if (!intent.on) { if (cab) this.t = val(core.removeCable(this.t, cab.id)); }
        else if (!cab) {
          if (!s.ble?.on) return reject('rule', 'Der Sensor sendet nicht (BLE am Sensor aus).');
          if (core.cablesOf(this.t, s.id).some((c) => c.medium === 'ble')) return reject('rule', 'Der Sensor ist schon mit einem anderen Gerät verbunden – ein BLE-Sensor hält nur eine Verbindung.');
          const me = this._corePos(intent.device), pos = this._corePos(intent.sensor);
          if (me && pos && core.bluetoothSignal({ ...d, position: me }, { ...s, position: pos }) < core.MIN_SIGNAL) return reject('rule', 'Zu weit weg – BLE reicht nur wenige Meter.');
          const t0 = this.t;
          if (!d.ble?.on) this.t = val(core.setBle(this.t, d.id, { on: true }));
          const pa = this._btPort(d.id, 'ble'), pb = this._btPort(s.id, 'ble');
          const c = pa != null && pb != null ? core.connect(this.t, d.id, s.id, 'ble', { a: pa, b: pb }) : { ok: false };
          if (!c.ok) { this.t = t0; return reject('rule', `BLE-Verbindung nicht möglich${c.error ? ` (${c.error.code})` : ''}`); }
          this.t = c.value.topology;
        }
      }
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev, ble: this._bleInfo(intent.device) };
    }
    if (intent.action === 'print') {
      // Plan v17 K5: Druckauftrag vom Rechner/Tablet an einen Netzwerkdrucker - kommt an, wenn der Drucker erreichbar ist
      const d = this._dev(intent.device);
      const p = this._dev(intent.printer);
      if (!d || !['notebook', 'pc', 'smartphone'].includes(d.type)) return reject('rule', 'drucken geht vom Notebook, PC oder Tablet');
      if (!p || p.type !== 'printer') return reject('rule', 'kein Drucker');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} ist aus`);
      if (intent.via === 'bluetooth') { // leyoNET 1.24: Basic Printing Profile ueber die gekoppelte Funkverbindung, ohne Netz
        this._place([intent.device, intent.printer]);
        const cab = this._btCable(intent.device, intent.printer);
        const st = cab ? core.linkStatus(this.t, cab) : { up: false, reason: 'btNotPaired' };
        if (!st.up) return { type: 'ack', seq, rev: this.rev, ok: false, reason: btWhy(st.reason) };
        const doc = String(intent.doc ?? 'Testseite').trim().slice(0, 40) || 'Testseite';
        const list = this.printJobs.get(intent.printer) ?? [];
        list.push({ n: list.length + 1, from: intent.device, doc, via: 'bluetooth' });
        this.printJobs.set(intent.printer, list.slice(-20));
        this.rev++;
        return { type: 'ack', seq, rev: this.rev, ok: true, ip: 'Bluetooth' };
      }
      const ip = this._hostIp(intent.printer);
      if (!ip) return { type: 'ack', seq, rev: this.rev, ok: false, reason: 'Der Drucker hat noch keine IP-Adresse.' };
      const r = core.evaluateGoal(this._simT(), { id: 'print', text: '', check: { type: 'ping', from: intent.device, to: ip } });
      if (!r.passed) return { type: 'ack', seq, rev: this.rev, ok: false, reason: `Drucker ${ip} nicht erreichbar${r.reason?.code ? ` (${r.reason.code})` : ''}.` };
      const doc = String(intent.doc ?? 'Testseite').trim().slice(0, 40) || 'Testseite';
      const list = this.printJobs.get(intent.printer) ?? [];
      list.push({ n: list.length + 1, from: intent.device, doc });
      this.printJobs.set(intent.printer, list.slice(-20));
      this.rev++;
      return { type: 'ack', seq, rev: this.rev, ok: true, ip };
    }
    if (intent.action === 'panel_url') {
      // Plan v17 K5: Raum-Display zeigt die Raumbuchung einer Webseite (Intranet); leer = nichts
      const d = this._dev(intent.device);
      if (!d || d.type !== 'display') return reject('rule', 'nur für das Raum-Display');
      const raw = String(intent.url ?? '').trim().slice(0, 200);
      if (raw) this.panels.set(intent.device, /^[a-z]+:\/\//i.test(raw) ? raw : `http://${raw}`); else this.panels.delete(intent.device);
      this._panelCache = null;
      this.rev++;
      return { type: 'ack', seq, rev: this.rev, panel: this._panelState(intent.device) };
    }
    if (intent.action === 'nms_status') return { type: 'ack', seq, rev: this.rev, nms: this.nmsStatus() };
    if (intent.action === 'host_service') {
      // Plan v10 B4/N5/N6: Dienst auf einem Server ein-/ausschalten (TFTP, Zeitserver, Sicherungsserver)
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'nur für Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      if (!HOST_SERVICES.includes(intent.service)) return reject('rule', 'unbekannter Dienst');
      const before = this._leds();
      this.t = val(core.setHostService(this.t, d.id, intent.service, !!intent.on));
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'cli') {
      // Plan v10 B4: Konfiguration im Szenario (scenario.konfig) per Befehlszeile - nur beim Aufbau, nicht fuer Spielende
      if (!this._inSetup) return reject('rule', 'nur beim Aufbau des Szenarios');
      const d = this._dev(intent.device);
      if (!d || !core.hasCli(d.type)) return reject('rule', 'Gerät ohne Befehlszeile');
      let session = core.startSession(d).session;
      for (const line of intent.lines ?? []) {
        const o = core.execute(session, line, { topology: this.t });
        if (o.topology) this.t = o.topology;
        session = o.session;
        if (o.lines.some((l) => l.startsWith('%'))) console.warn('[kern] cli', intent.device, line, o.lines.join(' '));
      }
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'host_protect') {
      // Plan v5 F: Abwehr am Rechner ein-/ausschalten
      const d = this._dev(intent.device);
      if (!d || !['notebook', 'server', 'pc'].includes(d.type)) return reject('rule', 'nur fuer Notebooks, PCs und Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      if (!PROTECT.includes(intent.key)) return reject('rule', 'unbekannter Schutz');
      const before = this._leds();
      const r = intent.key === 'syslogServer' ? core.setSyslogServer(this.t, d.id, !!intent.on) : core.setProtection(this.t, d.id, intent.key, !!intent.on);
      if (!r.ok) return reject('rule', `nicht moeglich (${r.error.code})`);
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'router_vpn' || intent.action === 'vpn_client') {
      // leyoNET 1.23: Remote-Access-VPN (IKEv2/EAP) - Einwahl am Router/an der Firewall, Verbindung am Endgeraet
      const d = this._dev(intent.device);
      const gw = intent.action === 'router_vpn';
      if (!d || (gw ? !core.isRouterLike(d.type) : !core.canVpnClient(d.type))) return reject('rule', gw ? 'die VPN-Einwahl gibt es nur am Router oder an der Firewall' : 'dieses Gerät hat keinen VPN-Client');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      const v = intent.vpn;
      const s = (x, n) => String(x ?? '').trim().slice(0, n);
      const r = gw ? core.setVpnServer(this.t, d.id, v ? { name: s(v.name, 40) || 'Einwahl', pool: s(v.pool, 20), network: s(v.network, 20),
        users: (Array.isArray(v.users) ? v.users : []).slice(0, 16).map((u) => ({ user: s(u?.user, 32), pass: String(u?.pass ?? '').slice(0, 64) })) } : null)
        : core.setVpnClient(this.t, d.id, v ? { name: s(v.name, 40) || 'Firma', gateway: s(v.gateway, 40), user: s(v.user, 32), pass: String(v.pass ?? '').slice(0, 64) } : null);
      if (!r.ok) {
        const e = r.error;
        return reject('rule', ({ invalidNetwork: `${{ pool: 'Adressbereich', network: 'Geschütztes Netz' }[e.field] ?? 'Netz'}: bitte als Netz/Präfix, z.B. ${e.field === 'pool' ? '10.0.9.0/24' : '192.168.1.0/24'}`,
          invalidIp: 'Gateway: bitte die öffentliche IPv4-Adresse des Routers', textTooLong: e.field === 'users' || e.field === 'user' ? 'Jeder Zugang braucht einen Benutzernamen (höchstens 32 Zeichen).' : 'Name fehlt oder ist zu lang.',
          vpnKeyLength: 'Passwort fehlt (1–64 Zeichen).', duplicateUser: `Benutzer «${e.params?.value}» doppelt.`, tooMany: 'Höchstens 16 Zugänge.' })[e.code] ?? `nicht möglich (${e.code}${e.field ? `: ${e.field}` : ''})`);
      }
      const before = this._leds();
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'server_proxy') {
      // leyoNET 1.23: Reverse Proxy (Schicht 7) - Regeln nach Host und Pfad-Praefix; mit Server-Zertifikat auch HTTPS (TLS-Terminierung)
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'einen Reverse Proxy gibt es nur auf einem Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      const rules = Array.isArray(intent.rules) ? intent.rules.slice(0, 16).map((x) => ({ host: String(x?.host ?? '').trim().slice(0, 60),
        pathPrefix: String(x?.path ?? '').trim().slice(0, 60), backend: String(x?.backend ?? '').trim().slice(0, 60) })) : null;
      const r = core.setReverseProxy(this.t, d.id, rules?.length ? { rules } : null);
      if (!r.ok) return reject('rule', { noProxyRule: 'Jede Regel braucht ein Ziel (IP des Webservers); ein Pfad beginnt mit /.', textTooLong: 'Host oder Pfad zu lang (höchstens 60 Zeichen).',
        tooMany: 'Höchstens 16 Regeln.' }[r.error.code] ?? `nicht möglich (${r.error.code})`);
      const before = this._leds();
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'server_ca' || intent.action === 'server_cert' || intent.action === 'cert_revoke') {
      // leyoNET 1.23: Server als Zertifizierungsstelle (CA), Zertifikat ausstellen (und gleich installieren), widerrufen
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'eine Zertifizierungsstelle gibt es nur auf einem Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom – Stromkabel von der PDU an das Netzteil (PSU)`);
      const before = this._leds();
      let r;
      if (intent.action === 'server_ca') r = core.setCertAuthority(this.t, d.id, !!intent.on);
      else if (intent.action === 'cert_revoke') r = core.revokeCertificate(this.t, d.id, String(intent.serial ?? ''), intent.revoked !== false);
      else {
        const target = intent.install ? this._dev(intent.install) : null;
        if (intent.install && (!target || target.type !== 'server')) return reject('rule', 'Zertifikate für Webseiten gehören auf einen Server');
        const days = Math.round(Number(intent.days ?? 365));
        r = core.issueCertificate(this.t, d.id, String(intent.subject ?? '').trim().slice(0, 64), days, target?.id);
      }
      if (!r.ok) return reject('rule', certError(r.error.code));
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'ca_trust') {
      // leyoNET 1.23: der Wurzel einer CA vertrauen (Trust Store des Geraets) - sonst warnt der Browser
      const d = this._dev(intent.device);
      if (!d || !['notebook', 'server', 'pc', 'smartphone'].includes(d.type)) return reject('rule', 'nur für Notebooks, PCs, Tablets und Server');
      const ca = this._dev(intent.ca);
      if (!ca?.ca) return reject('rule', `${String(intent.ca ?? '').toUpperCase()} ist keine Zertifizierungsstelle`);
      const before = this._leds();
      const r = core.setCaTrust(this.t, d.id, ca.ca.root.subject, intent.trust !== false);
      if (!r.ok) return reject('rule', certError(r.error.code));
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'server_web' || intent.action === 'server_lb') {
      // Plan v5 D: Webserver (ein/aus, Seite speichern) und Load Balancer (Port, Verfahren, Backends) am Server
      const d = this._dev(intent.device);
      if (!d || d.type !== 'server') return reject('rule', 'nur fuer Server');
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom – Stromkabel von der PDU an das Netzteil (PSU)`);
      const before = this._leds();
      let r;
      if (intent.action === 'server_web') {
        r = core.setWebServerEnabled(this.t, d.id, !!intent.enabled);
        if (r.ok && intent.enabled && intent.file) {
          const path = String(intent.file.path ?? '/index.html').trim().slice(0, 80);
          const full = path.startsWith('/') ? path : `/${path}`;
          const exists = core.getDevice(r.value, d.id)?.webServer?.files.some((f) => f.path === full);
          r = core.saveWebFile(r.value, d.id, { path: full, content: String(intent.file.content ?? '').slice(0, 20_000) }, exists ? full : undefined);
        }
      } else {
        const c = intent.config;
        r = core.setLoadBalancer(this.t, d.id, c ? { port: Number(c.port ?? 80), method: c.method ?? 'roundRobin',
          backends: (c.backends ?? []).slice(0, 8).map((b) => ({ ip: String(b.ip ?? '') })) } : null);
      }
      if (!r.ok) return reject('rule', `ungueltige Eingabe (${r.error.code}${r.error.field ? `: ${r.error.field}` : ''})`);
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'set_ip') {
      const d = this._dev(intent.device);
      if (!d || !['notebook', 'server', 'pc', 'ipphone', 'wlc', 'printer', 'smartphone', 'display'].includes(d.type)) return reject('rule', 'nur fuer Endgeräte, Server und den WLAN-Controller');
      if (d.type === 'wlc' && !this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      if (d.type === 'server' && !this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      const before = this._leds();
      // leyoNET configureHost: IP, Maske, Gateway in einem Schritt (atomar, eigene Pruefung);
      // leeres Gateway = keins. (setDefaultGateway ist die Default-Route fuer Router, nicht fuer Hosts.)
      // Plan v5 F: Notebooks auch per DHCP (Adresse, Maske, Gateway vom DHCP-Server, z.B. Pool auf dem Router)
      const dhcp = !!intent.dhcp && ['notebook', 'pc', 'ipphone', 'printer', 'smartphone', 'display'].includes(d.type);
      const r = core.configureHost(this.t, d.id, dhcp ? { ip: '', mask: '', gateway: '', dns: '', dhcp: true }
        : { ip: intent.ip ?? '', mask: intent.mask ?? '', gateway: intent.gateway ?? '', dns: intent.dns ?? d.dns ?? '' }); // Plan v10 N2: DNS-Server
      if (!r.ok) return reject('rule', `ungueltige Eingabe (${r.error.code}${r.error.field ? `: ${r.error.field}` : ''})`);
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'set_ip6') {
      // Plan v10 N3: IPv6 am Notebook/Server - automatisch (SLAAC/DHCPv6 vom Router) oder fest (Adresse/Praefix, Gateway, DNS)
      const d = this._dev(intent.device);
      if (!d || !['notebook', 'server'].includes(d.type)) return reject('rule', 'nur für Notebooks und Server');
      if (d.type === 'server' && !this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
      const auto = !!intent.auto;
      const r = core.configureHost6(this.t, d.id, auto ? { auto: true } : { auto: false, address: String(intent.address ?? '').trim(), gateway: String(intent.gateway ?? '').trim(), dns: String(intent.dns ?? '').trim() });
      if (!r.ok) return reject('rule', V6_ERR[r.error.code] ?? `ungültige Eingabe (${r.error.code}${r.error.field ? `: ${r.error.field}` : ''})`);
      const before = this._leds();
      this.t = r.value;
      this._delta(before, [], []);
      return { type: 'ack', seq, rev: this.rev };
    }
    if (intent.action === 'host_cmd') {
      // leyoNET 1.23: Namensaufloesung am Notebook - nslookup (klassisch, Klartext) und doh/dot (verschluesselt, mit Zertifikatspruefung)
      const d = this._dev(intent.device);
      if (!d || !['notebook', 'pc', 'server', 'smartphone'].includes(d.type)) return reject('rule', 'nur an einem Rechner');
      const line = String(intent.line ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
      const cmd = line.split(' ')[0].toLowerCase();
      if (!['nslookup', 'doh', 'dot'].includes(cmd)) return reject('rule', 'Befehl nicht erlaubt');
      if (this.quiet) return { type: 'ack', seq, rev: this.rev, lines: [] };
      const sim = this._liveSim();
      const id = this.scenario?.verbund ? this._simT().devices.find((x) => x.name === intent.device)?.id : d.id;
      if (!id) return reject('unknown_port', 'unbekanntes Geraet');
      const n0 = sim.getDeviceState(id)?.console?.length ?? 0;
      sim.runCommand(id, line);
      sim.runUntil(sim.now + SIM_ACTION_MS);
      const out = (sim.getDeviceState(id)?.console ?? []).slice(n0).map((l) => consoleLine(l.code, l.params)).filter(Boolean);
      return { type: 'ack', seq, rev: this.rev, lines: out.length ? out : ['(keine Antwort)'] };
    }
    if (intent.action === 'host_ble') {
      // 2026-12-24: ble list|read|notify im Terminal - Ergebnis aus der laufenden Simulation; ein gelungenes «ble read» wird gemerkt
      // (wie ein Ping, auch beim Nachspielen auf dem Server: dort statisch aus dem Verbindungsstand)
      const d = this._dev(intent.device);
      if (!d || !core.canBle(d.type) || d.type === 'sensor') return reject('rule', 'nur an Notebook, PC oder Tablet');
      const line = String(intent.line ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const [, sub = '', arg = ''] = line.split(' ');
      if (!['list', 'read', 'notify'].includes(sub.toLowerCase()) || (sub.toLowerCase() !== 'list' && !arg)) return { type: 'ack', seq, rev: this.rev, lines: [CONSOLE_TEXT['cmd.usage.ble']] };
      const target = arg.toLowerCase();
      const s = target && this._dev(target);
      const cab = s && s.type === 'sensor' && this.t.cables.find((c) => c.medium === 'ble' && [c.a.device, c.b.device].includes(d.id) && [c.a.device, c.b.device].includes(s.id));
      const up = !!cab && core.linkStatus(this.t, cab).up;
      if (sub.toLowerCase() === 'read' && up) {
        const key = `ble:${intent.device}>${target}`;
        if (!this.pings.has(key)) { const before = this._leds(); this.pings.add(key); this._delta(before, [], []); }
      }
      if (this.quiet) return { type: 'ack', seq, rev: this.rev, lines: [] };
      const sim = this._liveSim();
      const n0 = sim.getDeviceState(d.id)?.console?.length ?? 0;
      sim.runCommand(d.id, `ble ${sub.toLowerCase()}${arg ? ` ${arg}` : ''}`);
      sim.runUntil(sim.now + SIM_ACTION_MS);
      const out = (sim.getDeviceState(d.id)?.console ?? []).slice(n0).map((l) => consoleLine(l.code, l.params)).filter(Boolean);
      return { type: 'ack', seq, rev: this.rev, lines: out.length ? out : ['(keine Antwort)'] };
    }
    if (intent.action === 'host_ping') {
      const d = this._dev(intent.device);
      if (!d) return reject('unknown_port', 'unbekanntes Geraet');
      const target = String(intent.target ?? '').trim();
      const r = core.evaluateGoal(this._simT(), { id: 'ping', text: '', check: { type: 'ping', from: this.scenario?.verbund ? intent.device : d.name, to: target } });
      if (r.passed) this._notePing(intent.device, target);
      const lines = r.passed
        ? [`Ping wird ausgefuehrt fuer ${target}:`, ...[1, 2, 3, 4].map(() => `Antwort von ${target}: Bytes=32 Zeit<1ms TTL=64`), '', 'Pakete: Gesendet = 4, Empfangen = 4, Verloren = 0 (0% Verlust)']
        : [`Ping wird ausgefuehrt fuer ${target}:`, ...[1, 2, 3, 4].map(() => 'Zeitueberschreitung der Anforderung.'), '',
          `Pakete: Gesendet = 4, Empfangen = 0, Verloren = 4 (100% Verlust)${r.reason ? `   [${r.reason.code}]` : ''}`];
      return { type: 'ack', seq, rev: this.rev, ok: r.passed, lines };
    }
    if (intent.action === 'host_http') { // Browser / curl vom Notebook (nur lesen): Seite wirklich in der Simulation abrufen
      const d = this._dev(intent.device);
      if (!d) return reject('unknown_port', 'unbekanntes Geraet');
      const raw = String(intent.url ?? '').trim().slice(0, 200);
      const url = /^[a-z]+:\/\//i.test(raw) ? raw : `http://${raw}`;
      if (this.quiet) { // Nachspielen auf dem Server: nur merken, ob die Seite da war (fuer Webseiten-Ziele)
        const r = core.evaluateGoal(this._simT(), { id: 'http', text: '', check: { type: 'http', from: this.scenario?.verbund ? intent.device : d.name, url } });
        if (r.passed) this.pings.add(urlKey(intent.device, url));
        return { type: 'ack', seq, rev: this.rev, ok: r.passed, lines: [] };
      }
      const sim = this._liveSim();
      const id = this.scenario?.verbund ? this._simT().devices.find((x) => x.name === intent.device)?.id : d.id;
      if (!id) return reject('unknown_port', 'unbekanntes Geraet');
      sim.browse(id, url);
      sim.runUntil(sim.now + SIM_ACTION_MS);
      const b = sim.getDeviceState(id).browser;
      const res = b?.response;
      const ok = b?.status === 'done' && res?.status === 200;
      if (ok && !this.pings.has(urlKey(intent.device, b.url))) { // Webseiten-Ziele neu bewerten
        const before = this._leds();
        this.pings.add(urlKey(intent.device, b.url));
        this._delta(before, [], []);
      }
      const steps = (b?.steps ?? []).map((st) => browserLine(st.code, st.params)).filter(Boolean);
      // Grund des Scheiterns (TLS-Warnung, RST ...): nicht der Abbau danach (FIN)
      const fk = ok ? -1 : (b?.steps ?? []).filter((st) => BROWSER_TEXT[st.code]).findLastIndex((st) => /^browser\.(cert|tcp|dns)\.|^browser\.(noAddress|invalidUrl|incomplete|httpsUnsupported)$/.test(st.code));
      const why = fk >= 0 ? steps[fk] : steps.at(-1);
      const body = res && !res.dataUrl ? String(res.body ?? '').slice(0, 200_000) : '';
      const lines = ok ? [`HTTP/1.1 ${res.status} ${res.reason ?? 'OK'}`, '', ...body.split('\n').slice(0, 60)]
        : [res ? `HTTP/1.1 ${res.status} ${res.reason ?? ''}` : `curl: keine Antwort von ${b?.url ?? url}`, ...(why ? [why] : [])];
      return { type: 'ack', seq, rev: this.rev, ok, lines, url: b?.url ?? url, status: res?.status ?? null, reason: res?.reason ?? '',
        secure: !!b?.secure, why: why ?? null, failAt: fk, cert: b?.cert ? { subject: b.cert.subject, issuer: b.cert.issuer, until: b.cert.notAfter } : null,
        body, dataUrl: res?.dataUrl ?? null, images: b?.images ?? {}, source: String(b?.raw ?? '').slice(0, 200_000), steps };
    }
    if (intent.action === 'ssh') {
      const from = this._dev(intent.from);
      if (!from) return reject('unknown_port', 'unbekanntes Geraet');
      const target = String(intent.target ?? '').trim();
      const sw = this.t.devices.find((d) => (d.svis ?? []).some((v) => v.ip === target)
        || d.interfaces.some((i) => i.ip === target));
      const reach = core.evaluateGoal(this._simT(), { id: 'ssh', text: '', check: { type: 'ping', from: this.scenario?.verbund ? intent.from : from.name, to: target } });
      if (!sw || !reach.passed) return reject('rule', `ssh: Verbindung zu ${target} fehlgeschlagen (nicht erreichbar)`);
      // leyoNET: SSH-Dienst (ip ssh / transport input ssh) gibt es nur auf Layer-3-Geraeten
      if (!['router', 'l3switch', 'firewall'].includes(sw.type)) {
        return reject('rule', `ssh: ${target} bietet kein SSH (nur L3-Switch, Router oder Firewall - L2-Switch per Konsole/KVM verwalten)`);
      }
      if (!sw.cli?.ssh) return reject('rule', `ssh: ${target} lehnt ab (kein SSH-Dienst: ip ssh)`);
      const user = (sw.cli.users ?? []).find((u) => u.name === intent.user);
      if (!user || user.password !== intent.password) return reject('rule', 'ssh: Zugriff verweigert (Benutzer/Passwort)');
      const { session, lines } = core.startSession(sw, true);
      const sid = `S${this.nextSession++}`;
      this.sessions.set(sid, session);
      const kid = [...this.coreId].find(([, c]) => c === sw.id)?.[0];
      if (kid) this.sessionDev.set(sid, kid);
      if (kid && !this.sshLogins.has(kid)) {
        const before = this._leds();
        this.sshLogins.add(kid);
        this._delta(before, [], []); // Ziel ssh_login neu bewerten
      }
      return { type: 'ack', seq, rev: this.rev, session: sid, lines, prompt: core.prompt(this.t, session) };
    }
    if (intent.action === 'console_open') {
      // KVM / Konsolserver im Rack (kvm<n>): Zugriff auf Switches, Router, Firewalls ohne Konsolkabel
      const viaKvm = intent.from?.startsWith('kvm') && /^(sw|cs|rt|fw|wc)/.test(intent.device); // Plan v14 C6: auch der WLAN-Controller
      if (viaKvm && !this.powered.has(intent.from)) return reject('rule', `${intent.from.toUpperCase()} hat keinen Strom – Stromkabel von der PDU an das Netzteil (PSU) der KVM stecken`);
      if (intent.from && !viaKvm && this.consoleOf(intent.from) !== intent.device) {
        return reject('rule', 'kein Konsolkabel zwischen diesem Laptop und dem Geraet');
      }
      const dev = this._dev(intent.device);
      if (!dev || !core.hasCli(dev.type)) return { type: 'reject', seq, code: 'rule', reason: 'Geraet ohne Befehlszeile' };
      if (!this.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom – Stromkabel von der PDU an das Netzteil (PSU) stecken`);
      const { session, lines } = core.startSession(dev);
      const sid = `S${this.nextSession++}`;
      this.sessions.set(sid, session);
      this.sessionDev.set(sid, intent.device);
      return { type: 'ack', seq, rev: this.rev, session: sid, lines, prompt: core.prompt(this.t, session) };
    }
    if (intent.action === 'console_complete') {
      // Tab: leyoNET complete() ergaenzt das angefangene Wort, wenn es eindeutig ist
      const session = this.sessions.get(intent.session);
      if (!session) return reject('rule', 'Konsolsitzung unbekannt');
      return { type: 'ack', seq, rev: this.rev, line: core.complete(session, intent.line, { topology: this.t }) };
    }
    if (intent.action === 'console') {
      const session = this.sessions.get(intent.session);
      if (!session) return { type: 'reject', seq, code: 'rule', reason: 'Verbindung verloren – Gerät ohne Strom oder Sitzung beendet' };
      const before = this._leds();
      // show-Befehle sehen den laufenden Zustand (gelernte Routen, Nachbarn, DHCP); beim Nachspielen (quiet) ohne Simulation
      const cid = this.coreId.get(this.sessionDev.get(intent.session));
      const qos = this._consoleQos(session, cid, String(intent.line ?? '')) ?? this._consolePortErr(session, cid, String(intent.line ?? ''))
        ?? this._consoleNms(session, cid, String(intent.line ?? '')) ?? this._consoleEnv(session, cid, String(intent.line ?? ''));
      if (qos) {
        if (qos.t) { this.t = qos.t; this._delta(before, [], []); }
        return { type: 'ack', seq, rev: this.rev, lines: qos.lines, prompt: core.prompt(this.t, session), close: false };
      }
      const live = !this.quiet && cid && /^\s*(do\s+)?sh(o|ow)?\s/i.test(String(intent.line ?? '')) ? this._liveSim() : null;
      const out = core.execute(session, intent.line, { topology: this.t, ...(live ? { state: live.getDeviceState(cid), now: live.now } : {}) });
      let lines = out.action?.kind === 'ping' && cid && !this.quiet ? [...out.lines, ...this._consolePing(cid, out.action)] : out.lines;
      this.sessions.set(intent.session, out.session);
      if (out.close) this.sessions.delete(intent.session);
      if (out.topology) this.t = out.topology;
      if (out.action?.kind === 'tftp' && cid) { // Plan v10 B4: laeuft auch beim Nachspielen (legt Dateien ab)
        const r = this._consoleTftp(cid, out.action);
        lines = [...lines, ...r.lines];
        if (r.t) { this.t = r.t; out.topology = r.t; }
      }
      if (out.topology) {
        this._delta(before, [], []); // Konfiguration geaendert -> LEDs/Ziele neu (z.B. shutdown)
      }
      return { type: 'ack', seq, rev: this.rev, lines, prompt: out.close ? null : core.prompt(this.t, out.session),
        close: !!out.close };
    }
    return null;
  }
}
