# Plan v17 – Neue Funktionen aus leyoNET 1.19–1.22 im Spiel (2026-12-22)

Auslöser (User 2026-12-22): «bitte 1 bis 7 machen, alles bereits fotorealistisch so wie alles vorher» – nach dem
Kern-Update auf leyoNET 1.22.0 (`vendor/leyonet` 00c4ef6). Plan v16 bleibt für den Multiplayer-Ausbau reserviert
(PLAN_V15, Ausblick).

Grundsatz wie bisher: Das Spiel rechnet nichts selbst nach, was der Kern kann. Es bindet Kern-Funktionen an (Intents,
Konsole, Prüfbausteine) und zeigt sie im Raum. Neue Geräte und Werkzeuge entstehen in Blender nach den
Realismus-Regeln (Bevel, PBR-Sets von ambientCG, Wear) als Web- **und** HD-Fassung mit gleichen Node-Namen.
Bestehende Spielstände und Protokolle spielen unverändert nach.

## Etappen

| # | Etappe | Kern-Funktion | Status |
|---|---|---|---|
| K1 | Port-Defekte als Störung | `NetInterface.fault` (crc, duplex, flap), `setPortFault` | erledigt |
| K2 | Echte Kabellänge | `setCableLength`, Laufzeit, Analog-Dämpfung | erledigt |
| K3 | Netz überwachen (NMS) | LLDP, IP SLA, SPAN, Telemetrie, Kennzahlen/Alarme, Flussdaten | erledigt |
| K4 | Portzugang 802.1X | RADIUS-Server, `dot1x port-control`, dynamisches VLAN | erledigt |
| K5 | Neue Endgeräte | `printer`, `smartphone`, `display` + Blender-Modelle | offen |
| K6 | Oszilloskop | `signal.ts`, `analog.ts` (Leitungscodes, Augendiagramm) + Blender-Modell | offen |
| K7 | Telefonie im Verbund | SIP-Trunk zwischen zwei Telefonanlagen, Wählplan | offen |

### K1 – Port-Defekte (erledigt 2026-12-22)

- Neue Störungsarten `port_crc` (Link-LED an, alle Rahmen kaputt), `port_duplex` (rund die Hälfte geht verloren,
  «langsam») und `port_flap` (Link geht alle 4 s auf und ab, LED blinkt orange). Ticket mit Text je Art, im Büro von der
  Person am Platz gemeldet; Lehrperson kann sie im Admin-Board auslösen; Funktionsschalter `ops.portdefekt` (Stufe 4).
- Konsole: `show interfaces counters errors` (Align-Err, FCS-Err, Late-Col, Link-Flaps je verkabeltem Port) und im
  Interface-Modus `duplex auto|full` / `speed auto|…` (behebt den Duplex-Konflikt).
- Gelöst, wenn der Defekt weg ist oder die Gegenstelle an einem heilen Port wieder Link hat (wie leyoNET `faultFixed`:
  nur verkabelte Ports zählen). Der defekte Port bleibt defekt.
- Fehlersuche: neue Gruppe «Port-Defekte» (`hardware`) für die Lehrperson. Ohne diese Gruppe kommen die neuen Arten
  nie vor, damit alte Spielstände gleich nachspielen.
- Test `game/scripts/check-portdefekt.ts`.

### K2 – Echte Kabellänge (erledigt 2026-12-22)

- Beim Stecken setzt das Spiel die Länge der Verbindung im Kern (`setCableLength`, ganze Meter): Patchkabel, bei einer
  festen Leitung (Trunk, Dose) dazu das Patchkabel am anderen Ende und die gemessene Hausleitung aus dem
  Hausinstallationsplan. Unbekannte feste Leitungen (fest eingebaute Büros L28–L30) zählen 0 m.
- Wirkung: Laufzeit 0.01 ms/m (Ping), Dämpfung/Flanken im Oszilloskop (K6). Hilfe-Abschnitt «Kabellänge».
- Test `game/scripts/check-kabellaenge.ts`.

