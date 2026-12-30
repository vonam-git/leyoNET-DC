# G06 – Netzgeräte im Rack

30.12.2026 · `codex/G06-geraete` · Public ab c6937df, HD ab 062db7f

## Bildvergleich

Die Referenz `docs/refs/ref_network_aisle_front.jpg` zeigt eine ganze Rack-Reihe. Für die Nähe dienen die vier Ausgangsbilder unter `docs/grafik/ist/G06/` und die im Auftrag beschriebenen Details. Schraubenköpfe, Wandstärken, Farben der Entriegelung und Typografie sind eigene Entwurfsentscheidungen.

| Unterschied zum Referenzbild | Umsetzung |
|---|---|
| Die ursprünglichen Fronten gingen in der dunklen Rackfläche unter. Die Referenz zeigt klar getrennte Anschlussfelder. | Hellere Metallfassungen, blockweise nummerierte Ports, eigene Modellfelder und farbige Linien für Router, Firewall und WLC. |
| Die Lüftung bestand aus wenigen schwarzen Rechtecken. In der Referenz strukturieren viele kleine Löcher die Fläche. | Durchbrochene Lochfelder mit deckendem Rand und dunkler Rückwand. Waben auf den Laufwerkseinschüben und an der USV. |
| Im Foto sind die Befestigungen und die einzelnen Einschübe ablesbar. Die Web-Vorlage zeigte nur Streifen. | Zwei Kreuzschlitzschrauben pro Ohr und HE, getrennte Rahmen, Griffhebel und orange Entriegelungen. Zwischen Rahmen und Hebel liegen über 2 mm. |

Die Spielansichten von Claude stehen noch aus. In den Cycles-Makros sind die ungeraden und geraden Nummern, die umgekehrten Rastnasen der unteren Switchreihe, die Federn der SFP-Käfige und die zwei Staubstopfen sichtbar. Die unteren Nummern sind wegen der unveränderten Portlage kleiner. Im Spiel bitte besonders auf deren Lesbarkeit und die Sichtbarkeit der Stecker vor den beiden festen Stopfen achten.

## Modell und Material

Die Vorlagen verwenden weiterhin dasselbe Mesh pro Gerät mit separaten Interaktionsflächen. `devices.py` übernimmt die Rückseiten und die vorhandenen Port- und LED-Daten aus dem bisherigen Bau. `details.Faceplate` verbindet diese mit den neuen Fronten. Web nutzt ein Kontaktbild mit acht Goldstreifen und Relief, HD acht einzelne Kontaktfedern. Die zusätzlichen gelben Linsen bleiben passiv. Die Bedienelemente des Servers, die Lasche und die offenen Klappen sind fest modelliert.

Ein gemeinsames Material enthält den Siebdruck direkt im Farbatlas. So entstehen keine eigenen Textaufrufe. Das Lochblech verwendet Alpha MASK. Bei den Vertiefungen ist die AO prozedural im R-Kanal der ORM-Karte angelegt. Das ist eine Näherung der Verschattung. Die Rauheit variiert im Lack und an je einer Griffstelle. Der Atlas wird mit Python 3, Pillow und dem lokal vorhandenen Courier Prime Bold erzeugt. Herkunft in `docs/herkunft.json` unter `front` für das Material `G06_panel`.

## Dreiecke inklusive Overlays

| Gerät | Web vorher | Web neu | HD vorher | HD neu |
|---|---:|---:|---:|---:|
| switch | 436 | 4432 | 7272 | 12130 |
| coreswitch | 436 | 4432 | 7272 | 12130 |
| poeswitch | 436 | 4432 | 7290 | 12130 |
| server | 412 | 3140 | 3334 | 4924 |
| router | 332 | 1102 | 1272 | 2254 |
| firewall | 332 | 1102 | 1272 | 2254 |
| wlc | 332 | 1102 | 1272 | 2254 |
| patchpanel | 470 | 3702 | 5664 | 8798 |
| lwlpanel | 198 | 2136 | 2066 | 3248 |
| isp | 326 | 870 | 1028 | 1452 |
| kvm | 314 | 592 | 476 | 794 |
| pdu_1u | 354 | 1482 | 1538 | 1902 |
| ups | 426 | 1328 | 1976 | 2506 |

## Reproduktion und lokale Bilder

