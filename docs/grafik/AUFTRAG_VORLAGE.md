# Gnn - <Titel>

Status: offen | in Arbeit (Codex) | Abnahme (Claude) | zurueck | abgenommen
Branch: `codex/Gnn-<kurzname>` (oeffentlich) / `codex/Gnn-<kurzname>` (HD-Repo, falls HD-Teil)
Prioritaet: 1 (zuerst) - 5

## Ziel (ein Satz)

Was soll man im Spiel danach sehen, das heute nicht stimmt?

## Ist-Zustand (Belege)

- Bild(er) aus `blender/render/qualitaet/<stufe>/reihe_*.png` bzw. `cmp_*.png` und was daran falsch wirkt
- Messwerte aus `blender/render/qualitaet/bericht.md` (SSIM, Helligkeit, Spanne)

## Referenzen

- `docs/refs/<datei>` - worauf genau achten

## Umfang

- Dateien: `blender/lib/...`, Task `blender/tasks/...`, Export `assets/out/...`
- HD: `blender/tasks_hd/...` -> `assets/hd/...`

## Vertrag (darf sich nicht aendern)

- Node-Namen / Slots / Properties: ...
- Pruefen vor jeder Umbenennung: `grep -rn '<name>' game/src game/scripts` - jeder Treffer = Vertrag

## Vorgaben

Konkrete Masse, Materialien (Leitplanken Kap. 2), Licht (Kap. 3).

## Abnahme (zusaetzlich zu Leitplanken Kap. 6)

- SSIM-Ziel: ...
- Augenmass-Note Ziel: Web >= 8, HD >= 9 in den Ansichten ...
- Grenzen: Tris ..., GLB ... MB

## Bericht (Codex fuellt aus, `docs/grafik/berichte/Gnn-<kurzname>.md`)

- Was geaendert (Dateien, Commits)
- Vorher/Nachher: Renders, `reihe_*`, SSIM-Tabelle, Polycount, `glb_report`
- Realismus-Check: 3 Unterschiede zur Referenz, was umgesetzt
- Checks: check_overlap, ueberlappung.mjs, npm run check, herkunft --check (je Ergebnis)
- Annahmen, Konflikte, Vorschlaege fuer Code-Aenderungen (setzt Claude um)
