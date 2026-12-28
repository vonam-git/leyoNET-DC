# G01 · Türen und Korpus der 42-HE-Racks

**Stand 28.12.2026 · Nachbesserung zur Prüfung vom 28.12.2026, erneute Spielabnahme offen.** Branch `codex/G01-rack` in beiden Repos, öffentlicher Stand einschliesslich `a9f81fe`. Keine Änderungen an Spiellogik, Slotraster oder Grundriss. Die in diesem Bericht genannten Bilder sind lokale Prüfdateien.

## Nachbesserung in `8da8825`

Das Web-Rack hat **6 992 Dreiecke**, mit beiden Türen **7 736**. Die Prüfaufgabe bricht künftig bereits bei über 8 000 Dreiecken einschliesslich der Türen ab. Nur die Web-Stufe nutzt gewichtete Fasen mit einem Segment an den langen Profilkanten und sechsseitige Reserveleitungen mit 13 Stützpunkten. HE-Ziffern, Griffe und Kabelführungen bleiben erhalten. HD behält seine bisherige Geometrie.

| Teil, ausgewertetes Blender-Mesh | Web vor Nachbesserung | Web jetzt | HD unverändert |
|---|---:|---:|---:|
| Korpus inkl. Innenausbau | 31 030 | 6 992 | 28 262 |
| Fronttür | 1 900 | 372 | 1 292 |
| Rücktür | 1 900 | 372 | 1 292 |
| Summe | 34 830 | 7 736 | 30 846 |

Im optimierten Web-GLB (`e802bb4`) bleiben **6 280 Dreiecke für den Korpus und zweimal 372 für die Türen**, insgesamt **7 024**.

Die Einsparung am Web-Korpus beträgt 24 038 Dreiecke. Davon entfallen 960 auf die vier Leitungen und 23 078 auf die selektiven Fasen. Bei 16 sichtbaren Schränken sind das rechnerisch 384 608 Dreiecke weniger pro Durchgang ohne Türen. Das ist keine Messung der Schattenpässe.

## Änderungen

- `blender/lib/devices.py` und `textures.py` (`f2d860f`, `b2b6eeb`). Ein zweiseitiges Lochblech pro Flügel verhindert die optische Überlagerung zweier versetzter Masken. Rahmenprofil mit 1,5 mm Sollradius, umlaufende Dichtung mit Rauheit 0,8, Scharnierlaschen, schmaler Griff und kleine 42er-Plakette. Die automatische Begrenzung der Fase kann den Radius an engen Stellen reduzieren.
- Abgekantete Seitenkassetten mit zwei Griffmulden je Seite, Schrauben an der Fronttraverse, Dachöffnung mit geteilten Bürsten, zurückgesetzter belüfteter Sockel und vier Stellfüsse. HE-Ziffern an den vorderen Schienen. Je zwei Reserveleitungen im hinteren Kanal, Catmull-Rom mit Durchhang und Bindern im Abstand von rund 31 cm.
- `blender/tasks/test_g01.py` prüft die Breite, Namen, Scharniere, Überlappungen und Dreiecke. Die 600 × 1200 × 2000 mm gelten für den Korpus. Türblätter, Drehpunkte und Griffe liegen wie beim Bestand vor bzw. hinter der Rahmenebene. Die Scharniere liegen innerhalb der Breite. Das HE-Raster bleibt 44,45 mm.
- HD-Commit `9033278` integriert den Erzeuger des Grafikpakets in den Kit-Task. Die drei Rack-Sets werden in 2K erzeugt. Web nutzt die entsprechenden 1K-Materialien mit gleichem Zielwert. Die bisherige Pulverfarbe bleibt erhalten (linear 0,040 / 0,041 / 0,045, Rauheit 0,50). Web hat eine dezente Fingerspur in der Rauheit, HD eine prozedurale Oberflächenstruktur. Keine KI-Bilder als Spieltextur.
- Boden und Wand sind im Generator für G02 vorbereitet. In G01 bleiben die bisherigen Raumoberflächen aktiv. Die Bodenfugen sind geometrisch, 2 mm in `room.build_raised_floor`. `_grid` führt das Raster im Unterbau fort. Beim vorbereiteten HPL sind die schwachen Farbunterschiede beabsichtigt, Abrieb zeigt sich hauptsächlich im Streiflicht.

