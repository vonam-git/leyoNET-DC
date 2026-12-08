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

## Bestand in leyoNET core (geprüft 2026-12-07, erst core 2e8d863, dann core 1.15.0 9638a50)

| Thema | core | CLI | DC heute |
|---|---|---|---|
| NAT (statisch, outside/PAT) | ja (`sim/nat`) | `ip nat inside/outside`, `show ip nat translations` | nicht genutzt |
| Internet/Provider (`type: internet`) | ja | – | nicht genutzt |
| DNS-Server, Einträge, Forwarder | ja (`setDnsServerEnabled`, `addDnsRecord`, `setDnsForwarder`) | – (nur Oberfläche) | Browser löst schon auf, kein DNS-Server im Spiel |
| DNS-Client Host | ja (`configureHost … dns`) | – | `dns: ''` fest |
| IPv6 Host/Router, RA, RDNSS, Routing6 | ja (`configureHost6`, `routing6`) | `ipv6 address`, `ipv6 route`, `ipv6 nd ra dns server` | nicht genutzt |
| IPsec Site-to-Site-VPN | ja (`sim/vpn`, `addVpnTunnel`) | ab 1.15.0: `crypto vpn`, `no crypto vpn`, `show crypto session` | nicht genutzt |
| Syslog-Client/-Server | ja | `logging host`, `show logging` | nicht genutzt |
| SNMPv2c (Agent, Manager «Überwachung», Traps) | ab 1.15.0 (`sim/snmp`, `setSnmp`, `setSnmpManager`) | `snmp-server community/host/enable traps/location/contact`, `show snmp` | – |
| NTPv4, Syslog mit Zeitstempel | ab 1.15.0 (`sim/clock`, `setNtp`) | `ntp server`, `show clock`, `show ntp` | – |
| Konfig sichern (`copy running-config startup-config`) | ja | ja | – |
| Konfig extern sichern (TFTP) | ab 1.15.0 (`sim/tftp`, Dienst «TFTP») | `copy running-config tftp://…` und zurück | – |
| Datensicherung/Wiederherstellung (Daten) | ab 1.15.0 (`sim/backup`, `setBackupJob`, Sicherungsserver TCP 873, `restoreBackup`) | – (Dienst auf Servern) | Vorfall «disk» tauscht nur die Platte |
| Leistung/Wärme je Gerät | nur PoE-Budget | `power inline` | Strom an/aus im DC-Kern |
| Umgebung (`show environment`: Temperatur, Lüfter, PSU) | **nein** | – | – |

## Für leyoNET core – vor der Umsetzung in DC

Stand 2026-12-07 nach core 1.15.0 (in DC eingebunden): Punkte 1, 2, 3, 4 und 6 sind in core erledigt, offen ist nur 5.

1. ~~VPN im CLI~~ – erledigt in core 1.15.0 (`crypto vpn <name> peer <ip> local <net/len> remote <net/len> key <psk>`,
   `no crypto vpn`, `show crypto session`). N4 ist nicht mehr blockiert.
2. ~~Datensicherung~~ – erledigt (Sicherungsjob, Sicherungsserver TCP 873, «Jetzt sichern», Wiederherstellen).
3. ~~Konfig extern sichern~~ – erledigt (TFTP, `copy running-config tftp://…` und zurück).
4. ~~SNMP~~ – erledigt (SNMPv2c, Manager-Dienst «Überwachung», Traps coldStart/linkDown/linkUp/authenticationFailure).
5. **Umgebungswerte – offener Punkt, vorerst nicht in core bauen** (User 2026-12-07; B1 Kühlung zeigt die Temperatur
   bis dahin nur im 3D-Raum: Display, Monitoring-Tab). Später: `show environment` (Temperatur ein/aus, Lüfter, Netzteile),
   Werte von aussen setzbar (DC liefert Temperatur und Netzteil-Zustand aus der Raum-Physik), dazu Syslog-Meldung
   bzw. SNMP-Trap «TEMP» ab Schwelle. Ersatz: Temperatur nur im 3D-Raum (Display, Monitoring-Tab).
