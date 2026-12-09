# Plan v13 – Bürokomplex hinter dem Gang (Entwurf 2026-12-08)

Auslöser (User 2026-12-08): «dahinter ist ein Gang … dort ist dann später ein Bürokomplex mit Büro und Arbeitsplätzen,
Servicedesk und alles». Der Gang mit drei geschlossenen Türen (Servicedesk, Büros, Besprechung) steht seit 1.9.0
(Plan v12). Dieser Plan beschreibt, was hinter den Türen entsteht, wie es technisch eingebunden wird und in welchen
Etappen es kommt. **Status: Entscheidungen getroffen (User 2026-12-08), Umsetzung ab B1.**

## Ziel

Das Rechenzentrum bekommt «Kundschaft»: ein kleines Unternehmen mit Büros, Arbeitsplätzen, Servicedesk und
Besprechungsraum. Was die Lernenden im Serverraum bauen, wird am Arbeitsplatz sichtbar und prüfbar – vom Patchfeld bis
zum PC am Schreibtisch, und im Servicedesk kommen die Meldungen der Mitarbeitenden an. Das passt zu Konzept Kap. 1
(Einkauf → Einbau → Verdrahtung → Konfiguration → Betrieb) und schliesst die Lücke «Endgeräte und Support».

## Räume (Grundriss)

Koordinaten wie room_v3 (Blender, Meter; Gang y −2.2…−0.2, x 0…8, Gangwand bei y −2.2).

| Raum | Lage | Grösse | Inhalt |
|---|---|---|---|
| Grossraumbüro | hinter Tür «Büros» (x 2.6), x 0…5.2, y −8.4…−2.4 | 5.2 × 6 m | 6 Arbeitsplätze gemischt (Desktop-PC mit Monitor, Notebook, Notebook mit Dockingstation), Brüstungskanal mit beschrifteten Dosen, Drucker, Fenster nach aussen |
| Servicedesk | hinter Tür «Servicedesk» (x 6.7), x 5.4…8, y −8.4…−2.4 | 2.6 × 6 m | 2 Support-Plätze (Theke bei der Tür in v14 C0 entfernt), Ticket-Bildschirm an der Wand, Ersatzteilregal, beschriftete Dosen |
| Besprechung | hinter Tür «Besprechung» (Gang links), x −4.2…0, y −5.2…−0.2 | 4.2 × 5 m | Tisch für 8, Bildschirm/Beamer, Konferenztelefon, Bodendose im Tisch, Fenster |

Fenster nach aussen zeigen die Wiese (Aussenwelt deckt 400 m Radius ab, Tageslauf gilt auch dort).

## Netz-Idee (was die Lernenden tun)

- **Gebäudeverkabelung (User 2026-12-08):** In allen drei Räumen sitzen beschriftete Datendosen im Brüstungskanal
  (z. B. «B-01 … B-12» Büro, «S-01 …» Servicedesk, «K-01 …» Besprechung). Jede Dose ist fest mit einem Port eines
  Patchpanels «Gebäude» im Serverraum verbunden; welcher Port zu welcher Dose gehört, steht auf dem Panel-Etikett
  und im Plan. Im Serverraum wird diese Gebäudeverkabelung am Panel auf die Switches gepatcht – so wie heute die
  Tischdose (`kit_table_outlet`, `desk_patch`/`desk_unpatch`), nur mit vielen Dosen.
- **Einstellbar:** Die Zuordnung Dose ↔ Panel-Port ist Teil des Levels (Szenario) und im Level-Editor einstellbar,
  ebenso welche Geräte an welcher Dose hängen.
- **Kein Etagenverteiler** im Büro: alles endet im Serverraum (User-Entscheid).
- **Endgeräte gemischt:** Desktop-PC mit Monitor, Notebook allein, Notebook mit Dockingstation. Das Dock hat den
  Netzanschluss (Kabel Dose ↔ Dock), das Notebook steckt im Dock.
- **VLANs je Bereich:** Büro, Servicedesk/IT, Besprechung/Gäste – mit Routing und Firewall-Regeln aus den bestehenden
  Levels (L4, L5, L7).
- **DHCP** für die Arbeitsplätze (Kern kann DHCP), Drucker mit fester Adresse.
- **Servicedesk-Tickets:** Mitarbeitende melden Störungen («kein Netz am Platz 3», «Drucker druckt nicht»,
  «Gast-WLAN»), die Lernenden suchen den Fehler vom Arbeitsplatz zurück bis ins Rack. Baut auf dem Ticketsystem aus
  L12 (Betrieb) auf.

## Neue Levels (Vorschlag)

