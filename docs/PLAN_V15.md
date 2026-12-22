# Plan v15 – HD-Stufe für die Desktop-App (Entwurf 2026-12-10)

Auslöser (User 2026-12-10): «Ab wann müssen wir 2 Versionen machen, eine Webversion, abgespeckt aber mit Klassen und
allem, dann aber separat eine Download-Version mit Multiplayer-Mode und allem, welches dann auch in der Grafik viel besser
wird?» Antwort darauf (User 2026-12-10): «Alles auf einer Version, dann einfach HD-Update finde ich gut, gerne Testraum
machen. HD-Assets privat halten, in einem privaten Repo.»

**Status: H1 Testraum, H2 Grafikstufe «HD» und HD-Bausatz (Geräte, Rack, Kabel) gebaut, HD-Grenzen bestätigt (User 2026-12-16). Offen: Test auf Windows, dann Tauri und Verteilung (H4).**

## Grundsatz

- **Ein Spiel, eine Codebasis.** Web (dc.leyonet.ch) und Desktop-App haben denselben Code, dieselben Levels, Klassen,
  Team-/Verbund-Modus. Keine zweite, getrennt gepflegte Version.
- **HD ist ein Update der Grafik, kein anderes Spiel:** ein zusätzlicher Asset-Satz (höhere Auflösung, mehr Geometrie,
  bessere Lightmaps) plus teurere Effekte (Echtzeit-Schatten, SSAO), aktiv nur in der Desktop-App, wenn das HD-Paket
  installiert ist. Fehlt es, läuft die App wie heute mit den Web-Assets.
- **Multiplayer gehört allen – und gibt es schon:** Der Team-Modus (Plan v6) läuft über den Klassen-Server, im Browser
  wie in der App (gemeinsames Rechenzentrum, Mitspieler sichtbar, später Beitretende bekommen den Stand). Er wird nicht
  an die Desktop-App gebunden (die Schulklassen spielen im Browser). Ausbau bei Bedarf in einem eigenen Plan (v16).
- Die Web-Stufe bleibt der Massstab für die Lernziele: Was im Web nicht geht, darf kein Level voraussetzen.

## Wann eine zweite Stufe nötig wird (Messpunkte)

Heute ist keiner erreicht (Erstaufruf Web ~17.5 MB, room_v3 10.7 MB). Die HD-Stufe wird vorbereitet, nicht erzwungen.
- Erstaufruf im Web über ~30–40 MB
- Ziel-Hardware (Schul-iPads, Intel-iGPU) unter 30 FPS auf «Mittel»
- Gewünschte Grafik braucht Effekte, die auf der iGPU nicht tragbar sind (Echtzeit-Schatten im ganzen Gebäude, SSAO überall)
- Funktion braucht Natives (lokale Dateien, LAN-Server in der App)

## Wichtig zu wissen

- **Tauri macht die Grafik nicht besser.** Die App nutzt den Browser des Systems (WebView2 / WebKitGTK) – dieselbe WebGL-
  Grafik wie im Web, unter Linux eher langsamer. Besser wird es nur durch bessere Assets und Effekte. Für WebGPU oder
  überall gleiche Leistung wäre Electron (eigenes Chromium) nötig → Entscheid nach H1.
- **Privat heisst nicht unsichtbar:** Was im Installer steckt, kann jemand auspacken. Das private Repo schützt die Quellen
  (HD-Blender-Tasks, Roh-GLBs) und den Werdegang; die Nutzung regelt die Lizenz der HD-Assets («alle Rechte vorbehalten»),
  nicht die Technik.
- Die AGPL-3.0 des Spiels gilt für den Code. Die HD-Assets sind getrennte Daten mit eigener Lizenz (Aggregat), solange
  der Code ohne sie vollständig läuft. Weil Mark v. A. alleiniger Urheber ist, geht das; bei fremden Beiträgen am Code
  vorher eine CLA (sonst ist eine spätere Doppel-Lizenz nicht mehr möglich).
- Die HD-Blender-Tasks dürfen nicht im öffentlichen Repo liegen, sonst lässt sich der HD-Satz aus den CC0-Texturen
  nachbauen. Die gemeinsame `blender/lib/` bleibt öffentlich; HD-Tasks rufen sie mit eigenen Parametern auf.

