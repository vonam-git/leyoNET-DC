# G07 - Kabel und Stecker

Status: abgenommen 2026-12-30, eingebaut von Claude ([Pruefung](../pruefung/2026-12-30-G07.md))
Branch: `codex/G07-kabel` (öffentlich) / `codex/G07-kabel` (HD-Repo)
Priorität: 7

## Ziel

Wer vor dem Rack steht, sieht echte Patchkabel: einen klaren RJ45-Stecker mit Kontakten, eine Knickschutz-Tülle und einen
matten Kabelmantel. Dazu LWL-Stecker, Kaltgerätestecker, SFP-Module mit Bügel und Klettbinder. Heute stecken dort im Web
weisse Quader und glänzende Röhren.

## Wie Kabel heute entstehen (wichtig für den Zuschnitt)

Alle Kabel zeichnet das Spiel selbst, nicht Blender:
- Patchkabel, Stecker und Kabelbinder in `game/src/cables.js`;
- Bündel in den Gitterrinnen und Zuleitungen unter dem Boden in `game/src/placement.js`.

Kabel sind Röhren (`TubeGeometry`) entlang einer CatmullRom-Kurve:
- Web 6 Seiten, HD 12;
- Radius 2.9 mm;
- eine Farbe je Kabel als Vertexfarbe.

Stecker:
- Web: ein Quader 11.5 × 8.2 × 22 mm;
- HD: `finePlug()`, fünf Quader und ein Zylinder.

Alles zusammen ist ein Mesh mit einem `MeshStandardMaterial` ohne Texturen.

**Deshalb baut G07 keine Kabelverläufe.** Codex liefert eine kleine Bauteil-Datei `kabel.glb` mit Steckern, SFP-Modul,
Klettbindern und Mantel-Materialien. Claude baut sie in `cables.js` und `placement.js` ein (wie den Spielcode bei G05),
dann wird gemessen. Kabelwege, Längen, Durchhang und die Kabelfahnen bleiben, wie sie sind.

## Ist-Zustand

Aufnahmen aus dem Spiel, DEMOB, Rack 1 (Front −z), 10:30 Uhr, Licht an. Sie liegen in `docs/grafik/ist/G07/`:

- `hoch_rack1_kabel.jpg` (Web, 1 m):
  - Patchkabel als gleichmässig glänzende blaue Schläuche;
  - die Bündel in der Gitterrinne sind ein einziger dicker Schlauch, wie ein Wasserrohr.
- `hoch_patch_nah.jpg` (Web, 35 cm):
  - Der Mantel hat keine Struktur und kein Glanzspiel; bei einem echten matten PVC-Mantel bricht das Licht weich.
  - Die Stecker verschwinden hinter den Schlaufen.
- `vergleich_stecker_web_hd.jpg` (15 cm, links Web, rechts HD):
  - Web: weisser Quader mit schwarzem Schlitz;
  - HD: Quader mit gelber Kontaktfläche und grauer Röhre als Tülle, ohne Rastnase, ohne Durchsicht, ohne Übergang zum Kabel.
- `hd_rack1_seite.jpg` (HD): gelbe und blaue Kabel mit Kabelbindern; die Binder sind glatte Zylinder.

Gesteckt sind im DEMOB nur Kupferkabel (228 Stecker). LWL, Strom und Konsole kommen in anderen Levels vor; die Stecker
dafür gehören trotzdem in den Auftrag.

**Messwerte heute** (1600×900, `_g06probe.mjs`, Claude):

| Ansicht | Draw Calls Web | Bildzeit Web | Draw Calls HD | Bildzeit HD |
|---|---:|---:|---:|---:|
| Rack 1 mit Kabeln, 1 m | 576 | 38.3 ms | 702 | 71.9 ms |
| Patchfeld nah, 35 cm | 374 | 42.7 ms | 402 | 61.8 ms |
| Gangreihe Rack 5–8 | 988 | 51.7 ms | 1388 | 73.1 ms |

## Referenzen

- `docs/refs/ref_rj45_klar.jpg` (CC0):
  - klarer Steckerkörper, durch den man die farbigen Adern sieht;
  - 8 goldene Kontakte vorne, Rastnase oben;
  - matter Mantel mit leichtem Glanz an der Kante.
- `docs/refs/ref_rj45_knickschutz.jpg`: Tülle in Kabelfarbe mit Rastnasenschutz (Snagless) und Rillen.
- `docs/refs/ref_rack_kabelbuendel.jpg`: Bündel aus vielen Einzelkabeln mit schwarzen Klettbindern; man sieht die
  einzelnen Kabel im Bündel.
- Quellen in `docs/refs/SOURCES.md`.

## Umfang

- Neue Bausteine in `blender/lib/kabel.py`, jeden zuerst einzeln mit einem Render testen (CLAUDE.md).
- Task `blender/tasks/kabel.py` → `assets/out/kabel.glb` (+ `kabel.bake.json`). Export über `bake.py` mit
  `OPTIMIZE_CMD`. Fehlt dort eine passende Funktion, eine schlanke `export_teile()` ergänzen; `export_kit` und
  `export_glb` nicht ändern.