## Sichtprüfung und Referenzen

Der direkte Vergleich `blender/render/G01/vergleich_web.png` zeigt die Web-Variante vor und nach der Reduktion. Der Bildvergleich mit ffmpeg ergibt SSIM 0,956 zwischen diesen beiden Cycles-Nahaufnahmen. Das Lochmuster und die beiden Switches bleiben gut erkennbar.

Unter `blender/render/G01/` liegen `vergleich_rack.png` (vorher, Web, HD), `vergleich_referenzen.png`, `vorher.png`, `rack_detail.png` und `rack_hd.png`. Die Nahansicht zeigt zwei Switches bei geschlossener Tür. Unter `blender/render/` liegen die Frontbilder und Turntables von `rack_g01`, `kit`, `kit_hd`, `room_v3` und `room_v3_hd`.

1. In `ref_network_aisle_front.jpg` bleiben die Gerätereihen lesbar. Im Ausgangsrender verdeckte das überlagerte Raster die Ports. Mit einer Maskenebene sind Switchfronten und grüne Statuspunkte erkennbar.
2. An den Schrankseiten der Referenz wechseln schmale Glanzkanten und dunkle Fugen. Der bisherige ebene Deckel ist jetzt in Rahmen und eingelassene Seitenkassette mit Griffschalen gegliedert.
3. `ref_312_adelaide_server_room.jpg` zeigt beschriftete Einbaupositionen und gebündelte Leitungen. Die Schienen tragen nun Ziffern, die hinteren Führungen enthalten befestigte Leitungen. Die simulierten Patchkabel bleiben dynamisch.

## Annahmen und Zielkonflikte

Die 147-mm-Kachel enthält versetzte Sechsecke mit 5 mm Schlüsselweite und ca. 0,65 mm Steg. Gemessener offener Anteil vor Kompression rund 78,2 %. Mit 1,2 mm Steg wären es nur rund 65 %. Hier hat die Durchsicht Priorität. Die Maske ist in beiden Stufen gleich skaliert. HD tastet die Kanten feiner ab.

Der Export nutzt MASK, beidseitige Flächen und trilineare Mipmaps. Die aus den KTX2-Dateien extrahierten Masken haben 1 024² / 11 Stufen (Web) bzw. 2 048² / 12 Stufen (HD). In der Basisstufe bleiben nach dem Alpha-Test jeweils rund 78 % offen. Im isolierten Web-Texturtest lag in Mip-Stufe 4 die gesamte Deckung unter der Schwelle 0,5. MASK kann die gemittelte Deckung nicht stufenlos darstellen. Claude hat in der Distanzaufnahme des Spiels trotzdem eine sichtbare dunkle Fläche bestätigt. Keine Rendereränderung. Die Türen bleiben nur in Levels mit Zutrittssystem sichtbar.

## Prüfung von Claude am ersten Stand

Quelle ist [Claudes Testbericht](../pruefung/2026-12-28-G01.md). Die folgenden Messungen gelten für den Stand vor der Polygonreduktion. Die festen Ansichten und DEMOB zeigen die Türen standardmässig nicht.

| SSIM Web | vorher | G01, erste Prüfung | Ziel |
|---|---:|---:|---:|
| view_aisle | 0,787 | 0,799 | 0,80 |
| view_door | 0,741 | 0,750 | 0,76 |
| view_desk | 0,600 | 0,611 | kein Rückgang |
| view_bench | 0,738 | 0,747 | kein Rückgang |
| view_wall | 0,856 | 0,867 | kein Rückgang |
| view_glass | 0,719 | 0,735 | kein Rückgang |

