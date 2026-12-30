# G05 – Wiese und Waldrand

30.12.2026 · `codex/G05-natur` · Public auf a8b5843, HD auf 258d452

## Gestaltung

- Die ähnlich schmalen Kronen unterscheiden sich jetzt in Breite, Verzweigung und Lücken. Buche, Ahorn, Linde und Fichte haben je zwei Formen. Die Pappel bleibt erhalten. Die Rinde nutzt Bark007 von ambientCG. Gefaltete Blätter bilden auch ohne Alpha-Test Konturen.
- Die vormals kugeligen Büsche haben offene Triebe mit Blattgruppen an den Zweigen. Im letzten Durchgang habe ich die Blattansätze näher an die Triebe gesetzt.
- Am Weg und am Übergang zum Platz brechen kürzere, geneigte Halme die harte Kante. Der Saum mischt drei Grüntöne mit 10 % trockenen Halmen nach Zufallsverteilung. Das grosse Grasfeld erzeugt das Spiel separat.
- Die ferne Stammreihe weicht einer zusammenhängenden Gruppe aus sieben Laubkronen und drei Fichten. Der vorhandene Spielnebel zwischen 60 und 200 m soll die Konturen in der Ferne aufhellen.

Die beiden CC0-Fotoreferenzen sind in [SOURCES.md](../../refs/SOURCES.md) verlinkt. Die lokale DNS-Auflösung scheiterte. Download und direkter Fotovergleich bleiben offen.

## Übergabe an Claude

1. Die neun bestehenden Vorlagen behalten Namen, Reihenfolge und Metadaten. Der Spielcode wählt die vier neuen Formen noch nicht aus. Bei jedem zweiten Vorkommen von `baum_1`, `baum_2`, `baum_3` und `baum_fichte` in `game/src/aussen_natur.js` jeweils `baum_buche_2b`, `baum_ahorn_2b`, `baum_linde_2b` und `baum_fichte_2b` einsetzen. Standorte beibehalten. Bei zwei Teilen je neuer Vorlage sind bis zu acht zusätzliche Aufrufe zu erwarten.
2. `NAT_FRAG` liest nur RGB. Bei den MASK-Materialien auch Alpha auswerten und Fragmente unter 0.5 verwerfen. Beidseitige Beleuchtung und vorhandenes Durchlicht beibehalten. Kosten auf der P530 messen.
3. In `grasFeld` die vorhandene Ausdünnung zur Ferne behalten, die Palette an den Saum angleichen und die Höhe zu Weg und Platz reduzieren.
4. Nach Integration die drei Spielansichten, Überschneidungen, Draw Calls der gesamten Aussenszene und FPS beim Blick nach draussen auf der Intel HD P530 prüfen. Zielwerte sind Web ≥ 8 und HD ≥ 9, höchstens zehn zusätzliche Draw Calls und keine FPS-Einbusse.

## Messung

Public 7b764c5, HD 7b70291.

| Kennzahl | Web vorher | Web G05 | HD vorher | HD G05 |
|---|---:|---:|---:|---:|
| GLB in MB | 4.65 | 5.83 | 41.43 | 47.91 |
| Bilder im GLB | 15 | 20 | 14 | 19 |
| Bilddaten in MB | 2.85 | 3.38 | 36.94 | 41.84 |
| Dreiecke aller Vorlagen | 203’884 | 254’171 | 333’504 | 455’725 |
| Dreiecke nach aktueller Platzierung | 1’384’086 | 628’882 | 2’123’276 | 989’440 |
| Mesh-Teile nach Instancing | 26 | 26 | 26 | 26 |

Lokaler Three.js-Test mit den Rohdateien ohne Texturen und der Funktion `natur()` des Spiels. Die Zählung gewichtet jedes Dreiecksnetz mit seiner Instanzzahl vor Sichtbarkeitsprüfung. Die 26 Teile schätzen die Aufrufe für das Kit. Die vier zusätzlichen Vorlagen erhöhen die Dateigrösse, die vereinfachten Fernformen senken den Aufwand bei der Platzierung.

- Beide Polygonprüfungen bestanden. Die optimierten Dateien enthalten je fünf beidseitige MASK-Materialien. Der Vergleich der bisherigen Kit-Einträge einschliesslich Wegverlauf und Breite ergab keine Änderung.
- `check-hd.mjs`, Herkunftsprüfung und Git LFS fsck bestanden. HD-Texturen belegen laut Prüfer rund 89 MB.
- 29 nahe Standorte geprüft. Kleinste Reserve zum Wegrand 0.93 m mit skalierten Prüfradien von 0.45 m für Bäume und 0.85 m für Büsche. Ein Strahl vom Pult zur Statue traf keine Vegetationsbox. Diese Stichprobe erfasst nur die zentrale Sichtlinie.

## Sichtprüfung und Grenzen

`blender/tasks/test_g05.py` erzeugt Web- und HD-Ansichten. Lokale Bilder unter `blender/render/G05/` bleiben ausserhalb von Git. `vergleich_web.png` und `vergleich_hd.png` zeigen links den früheren Spielstand und rechts die Cycles-Vorschau. `vergleich_natur.png` enthält zusätzlich den Busch im Detail. `vergleich_baeume.png` zeigt die Vorlagen vor und nach G05.

Vom Pult bleibt der Weg sichtbar. Die Büsche zeigen einzelne Triebe, am Haus bleibt der Eingang frei. Die entfernten Kronengruppen sind ohne Nebel noch kantig und deutlich voneinander getrennt. In Cycles fehlen Spielhimmel, dynamisches Grasfeld, Statue und Nebel. Beleuchtung und Perspektive sind nur näherungsweise vergleichbar. Keine abschliessende Bildnote.

Chromium scheiterte beim Start für `qualitaet.mjs beide` und `ueberlappung.mjs` an den Socket-Rechten der Sandbox.

`npm run check` mit lokalem tsx-Loader wegen IPC-Beschränkung, nach Unterbrechung ab dem Demo-Test fortgesetzt. Der letzte Test `check-team.ts` scheiterte an `listen EPERM 127.0.0.1`. Gesamtlauf nicht grün. Bitte vor dem Push ausserhalb der Sandbox wiederholen.

## Detailprüfung der Vorlagen

Die erste Blender-Prüfung meldete nahe beieinanderliegende Blattflächen. Korrektur fb9e471 entfernt acht ganze Blätter in Web und 40 in HD. Erneuter Lauf von `check_overlap.report` mit getrennt aufgestellten Vorlagen in beiden Stufen ergibt bei je 25 Objekten null Durchdringungen, null Z-Fighting und null gemeldete Schweber. Protokolle unter `blender/render/G05/{web,hd}_overlap.json`. Nur beim Schwebetest ist `aussen_weg` ausgenommen, weil die Wiese im Raum-Modell liegt. Die Stahlkante reicht bis −30 mm und damit 10 mm in die Wiese bei −20 mm. Die Kiesoberfläche liegt bei −12 mm, also 8 mm über der Wiese.

Frontansichten und Drehbilder liegen unter `blender/render/aussen_natur{,_hd}_front.png` und `blender/render/aussen_natur{,_hd}_turntable/`. Export über `bake.export_kit` und den Optimierungsbefehl der Bake-Datei mit lokalem glTF Transform. Die Spielprüfung steht noch aus. Übergabe über beide lokalen Branches an Claude für Public- und HD-PR.
