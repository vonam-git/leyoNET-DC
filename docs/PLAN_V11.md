# Plan v11 – Rack 1,2 m, Kabeldurchführungen, Doppelboden (2026-12-08)

Auslöser (User 2026-12-08): Kabelmanagement besser, aber das Rack braucht hinten mehr Platz, damit die Kabel innerhalb
des Rahmens liegen und man gut dazukommt; ein Schlitz oben im Rack, durch den die Kabel gehen; Datenkabel im Kanal oder
sonst sauber geführt; dazu der Doppelboden, auch dort sauber verlegt und zugänglich.

## Entscheidungen (User 2026-12-08)

- **Racktiefe 1,2 m** (600 × 1200 mm). Reihe A rückt 10 cm in den Kaltgang, Reihe B 10 cm nach hinten:
  Kaltgang bleibt 1,2 m (Einhausung passt), hinter Reihe A 0,9 m, hinter Reihe B 1,5 m.
- **Strom unten, Daten oben:** PDU-Zuleitungen kommen aus dem Doppelboden (Stromrinne unter dem Boden, Bürsten-
  durchführung im Rackboden), Datenkabel zwischen Racks (Trunks, Glasfaser, Tischdose) gehen durch den Dachschlitz in
  die Gitterrinne. Die Strom-Spur in der Gitterrinne und die Abgangskästen an der Decke fallen weg.
- **Bodenplatten anheben:** Saugheber (zwei Saugnäpfe mit Griff) hängt in einer Halterung an der Wand. Holen, an eine
  Platte ansetzen, herausheben; darunter Stützen, Rinnen und verlegte Kabel. Offene Stelle = Loch (Kollision), Platte
  wieder einsetzen, Heber zurückhängen. Lochplatten zählen in der Kühlung nicht extra, kein eigenes Level.

## Etappen

### R1 Rack (Blender, kit)
- `build_rack_42he(depth=1.2)`, Schienen unverändert (vorne 0.10, hinten 0.84), hinten 36 cm frei.
- Dachschlitz hinten über die ganze Breite des Kabelbereichs mit Bürstenleiste (Daten nach oben), Bodenblech mit
  Bürstendurchführung hinten (Strom von unten).
- Senkrechte Kabelführung links und rechts hinter der hinteren Schiene: Kabelführungsbügel (Finger alle 2 HE) –
  der Kabelkanal, in dem die Datenkabel laufen; die 0U-PDUs weiter hinten (vor der Tür, Steckdosen nach hinten),
  Zuleitung unten.
- Türen, In-Row-Kühler auf 1,2 m. Polycount ≤ 50k je Gerät, Bevel, ambientCG, Render Front + Turntable.
- `kit.kit.json` depth 1.2, `kit.ports.json` neu (`port-lagen.mjs`).

### R2 Raum (Blender, room_v3)
- Reihen verschieben (siehe oben), Markierungen und Bodendurchführungen unter dem Bürstenblech des Racks.
- Doppelboden: Stützen (Raster 0,6 m) mit Kopfplatte, Rohboden, Stromrinne (Drahtgitter) je Reihe unter dem hinteren
  Rackteil, Unterverteilung an der Wand mit Abgängen. Ganze Platten (0,6 × 0,6) als Vorlage für das Spiel (Instanzen,
  einzeln anhebbar), Randplatten fest.
- Gitterrinne nur noch für Daten, Abgangskästen an der Decke weg.
- Saugheber + Wandhalterung (props). Polycount Raum ≤ 300k, Referenzvergleich docs/refs/.

### R3 Spiel
- `rackweg.js`: Kanal = senkrechte Kabelführung, PDU-Lage aus `kit.ports.json`; Kabellängen neu prüfen (check-levels).
- `cables.js`: Rack-Hülle 1,2 m, Dachschlitz, Trunks durch den Schlitz; `placement.feedPath` von unten aus der Stromrinne.
- Bodenplatten als Instanzen; Saugheber holen/zurückhängen, Platte anheben/einsetzen, Loch als Kollision.
- Kollision/Türen/Kühlung mit neuer Tiefe; Tests check-cables, check-levels, Browser.

### R2b Aussenwelt (User 2026-12-08)
- Aussen grösser, keine schwarzen Bereiche: Wiese (ambientCG Gras), Weg/Pflaster vor der Glasfront, Himmelskuppel statt
  Wand, Horizont ohne Kante.
- Sehenswürdigkeit: Buchstaben-Statue «vonam.ch» auf der Wiese, gut sichtbar durch die Glasfront (Blender-Text zu Mesh,
  Bevel, PBR, Sockel).
- Tageslauf im Spiel: Sonne geht auf und unter, Himmelsfarbe und Sonnenlicht ändern sich (Licht durch die Glasfront),
  Nacht mit dunklem Himmel; innen bleibt das Raumlicht. Dauer eines Tages einstellbar, Grafikstufe niedrig ohne Schatten.

- Easter Egg (User 2026-12-08): Lichterkette an den Buchstaben, nachts über einen Schalter im Serverraum (linke Wand bei der
  Glasfront) ein- und ausschalten.

### R4 Abschluss
- Hilfe, Changelog, Status, Release 1.8.0.