| Level | Titel (Arbeitstitel) | Lernziel |
|---|---|---|
| L28 | Arbeitsplätze anschliessen | Dosen patchen, Access-Switch, Uplink, DHCP, Ping vom PC ins Rechenzentrum |
| L29 | Servicedesk: erste Hilfe | Tickets der Mitarbeitenden lösen (falsche Dose, Port im falschen VLAN, Kabel defekt) |
| L30 | Besprechung und Gäste | Gäste-VLAN, nur Internet, kein Zugriff aufs Büro (Firewall/ACL) |
| (später) | Telefonie und PoE | VoIP-Telefone mit Strom über das Netzkabel, Voice-VLAN – **braucht Kern-Erweiterung** |
| (später) | WLAN | Access-Points, SSIDs je VLAN – **braucht Kern-Erweiterung** |

## Technik

- **Eigenes GLB** `assets/out/office_v1.glb` (eigener Blender-Task `blender/tasks/office_v1.py`, Lightmaps je Raum),
  nicht im Raum-GLB: Ladebudget (Konzept Kap. 10, Erstaufruf < 25 MB) und Polycount (max 300k pro Raum) bleiben
  eingehalten. Ziel < 6 MB, < 150k Tris.
- **Nachladen:** Das Büro-GLB lädt im Hintergrund nach dem Levelstart (oder spätestens beim Öffnen einer Gang-Tür);
  bis dahin bleiben die Türen zu. Levels ohne Büro-Inhalt brauchen es nicht.
- **Türen:** Die drei Gang-Türen bekommen dasselbe Scharnier-Prinzip wie die Serverraum-Tür (gang.js,
  `corridor.doors` im Manifest). Kollider und begehbare Flächen kommen aus einem `office`-Manifest.
- **Arbeitsplätze:** PCs/Notebooks sind Kern-Geräte (`pc`), Dosen sind Slots wie `slot_fix_outlet`. Der Kern bleibt
  die einzige Wahrheit (Konzept Kap. 1): Dose ↔ Panel-Port ist eine feste, im Level definierte Verbindung, gepatcht
  wird am Panel im Serverraum, am Platz steckt das Kabel Dose ↔ PC bzw. Dock.
- **Neue Bausatz-Geräte:** `kit_desktop_pc` (Tower), `kit_monitor`, `kit_dock` (Dockingstation), `kit_wall_outlet`
  (Doppeldose im Kanal mit Etikett), `kit_patchpanel_building` (Panel mit Etiketten «Gebäude»); Notebook gibt es
  schon. Polycount je Gerät < 50k (Ziel < 2k), LEDs nach Namenskonvention.
- **Mitarbeitende:** zuerst ohne Figuren (Namensschild am Platz, Ticket nennt Name und Platz). Figuren (Mixamo,
  sitzend) erst später – Polycount und Ladezeit.
- **Assets nach CLAUDE.md:** Bevel, nur ambientCG/Poly-Haven-Sets (Teppich, Holz, Akustikdecke – neue Sets im
  Herkunftsregister), Referenzfotos `docs/refs/office_*` für den Realismus-Check, Kabel mit Durchhang.
- **Minikarte:** zeigt Serverraum, Gang und Büros (heute nur Serverraum).

## Etappen

| Etappe | Inhalt | Ergebnis |
|---|---|---|
| B1 | Räume bauen (Blender): Schale, Fenster, Möbel, Brüstungskanal mit beschrifteten Dosen; neue Geräte (PC, Monitor, Dock); Renders + Referenzvergleich | office_v1.glb, begehbar, noch ohne Netz |
| B2 | Spiel: Nachladen, Türen öffnen, Kollision, Minikarte, Licht (gebacken + Aussenfenster) | Büros im Spiel begehbar |
| B3 | Netz: Dosen ↔ Gebäude-Panel im Serverraum, PCs/Notebooks/Docks als Kern-Geräte, Zuordnung im Level-Editor, Prüfungen | Grundlage für L28 |
| B4 | Levels L28–L30, Servicedesk-Tickets, Hilfe, Arbeitsblätter (lokal) | spielbar |
| B5 | Abschluss: Tests, Changelog, Release | Release 2.0.0 (grosser Schritt) |

Später, eigener Plan: Telefonie/PoE und WLAN (Erweiterung im leyoNET-Kern, Submodul `vendor/leyonet`).

## Entscheidungen (User 2026-12-08)

1. **Umfang:** alle drei Räume im ersten Schritt (Grossraumbüro, Servicedesk, Besprechung).
2. **Arbeitsplätze:** gemischt – Desktop-PC mit Monitor, Notebooks, Notebooks mit Dockingstation.
3. **Dosen:** Wanddosen im Brüstungskanal, überall, beschriftet.
4. **Verkabelung:** Dosen fest verbunden mit einem Patchpanel im Serverraum (Gebäudeverkabelung), dort verlinkt;
   Zuordnung im Level einstellbar. Kein Etagenverteiler im Büro.