- HD: `blender/tasks_hd/kabel_hd.py` → `assets/hd/kabel.glb`, gleiche Nodes.
- Nicht anfassen:
  - `kit.glb` und `room_v3.glb`;
  - `game/src/`: Vorschläge für den Einbau gehören in den Bericht, Claude setzt sie um.

## Vertrag (neu, ab dieser Lieferung fest)

**Nodes in `kabel.glb`** (Web und HD identisch, `check-hd.mjs` wird von Claude darauf erweitert):

| Node | Inhalt | Kinder |
|---|---|---|
| `stecker_rj45` | Cat6-Patchstecker mit Snagless-Tülle | `_koerper`, `_tuelle` |
| `stecker_lc` | LC-Duplex mit Klammer | `_koerper`, `_tuelle` |
| `stecker_c13` | Kaltgerätestecker (Geräteseite) | `_koerper`, `_tuelle` |
| `stecker_c14` | Kaltgerätestecker (PDU-Seite) | `_koerper`, `_tuelle` |
| `sfp_modul` | SFP+-Modul, sichtbarer Teil vor dem Käfig | `_koerper`, `_buegel` |
| `kabelbinder_kabel` | Klettbinder um ein Kabel Ø 5.8 mm | – |
| `kabelbinder_buendel` | Klettbinder um ein Bündel, Innenradius 10 mm | – |
| `kabel_muster` | gerade Röhre, Länge 0.5 m, Radius 2.9 mm | – |
| `buendel_muster` | gerade Röhre, Länge 0.5 m, Radius 10 mm | – |

Kinder heissen `<node>_koerper`, `<node>_tuelle`, `<node>_buegel`.

**Materialien** (genau diese Namen, alle Nodes teilen sie):

| Material | Wofür |
|---|---|
| `kabel_teile` | Atlas für alle `_koerper` und die Klettbinder (Klarkunststoff, Gold, Keramik, Metall, Klett) |
| `kabel_tuelle` | Tüllen und SFP-Bügel. Grundfarbe weiss, das Spiel färbt in Kabel- bzw. Modulfarbe |
| `kabel_mantel` | auf `kabel_muster`. Grundfarbe weiss (das Spiel färbt), Normal- und Rauheitskarte, nahtlos in Längsrichtung |
| `buendel_mantel` | auf `buendel_muster`. Viele Einzelkabel im Bündel als Normal-/Farbkarte, weiss, nahtlos in Längsrichtung |

**Koordinaten** (für den Einbau verbindlich; Masse in m):

| Teil | Ursprung | Ausrichtung | Weitere Masse |
|---|---|---|---|
| Stecker | Mitte der Steckfläche (Kontaktseite) | +z vom Gerät weg zum Kabel; +y Rastnase bzw. Oberseite | Tülle endet bei z = 0.038 (RJ45; LC, C13, C14 im Bericht nennen) mit Ø 5.8 mm |
| SFP-Modul | Mitte der Käfig-Vorderkante | +z aus dem Käfig heraus | ragt höchstens 14 mm heraus; Steckfläche für `stecker_lc` im Bericht nennen |
| Klettbinder | Mitte | Kabelachse = +y (wie `CylinderGeometry` im Spiel) | 10–12 mm breit |
| Muster-Röhren | – | UV u entlang der Länge (0 … 1 = 0.5 m), v um den Umfang (0 … 1) | – |

**Steckerkörper** (passt in die Buchsen aus G06; Kupfer steckt 10 mm tief):
- RJ45-Körper 11.7 × 8.2 mm (Breite × Höhe) im vorderen Teil;
- RJ45 steckt mit der Rastnase oben. Das Spiel dreht ihn in der unteren Switchreihe selbst (Regel in `cables.js`).

## Vorgaben

**RJ45 (`stecker_rj45`):**
- Körper klar (Glas-ähnlicher Kunststoff: hell, leicht bläulich, Roughness 0.15–0.25). Im Web als Atlas-Farbe mit hellen
  Kanten und dunklerem Inneren; Durchsicht nur angedeutet, **keine** Transparenz (`alphaMode OPAQUE`, siehe G06-Lehre).
- Darin sichtbar 8 Adern in den T568B-Farben, vorne 8 goldene Kontakte (HD Geometrie, Web Atlas + Normal).
- Rastnase oben, von der Tülle überdeckt (Snagless-Kappe).
- Tülle 16–18 mm lang, Rillen quer, verjüngt auf Kabel-Ø. Leicht glänzender als der Mantel.

**LC-Duplex (`stecker_lc`):**
- Zwei LC-Stecker im Abstand 6.25 mm, weisse Keramik-Ferrulen Ø 1.25 mm.
- Duplex-Klammer mit Hebel.
- Körper für Singlemode blau; die Tülle färbt das Spiel.

