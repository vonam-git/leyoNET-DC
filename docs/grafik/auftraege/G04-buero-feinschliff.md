# G04 - Büros: Feinschliff von «gut» zu «Foto»

Status: offen - freigegeben 2026-12-29 (G03 ist auf develop)
Branch: `codex/G04-buero`
Priorität: 4

## Ziel

Die Büros wirken bewohnt und fotografiert:
- weiches Tageslicht vom Fenster mit Verlauf an den Wänden;
- Kontaktschatten unter Möbeln;
- glaubwürdige Stühle;
- keine leeren oder schwarzen Bilder.

## Ist-Zustand

- `blender/render/qualitaet/hd/reihe_bueros.png`:
  - Die zwei Bilder an der grünen Wand rechts erscheinen schwarz (Material, Lightmap oder Cover prüfen).
  - Die Stuhllehnen sind dunkle Platten ohne Netzstruktur.
  - Unter Tischen und Stühlen gibt es kaum Kontaktschatten.
  - Die Fenster sind klein, ohne Lichtverlauf ins Zimmer.
  - Die Decke ist gleichmässig hell.
- SSIM Büros 0.87–0.95. Die Struktur stimmt also, verbessert werden Material, Licht und Detail.
  Schwächste Ansicht: `office_ext/view_leitung` 0.866 (Spiel dunkler, 129 / 109, Spanne 156 / 208).

## Referenzen

- `docs/refs/ref_office_meeting_room.jpg`: Fensterlicht, Heizkörper, Kontaktschatten.
- `docs/refs/ref_office_white_wall.jpg`: Lichtverlauf an der weissen Wand, schwarzer Stahl und Eiche.
- `docs/refs/ref_office_open_space.jpg`: Tiefe, Pflanzen.

## Umfang

- Möbel und Bilder:
  - `blender/lib/office_v1.py`, `office_ext.py` (`pictures`, `build_furniture`, `build_lights`);
  - `buero_moebel.py`, `furniture.py`, `wohnlich.py`.
- Lightmaps der Bürotrakte (je Raum separat wegen der Lichtschalter).
- HD: `blender/tasks_hd/office_hd.py`.

## Vertrag

- Bildinhalte sind die freigegebenen Cover (`blender/data/vonam_covers/`, Herkunft siehe `docs/HERKUNFT.md`).
  Nicht ersetzen, nur korrekt darstellen.
- Arbeitsplätze, Dosen und Kollider unverändert:
  - `*.manifest.json` vergleichen; Positionen von Dosen, Telefonen und Notebook-Plätzen gleich.
  - Prüfen: `grep -rn "bild_\|dose\|outlet" game/src | head`.
- Möbel stilgleich gemäss Entscheid User 2026-12-22:
  - weisse Platte, schwarzes C-Fuss-Gestell;
  - Netzrücken-Stühle;
  - Regale schwarzer Stahl mit Holz.

## Vorgaben

- **Schwarze Bilder:**
  - Ursache finden (Cover dunkel, UV, Lightmap-Insel, Material) und beheben.
  - Glas vor dem Bild mit leichter Spiegelung (Roughness 0.05).
  - Passepartout weiss.
- **Bürostuhl:**
  - Netzrücken mit echter Maske, Web als Alpha MASK.
  - Sitzpolster Stoff (`Fabric030`).
  - Armlehnen Kunststoff.
  - Fünfstern-Fuss mit Rollen.
  - HD: Netz als Geometrie, falls im Budget.
- **Licht:**
  - Tageslichtanteil 5500–6500 K vom Fenster (Area Light in der Fensteröffnung) gegen die Deckenpanels 3500 K. Dieser Mischton ist gewollt.
  - Verlauf an den Wänden sichtbar.
- **Kontaktschatten:** unter Tischfüssen, Stuhlrollen, Sideboard, Papierkörben und Druckern sichtbar.
- **Bewohntheit**, je Büro max. 3–5 kleine Dinge, nie überladen:
  - Kabel unter dem Tisch in Kabelwanne mit Durchhang;
  - ein Mantel am Haken, eine Tasse, Papierstapel.

## Abnahme

- SSIM:
  - alle `office_v1/*`, `office_ext/*` >= heutiger Wert;
  - `view_leitung` >= 0.89.
- Augenmass `reihe_bueros`, `reihe_buero_tisch`, `reihe_bespr`, `reihe_empfang`, `reihe_leitung`: Web >= 8, HD >= 9.
- Kein schwarzes Bild mehr.
- Grenzen: pro Raum Web <= 300k Tris. `ueberlappung.mjs` 0 Treffer (Papierkorb- und Kugel-Regel aus STATUS 23.12. beachten).

## Bericht

`docs/grafik/berichte/G04-buero.md`.