6. ~~NTP~~ – erledigt (NTPv4, Dienst «Zeitserver», `ntp server`, `show clock`/`show ntp`).

Nicht nötig in core: Leistung/Wärme je Gerät und Kühlung (Raum-Physik, bleibt in DC), Kabelordnung, Level-Editor,
Offline, Touch.

## Schritte

Reihenfolge: zuerst, was nichts von core braucht. Seit core 1.15.0 wartet kein Schritt mehr auf core.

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
  Umbaus laufen (redundanter Pfad zuerst), Konfig vorher sichern (`copy running-config startup-config`; extern per TFTP). Level 18 «Wartungsfenster».

### Netzwerk-Lehrstoff

- **N1 Internet und NAT:** Provider-Übergabe im Raum (Wand-Box mit Glasfaser/Kupfer, Gerät `internet` in core),
  Router mit `ip nat outside`, Notebooks erreichen eine Internet-Seite. Asset: Übergabepunkt (Blender).
- **N2 DNS:** DNS-Server-Dienst auf einem Server (Oberfläche wie `server_web`: Dienst an, Einträge A/AAAA,
  Forwarder zum Provider), Notebook-IP-Fenster bekommt Feld DNS (auch per DHCP). Ziel-Art `dns` (Name auflösen +
  Seite laden).
- **N3 IPv6:** IP-Fenster Notebook mit IPv6 (statisch/SLAAC), Router per CLI (`ipv6 address`, RA, RDNSS),
  Ziel-Arten `ping6`/`http6`. Level Dual-Stack.
- **N4 VPN zwischen den Standorten:** L13-Aufbau (Zürich/Bern) über das Internet statt Trunk, IPsec-Tunnel.
  Mit core 1.15.0 möglich.
- **N5 Backup und Wiederherstellung:** Vorfall «disk» mit Datenverlust; ohne Sicherung -> Kundendienst bleibt aus.
  Mit core 1.15.0: Sicherungsjob auf einem Server, Sicherungsserver, Wiederherstellen nach dem Vorfall.
- **N6 Monitoring einrichten:** Syslog-Server auf einem Server, Netzgeräte `logging host`, Monitoring-Tab zeigt
  nur noch, was gemeldet wird (heute sieht man alles). Zweites Level mit SNMP (Agent + Manager «Überwachung», Traps) und NTP (Zeitstempel).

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

- ~~Level-Editor teilen~~: entschieden 2026-12-07 - nur als Datei (Export/Import), keine öffentliche Sammlung.

## Offene Punkte (später)

- core-Punkt 5 `show environment` (User 2026-12-07: vorgemerkt, aktuell nicht in core bauen).
- P3 Sprachen FR/IT/EN (vorgemerkt).
- **Doppelboden** (User 2026-12-08: vorgemerkt, eigenes Release nach 1.7.0, vorher Plan zur Entscheidung):
  Raum in Blender mit Bodenplatten und Lochplatten (Bevel, ambientCG, Polycount, Referenz-Abgleich), Rampe/Stufe an der
  Tür; Höhe von Spieler, Racks und Pult plus Kollision; Kabel zwischen Racks unter dem Boden statt über die Gitterrinnen
  (ändert die Kabellängen zwischen Racks, rackweg.js ergänzen); Kühlung L18: Kaltluft durch Lochplatten.
  Zu entscheiden: nur Optik oder auch Kabelweg, Lochplatten in der Kühlung, eigenes Level.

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
- 2026-12-07: leyoNET core 2e8d863 -> 1.15.0 (9638a50): NTP, SNMP, TFTP, Datensicherung, VPN im CLI. `npm run check`
  570 OK, Server-Tests 28 OK, Herkunft in Ordnung. Damit sind N4, N5, N6 und B4 (TFTP) nicht mehr blockiert.
