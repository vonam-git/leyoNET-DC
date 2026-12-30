# Pruefung Grafikpaket 01 (HD-Materialien) und Stand G01 - Claude, 2026-12-28 01:45

## Grafikpaket 01 (6 Materialien je BaseColor / NormalGL / ORM, 2048 px, NumPy-prozedural)

Ergebnis: **inhaltlich angenommen, Lieferform zurueck.**

Gemessen (sRGB-Mittel BaseColor, Roughness = ORM.G / 255):

| Material | BaseColor | Roughness | Metal | Bestand textures.py | Urteil |
|---|---|---|---|---|---|
| wall_concrete | 182 / 179 / 172 | 0.81 | 0 | Concrete030, rough 0.85 | ok (Leitplanke 140-185, oben am Rand) |
| floor_tile_hpl | 189 / 191 / 191 | 0.52 | 0 | Plastic018A, 0.55 | ok |
| floor_tile_hpl_worn | wie oben | 0.49 (Spuren bis 0.67) | 0 | | ok, Abnutzung nur in Rauheit/Normal: in der BaseColor kaum sichtbar - gewollt? |
| rack_powder | 57 / 59 / 62 | 0.50 | 0 | 0.040 linear = 56 | ok, deckungsgleich mit Bestand |
| rack_black | 30 / 30 / 31 | 0.54 | 0 | 0.012 linear = 29 | ok |
| rack_brushed | 192 / 193 / 194 | 0.38 | 1 | Metal009, 0.38 | ok |

Positiv: Namen und Wiederholung (Meter) passen exakt zu `blender/lib/textures.py`; NormalGL (+Y) ist glTF-Konvention;
Werte innerhalb der (korrigierten) Leitplanken; Herkunft eindeutig prozedural (Skript liegt bei); Zielbild als Lichtreferenz sehr gut.
Das Zielbild wirkt generiert: nur als Referenz verwenden, nie als Textur oder im Spiel.

Nachbessern:
1. **Lieferform**: nicht als ZIP/Ordner neben dem Repo, sondern als Commit im HD-Repo auf `codex/G01-rack` (Erzeuger-Skript
   nach `blender/tasks_hd/`, z. B. `hd_texturen.py`, PNGs entstehen beim Bau oder liegen in LFS unter `assets/hd/textures/`),
   dazu die Einbindung in `hd_lib.py` / die HD-Tasks. Siehe AGENTS.md «Lieferung».
2. **Web-Gegenstueck** fehlt (Leitplanken Kap. 5): mindestens dieselben Werte auf 1K fuer die Web-Stufe, sonst driften Web und HD auseinander.
3. **Fugen** der Bodenplatten: kommen sie aus der Geometrie (`_grid`) oder sollen sie in die Textur? Im Bericht festhalten.
4. **Nachweis im Spiel** fehlt: Rackplatz bei Streiflicht (wie im README vorgeschlagen), `qualitaet.mjs hd` vorher/nachher, GLB-Groesse und VRAM (`check-hd.mjs`).
5. `rack_door_perf` (Lochblech mit Alpha) ist nicht im Paket - gehoert zu G01 und ist dort der wichtigste Teil.

## Stand G01

Worktree `codex/G01-rack` angelegt, ein leerer Commit «Ausgangsstand», sonst noch keine Aenderung, kein PR, kein Bericht.
Hinweis: die Verknuepfungen unter `assets/src/` erscheinen als unversioniert - in `info/exclude` eintragen (AGENTS.md), nie committen.

## Korrektur an den Leitplanken (Fehler von Claude)

Schwarzes Pulver war mit sRGB 25-40 zu streng (Bestand rack_powder 56 ist korrekt fuer RAL 9005), Beton mit 110-160 zu dunkel.
Neu: Pulver 28-60, Beton 140-185 (LEITPLANKEN.md, G01, G02 angepasst).
