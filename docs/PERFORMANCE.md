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

## F0 – HD ruckelt auf integrierter Grafik (2026-12-22)

Anlass: User testete die HD-App auf einem Notebook mit integrierter Grafik: 20–60 FPS beim Bewegen, ab und zu Stocken.
Nachgestellt: Chromium, Intel HD P530, Bildschirm 1920 × 1080 bei 150 % (CSS 1280 × 720), Level 12, 20 s gehen und drehen mit
dem echten Spielablauf, Vsync an (Skript im Scratchpad, `f0.mjs`).

| | Hoch | HD vorher | HD nachher |
|---|---|---|---|
| FPS im Mittel (20 s) | 57 | 42 | 54 |
| tiefste Sekunde | 50 | 29 | 40 |

- **Ursache 1 (Prozessor):** Die Zielerkennung (Fadenkreuz) prüfte jedes Bild alle Dreiecke der zusammengelegten Flächen, in HD
  600k: 74 % der Rechenzeit. Jetzt mit Suchbaum (`three-mesh-bvh`, `game/src/suchbaum.js`): 3000 von 3000 Testblicken treffen
  dasselbe, Buchsen anwählbar wie vorher (59 von 107 aus 15 cm), 45× (Hoch) bzw. 190× (HD) schneller. Bau in Ruhepausen
  (HD ca. 180 ms verteilt), Bundle +20 kB gzip.
- **Ursache 2 (automatische Auflösung):** Sie prüfte nach einer Senkung den Gewinn an einer Sekunde. Beim Gehen schwanken die FPS mit
  dem Blick stärker als die Wirkung; die Senkung wurde zurückgenommen. Jetzt entscheidet der Prozessor-Anteil des Bild-Durchlaufs
  (unter 60 % = die Grafikkarte bremst) und das Mittel über 3 Sekunden.
- **Bleibt:** HD braucht je Bildpunkt rund 1.3–1.4× so viel wie Hoch (2K-Texturen, vor allem der Raum). Fest 70 %: HD 56, Hoch 60 FPS.
  Einzelne Hänger von 60–115 ms in HD (erste Sekunde, etwa alle 8–11 s), nicht im Spielcode; noch offen.
- **Messfalle:** Ohne Vsync mit `gl.finish()` gemessen sind die Zeiten hier unbrauchbar (sinken mit jeder Messung, 6 ms für HD).
  Massgeblich ist nur das Gehen mit Vsync.

## F0b – Hänger in HD (2026-12-22)

Gleicher Aufbau wie F0 (HD, Level 12, 20 s gehen, Vsync), dazu Chrome-Trace und CPU-Profil. Die Hänger von 60–130 ms hatten vier
Ursachen, keine davon die Dreieckszahl:

| Ursache | Wann | Lösung |
|---|---|---|
| Bildpuffer neu (`setPixelRatio` → `setSize`, ~90 ms) | jede Umschaltung der automatischen Auflösung | Stufe je Grafikstufe merken (`leyonet-dc.aufloesung.<stufe>`); bei sehr tiefen FPS direkt die passende Stufe statt Schritt für Schritt |
| Geometrie/Texturen erst beim ersten Blick auf die GPU (geo+1, ~130 ms) | erste Sekunde nach Levelstart (Geräte neu zusammengelegt) | `warmLate()`: nach Levelstart alles einmal ohne Sichtfeld-Prüfung in 1 × 1 Bildpunkt zeichnen, unsichtbare Hilfsobjekte kompilieren, restliche Texturen je eine pro Leerlauf |
| Betriebstakt (`betrieb_tick`): pro Dienst eine neue Simulation (~40 ms) | alle 15 s | Ergebnis je Netz merken (deterministisch), ersten Takt im Leerlauf vorrechnen (`prewarmTick`) |
| Shader erst im Bild fertig gelinkt | erstes Bild nach Levelstart | durch `warmLate()` mit erledigt |

Ergebnis mit gemerkter Stufe: Lauf ohne einen Hänger über 50 ms (vorher 3–5 je 20 s). Gelegentlich bleibt ein einzelner Stau auf der
GPU-Seite (kein Skript im Profil). Messfalle: `Profiler.start` und `startTracing` erzeugen selbst 250–480 ms Hänger.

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
