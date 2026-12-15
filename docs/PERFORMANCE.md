# Performance – Messrunde 2026-12-15

Anlass: Das Spiel stockt spürbar (User 2026-12-10). Gemessen mit Chromium (headless, Vsync an) auf der echten Grafik der
Entwicklungsmaschine: Intel HD P530, 1920 × 1080, Qualität «Hoch», Level 12, Dev-Server. Windows, Tauri und Schul-iPads sind **nicht** gemessen.

## Befund

- Gebremst wird nicht durch Dreiecke (70–110k) oder Zeichenaufrufe (40–100), sondern durch das **Beleuchten der Bildpunkte**:
  unbeleuchtet 5–7 ms je Bild, beleuchtet 20–29 ms. Über 16.7 ms fällt der Browser mit Vsync auf 30 FPS.
- Grosse Raumflächen liegen hintereinander (Gang hinter der Serverraum-Wand) und wurden mehrfach beleuchtet.
- Einzelne Hänger von 70–150 ms: erstes Umdrehen (Shader-Protokolle, Geometrie) und jeder Betriebs-Takt (alle Kabel neu gebaut).

## Massnahmen (`game/src/leistung.js`)

| Massnahme | Wirkung |
|---|---|
| Tiefen-Vordurchgang für Raum, Gang-Türen und Büros | 26 / 24 / 20 / 29 ms → 22 / 17 / 14 / 16 ms (vier Blickrichtungen), Bild im Raum Pixel für Pixel gleich |
| Auflösung automatisch 100 → 85 → 70 %, nur unter 48 FPS | 47 → 56 FPS; abschaltbar unter Einstellungen → Grafik |
| Kabel nur neu bauen, wenn sich Kabel oder Geräte ändern | Hänger im Betriebs-Takt ~110 → ~50 ms |
| Sechs Blickrichtungen hinter dem Ladeschirm zeichnen; Shader-Protokolle nur im Dev-Server lesen | weniger Hänger beim ersten Umdrehen, Laden ~0.1 s länger |

Zusammen: **30 → 56 FPS**.

## Start im Web (2026-12-15)

Raum (10.7 MB) zuerst, Bausatz mit allen Geräten (11 MB) dahinter; nur der Levelstart wartet auf ihn. Fertiger Build, gedrosselt auf
20 Mbit/s, gleiche Maschine, je drei Läufe (Median):

| | vorher | nachher |
|---|---|---|
| Raum und Menü sichtbar | 15.6 s | 9.7 s |
| Level 2 spielbereit (direkt über die Adresse) | 16.1 s | 14.4 s |

Der Bausatz wird angefordert, sobald der Raum übertragen ist, nicht erst nach dem Entpacken: Sonst steht die Leitung still und man ist
später spielbereit als vorher.

## Nicht übernommen

- Raumflächen einseitig zeichnen: nochmals deutlich schneller, aber Gangwände verschwinden (im GLB falsch herum). Müsste in Blender gelöst werden.
- Umgebungslicht weglassen: –5 bis –7 ms, verändert aber das Bild. Möglicher nächster Schritt: weglassen nur bei rauen, gebackenen Flächen.

## Messfalle

Ohne Vsync (`--disable-gpu-vsync`) stauen sich Bilder in der Warteschlange; das sieht aus wie 1-Sekunden-Hänger, die es im Spiel nicht gibt.
