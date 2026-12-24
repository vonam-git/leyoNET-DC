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
| K5 | Neue Endgeräte | `printer`, `smartphone`, `display` + Blender-Modelle | erledigt |
| K6 | Oszilloskop | `signal.ts`, `analog.ts` (Leitungscodes, Augendiagramm) + Blender-Modell | erledigt |
| K7 | Telefonie im Verbund | SIP-Trunk zwischen zwei Telefonanlagen, Wählplan | erledigt |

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

### W – Wohnliches Büro (User 2026-12-22, fotorealistisch)

«Im ganzen Büro soll Wärme rein»: Pflanzen, warme Wandfarben, warmes Licht, Bilder (Cover der eigenen Musik von
vonam.ch/musik mit schönem Rahmen), Stifte auf dem Pult, Parkett mit Holzstruktur. Nur Web-GLBs (`office_v1`,
`office_ext`; HD-Stufe siehe M).

- **Lib `blender/lib/wohnlich.py`** (einzeln getestet: `blender/tasks/test_wohnlich.py`):
  - `build_plant` floor/desk: Drehkörper-Topf mit Untersetzer, Erde, Stämme als CatmullRom-Röhren, Blätter als echte
    Blattflächen in der Kontur von Leaf001 (aus der Opacity-Map vermessen, V-Falte, hängende Spitze), kein Alpha →
    backt sauber in die Lightmap. Topf mit Bevel, Laub als Kind-Objekt `<name>_laub` ohne Bevel (organisch, Polycount).
  - `build_picture`: Nussbaum-Rahmen 30 mm, Passepartout, Druck aus dem Cover-Atlas, Glas davor (ungebacken).
  - `build_pen_cup`: Keramikbecher mit Kugelschreibern (Kappe, Clip) und Bleistift.
  - `decorate(spec)`: platziert alles; Bodenpflanzen werden von den Wänden weggeschoben, Abbruch, wenn ein Topf in
    einem Möbel steht.
- **Cover:** `blender/data/vonam_covers/` (SVG je Cover aus `music.js` der Seite + Atlas 4 × 4 à 512 px, mit Chromium
  gerastert). © 2026 Mark v. A., im Herkunftsregister als «nicht Teil der AGPL» vermerkt.
- **Räume:** Büros B, S, K, C, E, L mit Eichenparkett (WoodFloor051; B und C mit dezenten Laufspuren), Wände warmes
  Sandweiss, je eine Akzentwand (Salbei, Ocker, Terrakotta), Leuchten 3000 K (`led_diffuser_warm`). Gang, Verteiler
  und Druck/Kopie bleiben technisch.
- **Deko:** 11 Bodenpflanzen (Kollider `plant_floor_*` im Spiel), 19 Bilder über den Tischen und an den Akzentwänden,
  15 Stiftebecher und 8 Tischpflanzen am freien Tischende (Geräte, Telefon und Dock stehen am anderen Ende), Pflanze
  auf der Empfangstheke.
- **Polycount:** office_v1 216k, office_ext 213k, room_v3 211k Dreiecke (Limit 300k; Stand Möbel/Fenster/Türen 23.12.).
- **Optimierung:** `--simplify false` in OPTIMIZE_CMD – simplify hatte Dreiecke offener Wandflächen (Aussenseite der Ostflügel-Wand) entfernt.
- **Bevel:** Kabelrinnen und Unterboden mit Detail-Bevel (0.5 mm / 2 Segmente) statt 2 mm / 3; Unterboden in Stützen (`underfloor`) und Rinnen (`underfloor_trays`) geteilt, sonst je > 50k.

### M – Möbel, Fenster, Türen (User 2026-12-22, «nicht einfach Klötze»)

Entscheide (Rückfragen 2026-12-22): Tische weiss mit runder Kante auf schwarzem C-Fuss, alle Möbel im selben Stil,
Fenster mit schlanken Alu-Rahmen bei gleicher Öffnung, Büros auch in HD.