Claude akzeptierte die beiden knapp verfehlten Ziele. Im Spiel waren 17 Türen schaltbar. Der Überlappungstest für DEMOB ergab bei 170 Geräten null Treffer. `npm run check` erreichte bei Claude rc=0. Die zusätzlichen Draw Calls betrugen ohne/mit eingeblendeten Türen Web +1/+29 und HD +0/+2. Die Anzahl der Materialgruppen am Web-Rack bleibt nach der Reduktion bei sieben am Korpus und vier je Tür. Die tatsächlichen Draw Calls und die Dreiecke pro Bild mit Schatten sind im Spiel neu zu messen. Die bereits im Ausgangsstand vorhandenen schwarzen Rechtecke an Web-Ports prüft Claude separat.

## Exporte und Grenzen

HD-Commits `81b8e6b` und `965267c` korrigieren die Übergabe des Fasenwinkels und erhalten die Türmaske beim Verkleinern in 2K. Die vier HD-Exportdateien sind mit `1c6eb04` eingecheckt. Git LFS fsck ist grün. Web-Raum in `208a8a5`. Ausgabe über die bestehenden Tasks, `bake.py` und die jeweilige Optimierung aus der Bake-Datei mit lokal installiertem glTF Transform 4.5.1.

| glb_report, dezimale MB | MB vorher → jetzt | Dreiecke vorher → jetzt | Bilder vorher → jetzt | HD-VRAM |
|---|---:|---:|---:|---:|
| Web kit | 12,08 → 11,49 | 75 852 → 77 898 | 94 → 94 | – |
| Web room_v3 | 13,60 → 13,60 | 191 082 → 191 082 | 60 → 60 | – |
| HD kit | 40,22 → 47,40 | 132 030 → 149 868 | 40 → 43 | ca. 138 MB |
| HD room_v3 | 99,92 → 99,80 | 371 844 → 327 364 | 60 → 60 | ca. 239 MB |

Die Bausatz-Zahlen umfassen alle 41 Vorlagen. Die Einzelgrenze gilt je Gerät. Blender zählt vor dem Entfernen degenerierter Dreiecke durch die Exportoptimierung.

## Prüfprotokoll

Die Rack-Modelle stammen aus `kit`. `room_v3` enthält die Stellplätze. Beim erneuten Export über die Raum-Tasks und `bake.py` wurden vorhandene Cycles-Kameraansichten und Lichtkarten mit identischen Licht-UVs weiterverwendet. Die geänderten HD-Kabeltrassen erforderten eine Korrektur im HD-Task und eine neue Lichtkarte für die Gruppe `props`. Die archivierten Raumansichten sind keine neuen Vergleichsmessungen.

- `check_overlap` am Rack, Web und HD jeweils 0 Durchdringungen, 0 Z-Fighting, 0 Schweber. Der Web-Raum hat nur die vorhandene Ausnahme für die 5 mm in die Rahmenfalz eingesetzte Glasscheibe.
- Der separate Three.js-Test hat die Roh-GLBs ohne Texturen geladen, beide Griffe per Raycaster getroffen und mit der echten `ZutrittView` geschlossen, auf −1,75 rad geöffnet und wieder geschlossen. Kollisionen wechselten je Stufe von 0 auf 2 und zurück auf 0. Kein Ersatz für den Klicktest im Browser.
- `check-hd.mjs`, `port-lagen.mjs --check` und `herkunft-bot.mjs --check` sind grün. 485 Nodes im Bausatz, Klickflächen und LED-Positionen stimmen in beiden Stufen überein. Für den Herkunfts-Bot wurde die Ausgabe von Git in eine temporäre Datei geleitet, da die Umgebung auch synchrone Node-Pipes einschränkt.
- Lokal blockiert die Umgebung den Teamserver (`listen EPERM 127.0.0.1`), den Vite-Server und Chromium. Der lokale Test mit direktem tsx-Loader erreichte den Teamtest. Daher liegen für die leichtere Version keine neuen Spielbilder, SSIM-Werte oder Sichtnoten vor. Die Browser-Prüfung mit geschlossenen Türen und die erneute DEMOB-Messung bleiben bei Claude.
- Lieferung gemäss Prüfbericht ohne Netzwerk. Beide Branches liegen als lokale Commits in `../codex/G01` und `../codex/G01-hd`, jeweils `codex/G01-rack`. Claude übernimmt den Abruf, die Nachprüfung und die Veröffentlichung.
