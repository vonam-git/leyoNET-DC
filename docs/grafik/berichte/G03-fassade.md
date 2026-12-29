# G03 – Gebäude, Eingang und Platz

29.12.2026 · `codex/G03-fassade` · Web `9282566` · HD `973f6a7`

Beide lokalen Branches sind zur Übernahme bereit. GitHub ist hier nicht erreichbar. Abnahme im Spiel und PRs durch Claude stehen aus.

## Export und Prüfungen

Beide Exporte über `bake.py` und die jeweilige Optimierung mit lokal installiertem glTF-Transform. Jeweils vier Bake-Gruppen mit 64 Samples. `glb_report.py` für die optimierten Räume vor und nach G03.

| Stufe | Blender-Tris / Budget | GLB-Tris vorher → nachher | MB vorher → nachher | Texturen vorher → nachher | Raum-Lightmap |
|---|---:|---:|---:|---:|---:|
| Web | 216’420 / 300’000 | 191’008 → 216’052 | 15,86 → 17,36 | 67 → 70 | 2048 |
| HD | 382’522 / 1’500’000 | 344’426 → 381’952 | 120,08 → 128,84 | 66 → 69 | 4096 |

- Je 70 Nodes und 67 Meshes. Der gemeinsame Atlas für alle Aussenteile erhöht die GLB-Primitives von 139 auf 140. Draw Calls im Spiel noch prüfen. HD-Texturspeicher rund 286 MB von 512 MB.
- `check_mesh` bestanden. In beiden Blender-Prüfungen des RZ 0 unerlaubte Durchdringungen, 0 Z-Fighting und 0 Schweber. Erlaubt ist wie bisher die um 5 mm in den Falz eingelassene Scheibe. Zusätzliche Stichprobe der Flächenmittelpunkte vor Glasfront und Tür in `test_g03.py` bestanden. Sie ersetzt den Lauf ums Gebäude mit allen geladenen Büroobjekten nicht.
- `check-room.mjs` und `check-hd.mjs` bestanden. Gleiche Manifeste und 14 Slots, Klickflächen unverändert. Herkunfts-Bot, Git LFS und Diff-Prüfungen grün.
- Innenvergleich in `blender/render/G03/vergleich_innen.png`. Die auffälligste Änderung am Werktisch ist der Blick auf das neue Pflaster. An den geprüften Glasanschlüssen sind in den Cycles-Proben keine Lichtlecks zu sehen.
- Vite scheitert an `listen EPERM`. `qualitaet.mjs beide` und `ueberlappung.mjs` brechen beim Chromium-Start wegen verweigerter Socket-Berechtigungen ab. Offen bleiben die SSIM-Kontrolle im Spiel einschliesslich der Büroansichten, die Bildreihen `aussen_haus` und `aussen_weg` mit Sichtnoten ≥ 8 Web und ≥ 9 HD sowie Kollisionen und Begehbarkeit. Bitte auch die Darstellung beim Nachladen der Büros prüfen, denn die Scheiben und Rahmen der Bürofenster gehören weiter zu den Büro-GLBs.
- `npm run check` mit lokalem tsx-Loader lieferte 1’346 OK-Zeilen und scheiterte beim letzten Test `check-team.ts` am Start des Servers auf 127.0.0.1 mit `listen EPERM`. Ein vollständiger grüner Lauf bleibt offen.

## Aussenhaut und Grundriss

Die Aussenhaut hängt am vorhandenen Knoten `outside_paving`. `game/src/aussen.js` übernimmt diesen Knoten samt Teilmeshes in den Tageslauf. `outside_sky` wird wie bisher entfernt. Die Pfosten und Scheiben von `glass_front` bleiben erhalten. Die Bürofenster werden aus den Öffnungslisten von `office_v1` und `office_ext` abgeleitet. Die Bürodateien, die Innenfarben und die Büro-Bakes bleiben unverändert. Damit gibt es auch an den Übergängen der drei GLBs nur eine äussere Wetterschicht. Die HD-Aufgabe verwendet über `build_room_v3(hd=True)` denselben Aufbau mit höherer Texturauflösung.

