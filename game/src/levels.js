// Level (Plan v3, 2026-11-20): Der Raum startet LEER - Racks, Geraete und Notebooks werden im Shop
// (Taste B) gekauft und eingebaut (Artikel in die Hand nehmen, Platz/HE anvisieren, E/Klick).
// Jedes Level ist ein Szenario fuer den Kern (docs/SCENARIO_API.md Kap. 5): Katalog + Budget, Dosen
// hinter dem Patchpanel, Ziele. Kern-IDs vergibt der Kern beim Einbau in Einbau-Reihenfolge je Rolle:
// erster Switch = sw1, erstes Patchpanel = pp1, erstes Notebook = nb1, Router rt1, Firewall fw1,
// Core-Switch cs1, KVM kvm1, Server srv1; jedes Rack bringt 2 PDUs mit (pdu1 = links, pdu2 = rechts im ersten Rack).
// Netzgeraete brauchen Strom: Stromkabel von einer PDU-Steckdose an das Netzteil (PSU).
// `bauplan`: empfohlener Aufbau (Tests kaufen + bauen ihn; das Budget muss reichen).

// Katalog (CHF; leyoNET-Richtpreise model/costs.ts: Patchkabel tp = 8, Rack 900, Switch 120 + 24 x 20 + 4 x 25,
// L3-Switch 900 + 24 x 50 + 4 x 40, Router 300 + 4 x 60, Firewall 650 + 4 x 40, Notebook 950, Server 2800)
const HARDWARE_KATALOG = [
  { item: 'rack-42he', name: 'Serverschrank 42 HE (mit 2 PDUs)', kurz: 'Rack', typ: 'rack', vorlage: 'kit_rack', farbe: '#6b7078', preis: 900 },
  { item: 'switch-24', name: 'Switch 24 Port + 4 SFP', kurz: 'Switch', typ: 'geraet', vorlage: 'kit_switch', he: 1, farbe: '#3d7bd9', preis: 700 },
  { item: 'coreswitch-24', name: 'Core-Switch Layer 3 (24 + 4 SFP)', kurz: 'Core-Switch', typ: 'geraet', vorlage: 'kit_coreswitch', he: 1, farbe: '#b4530a', preis: 2260 },
  { item: 'patchpanel-24', name: 'Patchpanel 24 Port (Cat 6)', kurz: 'Patchpanel', typ: 'geraet', vorlage: 'kit_patchpanel', he: 1, farbe: '#c9ced6', preis: 80 },
  { item: 'lwl-panel-12', name: 'LWL-Panel 12 × LC-Duplex (Glasfaser, für Steigleitungen)', kurz: 'LWL-Panel', typ: 'geraet', vorlage: 'kit_lwlpanel', he: 1, farbe: '#2fc7c9', preis: 140 },
  { item: 'router-4', name: 'Router 4 × Ethernet', kurz: 'Router', typ: 'geraet', vorlage: 'kit_router', he: 1, farbe: '#d98a3d', preis: 540 },
  { item: 'firewall-4', name: 'Firewall WAN/LAN/DMZ/OPT', kurz: 'Firewall', typ: 'geraet', vorlage: 'kit_firewall', he: 1, farbe: '#d9443d', preis: 810 },
  { item: 'kvm-1u', name: 'KVM-Konsole 1 HE (Konsolserver)', kurz: 'KVM', typ: 'geraet', vorlage: 'kit_kvm', he: 1, farbe: '#8a6fd9', preis: 650 },
  { item: 'server-1u', name: 'Server 1 HE', kurz: 'Server', typ: 'geraet', vorlage: 'kit_server', he: 1, farbe: '#9aa3ad', preis: 2800 },
  { item: 'blank-1u', name: 'Blindplatte 1 HE', kurz: 'Blind 1 HE', typ: 'geraet', vorlage: 'kit_blank_1u', he: 1, farbe: '#2b2e33', preis: 8 },
  { item: 'blank-2u', name: 'Blindplatte 2 HE', kurz: 'Blind 2 HE', typ: 'geraet', vorlage: 'kit_blank_2u', he: 2, farbe: '#2b2e33', preis: 12 },
  { item: 'pdu-1u', name: 'Stromleiste 1 HE (8 × C13)', kurz: 'Stromleiste', typ: 'geraet', vorlage: 'kit_pdu_1u', he: 1, farbe: '#c0262d', preis: 90 },
  { item: 'usv-2u', name: 'USV 2 HE (Online, 4 Ausgänge C13)', kurz: 'USV', typ: 'geraet', vorlage: 'kit_ups', he: 2, farbe: '#3c8c5a', preis: 900 },
  // Plan v10 B1: Kuehlung
  { item: 'kuehler-inrow', name: 'In-Row-Kühler 600 mm (6 kW, Umluft)', kurz: 'Kühler', typ: 'kuehler', vorlage: 'kit_cooler', farbe: '#2f7fb0', preis: 4200 },
  { item: 'einhausung-kaltgang', name: 'Kaltgang-Einhausung (Schiebetüren + Dach)', kurz: 'Einhausung', typ: 'einhausung', vorlage: 'kit_containment', farbe: '#9fb4c4', preis: 1800 },
  { item: 'trunk-cat6-24', name: 'Trunk-Kabel 24 × Cat 6 (Rack ↔ Rack, über die Gitterrinne)', kurz: 'Trunk', typ: 'trunk', klasse: 'trunk', farbe: '#1f4fa8', farbe_name: 'blau', preis: 180 },
  // Plan v5 H: Werkzeug und Ersatzteile fuer physische Vorfaelle (kein Einbau, werden beim Benutzen verbraucht)
  { item: 'co2-loescher', name: 'CO₂-Feuerlöscher 2 kg (für Elektrik)', kurz: 'CO₂-Löscher', typ: 'werkzeug', vorlage_prop: 'kit_co2', farbe: '#c8202a', preis: 120 },
  // Plan v17 K6: Messgeraet - in die Hand nehmen, E auf einen Port: Signal und Augendiagramm der Leitung
  { item: 'oszilloskop', name: 'Hand-Oszilloskop 2 Kanäle (100 MHz, mit Tastkopf)', kurz: 'Oszilloskop', typ: 'messgeraet', vorlage_prop: 'kit_oszi', farbe: '#d8a316', preis: 890 },
  { item: 'etikett-geraet', name: 'Geräte-Etikett (Beschriftungsband)', kurz: 'Etikett', typ: 'etikett', farbe: '#f2f1ea', preis: 1 },
  { item: 'etikett-kabel', name: 'Kabelfahne (Paar, beide Enden)', kurz: 'Kabelfahne', typ: 'kabeletikett', farbe: '#f5d33b', preis: 1 },
  { item: 'disk-2tb', name: 'Festplatte 2 TB (Hot-Swap, Server)', kurz: 'Disk 2 TB', typ: 'ersatzteil', farbe: '#8d96a0', preis: 140 },
  { item: 'notebook', name: 'Notebook (Admin/Client)', kurz: 'Notebook', typ: 'notebook', vorlage: 'kit_notebook', farbe: '#4a4f58', preis: 950 },
  // Plan v13 B3: Arbeitsplatz im Buero (Mini-Tower mit Monitor 24 Zoll)
  { item: 'desktop-pc', name: 'Desktop-PC mit Monitor 24″', kurz: 'Desktop-PC', typ: 'pc', vorlage: 'kit_desktop_pc', farbe: '#3a3f48', preis: 1100 },
  // Plan v14 C4: Telefonie und PoE (Strom fuer Telefone ueber das Netzwerkkabel, IEEE 802.3at)
  { item: 'poe-switch-24', name: 'PoE+-Switch 24 Port + 4 SFP (Budget 370 W)', kurz: 'PoE-Switch', typ: 'geraet', vorlage: 'kit_poeswitch', he: 1, farbe: '#d9b43d', preis: 1250, poe_w: 370 },
  { item: 'poe-switch-24-65', name: 'PoE+-Switch 24 Port + 4 SFP (Budget 65 W)', kurz: 'PoE-Switch 65 W', typ: 'geraet', vorlage: 'kit_poeswitch', he: 1, farbe: '#e0c870', preis: 820, poe_w: 65 },
  { item: 'ip-telefon', name: 'IP-Telefon (SIP, PoE Klasse 2)', kurz: 'Telefon', typ: 'telefon', vorlage: 'kit_ipphone', farbe: '#30343a', preis: 160 },
  { item: 'konferenztelefon', name: 'Konferenztelefon (SIP, PoE Klasse 3)', kurz: 'Konferenztelefon', typ: 'telefon', vorlage: 'kit_confphone', farbe: '#30343a', preis: 590 },
  // Plan v14 C6: WLAN mit Controller
  { item: 'access-point', name: 'WLAN-Access-Point Decke (Wi-Fi 6, PoE Klasse 4, vom Controller verwaltet)', kurz: 'Access Point', typ: 'ap', vorlage: 'kit_ap', farbe: '#e8e8e4', preis: 340 },
  // Plan v17 K5: weitere Endgeraete im Buero
  { item: 'drucker-mfp', name: 'Multifunktionsdrucker A4 (Farblaser, Scanner, Netzwerk)', kurz: 'Drucker', typ: 'endgeraet', vorlage: 'kit_printer', farbe: '#a9abaa', preis: 650 },
  { item: 'tablet', name: 'Tablet 11″ im Ladeständer (WLAN)', kurz: 'Tablet', typ: 'endgeraet', vorlage: 'kit_tablet', farbe: '#2a2c30', preis: 700 },
  { item: 'raum-display', name: 'Raum-Display 10″ für die Raumbuchung (LAN)', kurz: 'Raum-Display', typ: 'endgeraet', vorlage: 'kit_roompanel', farbe: '#1c1d20', preis: 450 },
  { item: 'ble-sensor', name: 'Temperatursensor mit Bluetooth Low Energy (Knopfzelle, kein Kabel)', kurz: 'BLE-Sensor', typ: 'endgeraet', vorlage: 'kit_sensor', farbe: '#e6e6e2', preis: 45 }, // 2026-12-24
  { item: 'wlan-controller', name: 'WLAN-Controller 1 HE (bis 50 Access Points, CAPWAP)', kurz: 'WLAN-Controller', typ: 'geraet', vorlage: 'kit_wlc', he: 1, farbe: '#3a6ea5', preis: 1900 },
];

// Katalog (CHF; Patchkabel: leyoNET-Richtpreis tp = 8, Konsolkabel nicht im leyoNET-Katalog -> 15)
const KABEL_KATALOG = [
  { item: 'patch-cat6-0.25-blau', name: 'Patchkabel 0.25 m blau', typ: 'patchkabel', klasse: 'copper', laenge: 0.25, farbe: '#1f5fd1', farbe_name: 'blau', preis: 6 },
  { item: 'patch-cat6-0.5-blau', name: 'Patchkabel 0.5 m blau', typ: 'patchkabel', klasse: 'copper', laenge: 0.5, farbe: '#1f5fd1', farbe_name: 'blau', preis: 7 },
  { item: 'patch-cat6-1.0-gelb', name: 'Patchkabel 1 m gelb', typ: 'patchkabel', klasse: 'copper', laenge: 1.0, farbe: '#e0b21a', farbe_name: 'gelb', preis: 8 },
  { item: 'patch-cat6-1.5-rot', name: 'Patchkabel 1.5 m rot', typ: 'patchkabel', klasse: 'copper', laenge: 1.5, farbe: '#d23a2a', farbe_name: 'rot', preis: 9 },
  { item: 'patch-cat6-2.0-gruen', name: 'Patchkabel 2 m grün', typ: 'patchkabel', klasse: 'copper', laenge: 2.0, farbe: '#2e9b46', farbe_name: 'grün', preis: 10 },
  { item: 'patch-cat6-3.0-grau', name: 'Patchkabel 3 m grau', typ: 'patchkabel', klasse: 'copper', laenge: 3.0, farbe: '#8a8f96', farbe_name: 'grau', preis: 12 },
  { item: 'patch-cat6-5.0-grau', name: 'Patchkabel 5 m grau', typ: 'patchkabel', klasse: 'copper', laenge: 5.0, farbe: '#8a8f96', farbe_name: 'grau', preis: 15 },
  // Glasfaser: SFP-Module (leyoNET-Richtpreise sfp) und LC-LC-Duplexkabel (leyoNET cable fiber = 25)
  { item: 'sfp-1g-sx', name: 'SFP-Modul 1G-SX (Multimode)', typ: 'sfp', modul: '1G-SX', klasse: 'modul', farbe: '#2b2b2b', farbe_name: 'schwarz', preis: 35 },
  { item: 'sfp-1g-lx', name: 'SFP-Modul 1G-LX (Singlemode)', typ: 'sfp', modul: '1G-LX', klasse: 'modul', farbe: '#2f6fd6', farbe_name: 'blau', preis: 60 },
  { item: 'lwl-om3-1.0', name: 'Glasfaserkabel LC-LC 1 m (OM3)', typ: 'glasfaser', klasse: 'sfp', laenge: 1.0, farbe: '#2fc7c9', farbe_name: 'aqua', preis: 25 },
  { item: 'lwl-om3-2.0', name: 'Glasfaserkabel LC-LC 2 m (OM3)', typ: 'glasfaser', klasse: 'sfp', laenge: 2.0, farbe: '#2fc7c9', farbe_name: 'aqua', preis: 28 },
  { item: 'konsolkabel-usb-3.0', name: 'Konsolkabel USB-RJ45 3 m', typ: 'konsolkabel', klasse: 'console', laenge: 3.0, farbe: '#7cc4ff', farbe_name: 'hellblau', preis: 15 },
  { item: 'strom-c13-1.0', name: 'Stromkabel C13/C14 1 m', typ: 'stromkabel', klasse: 'power', laenge: 1.0, farbe: '#202225', farbe_name: 'schwarz', preis: 4 },
  { item: 'strom-c13-2.0', name: 'Stromkabel C13/C14 2 m', typ: 'stromkabel', klasse: 'power', laenge: 2.0, farbe: '#202225', farbe_name: 'schwarz', preis: 5 },
];

export const KATALOG = [...HARDWARE_KATALOG, ...KABEL_KATALOG];

// Rack-Platz B4 (slot_rack_8) liegt am naechsten beim Tisch: Notebook-Kabel bis 5 m reichen dorthin.
const RACK = { item: 'rack-42he', slot: 'slot_rack_8' };
const at = (item, u) => ({ item, rack: 'rack_8', u });
const nb = (k) => ({ item: 'notebook', slot: `slot_nb_${k}` });
const at1 = (item, u) => ({ item, rack: 'rack_1', u }); // Plan v5 E: zweiter Standort im Rack A1 (gegenueber)

/** Demo-RZ: 8 Racks voll ausgebaut (Netzwerk-Rack A1, 7 Server-Racks), Patchkabel Switch <-> Patchpanel.
 *  Plan v17 D (User 2026-12-22): buero = dazu das ganze Buero (DEMOB, nur Desktop-App: das Web sperrt den Buerotrakt) -
 *  PP1 in A1 ist das Gebaeude-Panel (DEMO_DOSEN), SW1 darunter ein PoE-Switch, Router/WLAN-Controller/Intranet- und
 *  SIP-Server am Core-Switch, alle Plaetze mit Geraeten. */
function demo({ buero = false } = {}) {
  const aufbau = [];
  const kabel = [];
  for (let r = 1; r <= 8; r++) aufbau.push({ vorlage: 'kit_rack', slot: `slot_rack_${r}` });
  const put = (r, vorlage, u) => aufbau.push({ vorlage, rack: `rack_${r}`, u });
  // A1: Netzwerk-Rack
  [['kit_patchpanel', 42]].forEach(([v, u]) => put(1, v, u));
  aufbau.push({ vorlage: 'kit_poeswitch', rack: 'rack_1', u: 41, item: 'poe-switch-24', etikett: 'SW1 Büro PoE' });
  [['kit_patchpanel', 40], ['kit_switch', 39], ['kit_coreswitch', 37], ['kit_firewall', 36], ['kit_router', 35], ['kit_kvm', 34],
    ['kit_wlc', 31], ['kit_blank_1u', 30]].forEach(([v, u]) => put(1, v, u));
  for (let u = 29; u >= 20; u--) put(1, 'kit_server', u);
  // A2..B4: Top-of-Rack (Patchpanel + Switch), Server, Blindplatten
  for (let r = 2; r <= 8; r++) {
    put(r, 'kit_patchpanel', 42);
    put(r, 'kit_switch', 41);
    put(r, 'kit_blank_1u', 40);
    const n = 8 + ((r * 5) % 7);
    for (let k = 0; k < n; k++) put(r, 'kit_server', 39 - k);
    for (let u = 39 - n; u >= 25; u -= 2) put(r, u - 1 >= 1 ? 'kit_blank_2u' : 'kit_blank_1u', u - 1);
  }
  // Patchkabel: Switch-Ports 1-8 auf Patchpanel 1-8 in jedem Rack (Kern-IDs in Einbau-Reihenfolge)
  // A1: sw1 (U41) <-> pp1 (U42), sw2 (U39) <-> pp2 (U40); Rack r >= 2: sw(r+1) <-> pp(r+1)
  const pair = [['sw2', 'pp2'], ...Array.from({ length: 7 }, (_, i) => [`sw${i + 3}`, `pp${i + 3}`])];
  // Gebaeude-Panel PP1: Dosen und AP-Montagepunkte 1:1 auf den PoE-Switch (gleiche Portnummer)
  for (const port of buero ? [...Object.values(DEMO_DOSEN), ...Object.values(DEMO_AP)] : []) {
    const n = String(port).padStart(2, '0');
    kabel.push({ from: `sw1/${n}`, to: `pp1/${n}`, item: 'patch-cat6-0.25-blau' });
  }
  for (const [sw, pp] of pair) {
    for (let k = 1; k <= 8; k++) {
      const n = String(k).padStart(2, '0');
      kabel.push({ from: `${sw}/${n}`, to: `${pp}/${n}`, item: 'patch-cat6-0.25-blau' });
    }
  }
  // Uplinks im Netzwerk-Rack: beide Switches an den Core-Switch (0.5 m blau, vorne-vorne)
  kabel.push({ from: 'sw1/24', to: 'cs1/01', item: 'patch-cat6-0.5-blau' }, { from: 'sw2/24', to: 'cs1/02', item: 'patch-cat6-0.5-blau' });
  // Link nach unten: Trunk-Patchpanels in A1 (zuletzt eingebaut -> pp10, pp11) zu den ToR-Panels von A2 (pp3) und B1 (pp6)
  put(1, 'kit_patchpanel', 33);
  put(1, 'kit_patchpanel', 32);
  const trunks = [{ a: 'pp10', b: 'pp3' }, { a: 'pp11', b: 'pp6' }];
  // ueber den Trunk: sw1/20 -> pp10/20 ==Rinne== pp3/20 -> sw3/20 (A2), sw2/20 -> pp11/20 ==Rinne== pp6/20 -> sw6/20 (B1)
  kabel.push({ from: 'sw1/20', to: 'pp10/20', item: 'patch-cat6-1.0-gelb' }, { from: 'sw3/20', to: 'pp3/20', item: 'patch-cat6-0.25-blau' },
    { from: 'sw2/20', to: 'pp11/20', item: 'patch-cat6-1.0-gelb' }, { from: 'sw6/20', to: 'pp6/20', item: 'patch-cat6-0.25-blau' });
  for (let k = 1; k <= 3; k++) aufbau.push({ vorlage: 'kit_notebook', slot: `slot_nb_${k}` });
  // Netz-Dienste am Core-Switch: Router (DHCP), WLAN-Controller, SRV1 (Intranet + Telefonanlage)
  kabel.push({ from: 'rt1/02', to: 'cs1/10', item: 'patch-cat6-1.0-gelb' }, { from: 'wc1/01', to: 'cs1/11', item: 'patch-cat6-0.5-blau' },
    { from: 'srv1/01', to: 'cs1/12', item: 'patch-cat6-2.0-gruen' });
  const konfigRz = [
    { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'hostname RT1', 'interface eth1', 'ip address 192.168.10.1 255.255.255.0',
      'no shutdown', 'exit', ...DHCP_BUERO, 'ip dhcp pool BUERO', 'option 43 ip 192.168.10.5', 'end'] },
    { action: 'set_ip', device: 'wc1', ip: '192.168.10.5', mask: '255.255.255.0', gateway: '192.168.10.1' },
    { action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Büro', password: 'Sommer2026!', vlan: 1, band: 'both' }] },
    { action: 'set_ip', device: 'srv1', ip: '192.168.10.80', mask: '255.255.255.0', gateway: '192.168.10.1' },
    { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Intranet</h1><p>Willkommen bei der Shop AG</p>' } },
  ];
  if (!buero) return { aufbau, kabel, trunks, konfig: konfigRz };
  // Buero: Plaetze im Bestand an den Dosen, Ostfluegel ueber WLAN
  const ws = { desktop: 'kit_desktop_pc', notebook: 'kit_notebook', notebook_dock: 'kit_notebook' };
  const plaetze = [['B1', 'desktop'], ['B2', 'notebook_dock'], ['B3', 'notebook'], ['B4', 'desktop'], ['B5', 'notebook_dock'], ['B6', 'desktop'],
    ['S1', 'desktop'], ['S2', 'notebook_dock'], ['K1', 'notebook'], ['B7', 'desktop'], ['B8', 'notebook_dock'], ['B9', 'notebook'],
    ['B10', 'desktop'], ['B11', 'notebook_dock'], ['B12', 'desktop'], ['L1', 'desktop'], ['E1', 'notebook']];
  for (const [w, kind] of plaetze) aufbau.push({ vorlage: ws[kind], slot: `slot_ws_${w}` });
  for (const w of ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'S1', 'S2']) aufbau.push({ vorlage: 'kit_ipphone', slot: `slot_phone_${w}` });
  aufbau.push({ vorlage: 'kit_confphone', slot: 'slot_conf_K' }, { vorlage: 'kit_printer', slot: 'slot_printer_B' },
    { vorlage: 'kit_tablet', slot: 'slot_tablet_K' }, { vorlage: 'kit_roompanel', slot: 'slot_panel_K' },
    ...Object.keys(DEMO_AP).map((k) => ({ vorlage: 'kit_ap', slot: `slot_ap_${k}` })));
  // Kabel Platz -> Dose (IDs in Einbau-Reihenfolge: pc1 B1, dk1 Dock B2, nb5 B3, pc2 B4, dk2 B5, pc3 B6, pc4 S1, dk3 S2; ph1..ph8, Konferenz ph9)
  [['pc1', 1], ['ph1', 2], ['dk1', 3], ['ph2', 4], ['nb5', 5], ['ph3', 6], ['pr1', 7], ['pc2', 9], ['ph4', 10], ['dk2', 11], ['ph5', 12],
    ['pc3', 13], ['ph6', 14], ['pc4', 17], ['ph7', 18], ['dk3', 19], ['ph8', 20], ['ph9', 24], ['dp1', 26]]
    .forEach(([d, wd]) => kabel.push({ from: `${d}/01`, to: `wd${wd}/01`, item: 'patch-cat6-3.0-grau' }));
  const konfig = [
    ...konfigRz,
    { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/raum.html', content: '<h1>Besprechung</h1><p>frei – nächste Buchung 14:00</p>' } },
    { action: 'server_sip', device: 'srv1', enabled: true },
    ...Array.from({ length: 9 }, (_, i) => i + 1).flatMap((k) => [
      { action: 'set_ip', device: `ph${k}`, ip: `192.168.10.${k === 9 ? 30 : 20 + k}`, mask: '255.255.255.0', gateway: '192.168.10.1' },
      { action: 'phone_voip', device: `ph${k}`, number: k === 9 ? '300' : `20${k}`, server: '192.168.10.80' }]),
    ...['nb4', 'nb5', 'nb6', 'nb7', 'nb8', 'nb9', 'nb10', 'nb11', 'nb12'].map((device) => ({ action: 'power', device, on: true })),
    ...['pc1', 'pc2', 'pc3', 'pc4', 'nb4', 'nb5', 'nb6', 'nb7', 'pr1', 'dp1'].map((device) => ({ action: 'set_ip', device, dhcp: true })),
    { action: 'panel_url', device: 'dp1', url: '192.168.10.80/raum.html' },
    ...['tb1', 'nb8', 'nb9', 'nb10', 'nb11', 'nb12'].map((device) => ({ action: 'wifi', device, ssid: 'leyoNET-Büro', password: 'Sommer2026!' })),
    ...['nb8', 'nb9', 'nb10', 'nb11', 'nb12'].map((device) => ({ action: 'set_ip', device, dhcp: true })),
  ];
  return { aufbau, kabel, trunks, konfig };
}

/** Plan v17 D: Dosen am Gebaeude-Panel PP1 der Demo (Port = Switch-Port auf SW1). sw1/20 Trunk, sw1/24 Uplink bleiben frei. */
const DEMO_DOSEN = { 'B-01': 1, 'B-02': 2, 'B-03': 3, 'B-04': 4, 'B-05': 5, 'B-06': 6, 'B-07': 7, 'B-09': 8, 'B-10': 9, 'B-11': 10,
  'B-12': 11, 'B-13': 12, 'B-14': 13, 'S-03': 14, 'S-04': 15, 'S-05': 16, 'S-06': 17, 'K-02': 18, 'K-04': 19 };
const DEMO_AP = { B: 21, K: 22, C: 23 };

const DOSEN = {
  'pp1/07': { name: 'AP07', type: 'pc', ip: '192.168.1.107', mask: '255.255.255.0' },
  'pp1/13': { name: 'AP13', type: 'pc', ip: '192.168.1.113', mask: '255.255.255.0' },
};
const BAU = 'Bauen: Artikel im Shop (B) kaufen, in die Hand nehmen (1–9 oder I), Platz bzw. Höheneinheit anvisieren, E/Klick. '
  + 'R baut wieder aus. Tipp: Rack-Platz B4 liegt am nächsten beim Tisch.';

/** Plan v5 J/H: laufendes Rechenzentrum (Level 12 + 14): Aufbau, Kabel, Konfiguration */
const BETRIEB_RZ = {
  aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_switch', rack: 'rack_8', u: 41, strom: false },
    ...[38, 37, 36].map((u) => ({ vorlage: 'kit_server', rack: 'rack_8', u, strom: false })), { vorlage: 'kit_kvm', rack: 'rack_8', u: 34, strom: false },
    { vorlage: 'kit_notebook', slot: 'slot_nb_1' }],
  kabel: [...['sw1', 'srv1', 'srv2', 'srv3', 'kvm1'].map((d, k) => ({ from: `${d}/psu`, to: `pdu2/0${k + 1}`, item: 'strom-c13-2.0' })),
    ...['srv1', 'srv2', 'srv3'].map((d, k) => ({ from: `${d}/01`, to: `sw1/0${k + 1}`, item: 'patch-cat6-2.0-gruen' })),
    { from: 'nb1/01', to: 'sw1/10', item: 'patch-cat6-5.0-grau' }],
  konfig: [
    { action: 'power', device: 'nb1', on: true },
    ...[['nb1', 10], ['srv1', 80], ['srv2', 81], ['srv3', 82]].map(([device, x]) => ({ action: 'set_ip', device, ip: `192.168.1.${x}`, mask: '255.255.255.0', gateway: '' })),
    { action: 'server_web', device: 'srv2', enabled: true, file: { path: '/index.html', content: '<h1>Shop AG</h1><p>Ausgeliefert von SRV2</p>' } },
    { action: 'server_web', device: 'srv3', enabled: true, file: { path: '/index.html', content: '<h1>Shop AG · Praxis Meier</h1><p>Ausgeliefert von SRV3</p>' } },
    { action: 'server_lb', device: 'srv1', config: { port: 80, method: 'roundRobin', backends: [{ ip: '192.168.1.81' }, { ip: '192.168.1.82' }] } },
  ],
};
// Plan v17 K3: Netzueberwachung - Rechenzentrum wie im Betrieb, dazu SW2 und Router RT1 (192.168.1.1) im selben Rack
const NMS_RZ = {
  aufbau: [...BETRIEB_RZ.aufbau, { vorlage: 'kit_switch', rack: 'rack_8', u: 40, strom: false }, { vorlage: 'kit_router', rack: 'rack_8', u: 39, strom: false }],
  kabel: [...BETRIEB_RZ.kabel, { from: 'sw2/psu', to: 'pdu2/06', item: 'strom-c13-2.0' }, { from: 'rt1/psu', to: 'pdu2/07', item: 'strom-c13-2.0' },
    { from: 'sw1/24', to: 'sw2/24', item: 'patch-cat6-0.5-blau' }, { from: 'sw1/23', to: 'rt1/01', item: 'patch-cat6-1.0-gelb' }],
  konfig: [...BETRIEB_RZ.konfig,
    { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'end'] }],
};
// Plan v13 B4: Buero-Levels - Rechenzentrum mit Gebaeude-Panel (PP1, Dosen der Reihe nach B-01 = Port 1 ...), Switch, Router, Intranet-Server
const BUERO_RACK = [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42, etikett: 'PP1 Gebäude' },
  { vorlage: 'kit_switch', rack: 'rack_8', u: 41, strom: false }, { vorlage: 'kit_router', rack: 'rack_8', u: 39, strom: false },
  { vorlage: 'kit_server', rack: 'rack_8', u: 37, strom: false }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 35, strom: false }];
