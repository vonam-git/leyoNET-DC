# G02 - Serverraum: Licht, Doppelboden, Wände

Status: offen - freigegeben 2026-12-28 (G01 ist auf develop)
Branch: `codex/G02-rz-licht`
Priorität: 2

> Hinweis Claude 2026-12-28: Der von Codex gefundene Fehler in `game/src/kontakt.js` (alphaMap liest Gruen, Verlauf stand
> im Alpha) ist auf develop behoben. Kontaktschatten unter Geraeten sind im Spiel jetzt sichtbar.

## Ziel

Der Serverraum bekommt die kühle, gerichtete Lichtstimmung echter Rechenzentren. Dazu gehören helle Lichtbänder über den
Gängen, deutliche Kontaktschatten unter den Racks und ein Doppelboden, der wie Stahl-Hohlbodenplatten aussieht und nicht
wie eine graue Fläche.

## Ist-Zustand

- `reihe_rz_reihe.png`:
  - Der Boden aus gelochten Platten wirkt wie ein Gitter ohne Tiefe.
  - Die geschlossenen Platten sind einheitlich hellgrau ohne Fugenschatten.
  - Unter den Racks gibt es kaum Kontaktschatten.
- `reihe_rz_pult.png`:
  - Die Fliesen sind gleichförmig.
  - Der Stuhl ist eine schwarze Box.
  - Das Aussenpflaster wiederholt sich sichtbar.
- Messung (Web):

  | Ansicht | SSIM | Helligkeit Spiel / Cycles | Spanne Spiel / Cycles |
  |---|---|---|---|
  | `view_desk` | 0.600 (schlechteste Ansicht im Spiel) | 105 / 156 | 118 / 172 |
  | `view_glass` | 0.719 | – | Spiel 85 vs. Cycles 173 |
  | `view_door` | – | – | Spiel 82 vs. Cycles 154 |

  Die Lightmap trägt also zu wenig Kontrast.

## Referenzen

- `docs/refs/ref_pdc_server_room.jpg`:
  - Linienleuchten über den Gängen;
  - Kabeltrassen;
  - helle Böden mit dunklen Fugen.
- `docs/refs/ref_network_aisle_front.jpg`: Lochplatten mit sichtbarem Hohlraum darunter, Kantenschutz.

## Umfang

- `blender/lib/room_v3.py`:
  - `build_shell`, `build_underfloor`, `_grid`, `build_markings`;
  - Lichter des Raums;
  - Lightmap-Bake über `bake.py`.
- `blender/lib/room.py`: Racks und Raumteile, soweit für Schatten und Lightmap-UVs nötig.
- Stuhl am Pult (`blender/lib/furniture.py` bzw. `buero_moebel.py`): denselben Netzstuhl wie im Büro verwenden, falls passend.
- HD: `blender/tasks_hd/room_v3_hd.py` mit Lightmap 4096.

## Vertrag

- Lose Bodenplatte (`build_loose_tile`, Level-Logik) bleibt an derselben Stelle, mit demselben Namen und demselben Manifest.
- `uf_rows()`, `tray_manifest()`, `underfloor_manifest()`: Positionen unverändert.
- Lichtschalter-Logik: Der Serverraum bleibt separat bakebar (eigener Licht-Bake).
- Grafitti und Logo-Schriftzüge kommen aus `game/src/graffiti.js`, also aus dem Spiel und nicht aus Blender. Nicht anfassen.
  Der Glühhof um das «Y»-Logo ist ein Code-Thema: als Vorschlag in den Bericht schreiben.

## Vorgaben

- **Licht:**
  - Linienleuchten 4000 K über den Gängen (sichtbare Leuchtkörper, Opal-Abdeckung).
  - Die Leuchten bestimmen die Richtung des Lichts. Das Fülllicht wird reduziert, bis die Spanne im Spiel bei >= 140 liegt.
- **Lightmap:**
  - Web 2048, HD 4096.
  - Kontaktschatten unter Racks, Pult, Klimaschränken und an der Wand-Boden-Kante sichtbar (Breite 3–8 cm, weich).
  - Keine Lecks.
- **Doppelboden:**
  - Platte 600 x 600 mm, Fuge 1–2 mm dunkel.
  - PVC-Kantenschutz grau.
  - Leichte Höhen- und Farbvariation je Platte (± 3 %).
  - Lochplatten: echte Lochung mit dunklem Hohlraum darunter (Web: Maske plus dunkle Unterlage; HD: Geometrie).
- **Wände:** Sichtbeton-Charakter mit Schalungsfugen und Ankerlöchern (Leitplanken Kap. 2), Albedo 140–185.
- **Aussenpflaster** (`build_outside`): Kachelung mit Makro-Variation brechen; Fugen mit Sand und Moos am Rand (Normal und Roughness).

## Abnahme

- SSIM (Web):
  - `view_desk` >= 0.72;
  - `view_glass` >= 0.78;
  - `view_door` >= 0.78.
- Spanne im Spiel >= 140 in `view_door`, `view_glass`, `view_desk`.
- Augenmass `reihe_rz_*`: Web >= 8, HD >= 9.
- Grenzen: `room_v3` Web <= 300k Tris, Lightmap Web <= 2048.

## Bericht

`docs/grafik/berichte/G02-rz-licht.md`. Darin die Code-Vorschläge zu Tonemapping und Exposure im Spiel, falls die
Messwerte trotz besserer Lightmap nicht erreicht werden.
