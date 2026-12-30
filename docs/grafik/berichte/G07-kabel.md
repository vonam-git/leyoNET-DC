# G07 – Kabel und Stecker

30.12.2026 · `codex/G07-kabel` · Public ab 296a9fd, HD ab b5494ee · Exporte 42f869d und 071108c

## Übergabe

`assets/out/kabel.glb` und `assets/hd/kabel.glb` enthalten je neun Wurzelobjekte mit zehn Kindern. Das Spiel verwendet bis zum Einbau weiterhin die bisherigen Kabel. Keine Änderungen an Spiellogik, Kabelführung, Beschriftungsfahnen, `kit.glb` oder `room_v3.glb`.

| Vorlage | Web-Tris | HD-Tris | Anschluss und Masse in mm |
|---|---:|---:|---|
| `stecker_rj45` | 274 | 1’190 | Kopf 11.7 × 8.2, Tülle von 20.2 bis 38 |
| `stecker_lc` | 374 | 1’070 | Achsabstand 6.25, Ferrulen Ø 1.25, Tülle von 21 bis 39 |
| `stecker_c13` | 254 | 966 | Geräteseite, Tülle von 27 bis 44 |
| `stecker_c14` | 290 | 1’050 | PDU-Seite mit drei Stiften, Tülle von 27 bis 44 |
| `sfp_modul` | 144 | 304 | Bügelspitze bei 13.75, LC-Fläche bei 12.2 |
| `kabelbinder_kabel` | 76 | 292 | Innenradius 2.9, Breite 11 |
| `kabelbinder_buendel` | 76 | 292 | Innenradius 10, Breite 11 |
| `kabel_muster` | 12 | 24 | Radius 2.9, Länge 500 |
| `buendel_muster` | 24 | 48 | Radius 10, Länge 500 |

Die Zahlen umfassen alle Kinder. 228 RJ45 ergeben **62’472 Dreiecke in Web und 271’320 in HD**. Die Dateien enthalten nur die Vorlagen. Die beiden Kaltgerätestecker teilen nach der Optimierung dieselbe Tüllengeometrie.

## Einbauhinweise für Claude

- Alle Koordinaten im GLB sind in Metern. `p.pos` ist die Portmitte, `p.normal` die Normale nach aussen. Lokales +Z zeigt in Richtung Kabel, +Y zur Rastnase, +X quer. Die Achsen aus `plugMatrix()` übernehmen. Den bisherigen Versatz um die halbe Quaderlänge weglassen. Der neue Ursprung liegt direkt auf der Kontaktseite. Position = `p.pos - p.normal * Einstecktiefe`.
- RJ45 einschliesslich Konsole 0.010 m einstecken. Nur bei geraden Switchports 02–24 um die lokale Z-Achse um 180° drehen. Die bisherige Unterscheidung in `finePlug()` übernehmen. Die Tülle endet 0.028 m vor dem Port. Alle Tüllen enden mit Ø 0.0058 m.
- Die Steckproben verwenden für LC am LWL-Panel 0.003 m und für C13/C14 0.010 m Einstecktiefe. Die Stromstecker wie bisher an der langen Achse der Dose ausrichten. C13 sitzt am Gerät, C14 an der PDU. Diese Einstecktiefen sind Entwurfswerte für die Spielgeometrie.
- Das SFP-Modul auf die Vorderkante eines offenen Käfigs setzen. Die beiden LC-Öffnungen liegen bei X ±0.003125, Y 0 und Z 0.0122. Die LC-Spitze bei Z 0.00995 relativ zum Modul setzen, entsprechend 2.25 mm Einstecktiefe. Tüllenende bei Z 0.04895. Getestet an Port 25. Die G06-Stopfen in 27 und 28 sind statisch.
- `_koerper` und beide Binder verwenden `kabel_teile`. Material und Atlas unverändert lassen. `_tuelle` und `_buegel` verwenden `kabel_tuelle`. Mit der linearen Kabel- bzw. Modulfarbe je Instanz multiplizieren. Binder um die lokale Y-Achse modelliert, +Y entlang der Kurventangente ausrichten.
- Von den beiden Muster-Röhren nur die Materialien übernehmen. `kabel_mantel` und `buendel_mantel` mit der Vertexfarbe multiplizieren. Auf den Karten U und V auf Repeat setzen. U entspricht der kumulierten Bogenlänge in Metern mal zwei, V läuft einmal um den Umfang. Bei bereits normiertem U vor dem Zusammenführen mit `2 * curve.getLength()` skalieren. So wird die Schrift bei wechselnden Längen nicht gestreckt.
- Für den ersten Vergleich 6 Seiten Web und 12 HD beibehalten. Die Normalenkarte hilft bei der Oberfläche, die Silhouette bleibt polygonal. Danach in HD 10 Seiten als Gegenprobe testen. Für DEMOB je ein InstancedMesh für RJ45-Körper, Tüllen und die zwei Bindergrössen sowie getrennte Sammelmeshes für die beiden Mantelmaterialien verwenden. Muster nicht mitzeichnen. Unbenutzte Typen auslassen. Für gemischte Bestückung bei Bedarf die statischen Körper materialweise zusammenführen und die Aufrufe erneut messen.

## Material und Export