- 2026-12-07: **P2 Touch erledigt**: Knöpfe Hüpfen, Hilfe, Tipp (nur mit `puzzle`), Q nur mit angefangenem Kabel/Trunk
  (`can.*` in touch.js, Prüfung erst nach dem ersten Touch - vorher gibt es `room` noch nicht), Hilfe-Reiter «Tablet»,
  Willkommenstext ergänzt, PNG-Icons 180/192/512 aus branding/favicon.svg (Manifest + apple-touch-icon, Herkunft).
  Browser-Test mit Touch-Emulation (1180x820): Knöpfe je Kontext, Hüpfen hebt die Figur, Tipp zeigt den Hinweis in
  L16, Hilfe öffnet, 0 Fehler. Hand-Leiste per Tippen nicht geprüft (L1 hat zu Beginn nur «Auto»).
- 2026-12-07: **B1 begonnen**: Blender `build_inrow_cooler` (600x1000x2000, Atlas transponiert 512x1024, Port psu,
  LEDs run/alarm, Wear 3) und `build_containment` (2 Schiebetueren je Ende als Kinder `_door_1..4`, Polycarbonat-Dach,
  Bevel 2 mm) einzeln getestet (`test_cooling.py`, PASS, ~3.3k Tris). Offen: in kit.py aufnehmen + Kit neu bauen,
  Waermemodell im DC-Kern (Watt je Geraet, Kuehlleistung, Einhausung, Temperatur je Rack), Shop-Artikel,
  Platzierung (Kuehler = Rack-Platz, Einhausung aus den Reihen-Plaetzen), Display/LEDs, Vorfall cooling_fail, Level 18.
- 2026-12-08: **B1 Kühlung erledigt**: Bausatz neu (kit.glb 7.9 -> 8.4 MB, 20 Vorlagen, Run C) mit `kit_cooler` (Typ
  `inrow_cooler`, Kern-ID ac1.., Rack-Platz, Port psu, LEDs run/alarm) und `kit_containment` (Türflügel `_door_1..4`,
  bleiben ungebündelt und gleiten auf, sobald jemand am Gang-Ende steht). `thermal.js` (WATT je Rolle, Raumklima
  `kuehlung.raum_kw`, Kühler 6 kW, ohne Einhausung 70 %, Hotspot je Rack, Kühler daneben -1.5 Grad, ASHRAE 27/32/35),
  Kern: `thermal` im Zustand, Schutzabschaltung nach 8 Takten über 35 Grad (Wiederanlauf, wenn das Rack laufend unter
  30 bliebe), Vorfall `cooling_fail` (3 Takte, «überbrückt»/«überhitzt»), Ziel-Arten `temperatur`, `einhausung`.
  Shop: `kuehler-inrow` CHF 4200, `einhausung-kaltgang` CHF 1800. Spiel: `cooling.js` (Display Zuluft, Türen),
  Platzierung (Kühler wie Rack, Einhausung in den Gang zielen), Monitoring-Tabelle, Hilfe, Admin-Störung.
  Level 18 «Kühlung: Wärme abführen» (9 neue Server, Raumklima 3 kW, Vorfall Takt 16). Tests: 17 neue (587 OK),
  Server 28 OK, Browser: Kühler-Display 22.1 Grad, Einhausung, Türen offen am Gang-Ende, 0 Fehler (502 = kein /api).
- 2026-12-08: **B2 Strombudget erledigt**: `ELECTRIC` (wie WATT, Kühler 600 W), `PDU_KW` 3.7 (16 A; Szenario
  `strom.pdu_kw`). Kern `_pduLoads` (Gerät teilt seine Leistung auf seine lebenden Steckdosen auf, USV gibt Last +
  Eigenbedarf an ihren Eingang weiter), `_overloadSync` in jedem `_powerSync`: PDU über dem Budget löst aus (Ausfall
  `overload`, Ticket «Überlast PDU»), auch als Kaskade (fällt A, trägt B alles); geht von selbst wieder ein, sobald
  die Last passt. Zustand `pduLoad`, Ziel-Art `strombudget` (max. Anteil, Standard 80 %). Spiel: PDU anvisieren zeigt
  Last, Monitoring-Tabelle, Hilfe «Strombudget». L18 angepasst (Kühler an PDU2). Level 19 «Strombudget» (7 neue
  Server, A/B für SRV1-3, angekündigte Wartung PDU2). Tests 596 OK (Überlast, Wiedereinschalten, Wartung überbrückt,
  Kaskade bei «alles doppelt»), Server 28 OK.