- Einzelteile in `blender/render/G06/teile/` über `blender/tasks/test_g06_teile.py`.
- Web über `blender/tasks/kit.py`, HD über `blender/tasks_hd/kit_hd.py` mit `LEYONET_DC`. Export mit `bake.export_kit` und den Befehlen der Bake-Dateien über das lokal installierte glTF Transform.
- Front und Drehbilder unter `blender/render/kit{,_hd}_front.png` und `blender/render/kit{,_hd}_turntable/`.
- `blender/tasks/test_g06.py` mit `-- out vorher`, `-- hd vorher` und nach dem Export jeweils `nachher`. Pro Stand und Stufe 13 Fronten und 13 Makros unter `blender/render/G06/{vorher,nachher}/{out,hd}/`. Die direkten Vergleiche unter `blender/render/G06/vergleich/{out,hd}/` zeigen links vorher und rechts nachher. Die Bilder verwenden den Roh-Export in Cycles mit rund 37 cm Kameraabstand. Kompression, Mipmaps im Spiel und Raumlicht können die Lesbarkeit verändern.

## GLB-Vergleich

| Kit | MB | Dreiecke | Materialien | Bilder | Bilddaten MB |
|---|---:|---:|---:|---:|---:|
| Web vorher | 11.49 | 77’898 | 64 | 94 | 10.19 |
| Web neu | 15.17 | 102’946 | 63 | 91 | 13.64 |
| HD vorher | 47.40 | 149’868 | 49 | 43 | 44.06 |
| HD neu | 49.30 | 175’252 | 47 | 44 | 45.87 |

`glb_report.py` zählt die optimierten Netze. Die Blender-Berichte `kit_polycount.json` und `kit_hd_polycount.json` ergeben vor Optimierung 104’558 bzw. 182’530 Dreiecke. Der neue Farbatlas hat in beiden Versionen 4096 × 4096 Pixel mit 13 Mip-Stufen, Normalen und ORM jeweils 2048 × 2048 mit 12 Stufen. Die KTX2-Bilddaten dafür belegen zusammen rund 3.92 MB in Web und 3.94 MB in HD. Für alle Texturen des HD-Kits meldet `check-hd.mjs` rund 169 MB Grafikspeicher.

## Vertrag und Prüfung

- Beide kit.kit.json-Dateien stimmen byteweise mit dem jeweiligen Ausgangsstand überein. Im Roh-GLB haben alle 485 Mesh-Nodes dieselben Namen und Eigenschaften. Für 437 Overlays stimmen zusätzlich die Positionsdaten sämtlicher Eckpunkte mit den Ausgangsdateien überein. Der Vergleich deckt Ports, LEDs, Displays und Klickflächen ab. Alle 41 Vorlagen bleiben erhalten. Die Prüfung der optimierten Dateien mit `check-hd.mjs` ist grün.
- `check_overlap.report` in `test_g06.py` prüft die 13 Gehäuse in einer durchgehenden HE-Reihe. Keine Durchdringungen und kein Z-Fighting in beiden Stufen. Die anfänglichen HD-Treffer an rückseitigen Aufklebern und NIC-Schirmen sind mit 0.65 mm Abstand behoben. Schwebetest für die alleinstehenden Gehäuse ohne Rack ausgenommen. Protokolle direkt bei den Bildern als `overlap.json`.
- `node scripts/herkunft-bot.mjs --check` grün. Der Atlas ist im Texturregister eingetragen.
- Chromium scheitert bei `ueberlappung.mjs` und `qualitaet.mjs beide` vor dem Laden des Spiels an den Socket-Rechten. Es liegen keine Browserwerte vor. Kein SSIM-Ziel für diesen Auftrag.
- Abnahme durch Claude mit DEMOB, Rack 1, 10:30 Uhr, Licht an. Bitte Kameras aus dem Auftrag nachstellen, Steckertiefe und Schranktür prüfen, spielweite Überschneidungen messen und Draw Calls sowie Bildzeit für Reihe und Totale mit dem Ausgangsstand vergleichen. Grenzen sind +10 Aufrufe und +10 % Bildzeit, Bildnoten Web ≥ 8 und HD ≥ 9.
- `npm run check` mit lokalem tsx-Loader für die Sandbox meldete 1473 OK-Zeilen. Der abschliessende Teamtest scheiterte an `listen EPERM 127.0.0.1`. Gesamtlauf nicht grün. Vor dem Push in einer Umgebung mit lokalen Sockets wiederholen.
- Der erste HD-Neubau wurde während des Exports unterbrochen. Der abschliessende Export mit `--quick` verwendet die vollständig geschriebenen Texturkarten. Für die Bildbeurteilung die danach direkt aus dem finalen Roh-GLB erzeugten Geräteansichten verwenden. Die HD-Front und alle acht Drehbilder wurden nach der PNG-Lesewarnung separat mit den vollständigen Karten neu gerendert.

