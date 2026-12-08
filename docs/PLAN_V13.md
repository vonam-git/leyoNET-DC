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
| Servicedesk | hinter Tür «Servicedesk» (x 6.7), x 5.4…8, y −8.4…−2.4 | 2.6 × 6 m | Theke mit 2 Support-Plätzen, Ticket-Bildschirm an der Wand, Ersatzteilregal, beschriftete Dosen |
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

Noch offen: Version des Releases (2.0.0 oder 1.x) – entscheiden bei B5.

## Stand B1 (2026-12-08)

- `blender/lib/office_v1.py`, Task `blender/tasks/office_v1.py` -> `assets/out/office_v1.glb` (+ Manifest: Räume,
  28 Dosen B-01…B-14, S-01…S-08, K-01…K-06, 10 Arbeitsplätze `slot_ws_*` mit Art desktop/notebook/notebook_dock,
  Druckerplatz). Rund 111k Dreiecke.
- Gang-Türen (room_v3): echte Öffnung mit Zarge und drehbarem Blatt (Vision-Glas), Schild an der Wand; Manifest
  `corridor.doors[]` mit Scharnier, Winkel, Box. Teeküche entfällt, der Servicedesk geht über die ganze Tiefe.
- Teppich: ambientCG Carpet016 (CC0), graublau getönt. Besprechung: leichte Freischwinger (Polycount).
- Offen in B1: neue Bausatz-Geräte (Desktop-PC, Monitor, Dockingstation) im Kit.

