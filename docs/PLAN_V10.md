# Plan v10 – RZ-Betrieb, Netzwerk-Lehrstoff, Level-Editor, Offline, Touch (Stand 2026-12-07)

Auftrag (User 2026-12-07): aus den Erweiterungs-Ideen «Rechenzentrum-Betrieb», «Netzwerk-Lehrstoff» und den
Level-Editor umsetzen, dazu Offline-Modus und Touch-Steuerung. Sprachen (FR/IT/EN) nur vormerken, noch nicht bauen.
Neue Funktionen, die leyoNET core noch nicht kann, zuerst auflisten (Abschnitt «Für leyoNET core»), damit der User
sie dort umsetzen kann, bevor DC sie nutzt.

## Grundsatz

- Netzwerk-Verhalten kommt aus leyoNET core (Submodul `vendor/leyonet`), DC baut nur Raum, Geräte, Bedienung und
  Ziele. Fehlt etwas in core, wird es nicht in DC nachgebaut, sondern unten gelistet und der Schritt wartet.
- Raum-Physik (Strom, Wärme, Kabelordnung) bleibt wie das Strommodell aus Plan v9 im DC-Kern (`embedded-kern.js`),
  Nachspiel auf dem Server über das Absichten-Protokoll wie bisher.
- Neue 3D-Teile nur über die Blender-Pipeline (Bevel, PBR ambientCG, Polycount, bake.py, gltf-transform Run C).

## Bestand in leyoNET core (geprüft 2026-12-07, core 2e8d863)

| Thema | core | CLI | DC heute |
|---|---|---|---|
| NAT (statisch, outside/PAT) | ja (`sim/nat`) | `ip nat inside/outside`, `show ip nat translations` | nicht genutzt |
| Internet/Provider (`type: internet`) | ja | – | nicht genutzt |
| DNS-Server, Einträge, Forwarder | ja (`setDnsServerEnabled`, `addDnsRecord`, `setDnsForwarder`) | – (nur Oberfläche) | Browser löst schon auf, kein DNS-Server im Spiel |
| DNS-Client Host | ja (`configureHost … dns`) | – | `dns: ''` fest |
| IPv6 Host/Router, RA, RDNSS, Routing6 | ja (`configureHost6`, `routing6`) | `ipv6 address`, `ipv6 route`, `ipv6 nd ra dns server` | nicht genutzt |
| IPsec Site-to-Site-VPN | ja (`sim/vpn`, `addVpnTunnel`) | **nein** | nicht genutzt |
| Syslog-Client/-Server | ja | `logging host`, `show logging` | nicht genutzt |
| SNMP | **nein** (nur Portname im Scan) | – | – |
| NTP | **nein** | – | – |
| Konfig sichern (`copy running-config startup-config`) | ja | ja | – |
| Konfig extern sichern (TFTP/SCP) | **nein** | – | – |
| Datensicherung/Wiederherstellung (Daten) | **nein** | – | Vorfall «disk» tauscht nur die Platte |
| Leistung/Wärme je Gerät | nur PoE-Budget | `power inline` | Strom an/aus im DC-Kern |
| Umgebung (`show environment`: Temperatur, Lüfter, PSU) | **nein** | – | – |

## Für leyoNET core – vor der Umsetzung in DC

Reihenfolge = Nutzen für DC. «Muss» blockiert einen DC-Schritt, «Kann» hat einen Ersatz in DC.

1. **VPN im CLI** (Muss für Schritt N4): core kann IPsec-Tunnel nur über die Oberfläche anlegen. DC konfiguriert
   Router über die Konsole. Vorschlag Cisco-nah, aber schlank, z. B.
   `crypto vpn <name> peer <ip> local <cidr> remote <cidr> key <text>`, `no crypto vpn <name>`,
   `show crypto session` (Status down/connecting/up/failed, Grund, Zähler), Eintrag in `show running-config`.
2. **Datensicherung** (Kann, Schritt N5): Dienst «Backup» auf Servern: Sicherungsjob (Quelle -> Ziel-Server, Zeitplan
   in Ticks), Übertragung als echter TCP-Verkehr (sichtbar, Firewall-relevant), Stand «letzte Sicherung»,
   Wiederherstellen nach Datenverlust. Ersatz ohne core: DC zählt nur «Sicherung vorhanden» – ohne Netzbezug, schwächer.
3. **Konfig extern sichern** (Kann, Schritt B4 Change-Management): `copy running-config tftp://<ip>/<name>` und
   zurück, Dienst «TFTP-Server» auf Servern. Ersatz: Sicherung nur auf dem Gerät (`startup-config`).
