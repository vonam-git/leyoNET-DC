# Fotorealismus-Leitplanken (Grafik, verbindlich)

Stand 2026-12-28. Gilt fuer jeden Grafik-Auftrag (`docs/grafik/auftraege/`), zusaetzlich zu `CLAUDE.md`.
Ziel: von «gut fuer ein Spiel» zu «auf den ersten Blick ein Foto». Web realistisch ~8/10, HD 10/10.

Grundsatz: **Echtheit entsteht aus Massstab, Licht und Unvollkommenheit, nicht aus mehr Polygonen.**
Jede Entscheidung wird an einem Referenzfoto begruendet, nicht am Gefuehl.

## 1. Massstab und Form

- Alle Masse in Metern nach realen Datenblaettern (Rack 600 x 1200 x 2000, 1 HE = 44.45 mm, 19" = 482.6 mm,
  Tischhoehe 0.74 m, Tuerdrücker 1.05 m, Steckdose 0.30 m ueber Boden, Lichtschalter 1.05 m).
  Masse mit Quelle im Task-Skript als Kommentar.
- Keine perfekten Kisten: Was in echt gekantet, gepresst oder gegossen ist, bekommt Radien (Bevel nach `CLAUDE.md`,
  Blech-Radien 1-2 mm, Moebelkanten 2-3 mm, Kunststoffgehaeuse 3-6 mm).
- Funktionale Details muessen erklaerbar sein: Schrauben dort, wo etwas befestigt ist; Fugen dort, wo Teile aufeinandertreffen;
  Lueftungsloecher dort, wo Luft durch muss. Keine Deko-Nurnieten.
- Wiederholung brechen: Gleiche Objekte (Racks, Stuehle, Baeume, Bodenplatten) bekommen pro Exemplar leichte Abweichungen
  (Rotation +-1-3 Grad wo real moeglich, Wear-Variante, Roughness-Offset), aber **keine** Abweichung an Slot-Positionen.

## 2. Materialien (PBR, Werte in linearem Raum)

| Material | Base Color (sRGB) | Roughness | Metallic | Hinweis |
|---|---|---|---|---|
| Pulverbeschichtung schwarz (Rack, RAL 9005) | 28-60 (Bestand: rack_black 29, rack_powder 56) | 0.45-0.65 | 0 | nie reines Schwarz; feine Orange-Peel-Normal |
| Lochblech-Tuer | wie rack_powder (56) | 0.5 | 0 | echte Loecher (Alpha-Maske oder Geometrie), dahinter sieht man Geraete |
| Aluminium eloxiert | 160-200 | 0.3-0.45 | 1 | gebuerstet: anisotrope Normal |
| Edelstahl gebuerstet | 170-200 | 0.25-0.4 | 1 | |
| Kunststoff hell (Geraete, Dosen) | 200-225 | 0.4-0.6 | 0 | leichte Vergilbung an Kanten |
| Weisse Wand (Dispersionsfarbe) | 215-235 | 0.85-0.95 | 0 | nie 255; Rollstruktur als Normal |
| Beton / Sichtbeton | 140-185 | 0.75-0.95 | 0 | Schalungsfugen, Ankerloecher |
| Holz (Eiche, Parkett) | 120-180 | 0.4-0.7 | 0 | Brettlaengen variieren |
| Glas | 255, Transmission 1 | 0.02-0.05 | 0 | IOR 1.52; Kante leicht gruen (Floatglas) |

- Pro Material Base + Normal + Roughness (Regel 2). Grosse Flaechen: Roughness-Noise +-0.05 bis 0.1.
- Albedo nie unter sRGB 20 und nie ueber 240 (sonst wirkt PBR-Licht falsch). Ausnahme: Emissives.
- Texel-Dichte einheitlich: Web ~512 px/m an Wand/Boden, Geraetefronten ~1024 px/m; HD jeweils doppelt.
  Keine sichtbar gestreckten oder gekachelten Muster: Kachelung durch Makro-Variation (zweite Noise-Ebene) brechen.
- Wear (Regel 4) gezielt an Beruehrungsstellen: Griffe, Tuerkanten, Laufwege am Boden, Tischkante vorne.

## 3. Licht

- Farbtemperaturen: Serverraum LED 4000-5000 K, Buero 3000-4000 K, Tageslicht 5500-6500 K, Notausgang 100 % gruen emissiv.
- Leuchten haben eine sichtbare Quelle (Panel, Linienleuchte) mit realer Leuchtdichte, nicht nur unsichtbares Fuelllicht.
- Kontaktschatten sind Pflicht: unter Geraeten, Fuessen, Rahmen, an Wand-Boden-Kanten (Lightmap ausreichend fein,
  sonst eigenes AO-Detail).
