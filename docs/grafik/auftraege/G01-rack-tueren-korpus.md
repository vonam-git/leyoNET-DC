# G01 - Rack-Türen und Rack-Korpus wie echte Schränke

Status: abgenommen 2026-12-28 (PR #39 / HD-PR #1, Pruefung docs/grafik/pruefung/2026-12-28-G01.md)
Branch: `codex/G01-rack` (öffentlich) + `codex/G01-rack` (HD-Repo)
Priorität: 1

## Ziel

Ein Blick in die Rack-Reihe soll wie ein Foto aus einem echten Rechenzentrum wirken: Durch die Lochblechtüren sieht man
die Geräte und ihre LEDs. Der Korpus hat Kantprofile, Fugen und Schrauben statt glatter schwarzer Flächen.

## Ist-Zustand

- `blender/render/qualitaet/hd/reihe_rz_reihe.png`:
  - Die offenen Türen links und rechts wirken wie flache, schwarz-graue Platten mit Querstreifen.
  - Das Lochblech liest sich nicht als Lochblech.
  - Man sieht nicht hindurch.
- Seitenwände und Dach sind glatt.
- Es gibt keine Kabelführung und keine Beschriftung.
- SSIM: `room_v3/view_aisle` 0.787, `room_v3/view_door` 0.741 (Web).

## Referenzen

- `docs/refs/ref_network_aisle_front.jpg`: Lochblechtüren mit sichtbaren Geräten dahinter, vertikale Kabelführung.
- `docs/refs/ref_312_adelaide_server_room.jpg`: Nahansicht, Beschriftungen, Kabel hinten.

## Umfang

- `blender/lib/devices.py`: `build_rack_doors`, `build_rack_42he` (inkl. Seitenwände, Dach, Sockel).
- Materialien `rack_door_perf`, `rack_powder` in `blender/lib/materials.py` / `textures.py`.
- Export:
  - Raum `room_v3` (über den bestehenden Task des Raums);
  - Bausatz `kit` (Rack-Vorlage, `blender/tasks/kit.py`).
- HD: dieselben Funktionen über `blender/tasks_hd/room_v3_hd.py` und `kit_hd.py`, mit feinerer Lochung (echte Geometrie erlaubt).

## Vertrag

- Node-Namen und Herkunft unverändert:
  - `<rack>_door_front` / `<rack>_door_rear`;
  - Ursprung = Scharnier (das Spiel dreht um die Hochachse);
  - `leyonet_overlay = "door"`, `hinge`.
- Rack-Aussenmasse 600 x 1200 x 2000 mm, Slot-Positionen (`rack_slots()`, HE-Raster) unverändert.
- Nichts darf ins Nachbar-Rack ragen (Plan v17 Q2, Scharnier innerhalb der Breite).
- Prüfen: `grep -rn "_door_front\|rack_powder\|rack_door_perf" game/src game/scripts`.

## Vorgaben

- **Lochblech:**
  - Rundloch oder Sechseck, ca. 4–5 mm Loch, Steg ~1.2 mm, rund 80 % offen.
  - Web: Alpha-Maske (alphaMode MASK, kein BLEND) plus Normal für die Lochkante.
  - HD: Maske 2K oder echte Geometrie, wenn die Tris es erlauben (150k pro Device).
  - Kein Moiré auf Distanz: Die Maske braucht Mipmaps, die zu «halb durchsichtig» mitteln (Bericht: wie gelöst).
- **Rahmen:**
  - Kantprofil mit 1.5-mm-Radius, Dichtungsgummi innen (schwarz, Roughness 0.8).
  - Typenschild klein unten (Flat-Color erlaubt, < 1 cm Text).
- **Korpus:**
  - Seitenwände mit Abkantung und 2 Griffmulden.
  - Dach mit Kabeleinführungen (Bürstenleisten).
  - Sockel mit Lüftungsschlitzen und 4 Nivellierfüssen.
  - Pulverbeschichtung nach Leitplanken Kap. 2 (sRGB 28–60, Roughness 0.5 ± Noise, feine Orange-Peel-Normal).
- **Innen sichtbar:**
  - Vertikale Kabelführung links/rechts (Leitplanken: Kabel als CatmullRom mit Durchhang, Binder alle ~30 cm).
  - HE-Nummerierung auf den 19"-Schienen.
- **Wear:** max. 3 (Griffbereich, untere Türkante, Fingerabdrücke Seitenwand).

## Abnahme

- SSIM (Web):
  - `view_aisle` >= 0.80;
  - `view_door` >= 0.76;
  - die übrigen `room_v3`-Ansichten sinken nicht.
- Augenmass:
  - `reihe_rz_reihe` und `reihe_rz_rack`: Web >= 8, HD >= 9.
  - LEDs der Geräte sind durch die geschlossene Tür als Lichtpunkte sichtbar.
- Grenzen:
  - Rack inkl. Türen Web <= 50k Tris, HD <= 150k;
  - `room_v3` Web <= 300k.
- Draw Calls im Serverraum steigen nicht.
- Türen im Spiel öffnen und schliessen weiterhin: `npm run check`, dann das Spiel ansehen (Rack anklicken).

## Bericht

`docs/grafik/berichte/G01-rack.md` nach Vorlage.