- 2026-12-08: **B3 Kabelordnung erledigt**: `ordnung.js` (rein, ohne Geometrie; Spiel und Server-Nachspiel gleich):
  Note 1-6 (auf halbe Noten abgerundet, eine 6 nur fehlerfrei) aus fünf Kriterien: passende Länge im selben Rack
  (Höhenunterschied x 4.45 cm + 20 cm Reserve -> kürzestes Katalogkabel, 30 %), Rack-zu-Rack über Patchpanel (20 %),
  Kabelfahnen (20 %), Strom aus der eigenen Rack-PDU und A/B an zwei PDUs (15 %), Gang frei (15 %). Nur selbst
  gesteckte Kabel zählen. Abschluss-Dialog zeigt Note, Kriterien und Mängel; Abzeichen «Ordnung im Rack» ab 5.5
  (auch in der Klasse). Hilfe «Kabelordnung». Tests 603 OK, Server 28 OK.
- 2026-12-08: **B4 Change-Management erledigt**: `scenario.betrieb.changes` [{ id, target, ankuendigung, start, dauer }]:
  Ticket «Change» bei der Ankündigung (Phasen angekündigt / läuft / zurück / erledigt, Text je Phase), im Fenster ist
  das Gerät ausgebaut (Ausfall `change`, keine SLA-Strafe), danach `_factoryReset` (neues Gerät gleichen Typs mit
  Werkseinstellungen, Kabel/SFP/MAC bleiben). Gelöst, wenn die laufende Konfiguration wieder alles von vorher enthält
  (Abschnitt|Zeile-Vergleich); bis 2 Takte nach dem Fenster «planmässig», sonst «verspätet» (1/3 Prämie).
  TFTP aus core 1.15 an der Konsole (`copy running-config tftp://…`, `copy tftp://… running-config`; läuft in der
  Simulation, abgelegte Dateien gehen per `takePersisted` in die Topologie, auch beim Nachspielen). Absicht
  `host_service` (tftpServer/ntpServer/backupServer, für N5/N6 schon da), Server-Reiter «Dienste» mit Dateiliste,
  `device_info` liefert services + files. Absicht `cli` nur beim Szenario-Aufbau (konfig). Ziel-Art `config_backup`
  (Datei mit `hostname <Gerät>` auf einem TFTP-Server). Level 20 «Wartungsfenster: Core-Switch tauschen» (CS1 routet
  VLAN 10/20). Hilfe «Change und Wartungsfenster». Tests 615 OK, Server 28 OK, Browser: Reiter Dienste mit Datei, 0 Fehler.
- 2026-12-08: **N1 Internet und NAT erledigt**: Blender `build_isp_ont_1u` (ONT 1 HE: SC/APC-Eingang, LEDs
  pwr/pon/los/inet, LAN1/LAN2 = Ports 01/02, psu; 326 Tris, einzeln getestet `test_isp.py`), Bausatz `kit_isp`
  (kit.glb 8.6 MB). Kern: Rolle `isp` (leyoNET `internet`, 3 Schnittstellen), `INTERNET` in embedded-kern.js:
  LAN1 203.0.113.0/30 (Provider .1), LAN2 203.0.113.4/30, unsichtbar dahinter 198.51.100.0/24 mit Webseite
  198.51.100.10; kein Weg zurück in private Netze, also braucht es NAT. ONT nicht ausbaubar (gehört dem Provider).
  Level 21 «Internet: Router, Default-Route und NAT». Hilfe «Internet und NAT». Tests 620 OK (ohne NAT keine
  Antwort, mit NAT lädt die Seite). Browser: ONT im Rack HE 30, Etikett ISP1.