- Lightmaps: Web bis 2048, HD bis 4096 (`CLAUDE.md`). Keine Lecks durch Waende, keine Treppenkanten; UV-Abstand >= 4 Texel.
- Jeder Raum bleibt fuer seinen Lichtschalter separat bakebar (pro Raum eigene Licht-Bakes, Entscheid User 2026-12-23).
- Kein «Glow»-Hof um Objekte, der in echt nicht entsteht (z. B. Emission auf Wandgrafiken).

## 4. Referenzfotos

- Jeder Auftrag nennt mindestens eine Referenz in `docs/refs/`. Fehlt eine passende, lade eine CC0/CC-BY(-SA)-Referenz
  von Wikimedia Commons herunter (1280 px), trage sie in `docs/refs/SOURCES.md` ein. Referenzen werden **nie** als Textur verwendet.
- Realismus-Check (Regel 3): Render und Referenz nebeneinander, mindestens 3 benannte Unterschiede, die Top-Fixes umsetzen,
  im Bericht dokumentieren (Vergleichsbild `blender/render/<auftrag>/vergleich_*.png`, nicht committen).

## 5. Technische Grenzen (aus `CLAUDE.md`, hier nur zur Erinnerung)

| | Web | HD |
|---|---|---|
| Tris pro Device | 50k | 150k |
| Tris pro Raum | 300k | 1.5M |
| Texturen / ORM | 1K-2K / ORM 1K | bis 2K |
| Lightmap | 2048 | 4096 |
| GLB | < 30 MB | < 200 MB, Textur-VRAM < 512 MB |

Zusaetzlich: Zeichenaufrufe (Draw Calls) im Raum duerfen nicht steigen, ohne dass der Bericht es begruendet
(Stand 24.12.: Web 146, HD 267; Anzeige im Spiel unter Einstellungen bei FPS/Aufloesung, «calls» = `renderer.info.render.calls`).
Web bleibt die Pflichtstufe: Jede HD-Verbesserung hat ein Web-Gegenstueck, mindestens in Material und Licht.

## 6. Abnahme (was Claude prueft, was du lieferst)

Ein Auftrag ist erst fertig, wenn alles hier gruen ist. Bericht: `docs/grafik/berichte/Gnn-<kurzname>.md`
(Vorlage im Auftrag), zugleich Beschreibung des Pull Requests.

1. **Renders**: Frontview + Turntable pro geaenderte Datei (Regel aus `CLAUDE.md`), dazu die Cycles-Ansichten (`VIEWS`)
   des betroffenen Raums vorher/nachher. Lokal in `blender/render/`, im Bericht mit Pfad genannt.
2. **Polycount-Report** innerhalb der Grenzen (Tabelle im Bericht).
3. **check_overlap**: 0 Durchdringungen, 0 Z-Fighting, 0 Schweber (oder begruendete ALLOW-Eintraege).
4. **Export** nur ueber `bake.py` + `OPTIMIZE_CMD`; `glb_report.py` vorher/nachher (Groesse, Tris, Texturen).
5. **Spiel-Messung** `game/scripts/qualitaet.mjs beide`: SSIM der betroffenen Ansichten darf nicht sinken;
   Zielwerte stehen im Auftrag. Bildreihe `reihe_*.png` vorher/nachher nebeneinander.
   Spanne (YHIGH - YLOW) nur in Ansichten ohne Aussenblick werten: Cycles zeigt draussen Weiss, das Spiel Himmel und
   Park; SSIM sinkt dort auch durch Spiel-Inhalte (Graffiti, Geraete), die der Bake nicht kennt (Pruefung G02).
   Aendert ein Auftrag die Cycles-Referenz selbst (z.B. Fensterglas mit Spiegelung, Pruefung G04), ist ein SSIM-Rueckgang
   kein Befund: dann zaehlt der Vergleich der Spielbilder vorher/nachher.
6. **Spiel-Ueberlappung** `game/scripts/ueberlappung.mjs`: 0 Treffer.
7. **Tests** `cd game && npm run check` rc=0 und `node scripts/herkunft-bot.mjs --check` gruen.
8. **Herkunft**: jede neue Quelle in `docs/herkunft.json`.
9. **Realismus-Check** (Kap. 4) mit 3 Unterschieden und was davon umgesetzt wurde.

Claude bewertet zusaetzlich nach Augenmass mit Note 1-10 pro Ansicht. Unter 8 (Web) bzw. 9 (HD) geht der Auftrag
mit konkreten Nachbesserungen zurueck.

## 7. Arbeitsweise

- Neue `lib`-Funktion zuerst in einem kleinen Test-Task (`blender/tasks/test_<thema>.py`, ein Render), dann einbauen.
- Kleine, pruefbare Schritte, je ein Commit. Lieber ein Auftrag sehr gut als drei halb.
- Was du nicht sicher weisst (Masse, Material eines realen Produkts): im Bericht als Annahme kennzeichnen.