const BUERO_PLAETZE = [{ vorlage: 'kit_desktop_pc', slot: 'slot_ws_B1' }, { vorlage: 'kit_notebook', slot: 'slot_ws_B2' }, { vorlage: 'kit_notebook', slot: 'slot_ws_B3' }];
const BUERO_KABEL = [...['sw1', 'rt1', 'srv1', 'kvm1'].map((d, k) => ({ from: `${d}/psu`, to: `pdu2/0${k + 1}`, item: 'strom-c13-2.0' })),
  { from: 'srv1/01', to: 'sw1/20', item: 'patch-cat6-2.0-gruen' }, { from: 'rt1/02', to: 'sw1/24', item: 'patch-cat6-1.0-gelb' }];
const BUERO_PATCH = [{ from: 'pc1/01', to: 'wd1/01', item: 'patch-cat6-3.0-grau' }, { from: 'dk1/01', to: 'wd3/01', item: 'patch-cat6-3.0-grau' },
  { from: 'nb2/01', to: 'wd5/01', item: 'patch-cat6-3.0-grau' }, ...['01', '03', '05'].map((n) => ({ from: `pp1/${n}`, to: `sw1/${n}`, item: 'patch-cat6-0.5-blau' }))];
const BUERO_KONFIG = [
  { action: 'cli', device: 'sw1', lines: ['enable', 'configure terminal', 'hostname SW1', 'end'] },
  { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'hostname RT1', 'interface eth1', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown', 'end'] },
  { action: 'set_ip', device: 'srv1', ip: '192.168.10.80', mask: '255.255.255.0', gateway: '192.168.10.1' },
  { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Intranet</h1><p>Willkommen im Büro der Shop AG</p>' } },
];
const DHCP_BUERO = ['ip dhcp excluded-address 192.168.10.1 192.168.10.99', 'ip dhcp pool BUERO', 'network 192.168.10.0 255.255.255.0', 'default-router 192.168.10.1', 'exit'];
const BUERO_START = (...nbs) => [...nbs.map((device) => ({ action: 'power', device, on: true }))];

const DIENSTE = [
  { id: 'shop', name: 'Shop AG', from: 'nb1', url: 'http://192.168.1.80/', chf: 40 },
  { id: 'praxis', name: 'Praxis Meier', from: 'nb1', url: 'http://192.168.1.82/', chf: 20 },
];

export const LEVELS = [
  {
    id: 'L1', tags: ['Kabel', 'IPv4', 'Ping'], title: 'Level 1 - Zwei Notebooks verbinden',
    text: 'Verbinde zwei Notebooks direkt mit einem Patchkabel. Beide brauchen eine IP-Adresse im selben Netz. Am Schluss muss der Ping von NB1 an NB2 gelingen.',
    bauplan: { kaufen: { notebook: 2 }, einbau: [nb(1), nb(2)] }, // Kabel kauft der Spieler selbst
    scenario: {
      id: 'L1-notebooks', modus: 'katalog', budget: 2000, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'g1', typ: 'core', text: 'NB1 und NB2 mit einem Kabel verbinden', check: { type: 'connected', a: 'nb1', b: 'nb2' } },
        { id: 'g2', typ: 'core', text: 'NB1 und NB2 im selben IP-Netz', check: { type: 'sameNetwork', devices: ['nb1', 'nb2'] } },
        { id: 'g3', typ: 'core', text: 'Ping von NB1 an NB2 gelingt', check: { type: 'ping', from: 'nb1', to: 'nb2' } },
      ],
    },
  },
  {
    id: 'L2', tags: ['Rack', 'Patchpanel', 'Uplink'], title: 'Level 2 - Rack bauen, patchen, Uplink',
    text: 'Im Rack laufen die Dosen aus den Zimmern an einem Patchpanel (PP1) zusammen. Baue Rack, Patchpanel und zwei Switches (SW1, SW2) ein, gib ihnen Strom und patche die Dosen 07 und 13. Damit AP07 den PC AP13 erreicht, müssen auch die Switches miteinander verbunden sein (Uplink).',
    bauplan: { kaufen: { 'rack-42he': 1, 'patchpanel-24': 1, 'switch-24': 2, 'strom-c13-2.0': 2, 'patch-cat6-0.25-blau': 2, 'patch-cat6-0.5-blau': 1 },
      einbau: [RACK, at('patchpanel-24', 42), at('switch-24', 41), at('switch-24', 39)] },
    scenario: {
      id: 'L2-patch-uplink', modus: 'katalog', budget: 2500, hardware_katalog: KATALOG, inventar: {}, dosen: DOSEN,
      ziele: [
        { id: 'gs', typ: 'power', devices: ['sw1', 'sw2'], text: 'SW1 und SW2 mit Strom versorgen (PDU hinten im Rack → PSU)' },
        { id: 'g1', typ: 'link', a: 'sw1/07', b: 'pp1/07', text: 'Dose 07 (PP1) an SW1 Port 07' },
        { id: 'g2', typ: 'link_any', a: 'pp1/13', b_device: 'sw2', text: 'Dose 13 (PP1) an SW2' },
        { id: 'g3', typ: 'core', text: 'AP07 erreicht AP13 (Ping) - Switches verbinden!', check: { type: 'ping', from: 'AP07', to: 'AP13' } },
      ],
    },
  },
  {
    id: 'L3', tags: ['Konsole', 'CLI', 'Verwaltung'], title: 'Level 3 - Switch per Konsole einrichten',
    text: 'Ein neuer Switch hat noch keine Adresse. Richte ihn mit Notebook und Konsolkabel ein: Verwaltungsadresse 192.168.1.2/24 auf VLAN 1, dann speichern. Schliesse das Notebook ans Netz an und pinge den Switch.',
    bauplan: { kaufen: { 'rack-42he': 1, 'switch-24': 1, notebook: 1, 'strom-c13-2.0': 1, 'konsolkabel-usb-3.0': 1, 'patch-cat6-5.0-grau': 1 },
      einbau: [RACK, at('switch-24', 41), nb(1)] },
    scenario: {
      id: 'L3-konsole', modus: 'katalog', budget: 2700, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'gs', typ: 'power', devices: ['sw1'], text: 'SW1 mit Strom versorgen (PDU → PSU)' },
        { id: 'g1', typ: 'mgmt_address', text: 'SW1: Verwaltungsadresse 192.168.1.2/24 (interface vlan 1)', device: 'sw1', vlan: 1, ip: '192.168.1.2', mask: '255.255.255.0' },
        { id: 'g2', typ: 'core', text: 'SW1: Konfiguration gespeichert (write memory)', check: { type: 'configSaved', device: 'sw1' } },
        { id: 'g3', typ: 'core', text: 'NB1 am Netz und Ping auf 192.168.1.2 gelingt', check: { type: 'ping', from: 'nb1', to: '192.168.1.2' } },
      ],
    },
  },
  {
    id: 'L4', tags: ['Router', 'Subnetze', 'Gateway', 'SSH'], title: 'Level 4 - Router: zwei Netze verbinden',
    text: 'NB1 gehört ins Netz 192.168.10.0/24, NB2 ins Netz 192.168.20.0/24. Ein Router verbindet die beiden: eth0 bekommt 192.168.10.1, eth1 bekommt 192.168.20.1. Trage bei den Notebooks das passende Gateway ein, dann erreicht NB1 auch NB2. Zusatz: Verwalte den Router per SSH.',
    bauplan: { kaufen: { 'rack-42he': 1, 'router-4': 1, notebook: 2, 'strom-c13-2.0': 1, 'konsolkabel-usb-3.0': 1, 'patch-cat6-5.0-grau': 2 },
      einbau: [RACK, at('router-4', 35), nb(1), nb(2)] },
    scenario: {
      id: 'L4-router', modus: 'katalog', budget: 3500, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'gs', typ: 'power', devices: ['rt1'], text: 'Router RT1 mit Strom versorgen (PDU → PSU)' },
        { id: 'g1', typ: 'core', text: 'Router: eth0 = 192.168.10.1/24', check: { type: 'address', device: 'rt1', address: '192.168.10.1/24' } },
        { id: 'g2', typ: 'core', text: 'Router: eth1 = 192.168.20.1/24', check: { type: 'address', device: 'rt1', address: '192.168.20.1/24' } },
        { id: 'g3', typ: 'core', text: 'NB1 (Netz 10) erreicht NB2 (Netz 20) über den Router', check: { type: 'ping', from: 'nb1', to: 'nb2' } },
      ],
    },
  },
  {
    id: 'L5', tags: ['Firewall', 'DMZ', 'Regeln'], title: 'Level 5 - Firewall: LAN und DMZ',
    text: 'Eine Firewall trennt das LAN (192.168.1.0/24, NB1) von der DMZ (192.168.2.0/24, NB2). Das LAN soll die DMZ erreichen, die DMZ aber nicht das LAN. Ab Werk ist beides erlaubt, du brauchst also eine Regel.',
    bauplan: { kaufen: { 'rack-42he': 1, 'firewall-4': 1, notebook: 2, 'strom-c13-2.0': 1, 'konsolkabel-usb-3.0': 1, 'patch-cat6-5.0-grau': 2 },
      einbau: [RACK, at('firewall-4', 36), nb(1), nb(2)] },
    scenario: {
      id: 'L5-firewall', modus: 'katalog', budget: 3800, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'gs', typ: 'power', devices: ['fw1'], text: 'Firewall FW1 mit Strom versorgen (PDU → PSU)' },
        { id: 'g1', typ: 'core', text: 'NB1 im LAN erreicht NB2 in der DMZ', check: { type: 'ping', from: 'nb1', to: 'nb2' } },
        { id: 'g2', typ: 'core', text: 'NB2 in der DMZ erreicht das LAN NICHT (Firewall-Regel)', requires: 'g1',
          check: { type: 'noPing', from: 'nb2', to: 'nb1' } },
        { id: 'g3', typ: 'core', text: 'Firewall: Konfiguration gespeichert', check: { type: 'configSaved', device: 'fw1' } },
      ],
    },
  },
  {
    id: 'L6', tags: ['Glasfaser', 'SFP', 'Uplink'], title: 'Level 6 - Glasfaser-Uplink',
    text: 'Wie Level 2, aber der Uplink zwischen SW1 und SW2 läuft über Glasfaser: Kaufe zwei gleiche SFP-Module und ein '
      + 'Glasfaserkabel, setze die Module in je einen SFP-Einschub (Port 25-28, E auf den leeren Einschub, R nimmt ein '
      + 'Modul wieder heraus) und verbinde sie. Achtung: SX und LX passen nicht zusammen. ' + BAU,
    bauplan: { kaufen: { 'rack-42he': 1, 'patchpanel-24': 1, 'switch-24': 2, 'strom-c13-2.0': 2, 'patch-cat6-0.25-blau': 1, 'patch-cat6-0.5-blau': 1 },
      einbau: [RACK, at('patchpanel-24', 42), at('switch-24', 41), at('switch-24', 39)] },
    scenario: {
      id: 'L6-glasfaser', modus: 'katalog', budget: 2700, hardware_katalog: KATALOG, inventar: {}, dosen: DOSEN,
      ziele: [
        { id: 'gs', typ: 'power', devices: ['sw1', 'sw2'], text: 'SW1 und SW2 mit Strom versorgen (PDU → PSU)' },
        { id: 'g1', typ: 'link', a: 'sw1/07', b: 'pp1/07', text: 'Dose 07 an SW1 Port 07' },
        { id: 'g2', typ: 'link_any', a: 'pp1/13', b_device: 'sw2', text: 'Dose 13 an SW2' },
        { id: 'g3', typ: 'fiber_link', a_device: 'sw1', b_device: 'sw2', text: 'Glasfaser-Uplink SW1 <-> SW2 ist aktiv (Link up)' },
        { id: 'g4', typ: 'core', text: 'AP07 erreicht AP13 über die Glasfaser', requires: 'g3', check: { type: 'ping', from: 'AP07', to: 'AP13' } },
      ],
    },
  },
  {
    id: 'L7', tags: ['Layer 3', 'VLAN', 'SSH'], title: 'Level 7 - Core-Switch: VLANs routen + SSH',
    text: 'Baue Core-Switch CS1 und eine KVM-Konsole ins Rack (Strom für CS1 und die KVM), stelle zwei Notebooks auf. NB1 an CS1 '
      + 'Port 1, NB2 an Port 2. Über die KVM (E auf die Konsole im Rack) oder ein Konsolkabel: vlan 10, vlan 20, '
      + 'interface port1 / switchport access vlan 10, interface port2 / switchport access vlan 20, interface vlan 10 / '
      + 'ip address 192.168.10.1 255.255.255.0, interface vlan 20 / ip address 192.168.20.1 255.255.255.0 (ip routing ist an). '
      + 'NB1 192.168.10.10 (Gateway .1), NB2 192.168.20.10 (Gateway .1). Dann username admin password Geheim123, '
      + 'ip ssh und im Terminal von NB1: ssh admin@192.168.10.1. ' + BAU,
    bauplan: { kaufen: { 'rack-42he': 1, 'coreswitch-24': 1, 'kvm-1u': 1, notebook: 2, 'strom-c13-2.0': 2, 'patch-cat6-5.0-grau': 2 },
      einbau: [RACK, at('coreswitch-24', 37), at('kvm-1u', 34), nb(1), nb(2)] },
    scenario: {
      id: 'L7-core-switch', modus: 'katalog', budget: 6000, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'gs', typ: 'power', devices: ['cs1'], text: 'Core-Switch CS1 mit Strom versorgen (PDU → PSU)' },
        { id: 'g1', typ: 'core', text: 'NB1 im VLAN 10', check: { type: 'hostVlan', device: 'nb1', vlan: 10 } },
        { id: 'g2', typ: 'core', text: 'NB2 im VLAN 20', check: { type: 'hostVlan', device: 'nb2', vlan: 20 } },
        { id: 'g3', typ: 'core', text: 'NB1 erreicht NB2 über den Core-Switch (Routing zwischen VLANs)', requires: 'g2',
          check: { type: 'ping', from: 'nb1', to: 'nb2' } },
        { id: 'g4', typ: 'ssh_login', device: 'cs1', text: 'Per SSH am Core-Switch angemeldet' },
      ],
    },
  },
  {
    id: 'L8', tags: ['Server', 'Webserver', 'Load Balancer', 'Ausfall'], title: 'Level 8 - Webserver mit Load Balancer',
    text: 'Baue einen Switch und drei Server ins Rack (alle mit Strom), stelle ein Notebook auf. Alle im Netz 192.168.1.0/24, '
      + 'Kabel von NIC1 (hinten am Server) an den Switch. E auf einen Server öffnet seine Verwaltung. SRV2 = 192.168.1.81 und '
      + 'SRV3 = 192.168.1.82 sind Webserver (Reiter Webserver einschalten, Seite speichern). SRV1 = 192.168.1.80 wird der '
      + 'Load Balancer: Reiter Load Balancer, Port 80, Webserver .81 und .82. NB1 = 192.168.1.10. Öffne die Seiten im Browser '
      + 'von NB1 und lade die Seite des Load Balancers mehrmals: Wer antwortet? ' + BAU,
    bauplan: { kaufen: { 'rack-42he': 1, 'switch-24': 1, 'server-1u': 3, notebook: 1, 'strom-c13-2.0': 4, 'patch-cat6-2.0-gruen': 3, 'patch-cat6-5.0-grau': 1 },
      einbau: [RACK, at('switch-24', 41), at('server-1u', 38), at('server-1u', 37), at('server-1u', 36), nb(1)] },
    scenario: {
      id: 'L8-loadbalancer', modus: 'katalog', budget: 12000, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'gs', typ: 'power', devices: ['sw1', 'srv1', 'srv2', 'srv3'], text: 'SW1, SRV1, SRV2 und SRV3 mit Strom versorgen (PDU → PSU)' },
        { id: 'g1', typ: 'core', text: 'SRV2 liefert eine Webseite (im Browser von NB1: 192.168.1.81)', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.81/' } },
        { id: 'g2', typ: 'core', text: 'SRV3 liefert eine Webseite (im Browser von NB1: 192.168.1.82)', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.82/' } },
        { id: 'g3', typ: 'core', text: 'Die Seite ist über den Load Balancer SRV1 erreichbar (192.168.1.80)', requires: 'g1',
          check: { type: 'http', from: 'nb1', url: 'http://192.168.1.80/' } },
        { id: 'g4', typ: 'core', text: 'SRV1 verteilt die Anfragen auf beide Webserver', requires: 'g3', check: { type: 'balanced', from: 'nb1', to: 'srv1', min: 2 } },
        { id: 'g5', typ: 'core', text: 'Ausfallsicher: Fällt SRV2 aus (Kabel weg), bleibt die Seite über SRV1 erreichbar', requires: 'g4',
          check: { type: 'failover', from: 'nb1', to: 'srv1', a: 'srv2', b: 'sw1', url: 'http://192.168.1.80/' } },
      ],
    },
  },
  {
    id: 'L9', tags: ['VRRP', 'Redundanz', 'Gateway', 'Ausfall'], title: 'Level 9 - Zwei Router, ein Gateway (VRRP)',
    text: 'Ein Gateway darf nicht ausfallen. Baue zwei Switches, zwei Router, einen Server und eine KVM ins Rack (alle mit Strom), '
      + 'stelle ein Notebook auf. LAN 192.168.1.0/24 an SW1: NB1 (.10, Gateway .1), RT1 eth0 (.2), RT2 eth0 (.3). Servernetz '
      + '192.168.2.0/24 an SW2: SRV1 (.80, Gateway .1, Webserver ein), RT1 eth1 (.2), RT2 eth1 (.3). Beide Router teilen sich je Netz '
      + 'die Adresse .1: interface eth0 / vrrp 1 ip 192.168.1.1, interface eth1 / vrrp 2 ip 192.168.2.1. RT1 soll Master sein '
      + '(vrrp 1 priority 110, vrrp 2 priority 110) und abgeben, wenn sein anderes Bein ausfällt: auf eth0 vrrp 1 track eth1 decrement 20, '
      + 'auf eth1 vrrp 2 track eth0 decrement 20. Mit show vrrp brief prüfen. ' + BAU,
    bauplan: { kaufen: { 'rack-42he': 1, 'switch-24': 2, 'router-4': 2, 'server-1u': 1, 'kvm-1u': 1, notebook: 1, 'strom-c13-2.0': 6,
      'patch-cat6-0.5-blau': 4, 'patch-cat6-2.0-gruen': 1, 'patch-cat6-5.0-grau': 1 },
    einbau: [RACK, at('switch-24', 41), at('switch-24', 40), at('router-4', 38), at('router-4', 37), at('server-1u', 35), at('kvm-1u', 33), nb(1)] },
    scenario: {
      id: 'L9-vrrp', modus: 'katalog', budget: 10500, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'gs', typ: 'power', devices: ['sw1', 'sw2', 'rt1', 'rt2', 'srv1', 'kvm1'], text: 'Switches, Router, Server und KVM mit Strom versorgen' },
        { id: 'g1', typ: 'core', text: 'SRV1 liefert seine Webseite an NB1 (im Browser: 192.168.2.80)', check: { type: 'http', from: 'nb1', url: 'http://192.168.2.80/' } },
        { id: 'g2', typ: 'core', text: 'RT1 ist VRRP-Master für das Gateway 192.168.1.1', check: { type: 'vrrp', device: 'rt1', ip: '192.168.1.1', state: 'master' } },
        { id: 'g3', typ: 'core', text: 'RT2 steht als Backup bereit (192.168.1.1)', check: { type: 'vrrp', device: 'rt2', ip: '192.168.1.1', state: 'backup' } },
        { id: 'g4', typ: 'core', text: 'Ausfallsicher: Fällt RT1 im LAN aus (Kabel weg), lädt NB1 die Seite weiter', requires: 'g3',
          check: { type: 'failover', from: 'nb1', to: 'srv1', a: 'rt1', b: 'sw1', url: 'http://192.168.2.80/' } },
      ],
    },
  },
  {
    id: 'L10', tags: ['Sicherheit', 'STRIDE', 'DoS', 'SSH', 'Syslog'], title: 'Level 10 - Webserver härten (STRIDE: D, E, R)',
    text: 'Ein Webserver im Netz wird angegriffen – im Ziel startet ein virtueller Angreifer im LAN und probiert es. Baue Switch, Router, '
      + 'Server und KVM ins Rack (alle mit Strom), stelle ein Notebook auf. LAN 192.168.1.0/24: RT1 eth0 = .1, SRV1 = .80 (Gateway .1, '
      + 'Webserver ein), NB1 = .10 (Gateway .1). Denial of Service: Ein SYN-Flood legt den Webserver lahm – im Server-Fenster unter '
      + 'Sicherheit die SYN-Cookies einschalten. Elevation of Privilege: Der Angreifer rät SSH-Passwörter (admin, cisco, 1234 …) – '
      + 'am Router username admin password <langes Passwort>, ip ssh, dann von NB1 ssh admin@192.168.1.1. Repudiation: Angriffe '
      + 'nachweisen – auf SRV1 den Syslog-Server einschalten, am Router logging host 192.168.1.80. ' + BAU,
    bauplan: { kaufen: { 'rack-42he': 1, 'switch-24': 1, 'router-4': 1, 'server-1u': 1, 'kvm-1u': 1, notebook: 1, 'strom-c13-2.0': 4,
      'patch-cat6-0.5-blau': 1, 'patch-cat6-2.0-gruen': 1, 'patch-cat6-5.0-grau': 1 },
    einbau: [RACK, at('switch-24', 41), at('router-4', 39), at('server-1u', 37), at('kvm-1u', 35), nb(1)] },
    scenario: {
      id: 'L10-haerten', modus: 'katalog', budget: 7500, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'gs', typ: 'power', devices: ['sw1', 'rt1', 'srv1', 'kvm1'], text: 'Switch, Router, Server und KVM mit Strom versorgen' },
        { id: 'g1', typ: 'core', text: 'SRV1 liefert seine Webseite an NB1 (im Browser: 192.168.1.80)', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.80/' } },
        { id: 'g2', typ: 'core', text: 'D – Denial of Service: Die Seite bleibt beim SYN-Flood erreichbar', requires: 'g1', check: { type: 'resist', attack: 'synFlood' } },
        { id: 'g3', typ: 'ssh_login', device: 'rt1', text: 'Per SSH am Router angemeldet (von NB1)' },
        { id: 'g4', typ: 'core', text: 'E – Elevation of Privilege: Der Angreifer errät das SSH-Passwort nicht', requires: 'g3', check: { type: 'resist', attack: 'sshGuess' } },
        { id: 'g5', typ: 'core', text: 'R – Repudiation: Die Login-Versuche landen beim Syslog-Server SRV1', requires: 'g4', check: { type: 'logged', attack: 'sshGuess' } },
      ],
    },
  },
  {
    id: 'L11', tags: ['Sicherheit', 'STRIDE', 'DHCP', 'ARP', 'Snooping'], title: 'Level 11 - Angriff im LAN (STRIDE: S, T)',
    text: 'Ein Angreifer steckt sein Gerät im LAN ein. Baue Switch, Router, Server und KVM ins Rack (alle mit Strom), stelle ein Notebook auf. '
      + 'RT1 eth0 = 192.168.1.1/24 und DHCP-Server: ip dhcp excluded-address 192.168.1.1 192.168.1.99, ip dhcp pool LAN, network '
      + '192.168.1.0 255.255.255.0, default-router 192.168.1.1. SRV1 = 192.168.1.80 (Gateway .1, Webserver ein). NB1 bezieht die Adresse '
      + 'per DHCP (Notebook, Reiter Netzwerk). Tampering: Der Angreifer braucht mit erfundenen MAC-Adressen den Adressvorrat auf und verteilt '
      + 'sich dann selbst als Gateway – am Switch ip dhcp snooping, nur der Port zum Router ist vertrauenswürdig (interface port<n> / '
      + 'ip dhcp snooping trust), und auf allen anderen Ports nur eine MAC-Adresse (interface range port2-24 / switchport '
      + 'port-security). Spoofing: Der Angreifer '
      + 'gibt sich per ARP als Gateway aus – auf NB1 unter Sicherheit den ARP-Wächter einschalten. ' + BAU,
    bauplan: { kaufen: { 'rack-42he': 1, 'switch-24': 1, 'router-4': 1, 'server-1u': 1, 'kvm-1u': 1, notebook: 1, 'strom-c13-2.0': 4,
      'patch-cat6-0.5-blau': 1, 'patch-cat6-2.0-gruen': 1, 'patch-cat6-5.0-grau': 1 },
    einbau: [RACK, at('switch-24', 41), at('router-4', 39), at('server-1u', 37), at('kvm-1u', 35), nb(1)] },
    scenario: {
      id: 'L11-lan-angriff', modus: 'katalog', budget: 7500, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'gs', typ: 'power', devices: ['sw1', 'rt1', 'srv1', 'kvm1'], text: 'Switch, Router, Server und KVM mit Strom versorgen' },
        { id: 'g1', typ: 'core', text: 'NB1 bezieht seine Adresse per DHCP vom Router', check: { type: 'dhcpLease', device: 'nb1' } },
        { id: 'g2', typ: 'core', text: 'NB1 öffnet die Seite von SRV1 (im Browser: 192.168.1.80)', requires: 'g1', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.80/' } },
        { id: 'g3', typ: 'core', text: 'T – Tampering: Ein falscher DHCP-Server kommt nicht durch', requires: 'g2', check: { type: 'resist', attack: 'dhcpRogue' } },
        { id: 'g4', typ: 'core', text: 'S – Spoofing: Gefälschte ARP-Angaben lenken NB1 nicht um', requires: 'g2', check: { type: 'resist', attack: 'arpSpoof' } },
      ],
    },
  },
  {
    id: 'L12', tags: ['Betrieb', 'Tickets', 'Monitoring', 'Geld'], title: 'Level 12 - Betrieb: das Rechenzentrum am Laufen halten',
    text: 'Du übernimmst ein laufendes Rechenzentrum: SRV1 verteilt die Webseite der Shop AG (192.168.1.80) auf SRV2 und SRV3, '
      + 'SRV3 hostet zusätzlich die Seite der Praxis Meier (192.168.1.82). Jeder Dienst, der läuft, bringt alle 15 Sekunden Geld; '
      + 'fällt er länger aus, kostet es eine SLA-Strafe. Immer wieder geht etwas kaputt – das kommt als Ticket ins Helpdesk '
      + '(Ticketsystem: Notebook NB1, Reiter Tickets, oder Taste U). Ursache finden, beheben: Das Ticket schliesst sich selbst, schneller gibt mehr Prämie. '
      + 'Ersatzkabel kaufst du im Shop (B), die Switch-Konsole erreichst du über die KVM. Der Reiter Monitoring zeigt, welche Dienste laufen.',
    scenario: {
      id: 'L12-betrieb', modus: 'katalog', budget: 300, hardware_katalog: KATALOG, inventar: {},
      ...BETRIEB_RZ,
      betrieb: { takt_s: 15, stoerung_alle: 4, max_offen: 2, arten: ['cable', 'power', 'shutdown', 'webOff'], dienste: DIENSTE },
      ziele: [
        { id: 'g1', typ: 'tickets', min: 3, text: '3 Störungstickets gelöst' },
        { id: 'g2', typ: 'verdient', min: 1500, text: 'CHF 1\'500 im Betrieb verdient (Einnahmen + Prämien − SLA-Strafen)' },
      ],
    },
  },
  {
    id: 'L13', tags: ['Standorte', 'WAN', 'Routing', 'Load Balancer', 'Trunk'], title: 'Level 13 - Zwei Standorte, ein Webauftritt',
    text: 'Die Shop AG will nicht von einem Standort abhängen. Standort Zürich = Rack B4 (beim Tisch), Standort Bern = Rack A1 (gegenüber). '
      + 'Je Standort: Patchpanel U42, Switch U41, Router U39, Server ab U37 (alles mit Strom); die KVM steht in Zürich und erreicht beide Router. '
      + 'Zürich 192.168.1.0/24: RT1 eth0 .1, SRV1 .80 (Load Balancer), SRV2 .81 (Webserver), NB1 .10 – Gateway jeweils .1. '
      + 'Bern 192.168.2.0/24: RT2 eth0 .1, SRV3 .81 (Webserver, Gateway .1). Standortverbindung: Trunk-Kabel PP1 ↔ PP2 über die Gitterrinne '
      + '(Trunk in der Hand, E auf ein Patchpanel, dann auf das andere), RT1 eth1 an PP1 Port 24, RT2 eth1 an PP2 Port 24, Transfernetz '
      + '10.0.0.1/30 und 10.0.0.2/30. Routen: auf RT1 ip route 192.168.2.0 255.255.255.0 10.0.0.2, auf RT2 ip route 192.168.1.0 255.255.255.0 10.0.0.1. '
      + 'Der Load Balancer SRV1 verteilt auf 192.168.1.81 und 192.168.2.81 – fällt Zürich aus, liefert Bern. ' + BAU,
    bauplan: { kaufen: { 'rack-42he': 2, 'patchpanel-24': 2, 'trunk-cat6-24': 1, 'switch-24': 2, 'router-4': 2, 'server-1u': 3, 'kvm-1u': 1, notebook: 1,
      'strom-c13-2.0': 8, 'patch-cat6-0.5-blau': 4, 'patch-cat6-2.0-gruen': 3, 'patch-cat6-5.0-grau': 1 },
    einbau: [RACK, at('patchpanel-24', 42), at('switch-24', 41), at('router-4', 39), at('server-1u', 37), at('server-1u', 36), at('kvm-1u', 34),
      { item: 'rack-42he', slot: 'slot_rack_1' }, at1('patchpanel-24', 42), at1('switch-24', 41), at1('router-4', 39), at1('server-1u', 37), nb(1)] },
    scenario: {
      id: 'L13-standorte', modus: 'katalog', budget: 15500, hardware_katalog: KATALOG, inventar: {},
      ziele: [
        { id: 'gs', typ: 'power', devices: ['sw1', 'sw2', 'rt1', 'rt2', 'srv1', 'srv2', 'srv3', 'kvm1'], text: 'Beide Standorte mit Strom versorgen (Switches, Router, Server, KVM)' },
        { id: 'g1', typ: 'core', text: 'Zürich: SRV2 liefert seine Webseite an NB1 (192.168.1.81)', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.81/' } },
        { id: 'g2', typ: 'core', text: 'Standortverbindung: NB1 erreicht RT2 in Bern über den Trunk (ping 10.0.0.2)', check: { type: 'ping', from: 'nb1', to: '10.0.0.2' } },
        { id: 'g3', typ: 'core', text: 'Bern: SRV3 liefert seine Webseite nach Zürich (192.168.2.81)', requires: 'g2', check: { type: 'http', from: 'nb1', url: 'http://192.168.2.81/' } },
        { id: 'g4', typ: 'core', text: 'Der Load Balancer SRV1 verteilt auf beide Standorte', requires: 'g3', check: { type: 'balanced', from: 'nb1', to: 'srv1', min: 2 } },
        { id: 'g5', typ: 'core', text: 'Ausfallsicher: Fällt SRV2 in Zürich aus, liefert Bern die Seite (192.168.1.80)', requires: 'g4',
          check: { type: 'failover', from: 'nb1', to: 'srv1', a: 'srv2', b: 'sw1', url: 'http://192.168.1.80/' } },
      ],
    },
  },
  {
    id: 'L14', tags: ['Physische Sicherheit', 'BadUSB', 'Brand', 'RAID'], title: 'Level 14 - Physische Sicherheit: Stick, Festplatte, Feuer',
    text: 'Wieder das laufende Rechenzentrum der Shop AG und der Praxis Meier – diesmal geht es nicht ums Netz. Bald liegt ein fremder '
      + 'USB-Stick auf dem Tisch: E zum Untersuchen. Ein Server meldet eine defekte Festplatte (RAID 1, Reiter Speicher am Server): '
      + 'Ersatz-Disk im Shop kaufen und im laufenden Betrieb tauschen. Und wenn der Brandalarm losgeht, bleiben 30 Sekunden: '
      + 'CO₂-Löscher (Shop, Kategorie Sicherheit) und E auf das brennende Gerät. Wasser und Pulver zerstören Elektronik, CO₂ nicht. '
      + 'Tipp: Den Löscher kaufst du am besten, bevor es brennt.',
    scenario: {
      id: 'L14-physisch', modus: 'katalog', budget: 600, hardware_katalog: KATALOG, inventar: {},
      ...BETRIEB_RZ,
      betrieb: { takt_s: 15, stoerung_alle: 0, dienste: DIENSTE, nochmal: ['badusb'],
        vorfaelle: [{ tick: 1, kind: 'badusb' }, { tick: 3, kind: 'disk', target: 'srv2' }, { tick: 7, kind: 'fire', target: 'srv3' }] },
      ziele: [
        { id: 'g1', typ: 'tickets', kind: 'badusb', how: 'gemeldet', min: 1, text: 'Den gefundenen USB-Stick gemeldet statt eingesteckt' },
        { id: 'g2', typ: 'tickets', kind: 'disk', min: 1, text: 'Die defekte Festplatte im laufenden Betrieb getauscht (RAID wieder gespiegelt)' },
        { id: 'g3', typ: 'tickets', kind: 'fire', min: 1, text: 'Den Brand gelöscht und den Schaden behoben' },
      ],
    },
  },
  {
    // Plan v8: Schleife und Spanning Tree (leyoNET-Kern: Broadcast-Sturm ohne STP, RSTP schaltet in Sekunden um)
    id: 'L15', tags: ['Redundanz', 'Spanning Tree', 'RSTP', 'Ausfall'], title: 'Level 15 - Ring ohne Sturm (Spanning Tree)',
    text: 'Ein einzelner Uplink ist ein Single Point of Failure. Baue oben ein Patchpanel (PP1), darunter drei Switches (SW1, SW2, SW3) '
      + 'und eine KVM ins Rack, alle mit Strom. Patche Dose 07 auf SW1 und Dose 13 auf SW2. Verbinde die Switches im Ring: SW1–SW2, '
      + 'SW2–SW3 und SW3–SW1. Achtung: Ohne Spanning Tree kreisen Broadcasts im Ring endlos (Broadcast-Sturm) und nichts geht mehr. '
      + 'Schalte deshalb an jedem Switch Rapid Spanning Tree ein (KVM: enable, configure terminal, spanning-tree, spanning-tree mode '
      + 'rapid-pvst) und sieh mit show spanning-tree nach, welcher Port blockiert. Fällt dann das Kabel SW1–SW2 aus, übernimmt der Weg '
      + 'über SW3 in Sekunden – mit klassischem Spanning Tree dauert es zu lange. ' + BAU,
    bauplan: { kaufen: { 'rack-42he': 1, 'patchpanel-24': 1, 'switch-24': 3, 'kvm-1u': 1, 'strom-c13-2.0': 4, 'patch-cat6-0.25-blau': 4, 'patch-cat6-0.5-blau': 1 },
      einbau: [RACK, at('patchpanel-24', 42), at('switch-24', 41), at('switch-24', 40), at('switch-24', 39), at('kvm-1u', 37)] },
    scenario: {
      id: 'L15-stp', modus: 'katalog', budget: 4100, hardware_katalog: KATALOG, inventar: {}, dosen: DOSEN,
      ziele: [
        { id: 'gs', typ: 'power', devices: ['sw1', 'sw2', 'sw3', 'kvm1'], text: 'Switches und KVM mit Strom versorgen' },
        { id: 'g1', typ: 'link', a: 'sw1/07', b: 'pp1/07', text: 'Dose 07 (PP1) an SW1 Port 07' },
        { id: 'g2', typ: 'link_any', a: 'pp1/13', b_device: 'sw2', text: 'Dose 13 (PP1) an SW2' },
        { id: 'g3', typ: 'core', text: 'AP07 erreicht AP13 (Ping)', check: { type: 'ping', from: 'AP07', to: 'AP13' } },
        { id: 'g4', typ: 'core', text: 'Alle drei Switches mit Rapid Spanning Tree (spanning-tree mode rapid-pvst)', check: { type: 'rstp', devices: ['sw1', 'sw2', 'sw3'] } },
        { id: 'g5', typ: 'core', text: 'Ausfallsicher: Fällt das Kabel SW1–SW2 aus, erreicht AP07 AP13 nach wenigen Sekunden über SW3', requires: 'g3',
          check: { type: 'failover', from: 'AP07', to: 'AP13', a: 'sw1', b: 'sw2' } },
        { id: 'g6', typ: 'core', text: 'Kein Broadcast-Sturm im Ring', requires: 'g5', check: { type: 'noStorm' } },
      ],
    },
  },
  {
    // Plan v9: uebernommenes RZ mit Fehlern - Etiketten/Fahnen vergleichen statt glauben
    id: 'L16', tags: ['Fehlersuche', 'Dokumentation', 'Etiketten', 'Broadcast-Sturm'], title: 'Level 16 - Fremdes Rechenzentrum: Fehlersuche',
    text: 'Du übernimmst das Rechenzentrum der Praxis Meier. Dein Vorgänger hat schnell gearbeitet und schlecht dokumentiert – '
      + 'seit gestern geht gar nichts mehr. Glaub keinem Etikett: Vergleiche, was draufsteht, mit dem, was wirklich steckt '
      + '(Ports anvisieren, Netzplan an der Wand, KVM: show mac address-table, show interfaces). Vier Dinge stimmen nicht – jedes Mal andere. '
      + 'Am Schluss soll jedes Gerät ein Etikett mit seinem Namen tragen (z. B. «SW1» oder «SW1 Server») und jedes Datenkabel eine Fahne mit '
      + 'seinen beiden Endgeräten (z. B. «SW1/07-PP1/07»). Etiketten umschreiben ist gratis: Etikett bzw. Kabelfahne in die Hand, E. '
      + 'Richtig ist: Netz 192.168.1.0/24, SRV1 = .80 mit Webseite, NB1 = .10. Nicht weiter? G zeigt einen Hinweis (ohne Hinweis gibt es das Abzeichen «Spürnase»).',
    scenario: {
      id: 'L16-fehlersuche', modus: 'katalog', budget: 120, hardware_katalog: KATALOG, inventar: { 'etikett-geraet': 1, 'etikett-kabel': 1 }, dosen: DOSEN,
      fehlersuche: { anzahl: 4 }, // Plan v9: das Spiel schickt { action: 'puzzle', seed } -> 4 zufaellige Fehler
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42 },
        { vorlage: 'kit_switch', rack: 'rack_8', u: 41, strom: false }, { vorlage: 'kit_switch', rack: 'rack_8', u: 40, strom: false },
        { vorlage: 'kit_server', rack: 'rack_8', u: 38, strom: false }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 36, strom: false },
        { vorlage: 'kit_notebook', slot: 'slot_nb_1' }],
      kabel: [...['sw1', 'sw2', 'srv1', 'kvm1'].map((d, k) => ({ from: `${d}/psu`, to: `pdu2/0${k + 1}`, item: 'strom-c13-2.0' })),
        { from: 'pp1/07', to: 'sw1/07', item: 'patch-cat6-0.25-blau' },
        { from: 'sw1/24', to: 'sw2/24', item: 'patch-cat6-0.25-blau' },
        { from: 'srv1/01', to: 'sw2/01', item: 'patch-cat6-2.0-gruen' },
        { from: 'nb1/01', to: 'sw1/10', item: 'patch-cat6-5.0-grau' }],
      konfig: [
        { action: 'power', device: 'nb1', on: true },
        { action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' },
        { action: 'set_ip', device: 'srv1', ip: '192.168.1.80', mask: '255.255.255.0', gateway: '' },
        { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Praxis Meier</h1><p>Terminbuchung online</p>' } },
      ],
      ziele: [
        { id: 'g1', typ: 'core', text: 'Kein Broadcast-Sturm mehr', check: { type: 'noStorm' } },
        { id: 'g2', typ: 'core', text: 'AP07 erreicht SRV1 (Ping)', check: { type: 'ping', from: 'AP07', to: 'srv1' } },
        { id: 'g3', typ: 'core', text: 'NB1 lädt die Praxis-Webseite (Browser: 192.168.1.80)', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.80/' } },
        { id: 'g4', typ: 'etiketten', text: 'Jedes Gerät trägt ein Etikett mit seinem richtigen Namen' },
        { id: 'g5', typ: 'etiketten', kabel: true, text: 'Jede Kabelfahne nennt die beiden Geräte, die das Kabel wirklich verbindet' },
      ],
    },
  },
  {
    // Plan v9: Strom-Redundanz - Server mit zwei Netzteilen (A/B-Speisung), USV; Stromausfaelle im Betrieb
    id: 'L17', tags: ['Strom', 'Redundanz', 'USV', 'Betrieb'], title: 'Level 17 - Strom-Redundanz: A/B-Speisung und USV',
    text: 'Das laufende Rechenzentrum der Shop AG hängt ganz an einer PDU (rechts im Rack). Fällt sie aus, ist alles dunkel. '
      + 'Die Server haben zwei Netzteile (hinten PSU1 und PSU2) – ein zweites Stromkabel an eine andere Quelle, und eine Seite darf '
      + 'ausfallen. Kaufe eine USV (Shop, 2 HE), baue sie ins Rack, stecke ihren Eingang (IN) an eine PDU und häng den Switch SW1 '
      + 'an einen der vier USV-Ausgänge – ebenso je ein Netzteil der drei Server. Bald löst die Sicherung einer PDU aus, später '
      + 'fällt das Netz im ganzen Gebäude aus. Laufen beide Webseiten weiter, ist der Ausfall überbrückt (Prämie). '
      + 'Sonst kommt eine Minute später der nächste. Stromkabel gibt es im Shop.',
    scenario: {
      id: 'L17-strom', modus: 'katalog', budget: 1200, hardware_katalog: KATALOG, inventar: {},
      ...BETRIEB_RZ,
      betrieb: { takt_s: 15, stoerung_alle: 0, dienste: DIENSTE, nochmal: ['pdu_fail', 'blackout'],
        vorfaelle: [{ tick: 8, kind: 'pdu_fail', target: 'pdu2' }, { tick: 14, kind: 'blackout', target: 'netz' }] },
      ziele: [
        { id: 'g1', typ: 'redundant', devices: ['srv1', 'srv2', 'srv3'], text: 'Jeder Server an zwei Stromquellen (PSU1 und PSU2 an verschiedenen PDUs bzw. an der USV)' },
        { id: 'g2', typ: 'usv', devices: ['sw1'], text: 'Switch SW1 hängt an der USV, die USV selbst an einer PDU' },
        { id: 'g3', typ: 'tickets', kind: 'pdu_fail', how: 'überbrückt', min: 1, text: 'Ausfall einer PDU ohne Unterbruch überstanden' },
        { id: 'g4', typ: 'tickets', kind: 'blackout', how: 'überbrückt', min: 1, text: 'Netzausfall im ganzen Gebäude ohne Unterbruch überstanden' },
      ],
    },
  },
  {
    // Plan v10 B1: Waerme und Kuehlung - mehr Server = mehr Waerme; In-Row-Kuehler, Kaltgang-Einhausung, N+1
    id: 'L18', tags: ['Kühlung', 'Wärme', 'Einhausung', 'Betrieb'], title: 'Level 18 - Kühlung: Wärme abführen',
    text: 'Die Shop AG hat neun neue Server geliefert, sie stecken schon im Rack (HE 20–28), aber noch ohne Strom. Jeder Server '
      + 'gibt rund 400 W als Wärme ab – das Raumklima schafft nur 3 kW. Kaufe In-Row-Kühler (Shop, je 6 kW), stelle sie auf einen '
      + 'freien Rack-Platz in derselben Reihe und gib ihnen Strom (hinten IN an eine PDU – jede PDU trägt höchstens 3.7 kW, verteile die Last). Eine Kaltgang-Einhausung (Türen + Dach) '
      + 'verhindert, dass sich warme und kalte Luft mischen. Erst dann alle Server einschalten (Stromkabel an PSU). Das Display am '
      + 'Kühler zeigt die Zuluft: bis 27 °C ist gut, über 35 °C schaltet sich das Rack nach einer Weile selbst ab. Später fällt '
      + 'ein Kühler aus – reicht der andere allein (N+1), ist der Ausfall überbrückt.',
    scenario: {
      id: 'L18-kuehlung', modus: 'katalog', budget: 11000, hardware_katalog: KATALOG, inventar: {},
      ...BETRIEB_RZ,
      aufbau: [...BETRIEB_RZ.aufbau, ...[20, 21, 22, 23, 24, 25, 26, 27, 28].map((u) => ({ vorlage: 'kit_server', rack: 'rack_8', u, strom: false }))],
      kuehlung: { raum_kw: 3 },
      betrieb: { takt_s: 15, stoerung_alle: 0, dienste: DIENSTE, nochmal: ['cooling_fail'], vorfaelle: [{ tick: 16, kind: 'cooling_fail', target: 'ac1' }] },
      ziele: [
        { id: 'g1', typ: 'power', devices: ['srv4', 'srv5', 'srv6', 'srv7', 'srv8', 'srv9', 'srv10', 'srv11', 'srv12'], text: 'Alle neun neuen Server laufen (Stromkabel an PSU)' },
        { id: 'g2', typ: 'einhausung', text: 'Kaltgang eingehaust (Türen + Dach)' },
        { id: 'g3', typ: 'temperatur', max: 27, text: 'Zuluft in jedem Rack höchstens 27 °C' },
        { id: 'g4', typ: 'tickets', kind: 'cooling_fail', how: 'überbrückt', min: 1, text: 'Ausfall eines Kühlers ohne Überhitzung überstanden (N+1)' },
      ],
    },
  },
  {
    // Plan v10 B2: Strombudget - jede PDU traegt hoechstens 3.7 kW (16 A); A/B-Speisung nur bis zur Haelfte belastbar
    id: 'L19', tags: ['Strom', 'Strombudget', 'Redundanz', 'Betrieb'], title: 'Level 19 - Strombudget: PDUs richtig belasten',
    text: 'Sieben neue Server (HE 22–28) warten auf Strom. Jede 0U-PDU hat eine 16-A-Sicherung: höchstens 3.7 kW, sonst löst sie aus '
      + 'und alles daran ist dunkel. Plane die Last: Jede PDU soll höchstens 80 % tragen (Monitoring und PDU anvisieren zeigen die Last). '
      + 'Die Shop-Server SRV1–SRV3 bekommen A/B-Speisung (PSU2 an die andere PDU). Achtung: Für PDU2 ist eine Wartung angekündigt – '
      + 'dann trägt PDU1 alles, was an beiden hängt, allein. Hängt zu viel doppelt, löst auch sie aus. SW1 hat nur ein Netzteil.',
    scenario: {
      id: 'L19-strombudget', modus: 'katalog', budget: 150, hardware_katalog: KATALOG, inventar: {},
      ...BETRIEB_RZ,
      aufbau: [...BETRIEB_RZ.aufbau, ...[22, 23, 24, 25, 26, 27, 28].map((u) => ({ vorlage: 'kit_server', rack: 'rack_8', u, strom: false }))],
      betrieb: { takt_s: 15, stoerung_alle: 0, dienste: DIENSTE, nochmal: ['pdu_fail'], vorfaelle: [{ tick: 14, kind: 'pdu_fail', target: 'pdu2' }] },
      ziele: [
        { id: 'g1', typ: 'power', devices: ['srv4', 'srv5', 'srv6', 'srv7', 'srv8', 'srv9', 'srv10'], text: 'Alle sieben neuen Server laufen' },
        { id: 'g2', typ: 'strombudget', max: 0.8, text: 'Jede belegte PDU höchstens 80 % ihres Budgets (2.96 kW), keine ausgelöst' },
        { id: 'g3', typ: 'redundant', devices: ['srv1', 'srv2', 'srv3'], text: 'SRV1–SRV3 an zwei PDUs (PSU1 und PSU2)' },
        { id: 'g4', typ: 'tickets', kind: 'pdu_fail', how: 'überbrückt', min: 1, text: 'Wartung PDU2 ohne Unterbruch der Kundendienste' },
      ],
    },
  },
  {
    // Plan v10 B4: Change-Management - Core-Switch im angekuendigten Wartungsfenster tauschen, Konfiguration per TFTP sichern
    id: 'L20', tags: ['Change', 'TFTP', 'Konsole', 'Betrieb'], title: 'Level 20 - Wartungsfenster: Core-Switch tauschen',
    text: 'Der Core-Switch CS1 trennt die Server (VLAN 10, 192.168.10.0/24) vom Büronetz mit dem Notebook (VLAN 20, 192.168.20.0/24) und routet '
      + 'dazwischen. Er wird bald getauscht (Ticket «Change» im Ticketsystem) – das neue Gerät kommt mit Werkseinstellungen. '
      + 'Vorher sichern: Am Server SRV1 im Reiter «Dienste» den TFTP-Server einschalten, dann an der Konsole von CS1 (Konsolkabel vom Laptop): '
      + 'enable, copy running-config tftp://192.168.10.80/cs1-confg. Nach dem Tausch: interface vlan 10 / ip address 192.168.10.1 255.255.255.0 '
      + 'und interface port1 / switchport access vlan 10 (damit CS1 den Server erreicht), dann copy tftp://192.168.10.80/cs1-confg running-config. '
      + 'Im Wartungsfenster gibt es keine SLA-Strafe – danach schon.',
    scenario: {
      id: 'L20-change', modus: 'katalog', budget: 100, hardware_katalog: KATALOG, inventar: { 'konsolkabel-usb-3.0': 1 },
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_coreswitch', rack: 'rack_8', u: 41, strom: false },
        ...[38, 37, 36].map((u) => ({ vorlage: 'kit_server', rack: 'rack_8', u, strom: false })), { vorlage: 'kit_kvm', rack: 'rack_8', u: 34, strom: false },
        { vorlage: 'kit_notebook', slot: 'slot_nb_1' }],
      kabel: [...['cs1', 'srv1', 'srv2', 'srv3', 'kvm1'].map((d, k) => ({ from: `${d}/psu`, to: `pdu2/0${k + 1}`, item: 'strom-c13-2.0' })),
        ...['srv1', 'srv2', 'srv3'].map((d, k) => ({ from: `${d}/01`, to: `cs1/0${k + 1}`, item: 'patch-cat6-2.0-gruen' })),
        { from: 'nb1/01', to: 'cs1/10', item: 'patch-cat6-5.0-grau' }],
      konfig: [
        { action: 'power', device: 'nb1', on: true },
        { action: 'set_ip', device: 'nb1', ip: '192.168.20.10', mask: '255.255.255.0', gateway: '192.168.20.1' },
        ...[['srv1', 80], ['srv2', 81], ['srv3', 82]].map(([device, x]) => ({ action: 'set_ip', device, ip: `192.168.10.${x}`, mask: '255.255.255.0', gateway: '192.168.10.1' })),
        { action: 'cli', device: 'cs1', lines: ['enable', 'configure terminal', 'ip routing', 'vlan 10', 'exit', 'vlan 20', 'exit',
          ...[1, 2, 3].flatMap((n) => [`interface port${n}`, 'switchport access vlan 10', 'exit']), 'interface port10', 'switchport access vlan 20', 'exit',
          'interface vlan 10', 'ip address 192.168.10.1 255.255.255.0', 'exit', 'interface vlan 20', 'ip address 192.168.20.1 255.255.255.0', 'end'] },
        { action: 'server_web', device: 'srv2', enabled: true, file: { path: '/index.html', content: '<h1>Shop AG</h1><p>Ausgeliefert von SRV2</p>' } },
        { action: 'server_web', device: 'srv3', enabled: true, file: { path: '/index.html', content: '<h1>Shop AG · Praxis Meier</h1><p>Ausgeliefert von SRV3</p>' } },
        { action: 'server_lb', device: 'srv1', config: { port: 80, method: 'roundRobin', backends: [{ ip: '192.168.10.81' }, { ip: '192.168.10.82' }] } },
      ],
      betrieb: { takt_s: 15, stoerung_alle: 0, dienste: [
        { id: 'shop', name: 'Shop AG', from: 'nb1', url: 'http://192.168.10.80/', chf: 40 },
        { id: 'praxis', name: 'Praxis Meier', from: 'nb1', url: 'http://192.168.10.82/', chf: 20 }],
      changes: [{ id: 'CHG1', target: 'cs1', ankuendigung: 1, start: 10, dauer: 3 }] },
      ziele: [
        { id: 'g1', typ: 'config_backup', devices: ['cs1'], text: 'Konfiguration von CS1 auf dem TFTP-Server (SRV1)' },
        { id: 'g2', typ: 'tickets', kind: 'change', how: 'planmässig', min: 1, text: 'Change CHG1 planmässig abgeschlossen (CS1 läuft mit der alten Konfiguration)' },
        { id: 'g3', typ: 'verdient', min: 600, text: 'Mindestens CHF 600 eingenommen' },
      ],
    },
  },
  {
    // Plan v10 N1: Internet und NAT - Provider-Uebergabe (ONT), Router mit Default-Route und NAT
    id: 'L21', tags: ['Internet', 'NAT', 'Router', 'Konsole'], title: 'Level 21 - Internet: Router, Default-Route und NAT',
    text: 'Der Provider hat seinen Übergabepunkt (ONT, HE 30) eingebaut: Anschluss LAN1, unser Netz 203.0.113.0/30 – der Provider ist .1, '
      + 'wir bekommen .2. Das Büro (Notebook, 192.168.1.0/24) soll ins Internet: die Seite 198.51.100.10 laden. '
      + 'Router RT1 (HE 31): ETH0 an LAN1 des ONT, ETH1 an SW1. An der Konsole: interface eth0 / ip address 203.0.113.2 255.255.255.252 / ip nat outside, '
      + 'interface eth1 / ip address 192.168.1.1 255.255.255.0 / ip nat inside, dann ip route 0.0.0.0 0.0.0.0 203.0.113.1. '
      + 'Ohne NAT kennt das Internet den Weg zurück zu 192.168.1.10 nicht – private Adressen werden dort nicht geroutet.',
    scenario: {
      id: 'L21-internet', modus: 'katalog', budget: 60, hardware_katalog: KATALOG, inventar: { 'konsolkabel-usb-3.0': 1, 'patch-cat6-1.0-gelb': 2 },
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_isp', rack: 'rack_8', u: 30 }, { vorlage: 'kit_router', rack: 'rack_8', u: 31 },
        { vorlage: 'kit_switch', rack: 'rack_8', u: 33 }, { vorlage: 'kit_notebook', slot: 'slot_nb_1' }],
      kabel: [{ from: 'nb1/01', to: 'sw1/10', item: 'patch-cat6-5.0-grau' }],
      konfig: [{ action: 'power', device: 'nb1', on: true }, { action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' }],
      ziele: [
        { id: 'g1', typ: 'link', a: 'rt1/01', b: 'isp1/01', text: 'RT1 ETH0 am Übergabepunkt (LAN1)' },
        { id: 'g2', typ: 'core', text: 'Notebook erreicht den Provider (Ping 203.0.113.1)', check: { type: 'ping', from: 'nb1', to: '203.0.113.1' } },
        { id: 'g3', typ: 'core', text: 'Notebook lädt die Internet-Seite 198.51.100.10', check: { type: 'http', from: 'nb1', url: 'http://198.51.100.10/' } },
      ],
    },
  },
  {
    // Plan v10 N2: DNS - eigener DNS-Server (Zone firma.test), Forwarder zum Provider, DNS am Notebook
    id: 'L22', tags: ['DNS', 'Server', 'Internet'], title: 'Level 22 - DNS: Namen statt Adressen',
    text: 'Das Internet läuft schon (RT1 mit NAT, wie in Level 21). Jetzt sollen Namen funktionieren. SRV1 (192.168.1.53) wird DNS-Server: '
      + 'im Reiter «DNS» einschalten, den Eintrag shop.firma.test (Typ A) mit 192.168.1.80 anlegen – dort läuft der Shop auf SRV2. '
      + 'Für alle anderen Namen fragt SRV1 beim Provider nach: Weiterleitung (Forwarder) 198.51.100.53. '
      + 'Am Notebook im Netzwerk-Fenster als DNS-Server 192.168.1.53 eintragen. Dann im Browser shop.firma.test und www.provider.example öffnen.',
    scenario: {
      id: 'L22-dns', modus: 'katalog', budget: 50, hardware_katalog: KATALOG, inventar: {},
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_isp', rack: 'rack_8', u: 30 }, { vorlage: 'kit_router', rack: 'rack_8', u: 31 },
        { vorlage: 'kit_switch', rack: 'rack_8', u: 33 }, ...[36, 35].map((u) => ({ vorlage: 'kit_server', rack: 'rack_8', u })), { vorlage: 'kit_notebook', slot: 'slot_nb_1' }],
      kabel: [{ from: 'rt1/01', to: 'isp1/01', item: 'patch-cat6-1.0-gelb' }, { from: 'rt1/02', to: 'sw1/01', item: 'patch-cat6-1.0-gelb' },
        { from: 'srv1/01', to: 'sw1/02', item: 'patch-cat6-2.0-gruen' }, { from: 'srv2/01', to: 'sw1/03', item: 'patch-cat6-2.0-gruen' },
        { from: 'nb1/01', to: 'sw1/10', item: 'patch-cat6-5.0-grau' }],
      konfig: [
        { action: 'power', device: 'nb1', on: true }, { action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' },
        { action: 'set_ip', device: 'srv1', ip: '192.168.1.53', mask: '255.255.255.0', gateway: '192.168.1.1' },
        { action: 'set_ip', device: 'srv2', ip: '192.168.1.80', mask: '255.255.255.0', gateway: '192.168.1.1' },
        { action: 'server_web', device: 'srv2', enabled: true, file: { path: '/index.html', content: '<h1>Shop AG</h1><p>Gefunden über DNS: shop.firma.test</p>' } },
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'interface eth0', 'ip address 203.0.113.2 255.255.255.252', 'ip nat outside', 'exit',
          'interface eth1', 'ip address 192.168.1.1 255.255.255.0', 'ip nat inside', 'exit', 'ip route 0.0.0.0 0.0.0.0 203.0.113.1', 'end'] },
      ],
      ziele: [
        { id: 'g1', typ: 'core', text: 'SRV1: Eintrag shop.firma.test → 192.168.1.80', check: { type: 'dnsRecord', device: 'srv1', name: 'shop.firma.test', value: '192.168.1.80' } },
        { id: 'g2', typ: 'core', text: 'Notebook öffnet shop.firma.test', check: { type: 'http', from: 'nb1', url: 'http://shop.firma.test/' } },
        { id: 'g3', typ: 'core', text: 'Notebook öffnet www.provider.example (über den Forwarder)', check: { type: 'http', from: 'nb1', url: 'http://www.provider.example/' } },
      ],
    },
  },
  {
    // Plan v10 N3: IPv6 - Router mit zwei /64-Netzen, Notebook per SLAAC, Server fest
    id: 'L23', tags: ['IPv6', 'SLAAC', 'Router', 'Konsole'], title: 'Level 23 - IPv6: SLAAC und zwei Netze',
    text: 'Die Firma stellt auf IPv6 um. RT1 verbindet das Büro (ETH1, Netz 2001:db8:1::/64) mit dem Server SRV1 (ETH2, Netz 2001:db8:10::/64). '
      + 'An der Konsole von RT1: interface eth1 / ipv6 address 2001:db8:1::1/64 und interface eth2 / ipv6 address 2001:db8:10::1/64. '
      + 'Der Router kündigt seine Netze an (Router Advertisement): Das Notebook bezieht so automatisch eine Adresse (SLAAC) – im Netzwerk-Fenster '
      + '«IPv6 automatisch» wählen. SRV1 bekommt eine feste Adresse: 2001:db8:10::80/64, Gateway 2001:db8:10::1. '
      + 'Dann vom Notebook: Ping 2001:db8:10::80 und im Browser [2001:db8:10::80] öffnen.',
    scenario: {
      id: 'L23-ipv6', modus: 'katalog', ip_modus: 'dual', budget: 40, hardware_katalog: KATALOG, inventar: { 'konsolkabel-usb-3.0': 1 },
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_router', rack: 'rack_8', u: 31 }, { vorlage: 'kit_switch', rack: 'rack_8', u: 33 },
        { vorlage: 'kit_server', rack: 'rack_8', u: 29 }, { vorlage: 'kit_notebook', slot: 'slot_nb_1' }],
      kabel: [{ from: 'rt1/02', to: 'sw1/01', item: 'patch-cat6-1.0-gelb' }, { from: 'rt1/03', to: 'srv1/01', item: 'patch-cat6-2.0-gruen' },
        { from: 'nb1/01', to: 'sw1/10', item: 'patch-cat6-5.0-grau' }],
      konfig: [{ action: 'power', device: 'nb1', on: true },
        { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Intranet</h1><p>Erreicht über IPv6</p>' } }],
      ziele: [
        { id: 'g1', typ: 'core', text: 'Ping vom Notebook an SRV1 über IPv6 (2001:db8:10::80)', check: { type: 'ping', from: 'nb1', to: '2001:db8:10::80' } },
        { id: 'g2', typ: 'core', text: 'Notebook öffnet die Seite von SRV1 über IPv6', check: { type: 'http', from: 'nb1', url: 'http://[2001:db8:10::80]/' } },
      ],
    },
  },
  {
    // Plan v10 N4: Site-to-Site-VPN (IPsec/IKEv2) zwischen Zuerich (Rack 8) und Bern (Rack 1) ueber das Internet
    id: 'L24', tags: ['VPN', 'IPsec', 'Internet', 'zwei Standorte', 'Konsole'], title: 'Level 24 - VPN: Zürich und Bern verbinden',
    text: 'Zürich (Rack 8, Büro 192.168.1.0/24) und Bern (Rack 1, Server 192.168.2.0/24) sind je über einen eigenen Provider-Anschluss im Internet: '
      + 'RT1 hat 203.0.113.2, RT2 hat 203.0.113.10. Private Netze werden im Internet nicht geroutet – das Notebook erreicht SRV1 in Bern nicht. '
      + 'Ein VPN-Tunnel verschlüsselt den Verkehr zwischen den Routern. An der Konsole von RT1 (Konsolkabel) im Konfigurationsmodus: '
      + 'crypto vpn ZH-BE peer 203.0.113.10 local 192.168.1.0/24 remote 192.168.2.0/24 key Rz2026sicher – '
      + 'und spiegelverkehrt an RT2 (über die KVM-Konsole im Rack 1): crypto vpn BE-ZH peer 203.0.113.2 local 192.168.2.0/24 remote 192.168.1.0/24 '
      + 'key Rz2026sicher. show crypto session zeigt den Tunnel.',
    scenario: {
      id: 'L24-vpn', modus: 'katalog', budget: 30, hardware_katalog: KATALOG, inventar: { 'konsolkabel-usb-3.0': 1 },
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_isp', rack: 'rack_8', u: 30 }, { vorlage: 'kit_router', rack: 'rack_8', u: 31 },
        { vorlage: 'kit_switch', rack: 'rack_8', u: 33 },
        { vorlage: 'kit_rack', slot: 'slot_rack_1' }, { vorlage: 'kit_isp', rack: 'rack_1', u: 30 }, { vorlage: 'kit_router', rack: 'rack_1', u: 31 },
        { vorlage: 'kit_switch', rack: 'rack_1', u: 33 }, { vorlage: 'kit_kvm', rack: 'rack_1', u: 34 }, { vorlage: 'kit_server', rack: 'rack_1', u: 36 },
        { vorlage: 'kit_notebook', slot: 'slot_nb_1' }],
      kabel: [{ from: 'rt1/01', to: 'isp1/01', item: 'patch-cat6-1.0-gelb' }, { from: 'rt1/02', to: 'sw1/01', item: 'patch-cat6-1.0-gelb' },
        { from: 'nb1/01', to: 'sw1/10', item: 'patch-cat6-5.0-grau' },
        { from: 'rt2/01', to: 'isp2/01', item: 'patch-cat6-1.0-gelb' }, { from: 'rt2/02', to: 'sw2/01', item: 'patch-cat6-1.0-gelb' },
        { from: 'srv1/01', to: 'sw2/02', item: 'patch-cat6-2.0-gruen' }],
      konfig: [
        { action: 'power', device: 'nb1', on: true }, { action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' },
        { action: 'set_ip', device: 'srv1', ip: '192.168.2.80', mask: '255.255.255.0', gateway: '192.168.2.1' },
        { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Intranet Bern</h1><p>Durch den VPN-Tunnel aus Zürich</p>' } },
        ...[['rt1', '203.0.113.2', '192.168.1.1', '203.0.113.1'], ['rt2', '203.0.113.10', '192.168.2.1', '203.0.113.9']].map(([device, wan, lan, gw]) => ({ action: 'cli', device,
          lines: ['enable', 'configure terminal', 'interface eth0', `ip address ${wan} 255.255.255.252`, 'ip nat outside', 'exit',
            'interface eth1', `ip address ${lan} 255.255.255.0`, 'ip nat inside', 'exit', `ip route 0.0.0.0 0.0.0.0 ${gw}`, 'end'] })),
      ],
      ziele: [
        { id: 'g1', typ: 'core', text: 'Ping vom Notebook (Zürich) an SRV1 in Bern (192.168.2.80)', check: { type: 'ping', from: 'nb1', to: '192.168.2.80' } },
        { id: 'g2', typ: 'core', text: 'Notebook öffnet das Intranet in Bern (192.168.2.80)', check: { type: 'http', from: 'nb1', url: 'http://192.168.2.80/' } },
      ],
    },
  },
  {
    // Plan v10 N5: Datensicherung - Sicherungsjob, Totalausfall (beide Disks), Wiederherstellung
    id: 'L25', tags: ['Backup', 'Restore', 'Server', 'Betrieb'], title: 'Level 25 - Backup: Sichern, bevor es kracht',
    text: 'Der Shop läuft auf SRV2 (Webseite) hinter dem Load Balancer SRV1. Ein RAID 1 schützt vor einer defekten Festplatte – nicht vor zwei. '
      + 'SRV3 (192.168.1.82) wird Sicherungsserver: im Reiter «Dienste» einschalten. Dann an SRV2 im Reiter «Sicherung» den Sicherungsserver '
      + '192.168.1.82 eintragen und «Jetzt sichern». Wenn bei SRV2 beide Platten ausfallen: zwei Ersatzdisks kaufen und tauschen (Reiter Speicher), '
      + 'den Sicherungsserver wieder eintragen und die letzte Sicherung zurückholen. Ohne Sicherung muss die Webseite von Hand neu entstehen.',
    scenario: {
      id: 'L25-backup', modus: 'katalog', budget: 400, hardware_katalog: KATALOG, inventar: {},
      ...BETRIEB_RZ,
      betrieb: { takt_s: 15, stoerung_alle: 0, dienste: [DIENSTE[0]], vorfaelle: [{ tick: 8, kind: 'disk', target: 'srv2' }, { tick: 9, kind: 'disk', target: 'srv2' }] },
      ziele: [
        { id: 'g1', typ: 'backup', devices: ['srv2'], text: 'Sicherung von SRV2 auf dem Sicherungsserver SRV3' },
        { id: 'g2', typ: 'tickets', kind: 'disk', min: 1, text: 'Beide Festplatten von SRV2 getauscht' },
        { id: 'g3', typ: 'core', text: 'Shop wieder online (SRV2 aus der Sicherung)', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.81/' } },
      ],
    },
  },
  {
    // Plan v10 N6: Monitoring - Zeitserver (NTP), Protokolle (Syslog), Ueberwachung (SNMP)
    id: 'L26', tags: ['Monitoring', 'NTP', 'SNMP', 'Konsole'], title: 'Level 26 - Monitoring: Zeit und Überwachung (NTP, SNMP)',
    text: 'Wer weiss, was im Rechenzentrum passiert? SRV3 (192.168.1.82) wird Überwachungsserver: im Reiter «Dienste» den Zeitserver (NTP) '
      + 'einschalten und unter «Überwachung (SNMP)» den Switch 192.168.1.2 mit der Community rzmon eintragen. '
      + 'An der Konsole von SW1: ntp server 192.168.1.82, snmp-server community rzmon ro, snmp-server host 192.168.1.82 version 2c rzmon, '
      + 'snmp-server enable traps. Prüfen: show ntp status (Uhr synchronisiert?), show snmp; der Reiter «Dienste» von SRV3 zeigt, was die Abfrage ergibt. '
      + 'Fällt später ein Port aus, meldet SW1 das sofort per Trap (linkDown), statt bis zur nächsten Abfrage zu warten.',
    scenario: {
      id: 'L26-monitoring', modus: 'katalog', budget: 50, hardware_katalog: KATALOG, inventar: { 'konsolkabel-usb-3.0': 1 },
      ...BETRIEB_RZ,
      betrieb: undefined,
      konfig: [...BETRIEB_RZ.konfig,
        { action: 'cli', device: 'sw1', lines: ['enable', 'configure terminal', 'hostname SW1', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'end'] }],
      ziele: [
        { id: 'g1', typ: 'ntp', devices: ['sw1'], text: 'SW1 holt die Uhrzeit vom Zeitserver SRV3 (NTP)' },
        { id: 'g2', typ: 'snmp', server: 'srv3', targets: ['192.168.1.2'], text: 'SRV3 überwacht SW1 per SNMP (Community rzmon)' },
        { id: 'g3', typ: 'trap', server: 'srv3', devices: ['sw1'], text: 'SW1 meldet ausgefallene Ports per SNMP-Trap an SRV3' },
      ],
    },
  },
  {
    id: 'L27', tags: ['Physische Sicherheit', 'Zutritt', 'Badge', 'Schloss', 'Least Privilege'], title: 'Level 27 - Zutritt: Badges, Schlösser, Protokoll',
    text: 'Wer darf an die Server? Am Badge-Leser neben der Tür (E) verwaltest du, welcher Badge in den Raum und an welches Rack darf. '
      + 'Nur so viel wie nötig (Least Privilege): Die Reinigung braucht den Raum, aber kein Rack. Der Techniker des Providers braucht Rack 8. '
      + 'Dann am Rack 8 beide Türen schliessen (E auf die Tür) und abschliessen (R auf die Tür). Im Betrieb kommt eine Meldung vom Sicherheitsdienst: '
      + 'Im Zutrittsprotokoll nachsehen, wessen Badge nachts benutzt wurde, und ihn sperren.',
    scenario: {
      id: 'L27-zutritt', modus: 'katalog', budget: 0, hardware_katalog: KATALOG, inventar: {},
      ...BETRIEB_RZ,
      betrieb: { takt_s: 15, stoerung_alle: 0, dienste: DIENSTE },
      zutritt: {
        badges: [
          { id: 'B-001', name: 'Du (RZ-Team)', zones: ['raum', 'rack_8'] },
          { id: 'B-101', name: 'Reinigung (Firma Blitzblank)', zones: ['raum', 'rack_8'] },
          { id: 'B-207', name: 'Techniker Provider', zones: ['raum'] },
          { id: 'B-314', name: 'Praktikant (Einsatz seit Freitag beendet)', zones: ['raum', 'rack_8'] },
        ],
        vorfall: { tick: 3, badge: 'B-314', zone: 'rack_8' },
      },
      ziele: [
        { id: 'g1', typ: 'badge_rights', badge: 'B-101', zones: ['raum'], text: 'Reinigung: nur noch der Raum, kein Rack' },
        { id: 'g2', typ: 'badge_rights', badge: 'B-207', zones: ['raum', 'rack_8'], text: 'Techniker Provider: Raum und Rack 8' },
        { id: 'g3', typ: 'racks_locked', text: 'Rack 8 vorne und hinten zu und abgeschlossen' },
        { id: 'g4', typ: 'badge_inactive', badge: 'B-314', text: 'Den Badge aus dem Vorfall sperren (Zutrittsprotokoll)' },
      ],
    },
  },
  {
    // Plan v13 B4: Buero - Arbeitsplaetze an die Datendosen, Gebaeude-Panel auf den Switch, DHCP vom Router
    id: 'L28', tags: ['Büro', 'Datendose', 'Patchpanel', 'DHCP'], title: 'Level 28 - Büro: Arbeitsplätze anschliessen',
    text: 'Hinter dem Gang liegt das Büro der Shop AG. Die drei Plätze an der linken Wand brauchen Netz: Lea Brunner (B1, Desktop-PC), '
      + 'Jonas Keller (B2, Notebook in der Dockingstation) und Mia Huber (B3, Notebook). Am Platz: Kabel vom PC, vom Dock bzw. vom Notebook '
      + 'in die Datendose dahinter (B-01, B-03, B-05). Jede Dose ist fest mit einem Port des Gebäude-Panels PP1 im Serverraum verbunden '
      + '(B-01 = Port 1, B-03 = Port 3 …) – dort die Ports auf SW1 patchen. Der Router RT1 (192.168.10.1, ETH1 an SW1) wird DHCP-Server, '
      + 'an der Rack-Konsole: ip dhcp excluded-address 192.168.10.1 192.168.10.99, ip dhcp pool BUERO, network 192.168.10.0 255.255.255.0, '
      + 'default-router 192.168.10.1. An jedem Platz im Fenster «Netzwerk» DHCP wählen. Das Intranet liegt auf SRV1 (192.168.10.80).',
    scenario: {
      id: 'L28-arbeitsplaetze', modus: 'katalog', budget: 100, hardware_katalog: KATALOG, buero: true, gebaeude: { panel: 'pp1' },
      inventar: { 'patch-cat6-3.0-grau': 3, 'patch-cat6-0.5-blau': 3 },
      aufbau: [...BUERO_RACK, ...BUERO_PLAETZE],
      kabel: BUERO_KABEL,
      konfig: BUERO_KONFIG,
      ziele: [
        { id: 'g1', typ: 'link', a: 'pc1/01', b: 'wd1/01', text: 'Platz B1: PC von Lea Brunner an Datendose B-01' },
        { id: 'g2', typ: 'link', a: 'dk1/01', b: 'wd3/01', text: 'Platz B2: Dockingstation an Datendose B-03' },
        { id: 'g3', typ: 'link', a: 'nb2/01', b: 'wd5/01', text: 'Platz B3: Notebook von Mia Huber an Datendose B-05' },
        { id: 'g4', typ: 'core', text: 'PC1 (B1) bezieht seine Adresse per DHCP vom Router', check: { type: 'dhcpLease', device: 'pc1' } },
        { id: 'g5', typ: 'core', text: 'NB1 im Dock (B2) bezieht seine Adresse per DHCP', check: { type: 'dhcpLease', device: 'nb1' } },
        { id: 'g6', typ: 'core', text: 'NB2 (B3) bezieht seine Adresse per DHCP', check: { type: 'dhcpLease', device: 'nb2' } },
        { id: 'g7', typ: 'core', text: 'Ping vom PC1 an den Intranet-Server 192.168.10.80', requires: 'g4', check: { type: 'ping', from: 'pc1', to: '192.168.10.80' } },
        { id: 'g8', typ: 'core', text: 'NB1 öffnet das Intranet im Browser (http://192.168.10.80/)', requires: 'g5', check: { type: 'http', from: 'nb1', url: 'http://192.168.10.80/' } },
      ],
    },
  },
  {
    // Plan v13 B4: Servicedesk - Meldungen der Mitarbeitenden vom Platz bis ins Rack zurueckverfolgen
    id: 'L29', tags: ['Büro', 'Servicedesk', 'Tickets', 'VLAN', 'Fehlersuche'], title: 'Level 29 - Servicedesk: erste Hilfe',
    text: 'Das Büro läuft, du sitzt am Servicedesk (Platz S1). Über den Tag kommen Meldungen der Mitarbeitenden – im Ticketsystem (Bildschirm an der Wand, PC S1 oder Taste U) '
      + 'und oben links. Verfolge jede Meldung vom Platz zurück: Steckt das Kabel? Welche Dose, welcher Port am Gebäude-Panel PP1, welcher Port am Switch? '
      + 'An der Rack-Konsole helfen show interfaces status und show vlan. Noah Frei (B4) ist neu und hat noch gar kein Netz – sein PC hängt an Dose B-10.',
    scenario: {
      id: 'L29-servicedesk', modus: 'katalog', budget: 100, hardware_katalog: KATALOG, buero: true, gebaeude: { panel: 'pp1' },
      inventar: { 'patch-cat6-0.5-blau': 1 },
      aufbau: [...BUERO_RACK, ...BUERO_PLAETZE, { vorlage: 'kit_desktop_pc', slot: 'slot_ws_B4' }, { vorlage: 'kit_desktop_pc', slot: 'slot_ws_S1' }],
      kabel: [...BUERO_KABEL, ...BUERO_PATCH, { from: 'pc2/01', to: 'wd10/01', item: 'patch-cat6-3.0-grau' },
        { from: 'pc3/01', to: 'wd17/01', item: 'patch-cat6-3.0-grau' }, { from: 'pp1/17', to: 'sw1/17', item: 'patch-cat6-0.5-blau' }],
      konfig: [...BUERO_KONFIG, ...BUERO_START('nb1', 'nb2'),
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', ...DHCP_BUERO, 'end'] },
        ...['pc1', 'nb1', 'nb2', 'pc2', 'pc3'].map((device) => ({ action: 'set_ip', device, dhcp: true }))],
      betrieb: { takt_s: 15, stoerung_alle: 0, dienste: [{ id: 'intranet', name: 'Intranet', from: 'pc3', url: 'http://192.168.10.80/', chf: 20 }],
        vorfaelle: [{ tick: 2, kind: 'cable', target: 'pc1' }, { tick: 5, kind: 'shutdown', target: 'sw1/03' }, { tick: 8, kind: 'vlan', target: 'sw1/05' }] },
      ziele: [
        { id: 'g1', typ: 'core', text: 'Noah Frei (B4): sein PC bekommt eine Adresse (Dose B-10 → PP1 Port 10 → SW1)', check: { type: 'dhcpLease', device: 'pc2' } },
        { id: 'g2', typ: 'tickets', kind: 'cable', min: 1, text: 'Ticket gelöst: defektes Kabel ersetzt' },
        { id: 'g3', typ: 'tickets', kind: 'shutdown', min: 1, text: 'Ticket gelöst: abgeschalteten Switch-Port wieder eingeschaltet' },
        { id: 'g4', typ: 'tickets', kind: 'vlan', min: 1, text: 'Ticket gelöst: Port wieder im richtigen VLAN' },
      ],
    },
  },
  {
    // Plan v13 B4: Besprechung und Gaeste - eigenes VLAN, eigenes Netz, nur Internet (Zugriffsliste am Switch)
    id: 'L30', tags: ['Büro', 'VLAN', 'Gäste', 'DHCP', 'ACL', 'Internet'], title: 'Level 30 - Besprechung und Gäste',
    text: 'Im Besprechungsraum sitzen Gäste. Ihr Notebook (Platz K1) darf ins Internet, aber nicht ins Büro. Kabel vom Notebook in die Dose K-01 '
      + '(Gebäude-Panel Port 23), PP1 Port 23 auf SW1 Port 23. Am Switch: vlan 30 / name GAESTE, Port 23 und Port 22 (dort hängt ETH2 des Routers) '
      + 'mit switchport access vlan 30. Am Router: interface eth2 / ip address 192.168.30.1 255.255.255.0 / ip nat inside / no shutdown, '
      + 'dazu ein zweiter DHCP-Pool GAESTE für 192.168.30.0/24 mit default-router 192.168.30.1. Der Router verbindet aber alle seine Netze – '
      + 'deshalb am Switch eine Zugriffsliste: ip access-list extended GAESTE / deny ip 192.168.30.0 0.0.0.255 192.168.10.0 0.0.0.255 / '
      + 'permit ip any any, und an Port 23: ip access-group GAESTE in. Internet zum Testen: 198.51.100.10.',
    scenario: {
      id: 'L30-gaeste', modus: 'katalog', budget: 100, hardware_katalog: KATALOG, buero: true, gebaeude: { panel: 'pp1' },
      inventar: { 'patch-cat6-5.0-grau': 1, 'patch-cat6-0.5-blau': 1 },
      aufbau: [...BUERO_RACK, { vorlage: 'kit_isp', rack: 'rack_8', u: 30 }, ...BUERO_PLAETZE, { vorlage: 'kit_notebook', slot: 'slot_ws_K1' }],
      kabel: [...BUERO_KABEL, ...BUERO_PATCH, { from: 'rt1/01', to: 'isp1/01', item: 'patch-cat6-2.0-gruen' }, { from: 'rt1/03', to: 'sw1/22', item: 'patch-cat6-1.0-gelb' }],
      konfig: [...BUERO_KONFIG, ...BUERO_START('nb1', 'nb2', 'nb3'),
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'interface eth0', 'ip address 203.0.113.2 255.255.255.252', 'ip nat outside', 'no shutdown', 'exit',
          'interface eth1', 'ip nat inside', 'exit', 'ip route 0.0.0.0 0.0.0.0 203.0.113.1', ...DHCP_BUERO, 'end'] },
        ...['pc1', 'nb1', 'nb2', 'nb3'].map((device) => ({ action: 'set_ip', device, dhcp: true }))],
      ziele: [
        { id: 'g1', typ: 'link', a: 'nb3/01', b: 'wd23/01', text: 'Gast-Notebook (K1) an Datendose K-01' },
        { id: 'g2', typ: 'core', text: 'Das Gast-Notebook bekommt per DHCP eine Adresse', check: { type: 'dhcpLease', device: 'nb3' } },
        { id: 'g3', typ: 'core', text: '… und zwar aus dem Gästenetz 192.168.30.0/24 (VLAN 30)', requires: 'g2', check: { type: 'inNetwork', device: 'nb3', network: '192.168.30.0/24' } },
        { id: 'g4', typ: 'core', text: 'Gäste kommen ins Internet (198.51.100.10 im Browser von NB3)', requires: 'g3', check: { type: 'http', from: 'nb3', url: 'http://198.51.100.10/' } },
        { id: 'g5', typ: 'core', text: 'Gäste erreichen das Intranet NICHT (kein Ping an 192.168.10.80)', requires: 'g4', check: { type: 'noPing', from: 'nb3', to: '192.168.10.80' } },
        { id: 'g6', typ: 'core', text: 'Das Büro bleibt im Internet (PC1 öffnet 198.51.100.10)', requires: 'g5', check: { type: 'http', from: 'pc1', url: 'http://198.51.100.10/' } },
      ],
    },
  },
  // ---------- Plan v14 C4: Telefonie und PoE ----------
  {
    id: 'L31', tags: ['Büro', 'Telefonie', 'PoE', 'SIP'], title: 'Level 31 - Telefone mit Strom über das Kabel',
    text: 'Die Shop AG stellt auf IP-Telefonie um. Auf den Tischen B1–B6, S1, S2 und im Besprechungsraum stehen die neuen Telefone schon, '
      + 'eingesteckt in die zweite Buchse jeder Datendose (B-02, B-04 … B-12, S-02, S-04, K-02 → Gebäude-Panel PP1, gleiche Portnummer). '
      + 'Ein IP-Telefon hat kein Netzteil: Es bekommt den Strom über das Netzwerkkabel (PoE, IEEE 802.3at). Kaufe einen PoE-Switch (Shop, Taste B), '
      + 'baue ihn ins Rack 8 ein, schliesse den Strom an und patche die Telefon-Ports von PP1 (0.5-m-Kabel) sowie den Server SRV1 (2-m-Kabel) auf ihn. '
      + 'Das Budget reicht nur für den PoE-Switch mit 65 W: Tischtelefone brauchen je 7 W (Klasse 2), das Konferenztelefon 15.4 W (Klasse 3). '
      + 'Platz B6 ist zurzeit leer – an der Rack-Konsole zeigt «show power inline» Budget und Ports, «power inline never» schaltet PoE an einem Port ab. '
      + 'Zum Schluss auf SRV1 die Telefonanlage einschalten (Server-Fenster, Reiter «Telefonanlage»): Die Telefone sind schon auf 192.168.10.80 eingestellt.',
    scenario: {
      id: 'L31-poe', modus: 'katalog', budget: 1000, hardware_katalog: KATALOG, buero: true, gebaeude: { panel: 'pp1' },
      inventar: { 'patch-cat6-0.5-blau': 10, 'patch-cat6-2.0-gruen': 1, 'strom-c13-2.0': 1 },
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42, etikett: 'PP1 Gebäude' },
        { vorlage: 'kit_server', rack: 'rack_8', u: 37, strom: false }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 35, strom: false },
        ...['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'S1', 'S2'].map((w) => ({ vorlage: 'kit_ipphone', slot: `slot_phone_${w}` })),
        { vorlage: 'kit_confphone', slot: 'slot_conf_K' }],
      kabel: [{ from: 'srv1/psu', to: 'pdu2/01', item: 'strom-c13-2.0' }, { from: 'kvm1/psu', to: 'pdu2/02', item: 'strom-c13-2.0' },
        ...[2, 4, 6, 8, 10, 12, 16, 18, 24].map((n, k) => ({ from: `ph${k + 1}/01`, to: `wd${n}/01`, item: 'patch-cat6-3.0-grau' }))],
      konfig: [
        { action: 'set_ip', device: 'srv1', ip: '192.168.10.80', mask: '255.255.255.0', gateway: '' },
        ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((k) => [
          { action: 'set_ip', device: `ph${k}`, ip: `192.168.10.${k === 9 ? 30 : 20 + k}`, mask: '255.255.255.0', gateway: '' },
          { action: 'phone_voip', device: `ph${k}`, number: k === 9 ? '300' : `20${k}`, server: '192.168.10.80' }]),
      ],
      ziele: [
        { id: 'g1', typ: 'core', text: 'PoE-Switch eingebaut: Telefon von Lea Brunner (B1, PH1) hat Strom', check: { type: 'poePowered', device: 'ph1' } },
        { id: 'g2', typ: 'core', text: 'Servicedesk S1 (PH7) hat Strom', requires: 'g1', check: { type: 'poePowered', device: 'ph7' } },
        { id: 'g3', typ: 'core', text: 'Servicedesk S2 (PH8) hat Strom', requires: 'g1', check: { type: 'poePowered', device: 'ph8' } },
        { id: 'g4', typ: 'core', text: 'Das Konferenztelefon (PH9) hat Strom – das Budget reicht nur, wenn der leere Platz B6 kein PoE bekommt', requires: 'g1', check: { type: 'poePowered', device: 'ph9' } },
        { id: 'g5', typ: 'core', text: 'Telefonanlage auf SRV1: Lea (201) ruft den Servicedesk (207) an', requires: 'g2', check: { type: 'call', from: 'ph1', to: 'ph7' } },
      ],
    },
  },
  {
    id: 'L32', tags: ['Büro', 'Telefonie', 'QoS', 'Router'], title: 'Level 32 - Sprache vor Daten: QoS',
    text: 'Büro (192.168.10.0/24, PoE-Switch SW1) und Servicedesk mit Server (192.168.20.0/24, PoE-Switch SW2) sind über den Router RT1 verbunden. '
      + 'Die Leitung von RT1 ins Büro (ETH1) schafft nur 1 Mbit/s – wie eine schwache WAN-Leitung. Lea Brunner (B1, Telefon 201) ruft den Servicedesk (202) an: '
      + 'ohne Last klar. Läuft aber gleichzeitig ihr Backup-Download vom Server (3 Mbit/s), ist das Gespräch abgehackt: Die Warteschlange am Engpass läuft voll, '
      + 'auch Sprachpakete gehen verloren. Die Telefone markieren die Sprache mit DSCP EF (46). Schalte am Router QoS ein – Rack-Konsole, '
      + 'configure terminal, mls qos – dann geht EF zuerst durch. Prüfen: Telefon-Fenster «Anrufen» mit «Download läuft», am Router «show mls qos».',
    scenario: {
      id: 'L32-qos', modus: 'katalog', budget: 0, hardware_katalog: KATALOG, buero: true, gebaeude: { panel: 'pp1' }, inventar: {},
      last: { from: 'srv1', to: '192.168.10.10', kbps: 3000 },
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42, etikett: 'PP1 Gebäude' },
        { vorlage: 'kit_poeswitch', rack: 'rack_8', u: 41, strom: false, item: 'poe-switch-24', etikett: 'SW1 Büro' },
        { vorlage: 'kit_router', rack: 'rack_8', u: 39, strom: false },
        { vorlage: 'kit_poeswitch', rack: 'rack_8', u: 38, strom: false, item: 'poe-switch-24', etikett: 'SW2 Servicedesk' },
        { vorlage: 'kit_server', rack: 'rack_8', u: 36, strom: false }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 34, strom: false },
        { vorlage: 'kit_desktop_pc', slot: 'slot_ws_B1' }, { vorlage: 'kit_ipphone', slot: 'slot_phone_B1' }, { vorlage: 'kit_ipphone', slot: 'slot_phone_S1' }],
      kabel: [...['sw1', 'rt1', 'sw2', 'srv1', 'kvm1'].map((d, k) => ({ from: `${d}/psu`, to: `pdu2/0${k + 1}`, item: 'strom-c13-2.0' })),
        { from: 'pc1/01', to: 'wd1/01', item: 'patch-cat6-3.0-grau' }, { from: 'ph1/01', to: 'wd2/01', item: 'patch-cat6-3.0-grau' },
        { from: 'ph2/01', to: 'wd16/01', item: 'patch-cat6-3.0-grau' },
        { from: 'pp1/01', to: 'sw1/01', item: 'patch-cat6-0.5-blau' }, { from: 'pp1/02', to: 'sw1/02', item: 'patch-cat6-0.5-blau' },
        { from: 'pp1/16', to: 'sw2/02', item: 'patch-cat6-0.5-blau' }, { from: 'srv1/01', to: 'sw2/01', item: 'patch-cat6-2.0-gruen' },
        { from: 'sw1/24', to: 'rt1/02', item: 'patch-cat6-1.0-gelb' }, { from: 'sw2/24', to: 'rt1/03', item: 'patch-cat6-1.0-gelb' }],
      konfig: [
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'hostname RT1', 'interface eth1', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown',
          'interface eth2', 'ip address 192.168.20.1 255.255.255.0', 'no shutdown', 'end'] },
        { action: 'port_rate', device: 'rt1', port: 2, kbps: 1000 },
        { action: 'set_ip', device: 'pc1', ip: '192.168.10.10', mask: '255.255.255.0', gateway: '192.168.10.1' },
        { action: 'set_ip', device: 'srv1', ip: '192.168.20.80', mask: '255.255.255.0', gateway: '192.168.20.1' },
        { action: 'set_ip', device: 'ph1', ip: '192.168.10.21', mask: '255.255.255.0', gateway: '192.168.10.1' },
        { action: 'set_ip', device: 'ph2', ip: '192.168.20.22', mask: '255.255.255.0', gateway: '192.168.20.1' },
        { action: 'server_sip', device: 'srv1', enabled: true },
        { action: 'phone_voip', device: 'ph1', number: '201', server: '192.168.20.80' },
        { action: 'phone_voip', device: 'ph2', number: '202', server: '192.168.20.80' },
      ],
      ziele: [
        { id: 'g1', typ: 'core', text: 'Lea (201) erreicht den Servicedesk (202) – ohne Last klar', check: { type: 'call', from: 'ph1', to: 'ph2' } },
        { id: 'g2', typ: 'core', text: 'Auch während des Backups (3 Mbit/s über 1 Mbit/s) ist das Gespräch gut: höchstens 1 % Verlust', requires: 'g1',
          check: { type: 'call', from: 'ph1', to: 'ph2', loadFrom: 'srv1', loadTo: 'pc1', loadKbps: 3000, maxLoss: 1 } },
      ],
    },
  },
  // ---------- Plan v14 C6: Etagenverteiler und WLAN ----------
  {
    id: 'L33', tags: ['Büro', 'Hausinstallation', 'Elektriker', 'PoE', 'WLAN'], title: 'Level 33 - Etagenverteiler',
    text: 'Im Ostflügel zieht die Leitung ins «Büro Leitung». Im Etagenverteiler hängt ein Wandschrank mit dem Patchpanel PP2. '
      + 'Öffne den Hausinstallationsplan (Taste P): Dosen L-01 und L-02 und den Montagepunkt AP-L an der Decke auf freie Ports von PP2 planen, '
      + 'Offerte prüfen, Elektriker beauftragen. Nach der Ausführung das Messprotokoll lesen – meldet eine Leitung keinen Durchgang, reklamieren; '
      + 'erst ohne Mängel abnehmen. Dann im Shop (Taste B) eine Stromleiste 1 HE, einen PoE-Switch und einen Access Point kaufen: Stromleiste und Switch '
      + 'in den Wandschrank, Strom anschliessen, die Ports von PP2 auf den Switch patchen und den Access Point am Montagepunkt AP-L montieren. '
      + 'Er bekommt den Strom über das Kabel (PoE Klasse 4 = 30 W).',
    scenario: {
      id: 'L33-etagenverteiler', modus: 'katalog', budget: 1900, hardware_katalog: KATALOG, buero: true, elektriker: true, gebaeude: { panel: 'pp1' },
      inventar: { 'patch-cat6-0.5-blau': 3, 'strom-c13-2.0': 1 },
      aufbau: [...BUERO_RACK, { vorlage: 'kit_patchpanel', rack: 'wallrack_1', u: 12, etikett: 'PP2 Ost' }],
      kabel: [...BUERO_KABEL],
      konfig: [...BUERO_KONFIG],
      ziele: [
        { id: 'g1', typ: 'haus', ziele: ['L-01', 'L-02', 'AP-L'], panel: 'pp2', text: 'Elektriker hat L-01, L-02 und AP-L auf PP2 im Wandschrank verkabelt – abgenommen ohne Mängel' },
        { id: 'g2', typ: 'core', text: 'Der Access Point im Büro Leitung hat Strom vom PoE-Switch im Wandschrank', requires: 'g1', check: { type: 'poePowered', device: 'ap1' } },
      ],
    },
  },
  {
    id: 'L34', tags: ['Büro', 'WLAN', 'WLC', 'CAPWAP', 'DHCP'], title: 'Level 34 - WLAN für das Büro',
    text: 'Das Büro bekommt WLAN mit zentraler Verwaltung. Die Montagepunkte AP-B (Büros) und AP-K (Besprechung) sind verkabelt (PP1 Port 21 und 22, '
      + 'gepatcht auf den PoE-Switch SW1). Kaufe zwei Access Points und montiere sie an der Decke. Der WLAN-Controller WC1 im Rack 8 braucht eine '
      + 'Verwaltungsadresse: 192.168.10.5/24, Gateway 192.168.10.1 (E auf den Controller, Reiter «Netzwerk»). Die Access Points holen ihre Adresse per DHCP '
      + 'vom Router RT1 – dort im Pool BUERO «option 43 ip 192.168.10.5» ergänzen, damit sie den Controller finden. Am Controller ein WLAN anlegen: '
      + 'SSID «leyoNET-Büro», WPA2-Schlüssel «Sommer2026!», VLAN 1. Dann die Notebooks B3 (NB1) und K1 (NB2) im Reiter «WLAN» verbinden. '
      + 'Taste V zeigt die Funkabdeckung.',
    scenario: {
      id: 'L34-wlan', modus: 'katalog', budget: 700, hardware_katalog: KATALOG, buero: true, gebaeude: { panel: 'pp1', ap: { B: 21, K: 22 } },
      inventar: {},
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42, etikett: 'PP1 Gebäude' },
        { vorlage: 'kit_poeswitch', rack: 'rack_8', u: 41, strom: false, item: 'poe-switch-24', etikett: 'SW1' }, { vorlage: 'kit_router', rack: 'rack_8', u: 39, strom: false },
        { vorlage: 'kit_server', rack: 'rack_8', u: 37, strom: false }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 35, strom: false },
        { vorlage: 'kit_wlc', rack: 'rack_8', u: 33, strom: false },
        { vorlage: 'kit_notebook', slot: 'slot_ws_B3' }, { vorlage: 'kit_notebook', slot: 'slot_ws_K1' }],
      kabel: [...BUERO_KABEL, { from: 'wc1/psu', to: 'pdu2/05', item: 'strom-c13-2.0' }, { from: 'wc1/01', to: 'sw1/19', item: 'patch-cat6-2.0-gruen' },
        { from: 'pp1/21', to: 'sw1/21', item: 'patch-cat6-0.5-blau' }, { from: 'pp1/22', to: 'sw1/22', item: 'patch-cat6-0.5-blau' }],
      konfig: [...BUERO_KONFIG, ...BUERO_START('nb1', 'nb2'),
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', ...DHCP_BUERO, 'end'] },
        ...['nb1', 'nb2'].map((device) => ({ action: 'set_ip', device, dhcp: true }))],
      ziele: [
        { id: 'g1', typ: 'ap', mount: 'B', text: 'Access Point AP-B (Büros) ist beim Controller angemeldet' },
        { id: 'g2', typ: 'ap', mount: 'K', text: 'Access Point AP-K (Besprechung) ist beim Controller angemeldet', requires: 'g1' },
        { id: 'g3', typ: 'wlan', device: 'nb1', ssid: 'leyoNET-Büro', text: 'NB1 (Platz B3) ist im WLAN «leyoNET-Büro»', requires: 'g1' },
        { id: 'g4', typ: 'core', text: '… und öffnet das Intranet (192.168.10.80)', requires: 'g3', check: { type: 'http', from: 'nb1', url: 'http://192.168.10.80/' } },
        { id: 'g5', typ: 'wlan', device: 'nb2', ssid: 'leyoNET-Büro', text: 'NB2 (Besprechung K1) ist im WLAN', requires: 'g2' },
        { id: 'g6', typ: 'core', text: '… und öffnet das Intranet', requires: 'g5', check: { type: 'http', from: 'nb2', url: 'http://192.168.10.80/' } },
      ],
    },
  },
  {
    id: 'L35', tags: ['Büro', 'WLAN', 'WLC', 'VLAN', 'Gäste', 'Trunk'], title: 'Level 35 - Gäste-WLAN',
    text: 'Das Büro-WLAN läuft. Jetzt sollen Gäste im Besprechungsraum ins Internet, aber nicht ins Büro. Das Gästenetz gibt es schon: VLAN 30 '
      + '(192.168.30.0/24, Router ETH2 192.168.30.1, DHCP-Pool GAESTE, Zugriffsliste GAESTE am Router auf ETH2 eingehend). Lege am Controller ein zweites WLAN an: '
      + 'SSID «leyoNET-Gäste», Schlüssel «Willkommen26» (steht am Empfang), VLAN 30. Der Access Point schaltet den Verkehr seiner Clients selbst ins VLAN '
      + 'und schickt ihn getaggt zum Switch: Die Switch-Ports der Access Points (SW1 Port 21 und 22) müssen deshalb Trunks sein '
      + '(interface port21 / switchport mode trunk – Verwaltung und Büro-WLAN bleiben ungetaggt in VLAN 1). Dann das Gast-Notebook NB2 (K1) mit dem Gäste-WLAN verbinden.',
    scenario: {
      id: 'L35-gaeste-wlan', modus: 'katalog', budget: 0, hardware_katalog: KATALOG, buero: true, gebaeude: { panel: 'pp1', ap: { B: 21, K: 22 } },
      inventar: {},
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42, etikett: 'PP1 Gebäude' },
        { vorlage: 'kit_poeswitch', rack: 'rack_8', u: 41, strom: false, item: 'poe-switch-24', etikett: 'SW1' }, { vorlage: 'kit_router', rack: 'rack_8', u: 39, strom: false },
        { vorlage: 'kit_server', rack: 'rack_8', u: 37, strom: false }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 35, strom: false },
        { vorlage: 'kit_wlc', rack: 'rack_8', u: 33, strom: false }, { vorlage: 'kit_isp', rack: 'rack_8', u: 30 },
        { vorlage: 'kit_ap', slot: 'slot_ap_B' }, { vorlage: 'kit_ap', slot: 'slot_ap_K' },
        { vorlage: 'kit_notebook', slot: 'slot_ws_B3' }, { vorlage: 'kit_notebook', slot: 'slot_ws_K1' }],
      kabel: [...BUERO_KABEL, { from: 'wc1/psu', to: 'pdu2/05', item: 'strom-c13-2.0' }, { from: 'wc1/01', to: 'sw1/19', item: 'patch-cat6-2.0-gruen' },
        { from: 'pp1/21', to: 'sw1/21', item: 'patch-cat6-0.5-blau' }, { from: 'pp1/22', to: 'sw1/22', item: 'patch-cat6-0.5-blau' },
        { from: 'rt1/01', to: 'isp1/01', item: 'patch-cat6-2.0-gruen' }, { from: 'rt1/03', to: 'sw1/23', item: 'patch-cat6-1.0-gelb' }],
      konfig: [...BUERO_KONFIG, ...BUERO_START('nb1', 'nb2'),
        { action: 'cli', device: 'sw1', lines: ['enable', 'configure terminal', 'vlan 30', 'name GAESTE', 'exit', 'interface port23', 'switchport access vlan 30', 'end'] },
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'interface eth0', 'ip address 203.0.113.2 255.255.255.252', 'ip nat outside', 'no shutdown', 'exit',
          'interface eth1', 'ip nat inside', 'exit', 'interface eth2', 'ip address 192.168.30.1 255.255.255.0', 'ip nat inside', 'no shutdown', 'exit',
          'ip route 0.0.0.0 0.0.0.0 203.0.113.1', ...DHCP_BUERO, 'ip dhcp pool BUERO', 'option 43 ip 192.168.10.5', 'exit',
          'ip dhcp excluded-address 192.168.30.1 192.168.30.99', 'ip dhcp pool GAESTE', 'network 192.168.30.0 255.255.255.0', 'default-router 192.168.30.1', 'exit',
          'ip access-list extended GAESTE', 'deny ip 192.168.30.0 0.0.0.255 192.168.10.0 0.0.0.255', 'permit ip any any', 'exit',
          'interface eth2', 'ip access-group GAESTE in', 'end'] },
        { action: 'set_ip', device: 'wc1', ip: '192.168.10.5', mask: '255.255.255.0', gateway: '192.168.10.1' },
        { action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Büro', password: 'Sommer2026!', vlan: 1, band: 'both' }] },
        ...['nb1', 'nb2'].map((device) => ({ action: 'set_ip', device, dhcp: true })),
        { action: 'wifi', device: 'nb1', ssid: 'leyoNET-Büro', password: 'Sommer2026!' }],
      ziele: [
        { id: 'g1', typ: 'wlan', device: 'nb2', ssid: 'leyoNET-Gäste', text: 'Das Gast-Notebook NB2 (K1) ist im WLAN «leyoNET-Gäste»' },
        { id: 'g2', typ: 'core', text: '… mit einer Adresse aus dem Gästenetz 192.168.30.0/24', requires: 'g1', check: { type: 'inNetwork', device: 'nb2', network: '192.168.30.0/24' } },
        { id: 'g3', typ: 'core', text: 'Gäste kommen ins Internet (198.51.100.10)', requires: 'g2', check: { type: 'http', from: 'nb2', url: 'http://198.51.100.10/' } },
        { id: 'g4', typ: 'core', text: 'Gäste erreichen das Intranet NICHT (kein Ping an 192.168.10.80)', requires: 'g3', check: { type: 'noPing', from: 'nb2', to: '192.168.10.80' } },
        { id: 'g5', typ: 'core', text: 'Das Büro-WLAN läuft weiter (NB1 öffnet das Intranet)', requires: 'g4', check: { type: 'http', from: 'nb1', url: 'http://192.168.10.80/' } },
      ],
    },
  },
  {
    // Plan v17 K3: Netzueberwachung 1 - LLDP (IEEE 802.1AB): Nachbarn statt veralteter Doku
    id: 'L36', tags: ['NMS', 'LLDP', 'Konsole'], title: 'Level 36 - NMS: Wer hängt wo? (LLDP)',
    text: 'Ein Dienstleister hat letzte Nacht im Rack 8 umgebaut – die Dokumentation stimmt nicht mehr. Statt jedes Kabel von Hand zu verfolgen, '
      + 'fragen die Netzgeräte ihre Nachbarn: Mit LLDP schickt jedes Gerät regelmässig seinen Namen und den Port, an dem das Kabel steckt. '
      + 'Über die KVM an SW1, SW2 und RT1: enable, configure terminal, lldp run. Dann zeigt show lldp neighbors, wer an welchem Port hängt.',
    scenario: {
      id: 'L36-lldp', modus: 'katalog', budget: 50, hardware_katalog: KATALOG, inventar: {},
      ...NMS_RZ,
      ziele: [
        { id: 'g1', typ: 'core', text: 'SW1 sieht SW2 als LLDP-Nachbarn', check: { type: 'lldpNeighbor', device: 'sw1', neighbor: 'sw2' } },
        { id: 'g2', typ: 'core', text: 'SW1 sieht RT1 als LLDP-Nachbarn', check: { type: 'lldpNeighbor', device: 'sw1', neighbor: 'rt1' } },
        { id: 'g3', typ: 'core', text: 'RT1 sieht SW1 als LLDP-Nachbarn', check: { type: 'lldpNeighbor', device: 'rt1', neighbor: 'sw1' } },
      ],
    },
  },
  {
    // Plan v17 K3: Netzueberwachung 2 - IP SLA am Router, Kennzahlen (Pull) und Alarm auf dem Wandbildschirm
    id: 'L37', tags: ['NMS', 'IP SLA', 'Kennzahlen', 'Alarm'], title: 'Level 37 - NMS: Verfügbarkeit und Alarme',
    text: 'Die Kunden wollen wissen, ob der Shop wirklich immer läuft. RT1 misst die Verfügbarkeit: ip sla 1 icmp-echo 192.168.1.81 (SRV2), '
      + 'prüfen mit show ip sla. SRV3 (192.168.1.82) sammelt Kennzahlen: An SRV1 und SRV2 im Reiter «Dienste» «Kennzahlen anbieten» einschalten, '
      + 'an SRV3 den Metrik-Server mit den Zielen 192.168.1.80 und 192.168.1.81 und dem Alarm «Ziel nicht erreichbar» einrichten. '
      + 'Der Wandbildschirm zeigt die Überwachung. Zum Test das Kabel von SRV2 ziehen: Der Alarm muss rot erscheinen – dann wieder einstecken.',
    scenario: {
      id: 'L37-sla', modus: 'katalog', budget: 50, hardware_katalog: KATALOG, inventar: {},
      ...NMS_RZ,
      ziele: [
        { id: 'g1', typ: 'core', text: 'RT1 misst SRV2 per IP SLA als erreichbar', check: { type: 'slaOk', device: 'rt1', target: 'srv2' } },
        { id: 'g2', typ: 'metrics', server: 'srv3', targets: ['192.168.1.80', '192.168.1.81'], text: 'SRV3 holt die Kennzahlen von SRV1 und SRV2' },
        { id: 'g3', typ: 'alarm', server: 'srv3', text: 'Alarm «Ziel nicht erreichbar» ausgelöst und wieder behoben', requires: 'g2' },
      ],
    },
  },
  {
    // Plan v17 K3: Netzueberwachung 3 - Port-Mirroring (SPAN) zum Mitschneiden, Streaming-Telemetrie, NETCONF
    id: 'L38', tags: ['NMS', 'SPAN', 'Telemetrie', 'NETCONF'], title: 'Level 38 - NMS: Mitschneiden und Telemetrie',
    text: 'Der Shop auf SRV2 ist manchmal langsam. Ein Analyse-Notebook (NB2, Port 12) soll den Verkehr von SRV2 mitschneiden, ohne dass jemand umsteckt: '
      + 'An SW1 eine SPAN-Sitzung, monitor session 1 source interface port2 und monitor session 1 destination interface port12. '
      + 'Ausserdem soll RT1 seinen Zustand von sich aus melden (Streaming-Telemetrie statt Abfrage): an SRV3 im Reiter «Dienste» den Telemetrie-Collector einschalten, '
      + 'an RT1 telemetry destination 192.168.1.82 tls. Und für die Automatisierung braucht RT1 eine Programmierschnittstelle: netconf-yang.',
    scenario: {
      id: 'L38-span', modus: 'katalog', budget: 50, hardware_katalog: KATALOG, inventar: {},
      ...NMS_RZ,
      aufbau: [...NMS_RZ.aufbau, { vorlage: 'kit_notebook', slot: 'slot_nb_2' }],
      kabel: [...NMS_RZ.kabel, { from: 'nb2/01', to: 'sw1/12', item: 'patch-cat6-5.0-grau' }],
      konfig: [...NMS_RZ.konfig, { action: 'power', device: 'nb2', on: true }, { action: 'set_ip', device: 'nb2', ip: '192.168.1.11', mask: '255.255.255.0', gateway: '' }],
      ziele: [
        { id: 'g1', typ: 'core', text: 'NB2 schneidet am Spiegelport den Verkehr von SRV2 mit (SPAN)', check: { type: 'mirror', device: 'sw1', source: 'srv2', analyzer: 'nb2' } },
        { id: 'g2', typ: 'core', text: 'RT1 streamt Telemetrie an SRV3', check: { type: 'telemetrySubscribed', device: 'rt1', collector: 'srv3' } },
        { id: 'g3', typ: 'core', text: 'RT1 bietet NETCONF (Konfiguration per API)', check: { type: 'netconfEnabled', device: 'rt1' } },
      ],
    },
  },
  {
    // Plan v17 K4: Portzugang 802.1X mit RADIUS - nur angemeldete Geraete kommen an der Datendose ins Netz
    id: 'L39', tags: ['Büro', '802.1X', 'RADIUS', 'Sicherheit'], title: 'Level 39 - Büro: Portzugang mit 802.1X',
    text: 'Gestern hat ein Besucher sein Notebook im Besprechungsraum in die Dose K-01 gesteckt – und war sofort im Firmennetz. Ab heute kommt nur noch ins Netz, '
      + 'wer sich anmeldet. SRV1 (192.168.10.80) wird RADIUS-Server: im Reiter «Dienste» das Geheimnis «Rz-Geheim26» und die Benutzer b1:Bern-2026, b2:Thun-2026 und b3:Biel-2026 eintragen. '
      + 'PC1 (B1) und das Notebook an B2 haben ihre Anmeldung schon; am Notebook NB2 (B3) im Reiter «Netzwerk» Benutzer b3 und Passwort Biel-2026 eintragen. '
      + 'An SW1 (Adresse 192.168.10.2): radius-server host 192.168.10.80 key Rz-Geheim26, dot1x system-auth-control, und an den Ports der Dosen '
      + '(port1, port3, port5, port23): dot1x port-control auto. Nicht an Port 20 (Server) und 24 (Router)!',
    scenario: {
      id: 'L39-dot1x', modus: 'katalog', budget: 50, hardware_katalog: KATALOG, buero: true, gebaeude: { panel: 'pp1' }, inventar: {},
      aufbau: [...BUERO_RACK, ...BUERO_PLAETZE, { vorlage: 'kit_notebook', slot: 'slot_ws_K1' }],
      kabel: [...BUERO_KABEL, ...BUERO_PATCH, { from: 'nb3/01', to: 'wd23/01', item: 'patch-cat6-3.0-grau' }, { from: 'pp1/23', to: 'sw1/23', item: 'patch-cat6-0.5-blau' }],
      konfig: [...BUERO_KONFIG, ...BUERO_START('nb1', 'nb2', 'nb3'),
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', ...DHCP_BUERO, 'end'] },
        { action: 'cli', device: 'sw1', lines: ['enable', 'configure terminal', 'interface vlan 1', 'ip address 192.168.10.2 255.255.255.0', 'no shutdown', 'end'] },
        ...['pc1', 'nb1', 'nb2', 'nb3'].map((device) => ({ action: 'set_ip', device, dhcp: true })),
        { action: 'dot1x_login', device: 'pc1', user: 'b1', pass: 'Bern-2026' }, { action: 'dot1x_login', device: 'nb1', user: 'b2', pass: 'Thun-2026' }],
      ziele: [
        { id: 'g1', typ: 'core', text: 'PC1 (B1) ist per 802.1X angemeldet', check: { type: 'dot1x', device: 'pc1' } },
        { id: 'g2', typ: 'core', text: 'Das Notebook an B2 ist per 802.1X angemeldet', check: { type: 'dot1x', device: 'nb1' } },
        { id: 'g3', typ: 'core', text: 'NB2 (B3) ist per 802.1X angemeldet', check: { type: 'dot1x', device: 'nb2' } },
        { id: 'g4', typ: 'core', text: 'Das Notebook des Besuchers (K1) kommt nicht mehr ins Netz (kein Ping an 192.168.10.80)', requires: 'g1', check: { type: 'noPing', from: 'nb3', to: '192.168.10.80' } },
        { id: 'g5', typ: 'core', text: 'PC1 erreicht das Intranet weiterhin', requires: 'g1', check: { type: 'http', from: 'pc1', url: 'http://192.168.10.80/' } },
      ],
    },
  },
  {
    // Plan v17 K5: weitere Endgeraete - Netzwerkdrucker (Kabel), Tablet (WLAN), Raum-Display (Kabel, zeigt eine Intranetseite)
    id: 'L40', tags: ['Büro', 'Drucker', 'Tablet', 'WLAN', 'Raum-Display'], title: 'Level 40 - Büro: Drucker, Tablet und Raum-Display',
    text: 'Das Büro bekommt drei neue Geräte. Kaufe einen Multifunktionsdrucker und stelle ihn auf den Druckerplatz im Grossraumbüro (Sideboard am Fenster); '
      + 'das Kabel geht in die Dose B-07 daneben, die im Serverraum auf PP1 Port 07 liegt. Kaufe ein Raum-Display und montiere es im Besprechungsraum an der Wand '
      + 'links vom grossen Bildschirm; Kabel in die Dose K-04 (PP1 Port 12). Im Rack beide Panel-Ports auf SW1 patchen (gleiche Nummer). Drucker und Display holen ihre Adresse per DHCP. '
      + 'Am Raum-Display im Reiter «Anzeige» die Seite 192.168.10.80/raum.html einstellen. Dann ein Tablet auf den Besprechungstisch stellen und ins WLAN «leyoNET-Büro» '
      + '(Schlüssel «Sommer2026!») bringen. Zum Schluss je eine Testseite drucken: vom PC1 (Platz B1, Reiter «Drucken») und vom Tablet.',
    scenario: {
      id: 'L40-endgeraete', modus: 'katalog', budget: 2000, hardware_katalog: KATALOG, buero: true,
      gebaeude: { panel: 'pp1', dosen: { 'B-01': 1, 'B-07': 7, 'K-04': 12 }, ap: { K: 22 } }, inventar: {},
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42, etikett: 'PP1 Gebäude' },
        { vorlage: 'kit_poeswitch', rack: 'rack_8', u: 41, strom: false, item: 'poe-switch-24', etikett: 'SW1' }, { vorlage: 'kit_router', rack: 'rack_8', u: 39, strom: false },
        { vorlage: 'kit_server', rack: 'rack_8', u: 37, strom: false }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 35, strom: false },
        { vorlage: 'kit_wlc', rack: 'rack_8', u: 33, strom: false }, { vorlage: 'kit_ap', slot: 'slot_ap_K' },
        { vorlage: 'kit_desktop_pc', slot: 'slot_ws_B1' }],
      kabel: [...BUERO_KABEL, { from: 'wc1/psu', to: 'pdu2/05', item: 'strom-c13-2.0' }, { from: 'wc1/01', to: 'sw1/19', item: 'patch-cat6-2.0-gruen' },
        { from: 'pp1/22', to: 'sw1/22', item: 'patch-cat6-0.5-blau' }, { from: 'pc1/01', to: 'wd1/01', item: 'patch-cat6-3.0-grau' }, { from: 'pp1/01', to: 'sw1/01', item: 'patch-cat6-0.5-blau' }],
      konfig: [...BUERO_KONFIG,
        { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/raum.html', content: '<h1>Besprechung</h1><p>frei – nächste Buchung 14:00</p>' } },
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', ...DHCP_BUERO, 'ip dhcp pool BUERO', 'option 43 ip 192.168.10.5', 'end'] },
        { action: 'set_ip', device: 'wc1', ip: '192.168.10.5', mask: '255.255.255.0', gateway: '192.168.10.1' },
        { action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Büro', password: 'Sommer2026!', vlan: 1, band: 'both' }] },
        { action: 'set_ip', device: 'pc1', dhcp: true }],
      ziele: [
        { id: 'g1', typ: 'core', text: 'Der Drucker hat eine Adresse aus dem Büronetz', check: { type: 'dhcpLease', device: 'pr1' } },
        { id: 'g2', typ: 'printed', printer: 'pr1', from: 'pc1', text: 'PC1 hat eine Testseite gedruckt', requires: 'g1' },
        { id: 'g3', typ: 'panel', device: 'dp1', text: 'Das Raum-Display zeigt die Belegung (192.168.10.80/raum.html)' },
        { id: 'g4', typ: 'wlan', device: 'tb1', ssid: 'leyoNET-Büro', text: 'Das Tablet ist im WLAN «leyoNET-Büro»' },
        { id: 'g5', typ: 'printed', printer: 'pr1', from: 'tb1', text: 'Das Tablet hat eine Testseite gedruckt', requires: 'g4' },
      ],
    },
  },
  {
    // Plan v17 K6: Fehlersuche mit dem Oszilloskop - drei Port-Defekte im laufenden Betrieb (K1), Leitung messen statt raten
    id: 'L41', tags: ['Oszilloskop', 'Signal', 'Port-Defekte', 'Betrieb', 'Fehlersuche'], title: 'Level 41 - Messen: Signal mit dem Oszilloskop',
    text: 'Im Rechenzentrum laufen Load Balancer SRV1 und die Webserver SRV2/SRV3. Heute melden sich nacheinander drei Störungen, bei denen Kabel und Strom stecken '
      + 'und die Link-LED trotzdem leuchtet. Statt Kabel auf Verdacht zu tauschen: Oszilloskop kaufen (Shop, Sicherheit), in die Hand nehmen und E auf den Switch-Port. '
      + 'Ein geschlossenes Auge heisst kaputte Buchse (CRC), ein abbrechendes Signal ein Wackelkontakt, ein offenes Auge mit Hinweis auf Duplex ein Einstellungsfehler. '
      + 'Defekte Buchsen meidest du, indem du die Gegenstelle auf einen freien Port umsteckst; den Duplex-Konflikt löst du an der Konsole von SW1 (interface …, duplex auto). '
      + 'Gemessen wird, solange der Defekt besteht.',
    scenario: {
      id: 'L41-oszi', modus: 'katalog', budget: 1100, hardware_katalog: KATALOG, inventar: { 'konsolkabel-usb-3.0': 1, 'patch-cat6-2.0-gruen': 2 },
      ...BETRIEB_RZ,
      betrieb: { takt_s: 15, stoerung_alle: 0, dienste: DIENSTE,
        vorfaelle: [{ tick: 4, kind: 'port_crc', target: 'sw1/02' }, { tick: 8, kind: 'port_flap', target: 'sw1/03' }, { tick: 12, kind: 'port_duplex', target: 'sw1/01' }] },
      ziele: [
        { id: 'g1', typ: 'gemessen', min: 2, text: 'Mit dem Oszilloskop an mindestens zwei defekten Ports gemessen' },
        { id: 'g2', typ: 'tickets', kind: 'port_crc', min: 1, text: 'Ticket gelöst: CRC-Fehler (kaputte Buchse umgangen)' },
        { id: 'g3', typ: 'tickets', kind: 'port_flap', min: 1, text: 'Ticket gelöst: flackernder Link' },
        { id: 'g4', typ: 'tickets', kind: 'port_duplex', min: 1, text: 'Ticket gelöst: Duplex-Konflikt an der Konsole behoben' },
        { id: 'g5', typ: 'core', text: 'Shop wieder online über den Load Balancer', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.80/' } },
      ],
    },
  },
  {
    // Nachtsitzung 2026-12-23 (leyoNET 1.23): HTTPS mit eigener Zertifizierungsstelle - CA, Zertifikat, Trust Store, Schloss im Browser
    id: 'L42', tags: ['HTTPS', 'Zertifikate', 'CA', 'Sicherheit'], title: 'Level 42 - HTTPS mit eigener Zertifizierungsstelle',
    text: 'Das Intranet auf SRV1 (192.168.1.80) läuft nur über http – Passwörter gingen im Klartext durchs Netz. Mach daraus https: '
      + 'SRV2 wird die Zertifizierungsstelle der Firma (Server-Fenster → Zertifikate → CA einschalten) und stellt ein Zertifikat für 192.168.1.80 aus, '
      + 'installiert auf SRV1. Ruf auf NB1 https://192.168.1.80/ auf: Der Browser warnt, weil er der neuen CA noch nicht vertraut. '
      + 'Trag die CA im Notebook unter «Zertifikate» als vertrauenswürdig ein – dann erscheint das Schloss 🔒. Achtung: Der Name im Zertifikat muss zur Adresse passen.',
    scenario: {
      id: 'L42-https', modus: 'katalog', budget: 300, hardware_katalog: KATALOG, inventar: {},
      aufbau: BETRIEB_RZ.aufbau, kabel: BETRIEB_RZ.kabel,
      konfig: [
        { action: 'power', device: 'nb1', on: true },
        ...[['nb1', 10], ['srv1', 80], ['srv2', 81], ['srv3', 82]].map(([device, x]) => ({ action: 'set_ip', device, ip: `192.168.1.${x}`, mask: '255.255.255.0', gateway: '' })),
        { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Intranet der Shop AG</h1><p>Anmeldung für Mitarbeitende</p><form><input placeholder="Benutzer"> <input type="password" placeholder="Passwort"></form>' } },
      ],
      ziele: [
        { id: 'g1', typ: 'core', text: 'SRV2 ist Zertifizierungsstelle und hat ein Zertifikat für 192.168.1.80 ausgestellt', check: { type: 'certIssued', ca: 'srv2', subject: '192.168.1.80' } },
        { id: 'g2', typ: 'core', text: 'NB1 öffnet https://192.168.1.80/ mit Schloss (Zertifikat installiert und vertraut)', check: { type: 'http', from: 'nb1', url: 'https://192.168.1.80/' } },
      ],
    },
  },
  {
    // Nachtsitzung 2026-12-24 (leyoNET 1.23): WLAN-Sicherheit - WPA3-Enterprise mit RADIUS statt gemeinsamem Schluessel
    id: 'L43', tags: ['Büro', 'WLAN', 'WPA3', '802.1X', 'RADIUS', 'Sicherheit'], title: 'Level 43 - Firmen-WLAN mit eigener Anmeldung (WPA3-Enterprise)',
    text: 'Der WLAN-Schlüssel «Sommer2026!» hängt seit Monaten am Kühlschrank – und eine ausgetretene Mitarbeiterin kennt ihn auch. '
      + 'Ab heute meldet sich jede Person mit eigenem Benutzer an: Auf SRV1 (192.168.10.80) den RADIUS-Server einschalten (Server → Sicherheit, Geheimnis frei wählbar) '
      + 'und zwei Benutzer anlegen, z.B. anna:Blau-Turm-7 und ben:Gelb-Fluss-3. Dann am WLAN-Controller WC1 das Profil BUERO auf WPA3-Enterprise stellen, RADIUS-Server 192.168.10.80. '
      + 'Danach verlieren alle Geräte das WLAN: NB1 meldet sich im WLAN-Reiter mit anna an, NB2 mit ben.',
    scenario: {
      id: 'L43-wlan-enterprise', modus: 'katalog', budget: 0, hardware_katalog: KATALOG, buero: true, gebaeude: { panel: 'pp1', ap: { B: 21, K: 22 } },
      inventar: {},
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42, etikett: 'PP1 Gebäude' },
        { vorlage: 'kit_poeswitch', rack: 'rack_8', u: 41, strom: false, item: 'poe-switch-24', etikett: 'SW1' }, { vorlage: 'kit_router', rack: 'rack_8', u: 39, strom: false },
        { vorlage: 'kit_server', rack: 'rack_8', u: 37, strom: false }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 35, strom: false },
        { vorlage: 'kit_wlc', rack: 'rack_8', u: 33, strom: false },
        { vorlage: 'kit_ap', slot: 'slot_ap_B' }, { vorlage: 'kit_ap', slot: 'slot_ap_K' },
        { vorlage: 'kit_notebook', slot: 'slot_ws_B3' }, { vorlage: 'kit_notebook', slot: 'slot_ws_K1' }],
      kabel: [...BUERO_KABEL, { from: 'wc1/psu', to: 'pdu2/05', item: 'strom-c13-2.0' }, { from: 'wc1/01', to: 'sw1/19', item: 'patch-cat6-2.0-gruen' },
        { from: 'pp1/21', to: 'sw1/21', item: 'patch-cat6-0.5-blau' }, { from: 'pp1/22', to: 'sw1/22', item: 'patch-cat6-0.5-blau' }],
      konfig: [...BUERO_KONFIG, ...BUERO_START('nb1', 'nb2'),
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', ...DHCP_BUERO, 'ip dhcp pool BUERO', 'option 43 ip 192.168.10.5', 'end'] },
        { action: 'set_ip', device: 'wc1', ip: '192.168.10.5', mask: '255.255.255.0', gateway: '192.168.10.1' },
        { action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Büro', password: 'Sommer2026!', vlan: 1, band: 'both' }] },
        ...['nb1', 'nb2'].map((device) => ({ action: 'set_ip', device, dhcp: true })),
        ...['nb1', 'nb2'].map((device) => ({ action: 'wifi', device, ssid: 'leyoNET-Büro', password: 'Sommer2026!' }))],
      ziele: [
        { id: 'g1', typ: 'core', text: 'Das Büro-WLAN «leyoNET-Büro» verlangt WPA3-Enterprise (eigene Anmeldung statt Schlüssel)', check: { type: 'wlanSecurity', ssid: 'leyoNET-Büro', security: 'wpa3-enterprise' } },
        { id: 'g2', typ: 'core', text: 'NB1 ist mit eigener Anmeldung im Büro-WLAN', requires: 'g1', check: { type: 'wlanJoined', device: 'nb1', ssid: 'leyoNET-Büro' } },
        { id: 'g3', typ: 'core', text: 'NB2 ist mit eigener Anmeldung im Büro-WLAN', requires: 'g1', check: { type: 'wlanJoined', device: 'nb2', ssid: 'leyoNET-Büro' } },
        { id: 'g4', typ: 'core', text: 'NB1 öffnet das Intranet über das WLAN', requires: 'g2', check: { type: 'http', from: 'nb1', url: 'http://192.168.10.80/' } },
      ],
    },
  },
  {
    // Nachtsitzung 2026-12-24 (leyoNET 1.24): Bluetooth - Gast druckt ohne Netzzugang (Koppeln mit PIN, Reichweite, BPP/OBEX)
    id: 'L44', tags: ['Büro', 'Bluetooth', 'Drucker', 'Gäste', 'Funk'], title: 'Level 44 - Drucken ohne Netz: Bluetooth',
    text: 'Im Besprechungsraum sitzt ein Gast mit seinem Notebook NB2 (Platz K1). Ins Firmennetz darf er nicht – drucken soll er trotzdem. '
      + 'Bluetooth verbindet zwei Geräte direkt, ganz ohne Netz: Am Drucker PR1 (Grossraumbüro, am Fenster) im Reiter «Bluetooth» einschalten – das Display zeigt die PIN. '
      + 'Auf NB2 Bluetooth einschalten, den Drucker in der Liste wählen, mit der PIN koppeln und im Reiter «Drucken» über Bluetooth drucken. '
      + 'Dann schickt der Gast seine Präsentation per Bluetooth an NB1 (Platz B3): Auch NB1 muss Bluetooth einschalten und gekoppelt sein. Achtung: Bluetooth reicht nur etwa 7 m.',
    scenario: {
      id: 'L44-bluetooth', modus: 'katalog', budget: 0, hardware_katalog: KATALOG, buero: true, inventar: {},
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42, etikett: 'PP1 Gebäude' },
        { vorlage: 'kit_poeswitch', rack: 'rack_8', u: 41, strom: false, item: 'poe-switch-24', etikett: 'SW1' }, { vorlage: 'kit_router', rack: 'rack_8', u: 39, strom: false },
        { vorlage: 'kit_server', rack: 'rack_8', u: 37, strom: false }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 35, strom: false },
        { vorlage: 'kit_printer', slot: 'slot_printer_B' }, { vorlage: 'kit_notebook', slot: 'slot_ws_B3' }, { vorlage: 'kit_notebook', slot: 'slot_ws_K1' }],
      kabel: [...BUERO_KABEL],
      konfig: [...BUERO_KONFIG, ...BUERO_START('nb1', 'nb2'), { action: 'bt', device: 'pr1', on: false, pin: '4711' }],
      ziele: [
        { id: 'g1', typ: 'core', text: 'Drucker PR1 ist per Bluetooth mit einem Gerät verbunden (gekoppelt, in Reichweite)', check: { type: 'btPiconet', device: 'pr1', min: 1 } },
        { id: 'g2', typ: 'printed', printer: 'pr1', from: 'nb2', via: 'bluetooth', text: 'Der Gast (NB2) hat über Bluetooth gedruckt', requires: 'g1' },
        { id: 'g3', typ: 'core', text: 'NB2 kann NB1 per Bluetooth eine Datei schicken', check: { type: 'btFile', from: 'nb2', to: 'nb1' } },
        { id: 'g4', typ: 'core', text: 'NB2 bleibt trotzdem draussen: kein Ping ins Firmennetz (192.168.10.80)', requires: 'g2', check: { type: 'noPing', from: 'nb2', to: '192.168.10.80' } },
      ],
    },
  },
  {
    // Nachtsitzung 2026-12-24 (leyoNET 1.23): Verschluesseltes DNS - DoH/DoT mit Server-Zertifikat der eigenen CA
    id: 'L45', tags: ['DNS', 'DoH', 'DoT', 'Zertifikate', 'Datenschutz'], title: 'Level 45 - Verschlüsseltes DNS (DoH und DoT)',
    text: 'Der DNS-Server SRV3 (192.168.1.82) beantwortet Anfragen im Klartext: Wer im Netz mithört, sieht jeden Namen, den ein Notebook nachschlägt. '
      + 'Teste zuerst im Terminal von NB1: nslookup intranet.shop.example 192.168.1.82 – klappt, aber unverschlüsselt. '
      + 'Schalte auf SRV3 im Reiter «DNS» DNS over HTTPS und DNS over TLS ein und prüfe im Terminal: doh 192.168.1.82 intranet.shop.example (und dot …). '
      + 'Ohne Zertifikat ist die Verbindung zwar verschlüsselt, aber NB1 weiss nicht, ob wirklich SRV3 antwortet – ein Angreifer könnte sich dazwischenschalten. '
      + 'Die Firmen-CA läuft schon auf SRV2, und NB1 vertraut ihr: Stelle dort ein Zertifikat für 192.168.1.82 aus und installiere es auf SRV3. Danach meldet doh «Verbindung ist sicher».',
    scenario: {
      id: 'L45-doh', modus: 'katalog', budget: 0, hardware_katalog: KATALOG, inventar: {},
      aufbau: BETRIEB_RZ.aufbau, kabel: BETRIEB_RZ.kabel,
      konfig: [
        { action: 'power', device: 'nb1', on: true },
        ...[['nb1', 10], ['srv1', 80], ['srv2', 81], ['srv3', 82]].map(([device, x]) => ({ action: 'set_ip', device, ip: `192.168.1.${x}`, mask: '255.255.255.0', gateway: '' })),
        { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Intranet der Shop AG</h1>' } },
        { action: 'server_dns', device: 'srv3', enabled: true },
        { action: 'server_dns', device: 'srv3', add: { name: 'intranet.shop.example', type: 'A', value: '192.168.1.80' } },
        { action: 'server_ca', device: 'srv2', on: true },
        { action: 'ca_trust', device: 'nb1', ca: 'srv2', trust: true },
      ],
      ziele: [
        { id: 'g1', typ: 'core', text: 'NB1 löst intranet.shop.example verschlüsselt über DoH bei SRV3 auf', check: { type: 'secureDns', from: 'nb1', server: 'srv3', name: 'intranet.shop.example', protocol: 'doh' } },
        { id: 'g2', typ: 'core', text: '… und auch über DoT (TLS auf Port 853)', check: { type: 'secureDns', from: 'nb1', server: 'srv3', name: 'intranet.shop.example', protocol: 'dot' } },
        { id: 'g3', typ: 'core', text: 'SRV3 weist sich mit einem Zertifikat der Firmen-CA aus (192.168.1.82)', check: { type: 'certIssued', ca: 'srv2', subject: '192.168.1.82' } },
      ],
    },
  },
  {
    // Nachtsitzung 2026-12-24 (leyoNET 1.23): Reverse Proxy - ein Eingang, Weiterleitung nach Pfad, TLS-Terminierung am Proxy
    id: 'L46', tags: ['Reverse Proxy', 'HTTPS', 'Webserver', 'Zertifikate'], title: 'Level 46 - Reverse Proxy: ein Eingang für zwei Kunden',
    text: 'Die Shop AG (Webserver SRV2, Seite /shop.html) und die Praxis Meier (SRV3, Seite /praxis.html) sollen beide unter einer einzigen Adresse erreichbar sein: 192.168.1.80. '
      + 'Mach SRV1 zum Reverse Proxy (Server-Fenster → «Reverse Proxy»): Pfad /shop geht an 192.168.1.81, Pfad /praxis an 192.168.1.82. '
      + 'Teste auf NB1: http://192.168.1.80/shop.html und …/praxis.html. Danach soll alles verschlüsselt laufen – aber nur einmal, am Eingang: '
      + 'Die Firmen-CA auf SRV3 stellt ein Zertifikat für 192.168.1.80 aus, installiert auf SRV1 (NB1 vertraut der CA schon). Die Webserver dahinter bleiben bei http.',
    scenario: {
      id: 'L46-proxy', modus: 'katalog', budget: 0, hardware_katalog: KATALOG, inventar: {},
      aufbau: BETRIEB_RZ.aufbau, kabel: BETRIEB_RZ.kabel,
      konfig: [
        { action: 'power', device: 'nb1', on: true },
        ...[['nb1', 10], ['srv1', 80], ['srv2', 81], ['srv3', 82]].map(([device, x]) => ({ action: 'set_ip', device, ip: `192.168.1.${x}`, mask: '255.255.255.0', gateway: '' })),
        { action: 'server_web', device: 'srv2', enabled: true, file: { path: '/shop.html', content: '<h1>Shop AG</h1><p>Willkommen im Shop</p>' } },
        { action: 'server_web', device: 'srv3', enabled: true, file: { path: '/praxis.html', content: '<h1>Praxis Meier</h1><p>Termine online buchen</p>' } },
        { action: 'server_ca', device: 'srv3', on: true },
        { action: 'ca_trust', device: 'nb1', ca: 'srv3', trust: true },
      ],
      ziele: [
        { id: 'g1', typ: 'core', text: 'NB1 öffnet den Shop über den Proxy: http://192.168.1.80/shop.html', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.80/shop.html' } },
        { id: 'g2', typ: 'core', text: 'NB1 öffnet die Praxis über den Proxy: http://192.168.1.80/praxis.html', check: { type: 'http', from: 'nb1', url: 'http://192.168.1.80/praxis.html' } },
        { id: 'g3', typ: 'core', text: 'Beide auch verschlüsselt: https://192.168.1.80/shop.html mit Schloss', requires: 'g1', check: { type: 'http', from: 'nb1', url: 'https://192.168.1.80/shop.html' } },
        { id: 'g4', typ: 'core', text: '… und https://192.168.1.80/praxis.html', requires: 'g2', check: { type: 'http', from: 'nb1', url: 'https://192.168.1.80/praxis.html' } },
      ],
    },
  },
  {
    // leyoNET 1.23: Remote-Access-VPN (IKEv2/EAP) - Einwahl am Router-Fenster, VPN-Client auf dem Notebook
    id: 'L47', tags: ['VPN', 'Internet', 'Router', 'Homeoffice'], title: 'Level 47 - VPN-Einwahl: von unterwegs ins Firmennetz',
    text: 'Mika arbeitet heute auswärts: Sein Notebook NB2 hängt am zweiten Anschluss des Providers (LAN2) – das steht für «irgendwo im Internet». '
      + 'Das Intranet auf SRV1 (192.168.1.80) soll er trotzdem öffnen können, aber nur verschlüsselt und mit Anmeldung. '
      + 'RT1 im Rack anvisieren und benutzen (Weboberfläche des Routers) → «VPN-Einwahl»: Adressbereich für die Clients 10.0.9.0/24, geschütztes Netz 192.168.1.0/24, '
      + 'ein Zugang für Benutzer mika. Dann auf NB2, Reiter «VPN»: Gateway = öffentliche Adresse von RT1 (203.0.113.2), Benutzer und Passwort, «Verbinden». '
      + 'Ohne VPN kommt NB2 nicht hinein – private Adressen werden im Internet nicht geroutet.',
    scenario: {
      id: 'L47-ravpn', modus: 'katalog', budget: 0, hardware_katalog: KATALOG, inventar: {},
      aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_isp', rack: 'rack_8', u: 30 }, { vorlage: 'kit_router', rack: 'rack_8', u: 31 },
        { vorlage: 'kit_switch', rack: 'rack_8', u: 33 }, { vorlage: 'kit_server', rack: 'rack_8', u: 35 },
        { vorlage: 'kit_notebook', slot: 'slot_nb_1' }, { vorlage: 'kit_notebook', slot: 'slot_nb_2' }],
      kabel: [{ from: 'rt1/01', to: 'isp1/01', item: 'patch-cat6-1.0-gelb' }, { from: 'rt1/02', to: 'sw1/01', item: 'patch-cat6-1.0-gelb' },
        { from: 'srv1/01', to: 'sw1/02', item: 'patch-cat6-2.0-gruen' }, { from: 'nb1/01', to: 'sw1/10', item: 'patch-cat6-5.0-grau' },
        { from: 'nb2/01', to: 'isp1/02', item: 'patch-cat6-5.0-grau' }],
      konfig: [
        { action: 'power', device: 'nb1', on: true }, { action: 'power', device: 'nb2', on: true },
        { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'hostname RT1', 'interface eth0', 'ip address 203.0.113.2 255.255.255.252', 'no shutdown',
          'interface eth1', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'exit', 'ip route 0.0.0.0 0.0.0.0 203.0.113.1', 'end'] },
        { action: 'set_ip', device: 'srv1', ip: '192.168.1.80', mask: '255.255.255.0', gateway: '192.168.1.1' },
        { action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' },
        { action: 'set_ip', device: 'nb2', ip: '203.0.113.6', mask: '255.255.255.252', gateway: '203.0.113.5' },
        { action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Intranet</h1><p>Nur für Mitarbeitende</p>' } },
      ],
      ziele: [
        { id: 'g1', typ: 'core', text: 'NB2 erreicht RT1 über das Internet (Ping 203.0.113.2)', check: { type: 'ping', from: 'nb2', to: '203.0.113.2' } },
        { id: 'g2', typ: 'vpn', device: 'nb2', text: 'VPN-Verbindung von NB2 steht (Adresse aus 10.0.9.0/24)' },
        { id: 'g3', typ: 'core', text: 'NB2 öffnet das Intranet durch den Tunnel: http://192.168.1.80/', requires: 'g2', check: { type: 'http', from: 'nb2', url: 'http://192.168.1.80/' } },
      ],
    },
  },
  {
    // 2026-12-24 (leyoNET 1.24): BLE-Sensor - Peripheriegeraet ohne Pairing, eine Verbindung, Reichweite, GATT lesen
    id: 'L48', tags: ['Bluetooth', 'BLE', 'Funk', 'Kühlung'], title: 'Level 48 - BLE: Temperatur im Serverraum messen',
    text: 'Die Kühlung soll überwacht werden, ohne ein einziges Kabel zu ziehen: ein kleiner Temperatursensor mit Bluetooth Low Energy (BLE). '
      + 'Kauf im Shop einen BLE-Sensor und stell ihn auf den Sensorplatz vorne links auf dem Pult. Er sendet sofort seine Kennung (Advertising, die LED blinkt blau). '
      + 'Auf NB1 im Reiter «Bluetooth» unter «Sensoren» verbinden – BLE braucht kein Pairing, aber Reichweite. Dann im Terminal: ble read BS1. '
      + 'Achtung: Ein Sensor hält genau eine Verbindung. Soll NB2 lesen, muss NB1 zuerst trennen.',
    scenario: {
      id: 'L48-ble', modus: 'katalog', budget: 100, hardware_katalog: KATALOG, inventar: {},
      aufbau: [{ vorlage: 'kit_notebook', slot: 'slot_nb_1' }, { vorlage: 'kit_notebook', slot: 'slot_nb_2' }],
      kabel: [],
      konfig: [{ action: 'power', device: 'nb1', on: true }, { action: 'power', device: 'nb2', on: true }],
      ziele: [
        { id: 'g1', typ: 'ble', from: 'nb1', sensor: 'bs1', text: 'NB1 liest den Sensor: ble read BS1 (Temperatur und Batterie)' },
        { id: 'g2', typ: 'ble', from: 'nb2', sensor: 'bs1', requires: 'g1', text: 'Danach liest NB2 den Sensor (NB1 hat vorher getrennt)' },
      ],
    },
  },
  {
    id: 'L49', tags: ['Büro', 'Hausinstallation', 'Elektriker', 'Datendose'], title: 'Level 49 - Neue Datendose am Empfang',
    text: 'Am Empfang im Ostflügel kommt ein zweiter Arbeitsplatz dazu, aber die einzige Doppeldose (E-01/E-02) ist schon vergeben. '
      + 'Öffne den Hausinstallationsplan (Taste P), wähle «Dose setzen» und klicke im Empfang an die Wand mit dem Brüstungskanal: '
      + 'Die neue Doppeldose bekommt die Nummern E-03 und E-04. Plane beide Buchsen auf freie Ports von PP1 im Rack 8, prüfe die Offerte '
      + '(Doppeldose setzen + anschliessen + Kabel + Messung) und beauftrage den Elektriker. Nach der Ausführung das Messprotokoll lesen, '
      + 'Mängel reklamieren und abnehmen.',
    scenario: {
      id: 'L49-neue-dose', modus: 'katalog', budget: 700, hardware_katalog: KATALOG, buero: true, elektriker: true,
      inventar: {},
      aufbau: [...BUERO_RACK],
      kabel: [...BUERO_KABEL],
      konfig: [...BUERO_KONFIG],
      ziele: [
        { id: 'g1', typ: 'haus', ziele: ['E-03', 'E-04'], panel: 'pp1', text: 'Neue Doppeldose E-03/E-04 am Empfang gesetzt, beide Buchsen auf PP1 verkabelt – abgenommen ohne Mängel' },
      ],
    },
  },
  {
    id: 'SB', tags: ['Sandbox', 'Budget ∞'], title: 'Sandbox - einfach drauflos bauen',
    text: 'Unbeschränktes Budget, leerer Raum: kaufe Racks, Switches, Router, Firewalls, Patchpanels, KVM und Notebooks '
      + 'und baue dein eigenes Netz. Keine Ziele - alles, was der leyoNET-Kern kann, funktioniert. ' + BAU,
    sandbox: true,
    scenario: { id: 'SB-sandbox', modus: 'katalog', budget: null, hardware_katalog: KATALOG, inventar: {}, dosen: DOSEN, ziele: [] },
  },
  {
    // Plan v14 C3b: Buerotrakt leer verkabelt - Rack und Patchpanel kaufen, Dosen und AP-Punkte im Hausinstallationsplan
    // planen und vom Elektriker ziehen lassen
    id: 'SBB', tags: ['Sandbox', 'Büro', 'Budget ∞'], title: 'Sandbox - Büro und Hausinstallation',
    text: 'Wie die Sandbox, dazu der ganze Bürotrakt mit Ostflügel - aber noch keine Datendose ist angeschlossen. '
      + 'Rack und Patchpanel kaufen und einbauen, dann im Hausinstallationsplan (Taste P) Dosen und Access-Point-Montagepunkte '
      + 'auf Panel-Ports legen und den Elektriker beauftragen. Messprotokoll prüfen, Fehler reklamieren, abnehmen. ' + BAU,
    sandbox: true,
    scenario: { id: 'SB-buero', modus: 'katalog', budget: null, hardware_katalog: KATALOG, inventar: {}, buero: true, elektriker: true, ziele: [] },
  },
  {
    id: 'DEMO', tags: ['Demo', 'Rechenzentrum'], title: 'Demo - Rechenzentrum',
    text: 'Ein fertig ausgebautes Rechenzentrum: 8 volle Racks mit Patchpanels, Top-of-Rack-Switches und Servern, Netzwerk-Rack '
      + 'mit Core-Switch, PoE-Switch, Firewall, Router, KVM und WLAN-Controller, Intranet auf SRV1. Umsehen, einstecken, '
      + 'ausprobieren - Budget unbeschränkt.',
    sandbox: true,
    scenario: { id: 'DEMO-rz', modus: 'katalog', budget: null, hardware_katalog: KATALOG, inventar: {}, ...demo(), ziele: [] },
  },
  {
    // Plan v17 D (User 2026-12-22): voller Ausbau mit Buero - nur in der Desktop-App (das Web sperrt den Buerotrakt, User 2026-12-15)
    id: 'DEMOB', tags: ['Demo', 'Rechenzentrum', 'Büro'], title: 'Demo - Rechenzentrum und Büro',
    text: 'Alles fertig ausgebaut: 8 volle Racks mit Patchpanels, Top-of-Rack-Switches und Servern, Netzwerk-Rack mit Core-Switch, '
      + 'Firewall, Router, KVM und WLAN-Controller. Dazu das ganze Büro mit Ostflügel: alle Arbeitsplätze mit PC oder Notebook, '
      + 'IP-Telefone (201–208, Konferenz 300), Drucker, Tablet, Raum-Display und drei Access Points im WLAN «leyoNET-Büro». '
      + 'Umsehen, anrufen, drucken, umstecken, ausprobieren - Budget unbeschränkt.',
    sandbox: true,
    scenario: { id: 'DEMOB-rz', modus: 'katalog', budget: null, hardware_katalog: KATALOG, inventar: {}, buero: true,
      gebaeude: { panel: 'pp1', dosen: DEMO_DOSEN, ap: DEMO_AP }, ...demo({ buero: true }), ziele: [] },
  },
];

/** Anzahl der eingebauten Levels (L1 .. Ln) - fuer Menue und Texte, nie von Hand hinschreiben */
export const LEVEL_COUNT = LEVELS.filter((l) => /^L\d+$/.test(l.id)).length;

export const levelById = (id) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];

