# G08 – Endgeräte am Arbeitsplatz

31.12.2026 · `codex/G08-endgeraete` · Web ab d15c1fc, HD ab ecb3463

## Übergabe

Sechs Vorlagen im Bausatz, einschliesslich Monitor als Kind des PCs. Bedienflächen, Slotmasse und Geräteursprünge bleiben erhalten. Das optionale HD-Notebook, Tablet, Raumdisplay, Sensor, G06 und G07 bleiben unverändert.

## Hinweise für Claude

- Der Hörer und sein Spiralkabel sind feste Teile der Telefonvorlage. Das Kabel hat acht Windungen, 4 mm Durchmesser und 9 mm Durchhang. Es braucht keine eigene Simulation.
- Die Displayebene des Telefons folgt wie bisher der Steigung 55/190 (16,1°). Das Druckerdisplay liegt bei 25,8°. Das Spiel kann weiterhin direkt auf die vorhandenen Quads zeichnen.
- Bitte den AP-Status in der Spielansicht als Ring mit 40 und 46 mm Radius darstellen. Das Quad über dem Begrenzungsrahmen würde die geprägte Mitte verdecken. Kein Knoten soll entfallen.
- Bei der Sichtprüfung bitte die Lesbarkeit der kompakten Konferenztasten, die seitliche Kabelschlaufe und den weissen Kunststoff unter Bürolicht prüfen.

## Bilder und Referenzvergleich

Lokale Cycles-Bilder unter `blender/render/G08/{web,hd}/`. Für jeden Namen in der Tabelle gibt es `_front.png`, `_hinten.png`, `_nah.png` und `_dreh0.png` bis `_dreh7.png`. Beispiel für die Reproduktion mit gesetztem LEYONET_DC im öffentlichen Worktree

```sh
blender -b --python-exit-code 1 -P blender/tasks/test_g08.py -- web
blender -b --python-exit-code 1 -P blender/tasks/test_g08.py -- hd
```

| Referenz in docs/refs | Drei Änderungen gegenüber dem alten Modell | Verbleibender Unterschied zum Foto |
|---|---|---|
| ref_ipphone_desk.jpg | Schmaler Griff zwischen gerundeten Muscheln, seitliche Kabelspirale, bedruckte Tasten samt roter Stummschaltung | Displaygrösse und Platz des Hörers folgen den Spielmassen. |
| ref_konferenztelefon.jpg | Drei geschwungene Arme, erhöhte Lautsprecherfläche, eigene Mikrofonfelder | Die feste Bildschirmposition lässt nur eine kurze Tastatur vor dem Display zu. |
| ref_drucker_mfp.jpg | Glatte Kunststoffschalen, Vorlageneinzug mit Papierführungen, zurückgesetzter Griff mit Füllstandsanzeige daneben | Das Bedienfeld sitzt rechts. Der Einzug verläuft nach hinten. |
| ref_ap_decke.jpg | Weisse gewölbte Schale, Lichtfuge um das geprägte Feld, abgesetzte Montageplatte | Runde Bauform und ein Ring. Das Patchkabel kommt aus dem Spiel. |

Beim PC gliedern Laufwerksblende, Anschlüsse und Lüftungsfeld die Front. Die Rückseite trägt Netzteil, I/O-Feld und Slotblenden. Der Monitor hat einen gewölbten Rücken, ein VESA-Feld und einen offenen Kabeldurchlass. Die Dockingstation zeigt seitliche Schlitze, abgesetzte Schalen und farblich getrennte Buchsen.

## Material und Messung

Ein neues opakes Material `G08_endgeraete` für alle sechs Vorlagen. Farbe, Normalen und ORM teilen sich je ein Atlaslayout mit 1024² Pixeln im Web und 2048² in HD. Erzeugung durch `blender/lib/buero_atlas.py`, Schrift Courier Prime Bold (SIL OFL 1.1), Herkunft in `docs/herkunft.json`. Kunststoff-Rauheit für das Telefon 125/255, für den weissen Kunststoff 89/255. Die leichte Körnung sitzt in den Normalen und der Rauheit. Keine Alpha-Masken. Web verwendet für die Lochfelder eine Normalenkarte. HD modelliert die Öffnungen und Innenwände über dunklem Grund.

| Vorlage | Dreiecke Web | Dreiecke HD | Max. Abweichung Gehäuse Web / HD in mm |
|---|---:|---:|---:|
| desktop_pc inkl. Monitor | 4’874 | 36’142 | 0,70 / 0,70 |
| ipphone | 4’452 | 14’440 | 4,49 / 4,50 |
| confphone | 3’590 | 19’174 | 3,55 / 3,89 |
| printer | 3’864 | 8’456 | 1,55 / 1,99 |
| ap | 2’900 | 5’780 | 3,07 / 3,07 |
| dock | 1’826 | 2’946 | 0,90 / 0,90 |

`blender/glb_report.py` für den gesamten Bausatz

| Export | MB vorher → nachher | Dreiecke | Meshes | Materialien | Bilder |
|---|---:|---:|---:|---:|---:|
| Web af06c07 | 15,18 → 14,97 | 105’852 | 329 | 62 | 91 |
| HD 2e3be4a | 49,30 → 47,99 | 251’830 | 329 | 46 | 44 |

HD-Texturspeicher nach der Berechnung aus check-hd einschliesslich Mipmaps 169,24 → 177,62 MB (+8,39 MB vor Rundung). Die Bausatz-Vorschauen wurden nach einem Prozessabbruch mit reduzierter Auflösung und weniger Samples gerendert. Die 132 Einzelbilder und die GLB-Exporte verwenden die vorgesehenen Einstellungen. Für die Optimierung kam die lokal installierte gltf-transform-CLI zum Einsatz.