### K3 – Netz überwachen (erledigt 2026-12-22)

- Konsole: LLDP, IP SLA, SPAN (`monitor session`), Flussdaten-Export und Syslog über TCP/TLS kommen direkt aus dem
  Kern-CLI. Neu im Spiel (im Kern nur über die Oberfläche): `telemetry destination <ip> [tls] [interval <s>]`,
  `no telemetry`, `show telemetry`, `netconf-yang`, `restconf`, `show netconf-yang status` an Router/Firewall.
- Server, Reiter «Dienste»: «Kennzahlen anbieten», «Telemetrie-Collector», «Flussanalyse» und der Metrik-Server
  (Ziele + Alarm «Ziel nicht erreichbar») mit Live-Anzeige (Ziele, Alarme, Telemetrie-Werte, Top-Talker).
- Wandbildschirm im Serverraum: rechte Spalte «Überwachung» (Alarme rot zuerst, Kennzahlen-Ziele, IP-SLA-Proben,
  Telemetrie, LLDP), sobald etwas eingerichtet ist. Wert aus einer 45-s-Simulation (`nms_status`, nur lesend).
- Levels L36 (LLDP), L37 (IP SLA, Kennzahlen, Alarm auslösen und beheben), L38 (SPAN mit Analyse-Notebook,
  Telemetrie, NETCONF); Funktionsschalter `svc.nms` (Stufe 4); Prüfbausteine auch im Level-Editor.
- Test `game/scripts/check-nms.ts` (inkl. Nachspielen auf dem Server).

### K4 – Portzugang 802.1X (erledigt 2026-12-22)

- Server, Reiter «Dienste»: RADIUS-Server mit Geheimnis und Benutzern (`name:passwort[:vlan]`, VLAN = dynamische
  Zuweisung nach RFC 3580). Notebook/PC/Server, Reiter «Netzwerk»: 802.1X-Anmeldung (Benutzer, Passwort) und Anzeige,
  ob der Switch-Port geschützt und freigeschaltet ist. Switch-Befehle aus dem Kern (`radius-server host`,
  `dot1x port-control auto`, `show authentication sessions`).
- Level L39 (Büro): Firmengeräte melden sich an, das Notebook eines Besuchers im Besprechungsraum bleibt draussen.
  Funktionsschalter `sec.dot1x` (Stufe 4). Wie alle Büro-Levels im Web gesperrt (nur Desktop-App).
- Test `game/scripts/check-dot1x.ts` (inkl. falsches Passwort und Nachspielen auf dem Server).

### K5 – Neue Endgeräte (erledigt 2026-12-22)

- Blender (`workplace.py`, Lib-Test `test_k5_kit.py`): Multifunktionsdrucker (Kassette, Scanner mit Einzug, Bedienfeld,
  RJ45 + LED hinten; 3.2k Tris), Tablet im Ständer (0.8k), Raum-Display an der Wand (Port nach unten; 0.9k).
  PBR-Sets `printer_white(_worn)`, `printer_dark`. Web + HD-Bausatz mit gleichen Nodes (`_port_01`, `_led_p01`, `_screen`).
- Spiel: Drucker auf Bodenplatz, Tablet auf dem Sideboard, Raum-Display neben dem grossen Bildschirm (Platzierung per Blick).
  Fenster «Drucker» (Aufträge), «Anzeige» (Webseite eines Servers, z. B. Raumbelegung), «Drucken» an PC/Notebook/Tablet.
  Kern: Drucker `printer`, Display `display`, Tablet als `notebook` (WLAN im Kern nur für Notebook/PC, siehe Bericht).
- Level L40 (Büro): Drucker per DHCP, Druck vom PC und vom Tablet über WLAN, Raum-Display zeigt die Belegung.
- Test `game/scripts/check-endgeraete.ts`.

### K6 – Oszilloskop (erledigt 2026-12-22)

