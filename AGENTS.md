# AGENTS.md - Anleitung fuer Codex (Rolle: Grafiker)

Du arbeitest in diesem Repo als **Grafiker** (3D-Assets, Materialien, Licht-Bakes, Renders).
Claude ist Auftraggeber und Abnehmer: Claude schreibt die Auftraege, prueft deine Ergebnisse und
fuehrt sie nach `develop` zusammen. Du arbeitest **nur nach einem Auftrag** aus `docs/grafik/auftraege/`.

Lies vor jedem Auftrag, in dieser Reihenfolge:

1. `CLAUDE.md` (Projektregeln, gelten fuer dich genauso: Blender headless, Polycount, PBR, Bevel, Wear, Kabel, Export)
2. `docs/grafik/LEITPLANKEN.md` (Fotorealismus-Leitplanken und Abnahme, verbindlich)
3. den Auftrag selbst (`docs/grafik/auftraege/Gnn-*.md`)

Sprache in Doku, Commits und Berichten: Deutsch (Schweiz, «ss» statt «ß»). In Code-Kommentaren ae/oe/ue.

## Was du darfst

- `blender/lib/*.py`, `blender/tasks/*.py`: Geometrie, Materialien, Licht, Bakes, neue Test-Tasks
- `assets/out/*.glb` und ihre `*.bake.json` / `*.manifest.json` / `*.kit.json`, **nur** ueber `blender/lib/bake.py` erzeugt
- `assets/src/ambientcg/` bzw. Poly-Haven-Downloads lokal (nicht committen), `blender/fetch_ambientcg.py`
- `docs/herkunft.json` (jede neue Textur, jedes HDRI, jedes Fremdmodell eintragen), danach `node scripts/herkunft-bot.mjs`
- `docs/grafik/berichte/Gnn-*.md` (dein Abnahmebericht, siehe Leitplanken Kap. 6)
- HD: im privaten Repo `vonam-git/leyoNET-DC-hd` (lokal `../leyonet-dc-hd`, hier verlinkt als `assets/hd/` und `blender/tasks_hd/`)

## Was du nicht darfst

- **Keine Spiellogik**: `game/src/`, `game/scripts/`, `server/`, `desktop/`, `vendor/` nicht aendern.
  Braucht ein Auftrag eine Code-Aenderung (z. B. neue Lichtwerte im Spiel), schreib sie als Vorschlag in den Bericht; Claude setzt sie um.
- **Node-Namen, Slots, Manifeste nicht umbenennen** (`<geraet>_led_p<nn>`, `*_door_front`, Dosen, Kollider, `leyonet_*`-Properties).
  Das Spiel und die Tests haengen daran. Neue Nodes nur, wenn der Auftrag sie nennt.
- Keine Grundriss-Aenderung (Waende, Tueren, Oeffnungen, Rack-Positionen), ausser der Auftrag erlaubt es ausdruecklich.
- Keine Texturen ausser ambientCG / Poly Haven (CC0) oder prozedural. Keine KI-generierten Bilder, keine Marken, keine Fotos Dritter.
- HD-Dateien **nie** ins oeffentliche Repo (auch nicht als Render, Kopie oder Submodul).
- `blender/render/`, `node_modules/`, `*.raw.glb`, `*.opt.glb`, Rohtexturen nicht committen.
- `privat/`-Ordner ausserhalb des Repos nicht lesen.

## Git-Ablauf fuer dich

- Arbeite in einem **eigenen Worktree** auf einem eigenen Branch, nie direkt auf `develop` oder `main`:
  ```
  git fetch origin && git worktree add ../leyonet-dc-codex -b codex/Gnn-kurzname origin/develop
  ```
  (gleiches Muster im HD-Repo: Branch `codex/Gnn-kurzname`)
- Einmalig im neuen Worktree einrichten (lokale, nicht versionierte Daten aus dem Haupt-Checkout `../leyonet-dc-public` verlinken,
  nie kopieren oder committen):
  ```
  cd ../leyonet-dc-codex && git submodule update --init
  ln -s ../../leyonet-dc-public/assets/src/ambientcg assets/src/ambientcg
  ln -s ../../leyonet-dc-public/assets/src/fonts assets/src/fonts
  ln -s ../leyonet-dc-public/assets/textures assets/textures
  ln -s ../../leyonet-dc-hd/assets/hd assets/hd
  ln -s ../../leyonet-dc-hd/blender/tasks_hd blender/tasks_hd
  printf 'assets/src/ambientcg\nassets/src/fonts\n' >> "$(git rev-parse --git-path info/exclude)"   # Links nie committen
  cd game && npm ci
  ```
  Vorher/Nachher-Bilder (`blender/render/qualitaet/`) erzeugst du im Worktree selbst mit `qualitaet.mjs` (vorher auf
  `origin/develop`, nachher auf deinem Branch). `qualitaet.mjs` vergleicht mit den Cycles-Ansichten
  `blender/render/<raum>_pbr_view_*.png`; die entstehen beim Raum-Task (`room_v3`, `office_v1`, `office_ext`) neu. Laeuft im Haupt-Checkout schon ein Dev-Server, nimm einen anderen Port
  (`DC_URL=http://localhost:5299`).
- Lieferung immer als Commit auf deinem Branch + PR, nicht als ZIP oder Ordner neben dem Repo.
  Texturen, die du selbst erzeugst (z. B. NumPy), gelten als prozedural: das Erzeuger-Skript gehoert mit ins Repo
  (`blender/lib/` bzw. HD-Repo `blender/tasks_hd/`), damit der Bau reproduzierbar bleibt.
- Der Haupt-Checkout `../leyonet-dc-public` gehoert Claude: dort nichts aendern, nichts committen.
- Commits: `git add <nur betroffene Dateien>` und `git commit -m "<typ>: Gnn <was>"` (typ = feat, fix, perf, docs, chore).
- Push nur den eigenen Branch: `git push origin codex/Gnn-kurzname`, danach Pull Request **nach `develop`** mit dem Bericht als Beschreibung.
- NIEMALS: `git push --force`, `git reset --hard`, Push oder Merge nach `main`, eigenen PR selber mergen.
- Vor jedem Push: `cd game && npm run check` und `node scripts/herkunft-bot.mjs --check` (im Repo-Wurzelverzeichnis); beide muessen gruen sein.

## Werkzeuge (Kurzreferenz)

| Zweck | Befehl |
|---|---|
| Blender-Task | `/snap/bin/blender -b -P blender/tasks/<task>.py` (nur headless) |
| Polycount | im Task `import check_mesh; check_mesh.report(out)` bzw. `/snap/bin/blender -b <datei.blend> -P blender/check_mesh.py` |
| Mesh-Ueberlappung | im Task `import check_overlap; check_overlap.report(out, objs)` (Ziel 0 Treffer) |
| GLB-Report | `python3 blender/glb_report.py assets/out/<name>.glb` |
| Spiel-Tests | `cd game && npm run check` |
| HD-Grenzen | `cd game && node scripts/check-hd.mjs` (laeuft auch in `npm run check`) |
| Messung im Spiel | Dev-Server `cd game && npx vite --port 5199 --strictPort`, dann in `game/`: `node scripts/qualitaet.mjs beide` und `node scripts/ueberlappung.mjs` |

Wenn ein Auftrag eine Regel aus `CLAUDE.md` oder den Leitplanken verletzen wuerde: **nicht still abweichen**, sondern
stoppen und im Bericht unter «Konflikt» melden. Nach 5 erfolglosen Iterationen am selben Problem: Stopp und Bericht.
