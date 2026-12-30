# G05 - Bäume, Büsche, Wiese

Status: offen - freigegeben 2026-12-30 (G04 ist auf develop)
Branch: `codex/G05-natur`
Priorität: 5

## Ziel

Die Landschaft wirkt wie eine gepflegte Schweizer Wiese am Waldrand. Dazu gehören:
- Bäume mit glaubwürdiger Silhouette und Rinde;
- Büsche mit Volumen;
- Gras mit Farbvariation;
- eine Ferne mit Luftperspektive.

## Ist-Zustand

- `reihe_aussen_haus.png`, `reihe_aussen_weg.png`:
  - Die Laubbäume sind alle ähnlich, schmal, mit gleichmässigem Blätterrauschen.
  - Die Büsche sind dunkle Kugeln.
  - Die Grasbüschel sind einheitlich hellgrün.
  - Der Übergang vom Gras zum Platz und zum Weg ist eine harte Linie.
  - In der Ferne steht eine Reihe gleicher Stämme.

## Referenzen

- Fehlt noch: 2 CC0-Fotos herunterladen (Leitplanken Kap. 4), eine Mittellandwiese mit Laubbäumen und ein Waldrand.

## Umfang

- `blender/lib/landschaft.py`: `build_tree`, `build_conifer`, `build_bush`, `build_path`.
- Task `blender/tasks/aussen_natur.py` -> `assets/out/aussen_natur.glb`.
- HD: `blender/tasks_hd/aussen_natur_hd.py`.
- Erlaubt: Poly-Haven-Modelle (CC0) statt eigener Bäume, wenn sie besser und im Budget sind.
  Dann `docs/herkunft.json` ergänzen und durch `bake.py` exportieren.

## Vertrag

- `aussen_natur.kit.json` (Platzierung) bleibt kompatibel. Neue Varianten nur zusätzlich.
- Keine Bäume oder Büsche auf dem Weg, am Haus oder im Blickfeld durch die Serverraum-Glasfront nach `reihe_rz_pult`.
  Der Blick soll frei bleiben.

## Vorgaben

- **Bäume:**
  - Mindestens 3 Laubbaum-Arten (Buche, Ahorn, Linde) plus Fichte, je 2 Varianten.
  - Kronen unregelmässig mit Lücken.
  - Rinde als PBR-Set von ambientCG (z. B. Bark-Sets).
  - Blätter: Alpha MASK mit Two-Sided-Beleuchtung bzw. Transmission (HD).
- **Büsche:** offene Struktur, Äste sichtbar, Blattfarbe variiert.
- **Gras:**
  - 3 Farbtöne plus trockene Halme (10 %).
  - Dichte nimmt zur Ferne ab und wird durch die Bodentextur ersetzt.
  - Am Weg- und Platzrand leicht niedergetreten und kürzer.
- **Ferne:**
  - Waldsilhouette als wenige grosse Kronenmassen, keine Einzelstamm-Reihe.
  - Luftperspektive (heller, bläulicher) über Nebel im Spiel. Code-Vorschlag an Claude, falls nötig.

## Abnahme

- Augenmass `reihe_aussen_haus`, `reihe_aussen_weg`, `reihe_rz_pult` (Blick hinaus): Web >= 8, HD >= 9.
- Grenzen:
  - `aussen_natur.glb` Web < 30 MB;
  - Draw Calls aussen steigen höchstens um 10 (Instancing über die Kit-Platzierung nutzen, keine Einzelmeshes).
- FPS: Auf der Intel-HD-P530-Messung (docs/PERFORMANCE.md) keine Verschlechterung beim Blick hinaus. Andernfalls im Bericht begründen.

## Bericht

`docs/grafik/berichte/G05-natur.md`.
