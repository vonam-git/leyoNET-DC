# G04 – Büros, Tageslicht und Bilder

30.12.2026 · Branch `codex/G04-buero` in beiden Repos. West Web `d81a283`, Ost Web `35cb516`, beide HD `d0d4855`. Zur lokalen Übernahme und Prüfung durch Claude.

## Bildfehler

Die Drucke waren in Cycles sichtbar. In den bisherigen Web-Lightmaps war der Grauwert in der Mitte der Druckflächen B1–B3, K1–K2 und L2 jeweils null. Die Positionen wurden aus TEXCOORD_1 der Druckflächen im Roh-GLB bestimmt. Dadurch liess sich der Fehler auf die gebackene Beleuchtung eingrenzen. Der genaue Auslöser der schwarzen Inseln in Cycles bleibt ungeklärt.

`office_finish.lightmaps` liest vor der sRGB-Kodierung das diffuse Licht der zugehörigen Wand neben jedem Rahmen. Liegt die mittlere Beleuchtung einer Druck- oder Passepartoutfläche unter 18 % dieser Probe, erhält sie 89 % des lokalen Wandlichts. Das berücksichtigt den Lichtverlust hinter Glas. Normale Inseln bleiben unverändert. Das Bilderglas hat ein eigenes Material mit Rauheit 0,05. Cover, UV0 und weisser Karton bleiben erhalten.

Die 19 Bildmitten pro Stufe in den neuen Lightmap-PNGs liegen bei 146–224 von 255 in Web und 148–206 in HD. Zusätzlich testet `blender/tasks/test_g04.py` alle 19 Drucke mit künstlich geschwärzter Möbel-Lightmap je Stufe. Beide Durchläufe bestanden. Die Darstellung nach KTX2-Kompression und im Spiel ist separat zu prüfen.

## Gestaltung und Referenzvergleich

- Im Besprechungsfoto fallen gerichtetes Fensterlicht und Schatten am Fussboden auf. Die Fenster erhalten rechteckige Flächenlichter mit etwa 6000 K. Die Büropanels sind auf etwa 3500 K abgestimmt. Die bestehende Aufteilung in Hülle und Möbel je Trakt sowie die räumlichen Schaltzonen im Spiel bleiben erhalten.
- An der weissen Referenzwand sind der Verlauf und die Trennung vom schwarzen Gestell deutlicher. Der neue Bake ergänzt eine weiche Kontaktzone von rund 4 cm an Kufen, Rollen, Schrankfüssen und Papierkörben. Der bewegliche Drucker bleibt beim vorhandenen Kontaktschatten des Spiels. Der Druckerunterschrank erhält seinen Bodenkontakt im Bake.
- Im Grossraumfoto geben die Durchblicke zwischen Pflanzen und Möbeln Tiefe. Die Stuhllehnen haben jetzt eine beidseitige Alpha-Maske in Web und 83 Längs- sowie 152 Querfäden in HD. Polster aus Fabric030, Armlehnen und Rollen bleiben. Kabelschlaufen an den Wannen, Zettel, eine Tasse und ein Mantel ergänzen bestehende Objekte ohne zusätzliche Nodes.

In den isolierten Cycles-Bildern bleiben die Fenster nach draussen dunkel, da die Büroaufgaben ohne Spielhimmel und Gelände rendern. Der Unterschied zum hellen Fensterausblick der Fotos bleibt sichtbar.

## Exporte

Vier Exporte über `bake.py` mit 64 Samples, Entrauschung und der jeweiligen Optimierung über lokal installiertes glTF-Transform. Angaben vor und nach der Änderung aus `glb_report.py`. Lightmaps für Hülle und Möbel in Web 2048/2048, in HD 4096/2048.

| Datei | Blender-Tris | GLB-Tris vorher → nachher | MB vorher → nachher | Texturen vorher → nachher |
|---|---:|---:|---:|---:|
| office_v1 Web | 282’059 | 271’292 → 280’652 | 13,29 → 13,58 | 66 → 69 |
| office_ext Web | 281’170 | 267’039 → 280’677 | 13,45 → 13,70 | 67 → 70 |
| office_v1 HD | 334’055 | 319’430 → 332’534 | 95,66 → 96,27 | 66 → 66 |
| office_ext HD | 346’174 | 326’985 → 345’511 | 101,34 → 101,95 | 67 → 67 |

Beide Web-Trakte unter 300’000 Tris, HD unter 1,5 Mio. HD-Texturspeicher ca. 249 und 252 MB. Die zusätzlichen Materialflächen der Dekoration erhöhen die Zahl der GLB-Primitives von 352 auf 353 im Westen und von 335 auf 337 im Osten. Tatsächliche Draw Calls im Spiel offen.

## Lokale Bilder und Prüfungen

- `blender/render/G04/vergleich_{bueros,meeting,leitung,empfang}.png` mit G03 links und G04 rechts, oben Web, unten HD. `vergleich_refs.png` zeigt die drei Referenzen neben den neuen HD-Ansichten. Ausgangsbilder in `G04/vorher/`. Je Export fünf neue Cycles-Ansichten, eine Arbeitsplatzfront und acht Turntable-Bilder unter `blender/render/office_{v1,ext}*`.
- In allen vier Blender-Prüfungen 0 Durchdringungen, 0 Z-Fighting, 0 Schweber. Gleiche Manifeste, Plätze und Dosen. `check-office.mjs`, `check-hd.mjs`, Herkunfts-Bot und Git LFS bestanden. Keine Änderungen am Spielcode oder an den Coverdateien.
- Chromium scheitert hier bereits beim Start an der Socket-Berechtigung. `qualitaet.mjs beide` und `ueberlappung.mjs` konnten keine Spielwerte liefern. Bitte bei der Abnahme alle SSIM-Werte gegen den Ausgangsstand prüfen, insbesondere `view_leitung` ≥ 0,89, die fünf Bildreihen bewerten und die Spielkollisionen einschliesslich Papierkörben und Kugeln kontrollieren.
- `npm run check` mit lokalem tsx-Loader wurde im Hausplan-Test nach 1’028 OK-Zeilen mit Signal 15 unterbrochen. Ab diesem Skript liefen die letzten 26 Skripte erneut. Nach 456 OK-Zeilen scheiterte der abschliessende Teamtest an `listen EPERM 127.0.0.1`. Ein vollständiger grüner Testlauf steht aus.
- Basis ist der freigegebene G04-Stand `ca33676`. Der zwischenzeitliche leyoOS-Commit auf develop ist nicht Teil dieser Prüfung. Bitte beide lokalen Branches übernehmen und die PRs eröffnen, da GitHub hier nicht erreichbar ist.