Web-Export 03b2721, HD-Export 1649704. Git LFS fsck für HD bestanden. Übergabe über beide lokalen Branches an Claude zum Push und zur PR-Eröffnung gemäss Grafik-README.

## Nacharbeit

30.12.2026 · Grundlage [Prüfung G06](../pruefung/2026-12-30-G06.md) · `develop` mit fd1773f in den bestehenden Branch übernommen.

1. **Web-Bildzeit.** Die Front verwendet jetzt `G06_panel` mit OPAQUE. Nur die ausgeschnittenen Lüftungsfelder und Laufwerkswaben nutzen `G06_vent` mit MASK. Beide Materialien teilen die Atlasbilder. In beiden Kits liegen genau 42 Dreiecke auf dem Maskenmaterial, verteilt auf neun Vorlagen. Die Waben haben 0.75 mm Abstand zur dunklen Schachtrückwand. Auf den übrigen Frontflächen entfällt der Alpha-Test. Die zusätzlichen Schnittkanten erhöhen die Web-Summe in Blender von 104’558 auf 104’964 Dreiecke. Die sichtbaren Fasen bleiben erhalten.
2. **HD-Etiketten.** Beim Fronttausch wurden zuvor auch die Inventaraufkleber gelöscht. Die markierten Eckpunkte und ihre QR-Texturkoordinaten bleiben nun erhalten. Alle sieben Inventaretiketten auf Switch, Core-Switch, PoE-Switch, Router, Firewall, WLC und ONT sowie alle acht rückseitigen Typenschilder einschliesslich KVM haben 0.75 mm Abstand zum jeweiligen Blech. Bei den Switches sitzt die Mitte des Aufklebers 1 mm weiter rechts im freien Streifen zwischen SFP und Management. Sichtprüfung aus ca. 40 cm ohne verdeckte Nummern, Anschlüsse oder Lüftung.
3. **Modellname.** Der Server trägt in Web und HD den Fantasienamen «SV 210».

| Geänderte Vorlage | Web-Dreiecke | HD-Dreiecke |
|---|---:|---:|
| Switch, Core-Switch, PoE-Switch je | 4’534 | 12’234 |
| Server | 3’168 | 4’952 |
| Router, Firewall, WLC je | 1’118 | 2’272 |
| ONT | 882 | 1’466 |
| USV | 1’340 | 2’518 |

Die unveränderten Werte der übrigen Geräte stehen oben. Lokale Bilder und Prüfprotokolle liegen unter `blender/render/G06/nacharbeit/{out,hd}/`. Besonders aussagekräftig sind `hd_reihe.png`, `hd_inventar.png`, `hd_router.png` und `hd_server.png`.

**Prüfung.** Die beiden Rohdateien enthalten gegenüber der ersten G06-Fassung dieselben 485 Mesh-Nodes und identische Positionsdaten der 437 Overlays. Die Kit-Metadaten blieben unverändert. Blender meldet für die 13 Gehäuse in beiden Stufen null Durchdringungen und null Z-Fighting. Wie zuvor ist der Schwebetest ohne Rack ausgenommen.

Im komprimierten GLB wurden die Alpha-Modi, das gemeinsam genutzte Farbbild, die Zahl der MASK-Dreiecke und die Abstände aller 15 HD-Etiketten nochmals geprüft. Web hat 15.18 MB und 103’352 Dreiecke, HD 49.30 MB und 175’672 Dreiecke. HD-Texturspeicher rund 169 MB. `check-hd.mjs`, Herkunftsprüfung und Git LFS fsck bestanden. Web-Export ab2eafe, HD-Export 010775b.

**Offen für Claude.** Die Web-Gangreihe Rack 5–8 in DEMOB bitte mit demselben Aufbau erneut messen. Ziel ≤ 52.4 ms. Die 50.6 ms aus der vorigen Gegenprobe mit vollständig abgeschaltetem Alpha-Test sind kein Messwert der Nacharbeit. Bitte auch die Draw Calls und die Totale vergleichen. Chromium konnte für `ueberlappung.mjs` wegen der Socket-Rechte nicht starten. `npm run check` mit lokalem tsx-Loader erreichte 1473 OK-Zeilen und endete im Teamtest mit `listen EPERM 127.0.0.1`. Beide Prüfungen ausserhalb der Sandbox wiederholen.