5. **Figuren:** später; zuerst Namensschilder an den Plätzen.

6. **Version:** Release 2.0.0 (User 2026-12-08, bei B5).

## Stand B1 (2026-12-08)

- `blender/lib/office_v1.py`, Task `blender/tasks/office_v1.py` -> `assets/out/office_v1.glb` (+ Manifest: Räume,
  28 Dosen B-01…B-14, S-01…S-08, K-01…K-06, 10 Arbeitsplätze `slot_ws_*` mit Art desktop/notebook/notebook_dock,
  Druckerplatz). Rund 111k Dreiecke.
- Gang-Türen (room_v3): echte Öffnung mit Zarge und drehbarem Blatt (Vision-Glas), Schild an der Wand; Manifest
  `corridor.doors[]` mit Scharnier, Winkel, Box. Teeküche entfällt, der Servicedesk geht über die ganze Tiefe.
- Teppich: ambientCG Carpet016 (CC0), graublau getönt. Besprechung: leichte Freischwinger (Polycount).
- Offen in B1: neue Bausatz-Geräte (Desktop-PC, Monitor, Dockingstation) im Kit.


## Stand B2 (2026-12-08)

- `game/src/office.js`: Büro-GLB lädt 4 s nach dem Levelstart im Hintergrund (oder beim ersten Öffnen einer Gang-Tür,
  Meldung «Bürotrakt wird geladen …»). Lightmaps wie der Raum (`room.applyLightmaps`), gebündelt (`batchRoom`,
  16 Draw-Calls), nur sichtbar ausserhalb des Serverraums bzw. bei offener Serverraum- und Büro-Tür.
- Wände aus dem Manifest (`officeWalls`, sofort, ohne GLB), Öffnungen an den drei Gang-Türen (`cutDoors`); Möbel-Kollider
  aus dem GLB (Tische, Theke, Regal, Sideboard, Besprechungstisch + Stühle). Bürostühle am Platz sind kein Hindernis
  (stehen zwischen Spieler und Tisch).
- `gang.js`: die drei Büro-Türen öffnen/schliessen mit E (Blatt schwenkt in den Raum, Kollider zu = Öffnung, offen =
  Blatt-Box nach dem Schwenk). Beim Levelstart alle zu.
- Minikarte: im Serverraum wie bisher, ausserhalb ganzer Komplex (Serverraum, Gang, Büros mit Namen, Tische).
- Spielstand: Position im Büro wird wiederhergestellt (lädt das Büro vorher).
- Büro-GLB neu gebaut: Schwelle in den Türöffnungen (vorher sah man in der Wanddicke die Wiese), Ausrichtung der
  Arbeitsplätze B1–B6/S1/S2, der Dosen und des Druckerplatzes korrigiert (Geräte blicken lokal −y zum Nutzer).
- Test `game/scripts/check-office.mjs` (in `npm run check`): Öffnungen, Wege Gang → Räume, Türblatt zu/offen,
  Wände zwischen den Räumen, jeder Platz und jede Dose erreichbar (Flutfüllung, Spieler-Radius 0.25 m).

## Stand B3 (2026-12-08)

- Bausatz (kit.glb, `blender/tasks/kit.py`, Test `test_kit_office.py`): `kit_wall_outlet` (Keystone-Einsatz je Buchse,
  Port 01), `kit_desktop_pc` (Mini-Tower + Monitor 24″, Port 01, LEDs p01/pwr, Bildschirm `<pc>_screen`), `kit_dock`
  (Port 01, LEDs p01/pwr). Polycount 326 / 4.9k / 1.8k Tris.
- `game/src/site.js`: Standort-Manifest = Serverraum + Büro (Arbeitsplätze, 28 Dosen als feste Plätze, Docks an den
  Plätzen «notebook_dock»); gleich im Spiel, im Server-Kern und in den Checks.
- Kern: Rollen `pc` (leyoNET-PC, immer an), `dk` (Dock: Endpunkt = eingestecktes Notebook, Notebook-Port 01 dann
  gesperrt), `wd` (Datendose, passiv wie die Tischdose). Büro-Einrichtung nur in Levels mit `scenario.buero`.
  Gebäudeverkabelung `scenario.gebaeude: { panel: 'pp1', dosen: { 'B-01': 1, … } }` (ohne `dosen` der Reihe nach
  B, S, K bis Port 24) = feste Leitungen (trunks mit `building: true`, nicht in der Gitterrinne gezeichnet).
  `_trunkFar` prüft jetzt alle Leitungen eines Panels. Ping-/Web-Ziele auch vom PC (`from: 'pc1'`).