- **Lib `blender/lib/buero_moebel.py`** (einzeln getestet: `blender/tasks/test_buero_moebel.py`):
  - `build_office_desk`: HPL-Platte weiss (Plastic010), Ecken R 20 mm, Kante 4 mm gerundet; Gestell mattschwarz
    pulverbeschichtet (C-Fuss: Kufe mit Stellfüssen, Säule an der Wandseite, Ausleger, Traverse), Kabelwanne unter der
    Wandkante. `wall=0`: T-Fuss (Besprechungstisch). Namen wie bisher (`<name>_top` mit `leyonet_desk_top`, `_frame`).
  - `build_office_chair`: Fünfstern Alu, Doppelrollen, Netzrücken mit Lordosenstütze, 3D-Armlehnen, Sitzpunkt
    `<name>_sit`. `build_cantilever_chair`: Freischwinger aus Chromrohr (CatmullRom) für die Besprechung.
  - `build_shelf` (Stahl schwarz, Eichenböden, Kreuzverband), `build_sideboard` (weiss, Griffleisten schwarz),
    `build_reception` (Theke weiss mit Eichenablage). Kollider-Namen im Spiel unverändert.
- **Fenster** (`office_v1.window_unit`, auch Ostflügel): Blendrahmen Alu anthrazit RAL 7016, zwei Dreh-Kipp-Flügel
  mit Stulp, Griffe Chrom, Isolierglas; Fensterbank aus Naturstein (Marble006). Öffnungen unverändert.
- **Türen** (`room.build_door(style="office")`, Gang- und Ostflügeltüren): Zarge anthrazit, Blatt Eiche furniert
  (Maserung senkrecht durchgehend), Glasstreifen auf der Bandseite, Edelstahl-Drücker mit Rosette, Türschliesser.
  Die Serverraumtür bleibt eine Stahltür.
- **Serverraum:** Arbeitsplatz am Pult ebenfalls mit dem neuen Tisch und Bürostuhl. Unterboden in zwei Assets
  (`underfloor` Stützen, `underfloor_trays` Stromrinnen), Kabelrinnen und Unterboden mit Detail-Bevel 0.5 mm / 2
  (vorher je über 50k Dreiecke, room_v3 brach beim Polycount ab).
- **Ref-Vergleich Büros:** Rauchmelder an der Decke je Raum (`smoke_detectors`, frei von Leuchten und AP-Punkten),
  glasierter Cremetopf statt fleckiger Terrakotta.
- **HD:** `blender/tasks_hd/office_hd.py` (privat) baut office_v1/office_ext mit 2K-Texturen und Lightmaps 4096/2048;
  das Spiel lädt sie in der Stufe HD (`HD_BYTES.buero`, `.ostfluegel`), sonst die Web-Fassung.

### A – Aussenwelt fotorealistisch (User 2026-12-22)

Entscheid: HDRI-Himmel + 3D-Wiese + Bäume.

- **Himmel:** Poly Haven «Kloofendal 48d Partly Cloudy (Pure Sky)» (CC0), obere Hälfte als `assets/out/himmel.jpg`
  (4096 px, 0.3 MB; HD 8192 px). Kuppel um die Kamera (`aussen_natur.himmelKuppel`), dreht sich mit der Sonne des
  Tageslaufs, damit die Sonne im Bild dort steht, woher das Licht kommt; Morgen, Abend und Nacht blenden auf den
  bisherigen three-Sky über. Abweichung: Bild statt GLB, nicht über bake.py (wie `room_v3_env.hdr`).
- **Wiese:** 3D-Grasbüschel als Instanzen (16 Halme je Büschel, Wind im Shader), dicht am Haus, bis 45 m;
  Anzahl je Grafikstufe (15 % / 40 % / 75 % / 100 % von 20 000, HD 40 000). Boden der Wiese im Spiel abgetönt und
  mit grossen Flecken gegen das Kachelmuster.
- **Lib `blender/lib/landschaft.py`** (Test `blender/tasks/test_landschaft.py`, Export `blender/tasks/aussen_natur.py`
  → `assets/out/aussen_natur.glb`, 3.8 MB): Laubbäume (3 Varianten, Krone dicht als ausgebeulte Ellipsoid-Schale,
  Blätter aus Leaf001), Büsche (2), Fernbaum für den Waldrand, Kiesweg (Gravel022) mit Stahlkante zur Statue.
  Das Spiel setzt sie als Instanzen: 14 Bäume, 15 Büsche, 260 Fernbäume in Waldstücken 100–170 m (Niedrig 90).
  Blätter mit Durchscheinen und Kronen-Schattierung. HD: `blender/tasks_hd/aussen_natur_hd.py` (privat).
- Dunst passend zum Horizont der HDRI (vorher fast weiss).

### D – Demo-Levels (User 2026-12-22)