## Prüfungen

- `python3 blender/tasks/check_g08.py vorher.glb nachher.glb` je Stufe, für HD zusätzlich `hd`. Das Skript vergleicht die GLB-Accessor-Grenzen mit Translationen sowie Namen, Eltern und Dreieckszahlen. Bei allen 25 geschützten Knoten beträgt die grösste Koordinatenabweichung 0,018 mm im Web und 0,250 mm in HD am Monitor. Ports, LED- und Displayflächen bleiben unverändert. Die Tabelle berücksichtigt sowohl Randpositionen als auch Ausdehnungen der Gehäuse. Die erste Konferenzfront lag 5,77 mm weiter vorn. Die korrigierte Kontur hält den Grenzwert ein.
- `check_overlap` für alle zwölf Einzelmodelle ohne Durchdringung, Z-Fighting oder Schweber. Unsichtbare Klickflächen bleiben beim Render ausgeblendet. Die Prüfung erfasst keine gleichmaterialigen Überschneidungen innerhalb eines Meshs.
- `check-hd.mjs` vollständig grün, 485 identische Knotennamen im Kit, Klickflächen und LEDs am selben Ort. `kit.kit.json` in beiden Repositories unverändert und bytegleich. Herkunfts-Bot und HD-LFS-Prüfung grün.
- `npm run check` mit lokalem tsx-Loader ohne IPC-Server erreicht 1’477 OK-Zeilen einschliesslich Endgeräte und Speicherstand. Beim letzten Test `check-team.ts` blockiert die Sandbox den lokalen Server mit `listen EPERM 127.0.0.1`. Der Gesamtlauf ist daher offen.
- `ueberlappung.mjs` konnte Chromium wegen `setsockopt: Operation not permitted` nicht starten. Bitte ausserhalb der Sandbox wiederholen. Claude übernimmt wie vereinbart die Spielbilder und die abwechselnden Messungen gegen develop in DEMOB (B1, Büro B, Besprechung K und Gangreihe), den abschliessenden Testlauf sowie Push und PRs aus den lokalen Branches.

## Nacharbeit

31.12.2026 · Prüfung d4021e5 · Stand mit develop 2b9ebb0 und HD main 9799d64 · Web 65105b7 · HD 9873cc1

Die HD-Gitter an Tower, IP-Telefon und Konferenztelefon haben jetzt eine umlaufende Lippe und eine 0,43 mm tiefer liegende Fläche mit Lochmuster aus Farbe, Normalen und ORM. Schmale Kleinteile und das Spiralkabel benötigen weniger Segmente. Die Web-Geometrie ist unverändert.

| Vorlage | Web | HD vorher | HD jetzt |
|---|---:|---:|---:|
| PC und Monitor | 4’874 | 36’142 | 9’016 |
| IP-Telefon | 4’452 | 14’440 | 9’246 |
| Konferenztelefon | 3’590 | 19’174 | 7’710 |
| Drucker | 3’864 | 8’456 | 7’880 |
| Access Point | 2’900 | 5’780 | 5’492 |
| Dock | 1’826 | 2’946 | 2’242 |

Die Grundfarben erhalten eine lokale UV-Projektion mit 1 px/mm im Web und 2 px/mm in HD. Auf grossen Flächen begrenzt ein gemeinsamer Faktor beide Achsen auf 88 von 128 Pixeln pro Feld. Unter 1 mm Ausdehnung dient die Feldmitte als Farbprobe. Rot und Cyan sitzen nun am rechten Atlasrand. Beschriftungen behalten ihre Ausrichtung.

Die neuen Frontansichten und die Gegenprobe mit verkleinerten Karten liegen lokal in `blender/render/G08/{web.jpg,hd.jpg,mip64.jpg}`. Die übrigen Einzelansichten oben dokumentieren die erste Lieferung. Reproduktion der Gegenprobe mit `test_g08.py -- hd kurz mip64`. Bei 64² bleiben die Gitter neutral dunkel. Auf der AP-Schale sehe ich keine radialen Streifen. Die Gegenprobe simuliert eine feste Auflösung. Für die tatsächliche Mipmap-Auswahl und den Aufheller aus 33f2a5b ist die Spielansicht entscheidend.

Die optimierten Dateien enthalten 105’852 Dreiecke bei 14,99 MB im Web und 206’478 bei 47,84 MB in HD. Alle zwölf Blender-Prüfungen, check_g08 gegen den Stand vor G08, check-hd (485 Knoten, ca. 178 MB Texturen), Herkunfts-Bot und HD-LFS sind grün. Maximaler Versatz der Vertragsknoten unverändert 0,018 / 0,250 mm. Maximale Gehäuseabweichung 4,49 / 4,46 mm.

Der erneute Lauf von `npm run check` erreicht 1’477 OK-Zeilen einschliesslich Endgeräte. Der abschliessende Team-Test scheitert hier wieder an `listen EPERM 127.0.0.1`. Bitte den Gesamtlauf und die DEMOB-Überschneidungsprüfung ausserhalb der Sandbox wiederholen. Offen für Claude bleiben insbesondere die Sichtkontrolle der Gitter und AP-Schale sowie die HD-Nachmessung am Arbeitsplatz (≤ 48,8 ms), in Büro B (≤ 55,9 ms), in K und im Gang. Die Dreieckszahl allein belegt keine Bildzeit.