- 2026-12-08: **N2 DNS erledigt**: Provider-Netz hat jetzt einen unsichtbaren Switch mit Webseite und Resolver
  198.51.100.53 (www.provider.example). Absicht `server_dns` (enabled / add / remove / forwarder, Fehler auf Deutsch),
  `set_ip` mit `dns`, `device_info` liefert dns und dnsServer. Server-Reiter «DNS» (Einträge A/AAAA/CNAME, Löschen,
  Weiterleitung), Notebook-Feld «Bevorzugter DNS-Server». Level 22 «DNS: Namen statt Adressen» (Zone firma.test,
  Forwarder zum Provider), Ziele per core `dnsRecord` + `http` mit Namen. Herkunfts-Bot: reservierte Namen
  (.test/.example/.invalid/.localhost, RFC 2606/6761) gelten wie Dokumentations-Adressen als simuliert.
  Tests 630 OK, Server 28 OK, Browser: Reiter DNS mit Eintrag und Forwarder.
- 2026-12-08: **N3 IPv6 erledigt**: Szenario-Feld `ip_modus: 'dual'|'ipv6'` schaltet in core den Doppelbetrieb ein
  (`setIpMode`; alle älteren Level bleiben reines IPv4). Absicht `set_ip6` (auto = SLAAC/DHCPv6 oder fest:
  Adresse/Präfix, Gateway, DNS; Fehler auf Deutsch), `device_info.ipv6` (fest + aus der Simulation bezogen, Router).
  Netzwerk-Fenster mit Abschnitt «TCP/IPv6» (nur in IPv6-Leveln). Router per CLI (`ipv6 address`, RA automatisch).
  Level 23 «IPv6: SLAAC und zwei Netze». Hilfe «IPv6». Tests 635 OK.
- 2026-12-08: **N4 VPN erledigt**: Provider-Netz für mehrere Standorte: jeder weitere ONT bekommt den nächsten /29
  (`ispLines(k)`: isp2 LAN1 203.0.113.8/30, Kunde .10) und hängt mit 198.51.100.(1+k) am selben unsichtbaren
  Provider-Switch, statische Routen in beide Richtungen. VPN per core-CLI `crypto vpn … peer … local … remote … key …`,
  `show crypto session`. Level 24 «VPN: Zürich und Bern verbinden» (Rack 8 + Rack 1, beide mit NAT, RT2 über die
  KVM in Bern). Hilfe «VPN». Tests 643 OK (ohne Tunnel / einseitig kein Weg, beidseitig lädt das Intranet Bern).
- 2026-12-08: **N5 Backup erledigt**: Absichten `backup_job` (Sicherungsserver-IP, stündlich, 5 behalten),
  `backup_now`, `backup_restore` - laufen in der Simulation (`_simAction`, bleibende Änderungen per `takePersisted`,
  auch beim Nachspielen). `device_info` liefert backupJob + backups (auf allen Sicherungsservern). Totalausfall
  (beide Disks) löscht jetzt auch DNS-Zone, Dateien und Sicherungsjob. Ziel-Art `backup`. Server-Reiter «Sicherung».
  Level 25 «Backup: Sichern, bevor es kracht» (Vorfall Takt 8 + 9: beide Disks SRV2). Hilfe «Backup» (3-2-1).
  Tests 650 OK, Server 28 OK, Browser: Reiter Sicherung mit zwei Sicherungen.
- 2026-12-08: **N6 Monitoring erledigt**: Ziel-Arten `ntp` (Uhr per NTP synchronisiert, aus der Simulation), `snmp`
  (Manager-Abfrage «ok»), `trap` und `syslog` (deterministische Probe `_eventProbe`: Netz booten, einen verbundenen
  Port des Geräts kurz ab-/einschalten, beim Server nach Trap linkDown/linkUp bzw. Syslog-Eintrag suchen; memoisiert
  je Topologie). Hinweis: core-Switches schicken Syslog nur bei Sicherheitsverstössen, MAC-Tabelle voll, VRRP - nicht
  bei Link-Wechseln; darum prüft L26 Traps. Absicht `snmp_manager` (community, targets), `device_info.snmpManager`
  (Abfrage-Ergebnis, Traps). Reiter «Dienste»: Abschnitt «Überwachung (SNMP)». Level 26 «Monitoring: Zeit und
  Überwachung (NTP, SNMP)». Hilfe «Monitoring». Tests 656 OK, Server 28 OK, Browser: SNMP-Abschnitt.