- `DEMO` (Web): acht volle Racks, Netzwerk-Rack mit PoE-Switch, WLAN-Controller und Intranet.
- `DEMOB` (nur Desktop-App, das Web sperrt den Bürotrakt seit 2026-12-15): dazu das ganze Büro, alle Plätze mit
  Geräten, Telefonie, WLAN, Drucker, Raum-Display. Prüfung `game/scripts/check-demo.ts`.


### Q – Qualität 10/10 (User 2026-12-23: «aktuell vielleicht 4 von 10»)

Ziel: keine Überschneidungen, saubere Schatten, warmes Licht, Lichtschalter in jedem Raum. HD (Desktop) 10/10,
Web realistisch ~8/10 (Textur-/Dateigrenzen). Reihenfolge verbindlich (User):

1. **Messung** – feste Kamerapositionen (`game/scripts/qualitaet.mjs`), Web und HD, Bildreihe nach jeder Etappe;
   Noten je Bild für Licht, Schatten, Material, Details, Fehler; Vergleich mit `docs/refs/`.
2. **Strenge Überlappungsprüfung** – Blender: Mesh-gegen-Mesh (BVH) aller Objekte mit Toleranz, Schwebe-Test
   (Abstand zur Auflage > 2 mm); Spiel: platzierte Geräte gegen alles Statische. Ziel 0 Treffer.
3. **Licht und Schatten** – feinere Lightmaps, mehr Samples, Entrauschen; Kontaktschatten der Möbel im Boden-Bake;
   SSAO und Kontaktschatten für platzierte Geräte (HD voll, Web ab «mittel»); Tonemapping/Belichtung, warme
   Farbtemperatur in Büros.
4. **Lichtschalter je Raum** – jeder Schalter schaltet nur sein Licht (User): pro Raum eigene Licht-Lightmap.
5. **Details** – Heizkörper, Storen, Rasterdecke, Papierkörbe, Kabel/Bodendosen, Whiteboard, Garderobe, Gang
   (Bilder, Pflanzen, Pinnwand); Budget 300k (Web) je Raum, sonst Meldung.
6. **Aussen** – Nebelstreifen dünner, Baumvarianten.
7. **Filme** neu aufnehmen (Web + HD).