## Etappen

### H0 – Regeln (erledigt 2026-12-10)
- CLAUDE.md: Abschnitt «HD-Stufe» (Grenzen, Ablage, privates Repo), KONZEPT Kap. 3 ergänzt.
- STATUS.md: offene Aufgaben.

### H1 – Testraum HD (gebaut 2026-12-16, Ergebnis unten)
- Task im privaten Repo `blender/tasks_hd/room_v3_hd.py`, nutzt `blender/lib` aus dem öffentlichen Repo (Pfad per
  Umgebungsvariable `LEYONET_DC=~/KI_Workspace/leyonet-dc-public`):
  - Texturen 2K (Normals 2K statt 512/1K), ORM 2K, Lightmap 4096, Cycles 256 Samples
  - Bevel Raum 3 → 5 Segmente, Kabelkurven feiner
  - ein Gerät in HD zum Vergleich (Server 1 HE): echte Schrauben/Lüftungsschlitze als Geometrie statt nur Normal
- Ausgabe `assets/hd/room_v3.glb` (im öffentlichen Repo per .gitignore ausgeschlossen), Optimierung wie Run C, aber ohne
  ETC1S für Albedo (UASTC überall, bessere Qualität)
- Messen und in diesem Plan festhalten: GLB-Grösse, Ladezeit, FPS (Desktop-GPU, Intel-iGPU, in Tauri unter Windows und
  Linux), Render-Vergleich Web vs. HD (Front + Turntable) gegen docs/refs/
- Spiel: Schalter zum Test `?hd=1` lädt `assets/hd/<name>.glb` statt `assets/out/<name>.glb`, wenn vorhanden

#### Ergebnis H1

Gemessen im Dev-Server mit Chromium (headless, Vsync), Intel HD P530, 1920 × 1080, Level 12. **Nicht** gemessen: Desktop-GPU, Windows,
Tauri (WebView2/WebKitGTK).

| Raum `room_v3` | Web | HD |
|---|---|---|
| Datei | 10.7 MB | 88 MB (Grenze 100) |
| Dreiecke Raum (Blender-Report) | – | 365 796 (Grenze 1.5M) |
| Dreiecke ganze Szene im Spiel | 127 000 | 394 000 |
| Erstes Bild, Datei lokal | 4.6 s | 7.0 s |
| FPS, automatische Auflösung (beide auf 70 %) | 60 | 46 |
| ms je Bild bei 100 %: Tisch / Gang / Wand / Boden | 21 / 14 / 14 / 13 | 30 / 15 / 17 / 15 |

Nodes (67) und Manifest sind gleich wie in der Web-Stufe. Vergleichsgerät `server_1u`: 20 153 statt 412 Dreiecke, 3.4 MB, 20 Nodes, Ports und
LEDs wie im Bausatz. Es ist noch nicht im Spiel (kommt mit H2).

- **Raum:** sauberer (Fugen durchgehend, Beton feiner, Lochblech ohne Streifen), aus normaler Distanz aber kein grosser Sprung.
- **Gerät:** aus der Nähe klar besser: Schlitze und Buchsen mit Tiefe, Kontakte, Kreuzschlitz statt verpixelter Fläche.
- **Empfehlung:** HD zuerst für Geräte, Rack und Kabel (dort schaut man aus 30 cm hin); Raum nur Lightmap, Boden und Wände.
- Abweichungen vom Plan: 64 statt 256 Samples (entrauscht, sonst rund 2.5 h mehr Rechenzeit); ORM bleibt ETC1S; Farbvarianten für
  Kleinteile, Wiese und Pflaster 1K (sonst 122 MB).
- Für H2: Die Klickflächen `*_port_*` sind schwarz und sitzen vor der Öffnung. In HD müssen sie unsichtbar sein.

Vergleich mit `docs/refs/`: (1) In den Fotos sind die Racks voll und dicht verkabelt, unser Raum ist leer (Spielstart, gewollt). (2) Echte
Geräte tragen Aufkleber, Inventarnummern und Griffe, unsere sind blank. (3) Echte Fronten sind Lochblech und dunkler Pulverlack, unsere
glatt mit wenigen Schlitzen. Punkt 2 und 3 gehören in den HD-Bausatz, am Testraum wurde dazu nichts geändert.

