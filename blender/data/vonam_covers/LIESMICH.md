# Bilder im Büro (Plan v17 W)

Cover des Mixtapes «Nr. 1» von Mark v. A. (https://vonam.ch/musik.html), eigene Grafiken des Urhebers, mit seiner Erlaubnis
als gerahmte Bilder in den Büros verwendet (User 2026-12-22). Rechte: © 2026 Mark v. A.

- `NN_<song>.svg`: Vektorgrafik je Cover, aus `music.js` der Seite (Konstante COVERS, 200 x 200).
- `atlas.png`: 4 x 4 Zellen à 512 px, Zelle = Nummer NN (Zeile für Zeile von oben links), mit Chromium aus den SVGs gerastert
  (1024 px, auf 512 verkleinert). ImageMagick rastert die Linien nicht mit - nicht verwenden.
- Verwendet von `blender/lib/textures.py` (Material `art_print`) und `blender/lib/wohnlich.py` (`build_picture(cell=NN)`).