Alle vier Materialien sind deckend. Der gemeinsame Teileatlas enthält Farb-, Normalen- und ORM-Karten. Die Tülle ist weiss mit Rauheit 0.43. Der PVC-Mantel hat Rauheit 0.55–0.70, Längsriefen und eine leichte Welligkeit. Die Bündelkarte hat 24 leicht verdrillte, periodische Bahnen mit Helligkeitsvariation, Normalen und AO. Bei 10 mm Radius sind 24 echte Kabel mit 6 mm Durchmesser geometrisch nicht möglich. Die Bahnen stellen die sichtbare Struktur dar.

| Messung | Web | HD |
|---|---:|---:|
| GLB komprimiert | 1.11 MB | 5.38 MB |
| Eindeutige Dreiecke laut `glb_report.py` | 1’390 | 4’614 |
| Meshes / Materialien / KTX2-Bilder | 13 / 4 / 9 | 13 / 4 / 9 |
| Komprimierte Bilddaten | 1.03 MB | 5.10 MB |
| Texturspeicher inkl. Mipmaps nach HD-Prüfformel | 4.98 MB | 23.07 MB |
| Teileatlas je Karte | 1024 × 1024 | 2048 × 2048 |
| Mantel je Karte | 1024 × 64 | 4096 × 256 |
| Bündel je Karte | 512 × 256 | 1024 × 512 |

`blender/tasks/kabel.py` und `blender/tasks_hd/kabel_hd.py` exportieren über `bake.export_teile`. Die Optimierung aus `kabel.bake.json` verwendet lokal installiertes glTF Transform mit `--flatten false`, damit die fünf Eltern erhalten bleiben. Die bisherigen Funktionen für Kit- und Raumexport bleiben unverändert. Die Karten stammen aus `blender/lib/kabel.py` mit NumPy, System-Python und Pillow. Courier Prime Bold aus dem lokalen Fontbestand dient nur zur Rasterung. Siehe `docs/herkunft.json`.

## Realismus und Bilder

- `ref_rj45_klar.jpg` zeigt acht Adern durch den klaren Körper. Gegenüber dem weissen Spielquader sind jetzt T568B-Farben, Goldkontakte und helle Gehäusekanten sichtbar. Die Durchsicht ist in beiden Stufen simuliert. HD modelliert die Kontaktfedern einzeln.
- `ref_rj45_knickschutz.jpg` zeigt den fliessenden Übergang zum Kabel. Die starre graue Röhre ist durch eine verjüngte Tülle in Kabelfarbe mit Querrillen und Schutzhaube über der Rastfeder ersetzt.
- `ref_rack_kabelbuendel.jpg` zeigt einzelne Leitungen und überlappende dunkle Binder. Die Muster-Röhre trägt die Einzelbahnen. Die Binder haben eine matte Veloursoberfläche und ein sichtbar überlappendes Ende. Die Aussenkontur der Bündel bleibt eine Röhre.

Lokale Bilder liegen unter `blender/render/G07/{web,hd}/`. `test_g07.py` erzeugt für jede Vorlage `<node>_front.png`, `<node>_makro.png` und `<node>_dreh_0.png` bis `_dreh_3.png`. Einzelteile wurden vor dem gemeinsamen Export separat geprüft. Die Kit-Ansichten liegen unter `blender/render/kabel{,_hd}_front.png` und `kabel{,_hd}_turntable/`.

## Prüfungen

`test_g07_buchsen.py` importiert die G06- und G07-Rohdateien und verwendet die echten Port-Quads. Je Stufe sieben Bilder `gesteckt_*.png` mit JSON-Protokollen. Switch 01 und 02, Patchpanel 01, LWL-Panel 01, Switch 25 mit SFP und LC, Server PSU und PDU 01. In allen 14 Fällen meldet `check_overlap` null Durchdringungen, null Z-Fighting und null Schweber. Die modellierten Buchsen sind offene Spielgeometrie. Das ist keine mechanische Passungsprüfung.

Die beiden komprimierten Dateien wurden zusätzlich direkt auf Wurzel- und Kindernamen, unveränderte lokale Transformationen, Materialzuordnung, Deckkraft, Längen und Texturformate geprüft. `check-hd.mjs` ist grün, prüft derzeit noch die bisherigen Spielstecker. Die Erweiterung auf `kabel.glb` liegt bei Claude. Herkunftsprüfung und Git LFS fsck bestanden. Alle 122 Einzel- und Steckbilder wurden auf Lesbarkeit geprüft. Übersichten unter `blender/render/G07/vergleich_rj45.png` (Web links, HD rechts) und `steckprobe_hd.png`.

**Offen nach dem Einbau durch Claude.** `npm run check` erreichte hier mit lokalem tsx-Loader 1473 OK-Zeilen. Der letzte Teamtest scheiterte an `listen EPERM 127.0.0.1`. Auch Chromium für `ueberlappung.mjs` konnte wegen der Socket-Rechte nicht starten. Bitte beide ausserhalb der Sandbox wiederholen. DEMOB bei 1600 × 900 prüfen, insbesondere Gangreihe ≤ 52.7 ms Web, Kabelansichten höchstens +10 % Bildzeit und höchstens sechs zusätzliche Draw Calls je Ansicht. Bei 15 cm die Kontakte, bei 35 cm den Mantel und bei 1 m die Bündel beurteilen. Aus den Blender-Bildern lässt sich keine Bildzeit im Spiel ableiten.

Übergabe über beide lokalen Branches `codex/G07-kabel` für Push und PR gemäss Grafik-README.