- 2026-12-08: **E1-E3 Level-Editor erledigt**: Admin-Board Menü «Eigene Levels» (admin-levels.js): Grundlage leer oder
  eingebautes Level, Titel/Auftrag/Budget, Ziele je Art (Formular aus der Vorlage, GOAL_TYPES in levelcheck.js),
  Katalog (Häkchen), Störungen im Betrieb (Takt, Arten), Startzustand aus dem 3D-Spiel (Menü → Admin-Board → «Aufbau als
  Startzustand merken» -> `scenario.start`: Absichten, die der Kern beim ersten hello nachspielt, ohne Budget, nicht im
  Protokoll). Prüfen: sofort im Board (validateLevel) und auf dem Server im Worker (`checkLevel`: Aufbau startet,
  Geräte der Ziele vorhanden oder kaufbar, Budget reicht, nicht schon erfüllt, abgelehnte Startschritte). Server
  `/api/admin/levels` (Liste, Lesen, Prüfen/Speichern, Löschen; je Lehrperson, Admin alle; DATA_DIR/levels, max. 50),
  Freigabe je Klasse (`settings.custom`, max. 20), Lernende bekommen die Levels über /api/me und sehen sie im
  Level-Menü; Nachspiel mit dem Szenario aus dem Server-Speicher. Probelauf «Testen»: neuer Tab `?probe=1` (Level in
  localStorage, zählt nirgends). Austausch nur als Datei (Export/Import, fremde IDs bekommen eine neue). Sterne-Zeiten:
  gibt es in den eingebauten Levels nicht, darum auch nicht im Editor. Tests: Server 29 OK (neuer Test eigene Levels),
  Spiel 656 OK, Browser: Editor, Speichern, Liste, Probelauf.
- 2026-12-08: **Erweiterungen nach v10** (alle nur DC, nichts für leyoNET core nötig):
  - Kollision/Physik: Bürostuhl lässt sich wegschieben (rollt, stoppt an Wänden); Stolpern über Kabel im Gang
    (Kamera knickt, langsamer; die Kabel selbst verschieben sich nicht); Kabel unter Zug (kaum Durchhang) rutschen
    im Betrieb nach 3 Takten heraus (Ticket «zug», Kabelordnung zieht ab); Rack-Türen vorne/hinten (Blender, je
    1156 Tris, Kollision offen); neue Geräte gleiten auf den Schienen ins Rack.
  - Klang (sound.js, nur Web Audio, keine Dateien): Lüfter nach Last/Hitze/Abstand, Alarm bei kritischem Rack oder
    Brand, Klick beim Stecken/Ziehen, Türen, Badge-Leser; Lautstärke im Menü (Anzeige → Ton).
  - Zutritt (Level 27): Badge-Leser an der Raumtür (Kit `kit_badge`), Badges je Zone (Raum, Racks) nach Least
    Privilege, Zutrittsprotokoll, Vorfall in der Nacht (02:14) als Ticket, Rack-Türen schliessen und abschliessen
    (abgeschlossen = nichts stecken/ausbauen). Türen sind nur in Levels mit Zutrittssystem sichtbar, sonst
    «ausgehängt» (die Kabel der übrigen Levels laufen vorne aus dem Rack).
  - Level-Editor: Sterne-Zeiten (3/2/1 Stern, Anzeige bei «Level geschafft»), Bauplan «fertig aufgebaut» aus einem
    Probelauf (nur Käufe und Einbauten, Preis geht vom Budget ab, Server spielt ihn nach), Vorschau des
    Startzustands nach «Prüfen» (Racks mit Belegung, Geräte am Platz, Inventar, Budget – für beide Startarten).
  - Tests: `npm run check` 670 OK, Server-Tests 29 OK.