4. **SNMP** (Kann, Schritt N6 Monitoring): Agent auf Netzgeräten (`snmp-server community <name> ro`, UDP 161),
   Manager-Dienst auf einem Server, Traps (UDP 162) bei Link down/PSU. Ersatz: Monitoring über Syslog + Ping
   (beides in core vorhanden) – reicht für ein erstes Level.
5. **Umgebungswerte** (Kann, Schritt B1 Kühlung): `show environment` (Temperatur ein/aus, Lüfter, Netzteile), Werte
   von aussen setzbar (DC liefert Temperatur und Netzteil-Zustand aus der Raum-Physik), dazu Syslog-Meldung
   «TEMP» ab Schwelle. Ersatz: Temperatur nur im 3D-Raum (Display, Monitoring-Tab).
6. **NTP** (Kann): `ntp server <ip>`, Dienst «NTP-Server»; nur sinnvoll, wenn Syslog-Zeitstempel zählen sollen.

Nicht nötig in core: Leistung/Wärme je Gerät und Kühlung (Raum-Physik, bleibt in DC), Kabelordnung, Level-Editor,
Offline, Touch.

## Schritte

Reihenfolge: zuerst, was nichts von core braucht. N4 wartet auf core-Punkt 1.

### Plattform

- **P1 Offline (PWA):** `manifest.webmanifest`, Service Worker (eigener Code, kein Fremd-Paket): beim ersten Besuch
  Spiel + GLB + Decoder im Cache (Hash-Namen -> «einmal laden, immer gültig»), `index.html` network-first. Offline
  laufen alle Einzel-Levels mit lokalem Speichern; Klasse/Team/Verbund brauchen den Server (Hinweis «offline»).
  Installierbar («Zum Startbildschirm»). `.htaccess`: `sw.js` no-cache, CSP `worker-src 'self' blob:`.
  Konzept Kap. 10 verlangt den Service Worker ohnehin (Folgestart < 2 MB).
- **P2 Touch:** Touch gibt es seit Plan v4 J (`touch.js`). Lücken schliessen: Springen, Hinweis (G), Hotbar wechseln
  (wischen über der Leiste), Etikett/Beschriftung, Bildschirmtastatur für Konsole/IP-Felder prüfen, Knöpfe nach
  Kontext (nur zeigen, was gerade geht), grosse Trefferflächen (>= 44 px), Test auf iPad-Grösse im Browser.
- **P3 Sprachen (vorgemerkt, nicht jetzt):** Texte aus `levels.js`/`hilfe.js`/UI in Sprachdateien, Kern-Meldungen
  über `src/i18n` von core (hat i18n schon). Erst bauen, wenn der User das Go gibt.

### Rechenzentrum-Betrieb

- **B1 Kühlung und Wärme:** Jedes Gerät hat Leistung (Watt) aus dem Katalog, Wärme = Leistung. Rack-Temperatur je
  Platz aus Last, Kühlleistung im Raum, Warm-/Kaltgang. Neu im Shop: Klimagerät (In-Row-Kühler, 42 HE breit
  300 mm) und Containment-Türen/-Dach (bisher zurückgestellt). Zu warm -> Warnung, dann drosseln, dann Abschalten
  (wie `pdu_fail`). Vorfall `cooling_fail`. Monitoring-Tab: Temperatur je Rack. Ziel-Art `temperatur`.
  Assets: `build_inrow_cooler`, Containment-Tür + Dach (Blender, einzeln testen).
- **B2 Strom-Planung:** PDU-Budget (z. B. 16 A / 3.7 kW je PDU-Seite), Last je Steckdose aus Gerätewatt, Überlast
  -> Sicherung fällt (Seite aus). Bei A/B-Speisung zählt: eine Seite muss die ganze Last tragen. Anzeige auf dem
  PDU-Display. Ziel-Art `strombudget`.
- **B3 Kabelordnung-Bewertung:** Note am Level-Ende (Länge passend, keine Stolperfallen, beschriftet, Kreuzungen
  vorne, Farben nach Standard), Abzeichen «Ordnung». Nur Bewertung, keine Sperre.
- **B4 Change-Management:** Ticket-Art «Change»: Umbau mit Wartungsfenster (Ticks), Dienste müssen während des
  Umbaus laufen (redundanter Pfad zuerst), Konfig vorher sichern (`copy running-config startup-config`; extern
  erst mit core-Punkt 3). Level 18 «Wartungsfenster».

### Netzwerk-Lehrstoff