- Blender: Hand-Oszilloskop mit gelbem Holster, Tasten, Drehknopf, BNC-Buchsen und Tastkopf-Kabel (CatmullRom mit
  Durchhang, Masseklemme; 5.9k Tris), Vorlage `kit_oszi`, Display-Quad `_screen` mit Live-Kurve im Spiel.
- Shop «Oszilloskop» (Sicherheit): in die Hand nehmen, E auf einen Port. Fenster mit Leitungscode (MLT-3, Manchester,
  NRZ), Zeitverlauf und Augendiagramm aus der Kern-Physik (`wire/signal`, `wire/analog`): Länge dämpft, CRC-Defekt
  schliesst das Auge, Wackelkontakt bricht ab, ohne Kabel/Link eine Nulllinie. Intent `scope` (nur lesend).
- Test `game/scripts/check-oszi.ts`.

### K7 – Telefonieren im Verbund (erledigt 2026-12-22)

- Die Zentrale ist auch SIP-Provider: ein Trunk-Konto je Platz (`standort<n>`, Passwort wie VPN, Durchwahl `08nn`).
  Kern-Grenze 20 Konten je Anlage: Die Konten werden pro Netz für die beteiligten Plätze gesetzt.
- Verbundaufgabe V6 (★★★): eigene Telefonanlage auf SRV1, zwei Telefone hinter Dose 11/12 (Strom per PoE vom Switch),
  Trunk + Wählplan «0.», Anruf intern und beim Partner (`@partnerTel`, Referenz-Standort mit eigener Anlage).
- Server-Fenster: Abschnitt «SIP-Trunk» (Intent `server_pbx`), Zustand angemeldet/abgelehnt/meldet sich an.
- V6 hat noch keine Musterlösung in `privat/loesungen.json`: Die «Fehlersuche» ist dafür gesperrt (Server: `noSolution`),
  Prüfungen mit Musterlösung überspringen V6. Test `game/scripts/check-verbund-telefon.ts`.

### Nachträge (2026-12-22)

- **Level 41 «Messen: Signal mit dem Oszilloskop»:** Rechenzentrum im Betrieb, drei Port-Defekte nacheinander (CRC an SW1/02,
  flackernder Link an SW1/03, Duplex an SW1/01). Neues Ziel `gemessen` (min. n defekte Ports mit dem Oszilloskop im
  Inventar gemessen, solange der Defekt besteht; auch im Level-Editor). `scope` wird dafür jetzt nachgespielt
  (nicht mehr READ_ONLY). Test in `check-oszi.ts`, inkl. Nachspielen auf dem Server.
- **V6-Telefone auf dem Pult:** Die beiden Telefone hinter Dose 11/12 stehen als `kit_ipphone` auf dem Pult (Tasten zum
  Stuhl), E öffnet das Telefon-Fenster. Der Kern löst `dose:pp1/11` auf das Gerät hinter der Dose auf (`_dev`).
  Ohne Strom erklärt das Fenster, welcher Panel-Port auf den PoE-Switch gehört.
- **V6 Partnernummer:** Ist der Partner nicht da, meldet sich der Referenz-Standort mit Konto und Nummer des Partners
  an (`voiceStub(seat, as)`), damit die Nummer im Auftragsblatt immer klingelt.
- **V6-Musterlösung:** Entwurf `privat/loesung-V6.entwurf.json` (Format wie `loesungen.json`, neues Feld `absichten`
  für Server-Schritte). Mit Entwurf bestehen Musterlösung (Plätze 1/14/60), «fertig aufgebaut» und alle Fehlersuche-Prüfungen.
  Übernahme in `verbund-loesung.js`/`loesungen.json` und das GitHub-Secret `DC_LOESUNGEN` macht der User.
- **Level-Editor:** Netz-Prüfungen eingebauter Levels sind jetzt auch in eigenen Levels erlaubt (u. a. `call`,
  `poePowered`, `vrrp`, `failover`). Test: jedes eingebaute Level besteht als Vorlage die Editor-Prüfung.
