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