- **N1 Internet und NAT:** Provider-Übergabe im Raum (Wand-Box mit Glasfaser/Kupfer, Gerät `internet` in core),
  Router mit `ip nat outside`, Notebooks erreichen eine Internet-Seite. Asset: Übergabepunkt (Blender).
- **N2 DNS:** DNS-Server-Dienst auf einem Server (Oberfläche wie `server_web`: Dienst an, Einträge A/AAAA,
  Forwarder zum Provider), Notebook-IP-Fenster bekommt Feld DNS (auch per DHCP). Ziel-Art `dns` (Name auflösen +
  Seite laden).
- **N3 IPv6:** IP-Fenster Notebook mit IPv6 (statisch/SLAAC), Router per CLI (`ipv6 address`, RA, RDNSS),
  Ziel-Arten `ping6`/`http6`. Level Dual-Stack.
- **N4 VPN zwischen den Standorten:** L13-Aufbau (Zürich/Bern) über das Internet statt Trunk, IPsec-Tunnel.
  **Wartet auf core-Punkt 1 (VPN im CLI).**
- **N5 Backup und Wiederherstellung:** Vorfall «disk» mit Datenverlust; ohne Sicherung -> Kundendienst bleibt aus.
  Volle Umsetzung mit core-Punkt 2; Ersatz ohne core ist in der Liste beschrieben – erst nach User-Entscheid.
- **N6 Monitoring einrichten:** Syslog-Server auf einem Server, Netzgeräte `logging host`, Monitoring-Tab zeigt
  nur noch, was gemeldet wird (heute sieht man alles). SNMP erst mit core-Punkt 4.

Je Thema ein Level (Nummern ab 18 nach Reihenfolge der Fertigstellung), Musterlösung in `privat/loesungen.json`
(nicht im Repo), `check-levels.ts` spielt jedes Level gegen den Kern durch.

### Level-Editor

- **E1 Editor für Lehrpersonen:** Im Admin-Board Tab «Levels»: Grundlage wählen (leer oder bestehendes Level),
  Titel, Text, Budget, Katalog (Häkchen je Artikel), fertiger Aufbau (im 3D-Spiel bauen und «als Startzustand
  übernehmen»), Ziele aus den vorhandenen Ziel-Arten (Formular je Art), Fehler/Vorfälle, Sterne-Zeiten.
- **E2 Speicher und Freigabe:** Server `/api/admin/levels` (CRUD je Lehrperson), JSON im DATA_DIR, Prüfung mit dem
  gleichen Schema wie die eingebauten Levels; Freigabe je Klasse; Lernende sehen freigegebene Levels im Menü unter
  «Klasse». Export/Import als Datei (Austausch zwischen Lehrpersonen).
- **E3 Probelauf:** «Testen» startet das Level für die Lehrperson; Ziele werden gegen den Kern geprüft, unlösbare
  Ziele (Budget zu klein, Gerät fehlt im Katalog) meldet der Editor vor der Freigabe.
- Server-Nachspiel: eigene Levels werden wie eingebaute nachgespielt (Szenario kommt vom Server, nicht vom Client).

## Offene Entscheidungen (User)

- core-Punkte 1–6: was davon in core kommt, und in welcher Reihenfolge.
- N5 Backup: auf core warten oder einfacher Ersatz in DC.
- Level-Editor: dürfen Lehrpersonen Levels mit anderen Schulen teilen (öffentliche Sammlung) oder nur Datei-Export?

## Regeln, die betroffen sind

- Polycount/Assets: Klimagerät, Containment, Provider-Übergabe neu über Blender (max 50k Tris je Gerät).
- Erstaufruf < 25 MB: neue Teile kommen ins Kit (heute 7.9 MB) – Grösse nach jedem Kit-Bau prüfen.
- Herkunft: jede neue Datei/URL braucht einen Eintrag in `docs/herkunft.json` (sonst CI rot).

## Stand

- 2026-12-07: Plan geschrieben, core geprüft.
- 2026-12-07: **P1 Offline erledigt**: `src/sw-template.js` -> Build-Plugin `offline` (vite.config.js) schreibt `dist/sw.js`
  (Dateiliste aus dist ohne Admin/Server-Dateien, Cache-Name = Prüfsumme), `manifest.webmanifest` (installierbar,
  Querformat, Icon SVG), `offline.js` (Anmeldung nur im Build, Hinweis bei offline/online). Seitenaufruf erst Netz, Rest
  aus dem Cache (`ignoreVary`: Vite-Skripte laden mit `crossorigin`), `/api/` nie. Browser-Test: laden, Netz aus, neu
  laden -> Spiel startet. Offen: PNG-Icon für iOS (Startbildschirm nimmt sonst ein Bildschirmfoto).
