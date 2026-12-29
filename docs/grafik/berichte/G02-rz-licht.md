# G02 – Licht, Doppelboden und Wände im Serverraum

Stand 29.12.2026, Branch `codex/G02-rz-licht` in beiden Repos. Web-Export `8ac0f0f`, HD-Export `42d2cac`. Lokal zur Prüfung bereit. Spielmessung und Abnahme sind offen.

## Exporte und Geometrie

Beide Stufen wurden über `bake.py` und die jeweilige Optimierung mit dem lokal installierten glTF-Transform gebaut. Vier getrennte Bake-Gruppen mit 64 Samples und Entrauschung. Der Korridor bleibt separat schaltbar. Vorher und nachher gemäss `blender/glb_report.py` für die optimierten Dateien.

| Stufe | Tris vor Export / Limit | GLB-Tris vorher → nachher | MB vorher → nachher | Texturen vorher → nachher | Raum-Lightmap |
|---|---:|---:|---:|---:|---:|
| Web | 191’210 / 300’000 | 191’082 → 191’008 | 13,60 → 15,86 | 60 → 67 | 2048 |
| HD | 344’774 / 1’500’000 | 327’364 → 344’426 | 99,80 → 120,08 | 60 → 66 | 4096 |

- HD-Texturspeicher rund 270 MB laut `check-hd.mjs`. Je 67 Meshes und 70 Nodes. Die dunkle Unterlage der Lochplatten erhöht die Zahl der GLB-Primitives von 138 auf 139. Tatsächliche Draw Calls im Spiel noch messen.
- Beide Raum-Manifeste sind zum jeweiligen Ausgangsstand unverändert und untereinander gleich. Lose Platte, 14 Slots, Unterboden und Trassen bleiben an ihrem Ort. Mesh- und Überschneidungsprüfung je 70 Objekte, 0 unerlaubte Durchdringungen, 0 Z-Fighting, 0 Schweber. Erlaubt bleibt der Sitz der Glasscheibe 5 mm im Rahmenfalz.
- `check-room.mjs`, `check-hd.mjs`, Herkunfts-Bot mit `--check` und HD-LFS-Prüfung bestanden. Keine lokalen Verknüpfungen im Commit.

## Helligkeit und Abnahme

Cycles-Spanne nach dem FFmpeg-Verfahren aus `qualitaet.mjs` (YHIGH − YLOW bei 800 × 450). Die SSIM-Ausgangswerte stammen aus der G01-Prüfung.

| Kamera | Cycles Web vorher → nachher | Cycles HD vorher → nachher | Spiel-SSIM Web vorher | Ziel |
|---|---:|---:|---:|---:|
| view_desk | 172 → 146 | 172 → 147 | 0,611 | ≥ 0,72 |
| view_glass | 173 → 169 | 173 → 169 | 0,735 | ≥ 0,78 |
| view_door | 154 → 145 | 155 → 145 | 0,750 | ≥ 0,78 |
| view_aisle | 104 → 111 | 103 → 111 | – | kein Rückgang |

Die Cycles-Spanne ist in den drei Zielansichten gesunken. Die Werte sagen noch nichts darüber aus, ob die neue Lightmap die Spanne im Spiel auf mindestens 140 hebt. In der ersten Lichtprobe lag die Tür bei 107. Die enger gerichteten Leuchten und der dunklere Beton brachten sie auf 145. Im Bildvergleich sind Fugen und Stuhlnetz klarer erkennbar. Das Glas bleibt sehr hell.

## Offene Prüfungen

- `npm run check` endete nach 1’099 OK-Zeilen mit Signal 15. Die restlichen 15 Skripte ab `check-https.ts` liefen separat mit dem gleichen tsx-Loader. Weitere 247 OK-Zeilen, dann blockierte die Umgebung den lokalen Server beim Teamtest mit `listen EPERM 127.0.0.1`. Ein vollständiger grüner Lauf steht aus.
- Vite darf hier keinen Port öffnen. `qualitaet.mjs beide` und `ueberlappung.mjs` scheitern beim Chromium-Start an der Socket-Berechtigung. Bitte Spiel-SSIM aller Kameras, Spanne, Lichtwechsel, Lichtlecks, Überschneidungen und Draw Calls prüfen. Die Spielreihen `reihe_rz_*` und die Sichtnoten Web ≥ 8 und HD ≥ 9 stehen aus.
- GitHub ist aus dieser Umgebung nicht erreichbar. Bitte beide lokalen Branches übernehmen und die PRs eröffnen.