/** Plan v10 E2: eigene Levels der Klasse (vom Server, /api/me) oder ein Probelauf der Lehrperson - hinten an LEVELS,
 *  ersetzt die vorherigen. Nur die gespeicherte Form wird uebernommen (Pruefung: levelcheck.js auf dem Server). */
export function setCustomLevels(defs = []) {
  for (let k = LEVELS.length - 1; k >= 0; k--) if (LEVELS[k].custom) LEVELS.splice(k, 1);
  for (const d of defs) {
    if (!d || !/^X[A-Z0-9]{5}$/.test(d.id ?? '') || !d.scenario?.ziele?.length) continue;
    LEVELS.push({ id: d.id, title: String(d.title ?? d.id), text: String(d.text ?? ''), tags: Array.isArray(d.tags) ? d.tags.map(String).slice(0, 6) : ['Klasse'],
      custom: true, ...(d.probe ? { probe: true } : {}), ...(Array.isArray(d.sterne) ? { sterne: d.sterne } : {}),
      ...(Array.isArray(d.bauplan?.start) ? { bauplan: { start: d.bauplan.start, preis: d.bauplan.preis ?? 0 } } : {}), scenario: d.scenario });
  }
}

/**
 * Plan v4 E: Szenario «fertig aufgebaut». Der Bauplan ist gestellt: Geraete eingebaut (ohne Strom, die Kabel steckt der
 * Spieler), uebrige Artikel des Bauplans (Kabel) im Inventar, Budget um den Kaufpreis kleiner - wie selbst gekauft.
 */