**Q1 Messung (Grundlinie 2026-12-23, `game/scripts/qualitaet.mjs`, Bericht in blender/render/qualitaet/):**
SSIM gegen Cycles (Fenster ausgeblendet) Web 0.867, HD 0.877. Büros zu hell (+10…30 Stufen), zu kalt (Rot/Blau
1.03–1.19 statt 1.23–1.55 in Cycles), zu wenig Kontrast (Spanne 139 statt 202 im Empfang). Ursache gefunden:
das bläuliche HemisphereLight (0.6, #dfe6ff) wirkt auch auf gebackene Flächen (doppelt, kalt) -> Etappe 3.
`setLights` dimmt nur den Serverraum; in den Büros schaltet der Schalter nichts -> Etappe 4.
Neue Referenzfotos Büro (CC0) in docs/refs/.

**Q2 Überlappung (2026-12-23):** `blender/check_overlap.py` (Durchdringung mit Strahl-Test, Z-Fighting < 0.5 mm nur bei
echter Deckung, Schweben > 2 mm inkl. Dreieck-Schnitt), Test `tasks/test_check_overlap.py`, Raum-Tasks brechen bei Funden
ab. Erstlauf: office_v1 11/28/5, office_ext 15/16/6, room_v3 3/0/4 (Durchdringung/Z-Fighting/schwebt). Behoben: Lehnenträger
durch die Lehne, Fensterbank 19 mm im Kabelkanal, Feuerlöscher 15 mm vor der Wand, Plattenheber im Haken, Sockelleisten
in den Ecken, Etiketten/Buchsen/Deckelfuge am Kanal, Griffleisten Sideboard/Drucktisch, Notausgang-Schild, Schalter-LED,
Bodendurchführungen, Wanddisplay-Rahmen, Innenfarbe in der Trennwand, Stifte im Becher. Jetzt alle drei Räume 0/0/0
(erlaubt: Scheibe in der Rahmenfalz). Spiel: `game/scripts/ueberlappung.mjs` (Geräte gegen alle statischen Dreiecke und
gegeneinander, Hüllen aus `placement.devBoxes`): Rack-Scharniere ragten 6 mm ins Nachbar-Rack, Empfangs-Notebook 2 cm in
der Theke (Slot E1 4 cm nach hinten). Wirksam nach dem nächsten Bake (Räume, Bausatz).

**Q3 Licht/Schatten (2026-12-23):** Hauptursache der flauen Bueros: die Lightmaps liegen im glTF-Okklusions-Slot, toktx
kodierte sie als R8 (nur Rotkanal) - im Spiel grau, das warme 3000-K-Licht fehlte. `game/scripts/lightmap-rgb.mjs` markiert
sie vor uastc/etc1s als Farbe (Web: bake.OPTIMIZE_CMD, HD: office_hd/room_v3_hd). office_v1 danach: Waerme R/B 1.38 zu Cycles
1.39 (vorher 1.11), Helligkeit 155 zu 157. Dazu: Hemisphaerenlicht nicht auf gebackene Flaechen, Tuerblaetter ohne Lightmap
(Bueroseite war schwarz), Kontaktschatten unter Geraeten (`kontakt.js`), Moebel-Lightmaps 2048 / Serverraum-Tisch 1024.
Kein SSAO: ohne Composer-Kette teuer, die Kontaktschatten der gebackenen Flaechen liegen schon in der Lightmap.

**Q4 Lichtschalter (User: «jeder lichtschalter soll nur sein licht»):** 11 Zonen (Serverraum, Gang, B, S, K, G, V, D, L, C, E),
Schalter `light_switch_<Zone>` innen neben jeder Tuer (Serverraum bleibt `light_switch_1`, Gang `light_switch_gang`).
`licht.js` dimmt im Shader nach Weltposition und Raum-Rechteck aus den Manifesten (keine Extra-Texturen, Web = HD);
aus: Lightmap 22 %, Leuchtenflaeche 0.5 % Emission. Grundlicht/Umgebung folgen der Zone, in der man steht.

**Q5 Details:** `blender/lib/details.py` - Heizkoerper (Typ 22, Thermostat, Rohre) und Raffstoren (aussen, verschiedene
Behanghoehen) an jedem Fenster, Whiteboard mit Netzwerkskizze (Besprechung), Garderobe + Schirmstaender (Empfang),
Papierkoerbe unter den Arbeitsplaetzen (nicht im Grossraumbuero 2: dort der Easteregg-Korb), Wasserloeschposten (Gang,
Gang Ost). Bewusst nicht: Bodendosen (saehen aus wie benutzbare Datendosen), Rasterdecke (Leuchtenraster passt nicht
auf 600 mm, waere ein Umbau aller Leuchten).

**Q6 Aussen:** Dunst ab 60 statt 35 m (deckend weiter bei 200 m), Baumvarianten Pappel (`build_tree(crown=...)`) und
Fichte (`build_conifer`), je Web und HD gleiche Knoten.

HD-Grenze (User 2026-12-23): 200 MB je GLB, dazu Grafikspeicher-Schätzung der Texturen < 512 MB je GLB (check-hd.mjs).

**Abschluss Q2-Q6 (2026-12-23):** Web und HD neu gebacken. Pruefung: Blender-Ueberlappung 0/0/0 in allen drei Raeumen,
Spiel-Ueberlappung DEMOB 0 Treffer bei 164 Geraeten, SSIM-Mittel zu Cycles web 0.861 / hd 0.870 (18 Ansichten; die
schwaecheren Werte im Serverraum und in der Leitung kommen von der Aussicht: Cycles-Referenz hat weissen Hintergrund,
das Spiel Himmel und Landschaft), check-hd und npm run check OK. HD-GLBs 39-101 MB.
Wasserloeschposten ohne Sichtfenster (wirkte im Spiel wie ein Loch), stattdessen Schildfeld mit Haspel-Piktogramm.

**Q7 Filme:** Web und HD neu aufgenommen (nur lokal, werbung/v2/film/). HD-Schnitt: «gang» ab Bild 0 (die Aufnahme hat
150 Bilder), Kamerafahrt «haus» endet weiter vom Baum (Aeste hingen ins Bild).

### Nachtrag Lightmaps Web (2026-12-23)

Im Etagenverteiler (und schwaecher an der Serverraum-Decke) zeigte die Web-Stufe grobe helle Bloecke und einen
Gelbstich; HD war sauber. Ursache: Die Lightmaps sind dunkel kodiert (Mittel ~0.09, im Spiel ~x47) und liefen durch
ETC1S - dessen Block- und Farbfehler werden so verstaerkt. Neu in `bake.OPTIMIZE_CMD`: Lightmaps (`LM_*`) als UASTC
(Stufe 2, RDO Lambda 2, zstd), alles andere wie bisher. Neu optimiert aus den Roh-GLBs (kein neuer Bake):
office_ext 11.4 -> 13.4 MB, office_v1 11.2 -> 13.3 MB, room_v3 12.0 -> 13.7 MB. Grafikspeicher gleich (BC7/ASTC).
SSIM Web 0.861 -> 0.863. Ladebudget: Der erste Aufruf (Serverraum + Bausatz + Aussen + Code) lag schon vorher bei
rund 29.5 MB, ueber der Konzept-Grenze von 25 MB; jetzt etwa 31 MB. Darum laedt aussen_natur.glb (4.7 MB) erst nach
dem Bausatz: bis das Spiel bereit ist, laedt der Build 26.5 MB (Code 0.6, Umgebung 0.3, Raum 13.7, Bausatz 11.9), die
Landschaft kommt danach (gemessen mit vite preview).

### VR – 3D-Brille vorbereitet (User 2026-12-23: «auch mit einer 3D-Brille spielen», Web und Desktop-App, am Schluss)

- **Web (WebXR immersive-vr), `game/src/vr.js`:** Kamera auf einem Rig an der Spielerposition (Boden = Spielboden,
  `local-floor`). Linker Stick laufen in Blickrichtung, rechter Stick drehen in 30-Grad-Schritten, echtes Gehen
  verschiebt den Spieler mit Kollision. Rechter Abzug benutzen, rechter Griff/B abbrechen, linker Abzug naechstes Teil,
  Y Menue. Gezielt wird mit dem Strahl des rechten Controllers: alle Treffer-Abfragen laufen ueber `vr.aim`
  (ohne VR = Fadenkreuz, also unveraendert). Hinweiszeile und Meldungen erscheinen auf einer Tafel im Blickfeld.
- **Fenster in der Brille (`game/src/vr-panel.js`, User 2026-12-23):** Das offene Fenster (.ui-win) erscheint als Tafel
  1.25 m vor dem Kopf. Es bleibt HTML: ein Klon mit allen Stilregeln, Eingabewerten, Scroll-Stand und Leinwaenden wird
  per SVG foreignObject gezeichnet (Chromium sperrt die Leinwand dabei nicht) - bei jeder Aenderung (hoechstens alle
  150 ms), sonst jede Sekunde. Bedienen: Strahl trifft die Tafel, der Punkt geht per elementsFromPoint an das echte
  Fenster (nachgestellte Maus-Ereignisse, alle Handler unveraendert); Auswahllisten schalten weiter, Schieberegler
  ziehen. Rechter Stick scrollt, Griff/B/Y schliessen. Ist ein Textfeld aktiv, erscheint eine Tastatur (QWERTZ +
  Zeichen, Tab, Pfeile, Enter als keydown wie die Touch-Tasten des Terminals); eine echte Tastatur am PC geht auch.
  Solange ein Fenster offen ist, laeuft und benutzt der Spieler nichts. Klassen-Sperre: Hinweis auf der Tafel.
- **Desktop-App:** WebView2/WebKitGTK koennen kein WebXR. «VR starten» ruft den Tauri-Befehl `vr_im_browser`: ein
  Server nur auf 127.0.0.1 (zufaelliger Port, fremde Host-Namen abgewiesen) liefert die eingebetteten Dateien aus und
  oeffnet das Spiel im Standardbrowser (Chrome/Edge mit SteamVR, Meta Link oder Windows Mixed Reality). Dort gilt es
  als Desktop-Version (`?app=vr`, Buero offen, HD waehlbar). Spielstaende des Browsers sind getrennt von denen der App.
- **Test ohne Brille:** `node scripts/vr-test.mjs` (IWER emuliert eine Meta Quest 3): 18/18 - dazu Menue per Y als
  Tafel, Klick per Strahl, Scrollen, Notebook per Strahl einschalten, Terminal-Reiter, «help» auf der Tastatur
  tippen und ausfuehren, Schliessen per B und Y. Bilder der Tafel in blender/render/vr/. Lokaler App-Server als
  Kopie gegen game/dist getestet (Spiel laedt ohne Fehler, fremder Host 404, `..` 404). Die Rust-Huelle ist fuer
  Windows typgeprueft (`cargo check`), aber noch nicht gebaut - auf dem Notebook mit echter Brille ausprobieren.