## Bildvergleich und Umsetzung

Lokale Bilder unter `blender/render/`. Für Web und HD heissen die Präfixe `room_v3` und `room_v3_hd`. Alle acht Ansichten je Stufe liegen vorher in `G02/vorher/`, nachher direkt unter `blender/render/` als `<Präfix>_pbr_view_*.png`. Dazu kommen `<Präfix>_front.png` und `<Präfix>_turntable/`. In `G02/vergleich_{door,desk,glass,aisle}.png` steht links der Ausgangsstand, rechts G02, oben Web und unten HD.

Referenzen neben den neuen Bildern in `G02/vergleich_refs.png`.

1. In `ref_pdc_server_room.jpg` führen Leuchten und Trassen den Blick längs der Gänge. Im Ausgangsbild liefen die Leuchten quer. Jetzt hängen sechs Leuchten in drei Reihen mit Opalabdeckung und gerichteten Flächenlichtern über den Gängen. 4000 K sind relativ zu 4500 K Weissabgleich angenähert. Die Trassen bleiben am bisherigen Ort.
2. Auf dem hellen Referenzboden trennen dunkle Kanten die Platten. G02 verwendet 600 mm Raster, 2 mm Fugen, graue PVC-Kanten und HPL mit vier Farbstufen bis ±2,7 %. Ausserhalb der Aufstellzone variieren die Höhen um bis zu 0,48 mm nach unten. Die Laufspur verändert vor allem die Rauheit.
3. In `ref_network_aisle_front.jpg` ist die Tiefe der Öffnungen sichtbar. Hinter dem 50-mm-Raster liegt jetzt eine dunkle Fläche 23 mm unter der Oberkante. Web nutzt eine Maske, HD pro Platte 144 durchbrochene Öffnungen von 32 × 14 mm mit gepresstem Rand. Die Platte lässt sich samt Unterlage ausblenden.

Der Sichtbeton hat ein Schalungsraster von 1,2 m und verschlossene Ankerstellen. Der Bürostuhl erhält eine Netzbespannung. Das Aussenpflaster kombiniert eine 5,88-m-Fläche mit Sand und Moos in den Fugen. Herkunft in `docs/herkunft.json`, keine neuen Fremdquellen.

## Hinweise für Claude

- **Bewegliche Racks und Klimaschränke** erhalten ihre Schatten am aktuellen Standort. Claude hat den gemeldeten Kanalfehler in `kontakt.js` mit `7cb4790` behoben. Dieser Stand ist integriert. Bitte beim Verschieben die Schatten am belegten und am verlassenen Platz vergleichen. Für Wandfuss und Pultkufen ergänzt der Bake nach dem Entrauschen eine weiche Kontaktzone mit 44 mm Abklinglänge.
- **Licht und Belichtung** zuerst mit unverändertem AgX und Belichtung 1,3 messen. Bei zu heller Schattenseite im RZ `ENV_RAUM.an` von 0,6 auf 0,45 testen. Bei insgesamt zu dunklem Bild die Belichtung raumbezogen in Schritten von 0,05 erhöhen und die Glasfront auf Ausfressen prüfen. Bei passendem Mittelwert und Spanne unter 140 die Lightmap-Dekodierung und die Fülllichtanteile getrennt prüfen. Licht aus, Korridor und Büro als Gegenprobe beibehalten.
- **Glühhof am Y** den Emissionsanteil des Logos vor dem Bloom begrenzen oder das Logo aus dem Bloom-Pass nehmen. Leuchten und Schrift separat beurteilen. Keine Änderung an Graffiti, Logo oder Spielcode in G02.