export function readyScenario(level) {
  const sc = level.scenario;
  if (!level.bauplan) return sc;
  // Eigenes Level (2026-12-08): Bauplan = Kauf- und Einbau-Schritte aus dem Probelauf, nach dem Startzustand nachgespielt
  if (Array.isArray(level.bauplan.start)) {
    return { ...sc, start: [...(sc.start ?? []), ...level.bauplan.start], budget: sc.budget === null ? null : Math.max(0, +(sc.budget - (level.bauplan.preis ?? 0)).toFixed(2)) };
  }
  const byItem = new Map(sc.hardware_katalog.map((c) => [c.item, c]));
  const inventar = { ...(sc.inventar ?? {}) };
  let preis = 0;
  for (const [item, n] of Object.entries(level.bauplan.kaufen)) {
    inventar[item] = (inventar[item] ?? 0) + n;
    preis += byItem.get(item).preis * n;
  }
  const aufbau = level.bauplan.einbau.map((e) => {
    inventar[e.item]--;
    return { ...e, vorlage: byItem.get(e.item).vorlage, strom: false };
  });
  for (const [item, n] of Object.entries(inventar)) if (n <= 0) delete inventar[item];
  return { ...sc, aufbau: [...(sc.aufbau ?? []), ...aufbau], inventar, budget: sc.budget === null ? null : sc.budget - preis };
}