- Spiel: Desktop-PC (Artikel `desktop-pc`, CHF 1100) und Notebooks an die Arbeitsplätze stellen, Prompts «Datendose
  B-03», «Desktop-PC PC1 (Büros, Platz 1)», Port-Hinweis «→ Datendose B-03 (Gebäude)» bzw. «→ Gebäude-Panel PP1 Port 2».
- Netzplan: PC, Dock und Dosen erscheinen, sobald ein Kabel daran steckt; Dock ↔ Notebook als Verbindung.
- Level-Editor: Abschnitt «Bürotrakt» (Bürotrakt an/aus, Gebäude-Panel, Port je Dose, «der Reihe nach»);
  Prüfung `levelcheck.checkBuero` (Panel, Dose bekannt, Port 1–24, kein Port doppelt).
- Test `game/scripts/check-buero.ts` (in `npm run check`).
- Offen für B4: DHCP-Server für die Arbeitsplätze im Level, PC-Bildschirm/Terminal am Arbeitsplatz, Levels L28–L30,
  Servicedesk-Tickets. Kette über zwei passive Stationen (Dose → Gebäude-Panel → Trunk → anderes Panel) wird nicht
  aufgelöst – Gebäude-Panel direkt auf den Switch patchen.

## Stand B4 (2026-12-08)

- **L28 Büro: Arbeitsplätze anschliessen** – PC (B1), Notebook im Dock (B2), Notebook (B3) an die Dosen B-01/B-03/B-05,
  Gebäude-Panel PP1 Port 1/3/5 auf SW1, DHCP-Pool BUERO auf RT1 (Rack-Konsole), DHCP an den Plätzen, Ping vom PC und
  Intranet im Browser (SRV1 192.168.10.80).
- **L29 Servicedesk: erste Hilfe** – fertiges Büro, Platz S1 = Servicedesk-PC. Noah Frei (B4) an Dose B-10 ohne
  gepatchten Panel-Port; im Betrieb drei Meldungen (Kabel defekt am Platz B1, Port abgeschaltet für B2, Port im
  falschen VLAN für B3).
- **L30 Besprechung und Gäste** – Gast-Notebook K1 an Dose K-01 (Port 23), VLAN 30 GAESTE am Switch, ETH2 des Routers
  mit eigenem Netz und DHCP-Pool, Zugriffsliste am Switch-Port (leyoNET-Router kennen keine ACL), Internet über NAT.
- Kern: neue Störung `vlan` (nur mit `scenario.buero`), Tickets aus dem Büro nennen Mitarbeitende und Platz
  (`PERSONEN`, überschreibbar mit `scenario.personen`), Vorfälle dürfen ein Gerät als Ziel nennen (`target: 'pc1'`).
  PCs hängen fest am Strom (`hardwired`, sonst schaltete der Stromabgleich ihr Interface ab). `inNetwork` prüft bei
  DHCP-Geräten die bezogene Adresse. Dosen-IDs folgen den Gebäude-Ports: wd1 = B-01 … wd15 = S-01 … wd23 = K-01.
- Spiel: PC-Fenster ohne Ausschalten, Prompt «PC benutzen», Monitor zeigt die DHCP-Adresse, Hilfe «Gang und Büros»,
  «Datendosen und Gebäude-Panel», «Desktop-PC», «Servicedesk». Lehrperson: Störung «Port im falschen VLAN».
- Tests: check-levels spielt L28–L30 durch (inkl. Nachspiel auf dem Server), 761 Checks grün, Server-Tests 30/30.
- Nicht gemacht: Arbeitsblätter (lokal, `arbeitsblaetter/`) – die Vorlage deckt bisher nur L1–L7 und V1–V5 ab;
  L28–L30 brauchen eigene Seiten (Bilder aus dem Büro) → mit B5 oder eigenem Auftrag.

## Stand B5 (2026-12-08)

- Version 2.0.0 in `info.js` (Versionsliste im Menü), `game/package.json`, Lockfile, `server/package.json`, CHANGELOG,
  `docs/STATUS.md`.
- Abschlusstests: `npm run check`, `vite build`, `build:server`, Server-Tests, Herkunft-Prüfung.
- Release-Ablauf wie bisher: PR develop → main (Merge nur mit Go des Users), Tag `v2.0.0` auf main → Workflow legt einen
  Entwurf des GitHub-Release an, danach main zurück nach develop.
- Weiterhin offen: Arbeitsblätter L28–L30 (lokal), Telefonie/PoE und WLAN (eigener Plan).