### H2 – Loader und Grafikstufe «HD»
- Neue Qualitätsstufe `hd` in `settings.js` (QUALITY), nur sichtbar, wenn `DESKTOP` und das HD-Paket gefunden wird
- Asset-Auflösung an einer Stelle (`assets.js`): Name → HD-Pfad oder Web-Pfad; Manifeste (`*.manifest.json`) bleiben
  identisch, damit Slots, Dosen und Kollisionen in beiden Stufen gleich sind (Test: Manifest HD == Manifest Web)
- HD-Effekte: Echtzeit-Schatten der Sonne aussen, SSAO, höhere Pixeldichte, Anisotropie 16
- Test `check-assets.mjs`: jedes HD-GLB hat dieselben Node-Namen (`*_led_p<nn>`, Slots) wie das Web-GLB

#### Ergebnis H2 (2026-12-16)

- **Grafikstufe «HD»** in den Einstellungen, nur sichtbar, wenn der Build das HD-Paket enthält; Wechsel = neu laden (Knopf). Laden: `game/src/hd.js`
- **HD-Bausatz** (`blender/tasks_hd/kit_hd.py`): führt `blender/tasks/kit.py` unverändert aus und tauscht nur die Bauteile (`hd_lib.py`). Alle
  35 Vorlagen: echte Öffnungen statt gemalter Flächen, RJ45 mit Kontakten, SFP-Käfige, C13/C14, Lüfter mit Gitter, gelochte
  Rack-Schienen, Kreuzschlitzschrauben, Typenschilder und Aufkleber (`druck.py`, erfundene Angaben). 130 000 Dreiecke, 34.7 MB.
- **Kabel** in HD rund, mit echten Steckern (RJ45 mit Rastnase, LC-Duplex, Kaltgerät) und Knickschutz (`cables.js`, nur Aussehen)
- Klickflächen der Ports sind in HD unsichtbar, treffen aber weiterhin. Test `game/scripts/check-hd.mjs`: Nodes, Lage, Manifeste, Dateigrösse
- Gemessen (Intel HD P530, 1600 × 900, Level 18, automatische Auflösung): Web 60 FPS, HD 42 FPS; spielbar nach 5.8 s / 9.0 s (lokal);
  Zeichenaufrufe 146 / 267, Dreiecke 193 000 / 776 000. Nicht gemessen: acht volle Racks (Demo), Desktop-GPU, Windows.
- Nicht umgesetzt: Echtzeit-Schatten und SSAO (erst nach der Messung auf einer Desktop-GPU), Büro und Aussenwelt in HD

### F – Fotorealismus (User 2026-12-22: «so weiter machen wie beschrieben», getestet wird auf integrierter Grafik)

Etappen: F0 HD-Ruckeln, F1 echte Raum-Spiegelung aus Blender + Lichtsonden für die Geräte, F2 Farbabstimmung wie Blender,
F3 SSAO/Glühen/Kantenglättung (nur HD), F4 Echtzeit-Schatten (nur HD, dedizierte Grafik), F5 Fotomodus (Option).
Massstab: dieselbe Kamera wie die Cycles-Ansichten (`room_v3.VIEWS`), Bild neben Bild, Grauwert und Sättigung je Bildhälfte.

#### Ergebnis F0 (2026-12-22)
HD beim Gehen 42 → 54 FPS (Intel HD P530, Notebook 150 %), siehe `docs/PERFORMANCE.md`.

#### Ergebnis F2 (2026-12-22, vor F1 gezogen: grösster Unterschied)
`game/src/bild.js`. Boden (untere Bildhälfte, Grauwert, Blender 111–127):

| Ansicht | vorher | nachher | Blender |
|---|---|---|---|
| Tür | 146 | 116 | 118 |
| Gang | 148 | 117 | 111 |
| Tisch | 144 | 118 | 127 |
| Glas | 153 | 123 | 123 |

- Ursache: Flächen mit Lightmap bekamen von der Umgebung (RoomEnvironment) zusätzlich gleichmässiges Grundlicht. Jetzt nur noch
  Spiegelungen. Ohne Umgebung ganz wären Metalle schwarz.