Drei Unterschiede zum früheren Spielbild und ihre Umsetzung in `blender/lib/fassade.py`

1. Den schwarzen und orangen Wandflächen fehlte eine gemeinsame Gliederung. Graue Faserzementtafeln greifen die schlanken Metallpfosten auf, ohne der Glasfront ein zweites sichtbares Raster vorzusetzen. Eine vertikale Lärchenschalung hätte auf diese Entfernung viele sehr schmale Linien erzeugt. Den Terrakotta-Akzent trägt der Empfang am östlichen Eingang. Er ist auf der Schrägansicht und am Eingang am besten sichtbar.
2. Die Körper endeten oben und unten unvermittelt. Flachdach, Attika mit 38 cm über dem RZ und 40 cm über den Büros, Blechabdeckung, Tropfkante, Fallrohre und 30 cm hoher Spritzwassersockel verbinden die Flügel. Vor der Glasfront bleibt das niedrige Bestandsprofil, damit der Blick bis zum Boden frei bleibt. Der Kiesstreifen ist 30 cm breit. Am Platz liegen 600 × 300 mm Betonplatten im Halbverband, mit Stellstein und einzelnen überstehenden Grasbüscheln. Die Unterbrechung am Weg bleibt frei.
3. Den flachen Fenstern und der Eingangstür fehlten Tiefe und Orientierung. Vom äusseren Blendrahmen bis zur Bekleidung sind es 16,5 cm. Die Alubänke fallen nach aussen um 8 mm ab. Die Tür erhält ein stützenfreies 1,20-m-Vordach mit Unterlicht, zwei Wandleuchten, gerippte Matte und die als Gestaltungsdetail gewählte Hausnummer 12. Zwei weitere Wandleuchten sitzen neben der Glasfront.

## Licht und Grenzen der Vorschau

Die zusätzliche Tageslichtprobe in `blender/tasks/test_g03.py` verwendet eine Sonne mit angenäherten 6000 K, die Bürohüllen und dieselben Fensteröffnungen. Sie blendet die im Spiel weit entfernte Statue und die Bake-Himmelswand aus. Bäume, Weg, Büroeinrichtung und Spielhimmel kommen erst in der Laufzeitansicht hinzu. Der Aussen-Shader verwendet Grundfarbe, Textur, Normale und zeitabhängiges Sonnen- und Umgebungslicht. Er wertet keine Schattenkarte aus. Die Attika wirft in Cycles einen geometrischen Schatten. Im Spiel liefert der Atlas zusätzlich einen festen, weichen Schatten unter dem Blech. Für einen wandernden Schlagschatten und schaltbare Aussenleuchten müsste Claude den Shader erweitern. Die Leuchtflächen sind im Spiel helle Flächen ohne eigene Lichtabgabe.

## Bilder und Referenzen

Lokal unter `blender/render/G03/` liegen `vergleich_fassade.png` mit sechs HD-Ansichten und `vergleich_haus.png` mit dem bisherigen Spielbild links und der neuen Cycles-Probe rechts, oben Web, unten HD. Die Einzelbilder beginnen mit `web_` und `hd_`. Die Spielbilder vor dem Umbau sind in `vorher/` abgelegt, ebenso die acht bisherigen Cycles-Ansichten je Stufe. Neue Innenansichten, Fronten und Turntables unter `blender/render/room_v3{,_hd}_*`.

Quellen und Lizenzen für das Bürogebäude Paninfo und das Eingangsgebäude des Schoeller Werks stehen in `docs/refs/SOURCES.md`. Die Dateiseiten waren über die Websuche zugänglich. Der lokale Download scheiterte an der DNS-Auflösung. Der direkte Vergleich mit den beiden Referenzfotos bleibt offen. Die Materialwahl basiert auf dem vorhandenen Spielbild und der Fensterteilung. Sämtliche neuen Oberflächen sind prozedural und in `docs/herkunft.json` vermerkt.