**C13/C14 (`stecker_c13`, `stecker_c14`):**
- Schwarz, matt (Roughness 0.6), Normal-Rillen.
- Prägung «10A 250V» nur als Normal; keine Marken.
- C14 mit drei Messingstiften.

**SFP-Modul (`sfp_modul`):**
- Metallgehäuse (Zink matt), Etikettfeld.
- Zugbügel in Modulfarbe (`_buegel`, vom Spiel gefärbt).
- Zwei LC-Buchsen vorne, Staubschutz nicht nötig.

**Klettbinder:**
- Schwarz, Velours-Struktur als Normal, Roughness 0.85.
- Überlappendes Ende sichtbar, kein glatter Ring.

**Mantel (`kabel_mantel`):**
- Matt (Roughness 0.55–0.7, mit Noise), sehr feine Längsriefen, leichte Welligkeit.
- Aufdruck alle 0.5 m: «CAT6A U/FTP 4×2×AWG26 leyoNET»:
  - dunkelgrau, Schrifthöhe 2 mm;
  - nur HD lesbar, Web als feine Linie.
- Textur:
  - Web 1024 × 64;
  - HD 4096 × 256;
  - Normal + ORM, Grundfarbe weiss mit Aufdruck.

**Bündel (`buendel_mantel`):**
- Liest sich als 20–30 Einzelkabel Ø 6 mm, leicht verdrillt.
- Normal und AO tragen die Form, Grundfarbe weiss mit leichten Helligkeitsunterschieden je Einzelkabel.
- Nahtlos in Längsrichtung.

**Materialregeln:**
- PBR wie Leitplanken Kap. 2 (ambientCG/Poly Haven CC0 oder prozedural gebacken, Herkunft eintragen).
- Teile unter 1 cm dürfen Flat-Color haben (CLAUDE.md).
- Bevel 0.5 mm an den Steckerkörpern.

## Grenzen

**Dreiecke je Stück:**

| Teil | Web | HD |
|---|---:|---:|
| RJ45 | ≤ 300 | ≤ 1’500 |
| LC-Duplex | ≤ 400 | ≤ 2’000 |
| C13/C14 | ≤ 300 | ≤ 1’500 |
| SFP-Modul | ≤ 200 | ≤ 1’000 |
| Klettbinder | ≤ 80 | ≤ 300 |

Im DEMOB stecken 228 RJ45-Stecker: Web höchstens 68k, HD höchstens 342k Dreiecke nur für Stecker.

**Texturen:** Ein Atlas `kabel_teile`:
- Web 1K;
- HD 2K;
- Normal und ORM gleich gross.

**Dateien:**
- `kabel.glb`: Web < 3 MB, HD < 30 MB.
- Texturspeicher HD < 64 MB.

## Abnahme

- **Augenmass** auf Spiel-Nahaufnahmen nach Claudes Einbau (dieselben Kameras wie `docs/grafik/ist/G07/`):
  - Note Web ≥ 8, HD ≥ 9;
  - aus 15 cm erkennt man Kontakte, Adern, Rastnase und Tülle;
  - aus 35 cm einen matten Mantel;
  - aus 1 m Bündel aus Einzelkabeln.
- **Kein SSIM-Ziel:** Die Cycles-Ansichten zeigen keine Spielkabel.
- **Leistung** (Claude misst nach dem Einbau, Werte oben als Ausgangsstand):
  - **Gangreihe: Bildzeit höchstens +2 %** (≤ 52.7 ms Web). Die Reserve aus G06 ist aufgebraucht.
  - Kabelansichten (Rack 1, Patchfeld nah): Bildzeit höchstens +10 % Web und HD.
  - Draw Calls höchstens +6 je Ansicht: alle Körper teilen `kabel_teile`, alle Tüllen `kabel_tuelle`; das Spiel
    instanziert je Steckertyp.
- **Prüfungen:**
  - `npm run check` grün, `check-hd.mjs` grün (Claude ergänzt `kabel.glb`), `ueberlappung.mjs` 0 Treffer;
  - `check_overlap`: Stecker in Buchse ohne Z-Fighting mit der G06-Buchse. Ein Render je Stecker in der Buchse, Web
    und HD.

## Bericht

`docs/grafik/berichte/G07-kabel.md` nach Vorlage. Darin:
- Renders je Teil (Front, Makro, Drehbild) Web und HD;
- Stecker in einer G06-Buchse gesteckt (Switch, Patchpanel, SFP-Käfig mit Modul);
- Polycount und Texturgrössen, `glb_report`;
- Masse aus «Koordinaten» (Tüllenende je Stecker, Steckfläche SFP);
- Realismus-Check gegen die drei Referenzen;
- **Einbauhinweise für Claude:**
  - Farbe der Tülle aus Kabelfarbe;
  - Wiederholung der Mantel-Textur je Meter;
  - empfohlene Seitenzahl der Röhre, falls die Normal-Karte weniger Seiten erlaubt (Web heute 6).