- AgX wie Blender mit genähertem Look «Medium High Contrast» (Kontrast 1.25, Sättigung 1.2), Belichtung 1.3. ACES war zu grell.
- Gilt für Web und HD (Web gemessen gleich nah). FPS unverändert.
- Offen für F1: Rack und Geräte (ohne Lightmap) wirken etwas heller als vorher; KIT_ENV (User 2026-11-23) unverändert gelassen.

#### Ergebnis F1 (2026-12-22): Umgebung aus dem echten Raum
- `blender/tasks/env_v3.py`: Cycles-Panorama von der Raummitte (1024 × 512, 256 Samples, 6 min), linear als Radiance-HDR.
  Web 512 × 256 (`assets/out/room_v3_env.hdr`, 0.4 MB; gleiches Bild wie 1024, Abweichung 0.08 %), HD 1024 (privat, 1.6 MB).
  **Abweichung von CLAUDE.md «Was ins Git gehört»:** erster Nicht-GLB in `assets/out` (Endprodukt wie die GLBs, klein).
- Spiel: ersetzt RoomEnvironment, sobald geladen (bis dahin bleibt der alte Ersatz). Ausrichtung mit verspiegelter Kugel geprüft.
- Stärke 0.6 (Boden wie Blender: Grauwert 121 zu 120 über vier Ansichten), Licht aus 0.2 (Verhältnis wie vorher).
- Geräte: Faktor 2 (User 2026-11-23) war für RoomEnvironment. Massstab des Entscheids beibehalten (Rack so hell wie damals):
  mit der neuen Umgebung 0.85 (Rack-Seite Grauwert 47, vorher 46–55). Das Rack spiegelt jetzt den echten Raum.
- FPS unverändert. Noch nicht: Lichtsonden je Ort (Geräte am Fenster und an der Wand bekommen dieselbe Umgebung wie in der Raummitte).

### H3 – Privates Repo (Grundstruktur erledigt 2026-12-10)
- Stand: Repo angelegt (User), geklont nach `~/KI_Workspace/leyonet-dc-hd`, Grundstruktur gepusht (README, LICENSE-HD,
  .gitattributes für LFS, Ordner). Im öffentlichen Repo sind `assets/hd` und `blender/tasks_hd` lokale Symlinks dorthin
  (.gitignore ohne `/` am Ende). Git LFS lokal noch nicht installiert – vor dem ersten GLB-Commit nötig.
- `vonam-git/leyoNET-DC-hd` (privat, Git LFS für GLBs über 50 MB): `blender/tasks_hd/`, `assets/hd/`, `LICENSE-HD`
  (alle Rechte vorbehalten), `README` mit Bauanleitung
- Im öffentlichen Repo nur der Hinweis in docs/DESKTOP.md und der Loader; **kein Submodul** (öffentliche Klone würden
  beim Submodul-Abruf scheitern)
- App mit HD: Workflow `desktop-hd.yml` im **privaten** Repo (Actions → Desktop HD → Run workflow) holt das öffentliche Repo dazu und baut
  mit `HD_ASSETS=1`. Geändert gegenüber dem ersten Plan (Token im öffentlichen Repo): Artefakte eines öffentlichen Repos kann jedes
  GitHub-Konto herunterladen, damit wären die HD-Assets öffentlich. `desktop.yml` baut weiterhin ohne HD.

### H4 – Verteilung «HD-Update» (Entscheid offen)
- Variante A: HD direkt im Installer (grösser, einfach)
- Variante B: Installer wie heute + separates HD-Paket zum Nachladen (App fragt «HD-Grafik herunterladen?»)
- Variante C: HD-Paket nur für Schulen/Kunden mit Zugang (Download hinter Anmeldung)

### Ausblick – Plan v16 Multiplayer-Ausbau
Der Team-Modus (Plan v6) besteht schon. Ausbau, falls gewünscht: mehr Spieler je Team, Figuren statt Markierungen,
Sprach-/Textchat, Team gegen Team. Für Web und App gleich.

## Entscheide (offen)

| Frage | Optionen | Wann |
|---|---|---|
| Tauri oder Electron | Tauri bleibt, wenn HD in WebView2/WebKitGTK flüssig läuft; auf Windows noch zu messen | nach Messung auf Windows |
| Verteilung | A / B / C (H4) | vor H4 |
