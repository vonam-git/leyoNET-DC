# Plan v7 – Kabelphysik: Kollisionsmodell (Stand 2026-12-02)

Ausgang: Spike 1 (d03c93d, Flag `?physik=1`, `game/src/rope.js`). Das Verlet-Seil haengt sich aus und liegt am Boden –
User: «irgendwie gut, aber jetzt muesste ein Kollisionsmodell erarbeitet werden».

## Ist (Spike 1)

- Boden als Ebene (ohne Kabeldurchfuehrungen), Geraete-Huellen als achsparallele Box (AABB, gedrehte Geraete zu gross),
  Tischplatten als AABB.
- Nur Partikel gegen Box, keine Segmente: bei 5 m Kabel ~6 cm Abstand -> duenne Teile (Rack-Seitenwand, Tischkante) tunneln.
- Fehlt: Rack-Gehaeuse (bewusst aus `deviceHulls` ausgenommen), Waende, Glasfront, Trassen, Stuhl, andere Kabel.

## Modell: vier Ebenen

| Ebene | Inhalt | Umsetzung |
|---|---|---|
| 1 Raum | Waende, Glasfront, Trassen; Boden mit Loechern (Kabeldurchfuehrung) | Boxen aus dem Raum-Manifest; Loch = Bereich ohne Boden-Constraint |
| 2 Rack (hohl) | Seitenwaende, Dach, Sockel, 4 Pfosten, spaeter senkrechte Kabelfuehrungen | aus Bausatz-Massen (0.6 x 2.0 x 1.0 m), OBB im Rack-Koordinatensystem |
| 3 Geraete | wie heute, aber gedreht (OBB) | Partikel in Geraete-Koordinaten transformieren |
| 4 Kabel-Kabel | verlegte Kabel als Kapsel-Ketten | feste Reihenfolge (Kern-Link-ID), jedes Kabel legt sich auf die vorherigen; Spatial-Hash |

Dazu Segment-Kollision statt nur Partikel (Anti-Tunneling), Mindestdicke 2 cm fuer duenne Hindernisse.
Verlegte Kabel bleiben eingefroren (0 ms pro Frame); Ladezeit Demo-RZ (78 Kabel) messen, ggf. Budget pro Frame.

## Entscheidungen (User, 2026-12-02)

- Kabel-Kabel-Kollision (Ebene 4): **ja**.
- Spielfigur: **Stolperfalle als Regel** – Kabel quer im Gang geben Hinweis/Strafe (z. B. Audit-Punkt Kabelmanagement),
  Kabel selbst reagieren nicht auf die Figur. **Ein- und ausschaltbar** (Einstellung; in der Klasse durch die Lehrperson).

## Reihenfolge

1. Ebene 2 Rack (heute am sichtbarsten falsch) – lib-Test einzeln, Browser-Screenshot
2. Ebene 3 Geraete als OBB + Segment-Kollision
3. Ebene 1 Raum + Bodenloecher
4. Ebene 4 Kabel-Kabel, Ladezeit messen
5. Stolperfalle: Gang-Zonen (zwischen den Rack-Reihen, vor dem Pult), Kabel-Segmente am Boden in einer Zone =
   Stolperfalle; Hinweis + optional Audit-Punkt; Schalter in Einstellungen und Admin-Board (pro Klasse)
6. Entscheid: `?physik=1` als Standard oder weiter Flag -> Standard mit Schalter (erledigt)

## Stand

- **Ebene 2 Rack erledigt** (2026-12-02): `rackWalls()` in cables.js (Seitenwaende, 4 Pfosten, Sockel, Dach mit
  Kabeleinfuehrung als Loch, Masse aus devices.build_rack_42he), OBB im Rack-System (gedrehte Reihen stimmen),
  `placement.rackFrames()`, nur mit `?physik=1`. rope.js: gedrehte Hindernisse + Broadphase pro Teilschritt,
  Ruheschwelle 0.1 mm. Tests in check-cables (Wand gedreht, Dachloch, im Rack, Nachbar-Rack 1 m / 2 m).
  Browser (Demo-RZ + 3 Kabel Rack 1 -> 2): Kabel haengen vor den Pfosten, nicht hindurch.
- Gefunden + behoben (nur Physik): Seil nahm die kuerzeste passende Routen-Laenge statt der gekauften Laenge
  (2-m-Kabel hing wie 1 m). Standardmodus (analytisch, live) hatte denselben Fehler – behoben nach User-OK
  (CableManager.apply: Route mit der Laenge des Kern-Links, gecacht pro Paar + Laenge).
- **Ebene 3 erledigt** (2026-12-02): Geraete-OBB nicht noetig (alle Slots yaw 0/180 Grad -> AABB = OBB; rope.js
  kann gedrehte Huellen seit Ebene 2, nur deviceHulls muesste sie liefern). Anti-Tunneling in rope.js:
  (a) Pruefung der Stueckmitte (`_collideSegments`), (b) Herausschieben durch die Eintrittsseite (Vorgaenger-
  Position, Slab-Methode) statt kleinster Eindringtiefe, (c) freie Startform `ropeStart` (kuerzester freier Weg
  ueber dem Boden, sonst Bogen hoch/hinueber/hinunter; Tischplatten zaehlen mit), Seil waechst in 180
  Teilschritten auf seine Laenge. Hauptursache war die Startform: lange Kabel starteten unter dem Boden und
  damit unter Waenden hindurch. Sicherheitsnetz prueft mit Kabelradius (ROPE_TOUCH) statt Radius + 2 mm.
  Tests: 6 Faelle (2-cm-Wand, Brett, Tischkante, 2-5 m); ohne Stueck-Pruefung scheitern 5 von 6.
- **Ebene 1 erledigt** (2026-12-02): `roomObstacles()` in cables.js, vor dem Buendeln (main.js, nur Physik):
  Waende + Glasfront als 20-cm-Platten aus der Bodenflaeche, Tischgestell per `componentBoxes` in 9 Teile
  zerlegt (6 Beine, 3 Zargen; keine Masse aus Blender gespiegelt), Energiesaeule, Feuerloescher, Wand-Display.
  Bewusst NICHT: Gitterrinnen/Abgangskaesten (ab 2.29 m, Patchkabel haengen tiefer), Bodendurchfuehrungen
  (liegen unter dem Rack-Sockel, nur Trunks gehen hindurch), Stuhl (rollt). `ropeStart`-Bogen erst 15/30 cm
  vom Port weg (+3 cm) und dann hoch, sonst schneidet er beim Rack-Port die eigene Seitenwand; Bogen-Pruefung
  mit Kabelradius (Notebook-Port 9 mm ueber der Platte). Browser: 5 m Notebook -> Rack 8 liegt als Schlaufe auf
  dem Pult, faellt ueber die Kante, laeuft am Boden; vorher Rueckfall auf die analytische Kurve.
  Offen: room_v3.raw.glb fehlt lokal (check-room + Raum-Test nur synthetisch; Raum im Browser geprueft).
- **Ebene 4 erledigt** (2026-12-02): `CableField` in rope.js (liegende Kabel als 2-cm-Kapseln, Radius + 1 mm
  fuer den Sehnenfehler, 10-cm-Gitter, exakter Abstand in der Vorauswahl). Seilpunkte gegen Kapseln und Seilstueck
  gegen Kapselstueck (kuerzester Abstand zweier Strecken) - nur die Mitte reichte nicht, schraeg kreuzende Kabel
  kamen sich auf 2 mm nahe. CableManager.apply legt in Kern-Reihenfolge ab; Cache je Kabel mit Signatur der
  frueheren Kabel in Reichweite (Version) -> Abziehen/Neuablegen haengt nur die darauf liegenden neu aus.
  Vorschau-Seil kennt die liegenden Kabel auch. Tests: Buendel (ohne Feld 1.4 mm, mit Feld >= 5.8 mm), Kreuzung
  (liegt oben auf), deterministisch.
- Leistung (vorher gemessen, dann gedrueckt): Kabelgeometrie je Kabel gecacht (Neuzeichnen 430 -> ~35 ms),
  Broadphase alle 4 Teilschritte mit engem Spielraum, Rack-Teile ueberlappungsfrei, max. 240 Teilschritte nach dem
  Wachsen. Demo-RZ mit Physik 3.2 s (ohne Physik 1.6 s; ohne Kabel-Feld 1.8 s; erster Wurf mit Feld 12-22 s),
  Stecken 2 m 0.3-0.6 s, Abziehen 0.25 s (Software-Renderer, VM unter Last - Zahlen schwanken).
- Gefunden + behoben (auch Standardmodus, live): Form eines gesteckten Kabels hing vom Inventar ab (route() nimmt
  die kuerzeste Laenge IM INVENTAR) - nach dem Abziehen wurden 0.25-m-Kabel als 2 m gezeichnet. Jetzt: Kern-Laenge,
  sonst naechste freie Standardlaenge darueber.
- Nachgemessen (2026-12-02): Demo-RZ + 11 Kabel ueber die Oberflaechen-Logik (route/itemFor) quer durch Rack 1-7,
  alle 89 Kabel paarweise: 2 Paare unter 4.5 mm Achsabstand (bis 0.7 mm), beide 10-13 cm hinter dem Port, wo ein
  neues Kabel direkt am Switch an der 0.25-m-Patchschlaufe eines Nachbarports vorbei muss (gepinnte gerade
  Auslaeufe, Biegung reicht auf 2 cm nicht). Im Bild nicht sichtbar. Versuch «Startform meidet liegende Kabel +
  Boegen nach unten» brachte nichts -> verworfen. Sonst keine Durchdringung.
  Hinweis: Der Kern prueft keine Kabellaenge (keine Geometrie) - nur die Oberflaeche waehlt sie; direkt gesendete
  Links mit zu kurzem Kabel fallen auf die analytische Kurve zurueck (ohne Kabel-Kollision).
- Offen: Rest-Zittern an Kanten (wenige mm) begrenzt die Ruhe-Erkennung (lange Kabel laufen bis 420 Teilschritte).
- Messung (Software-Renderer, headless): Stecken mit Physik +200..350 ms je Kabel; lange Kabel laufen bis 600
  Teilschritte (~60-75 ms). Ladezeit-Budget mit Ebene 4 angehen.

- **Stolperfalle erledigt** (2026-12-02): `tripHazards()` in cables.js - Kabelachse unter 2 cm ueber dem Boden, am
  Stueck >= 5 cm, im Gehbereich (Boden ohne 15-cm-Wandstreifen, ohne Rack-Grundrisse und Tischbereich, je +5 cm).
  Gelber Ring auf der Mitte des laengsten liegenden Stuecks, Hinweis nur fuer NEUE Stolperfallen nach einer
  Aenderung. Schalter: Einstellungen -> Anzeige (`settings.trip`, Standard an); Klasse `stolperfalle`
  frei/ein/aus (Server + Admin-Board, wie der Timer). Bewusst noch KEIN Audit-Punkt: nur Anzeige, nicht im Kern ->
  im Team braucht es keinen Gleichlauf. Ohne Kabelphysik liegen die analytischen Kurven nicht am Boden -> keine
  Stolperfallen.
- **Entscheid Physik Standard** (User 2026-12-02: «physik soll standard werden, vielleicht auch mit switch»):
  `settings.physics` (Standard an), Schalter Einstellungen -> Grafik, wirkt sofort (`CableManager.setPhysics`, Demo
  1.4 s neu ablegen); `?physik=0/1` geht vor. Raum-Hindernisse werden immer berechnet (billig).
- **Stolperfalle kostet** (User 2026-12-02: «ja soll etwas kosten»): Kern-Aktion `trip { links: [Link-IDs] }` -
  das Spiel meldet, was im Gang liegt (Geometrie kennt nur das Spiel), jede Meldung ersetzt die vorige; neu
  gemeldete Links kosten `TRIP_FINE` = CHF 50 (einmal je Link-ID; abziehen + neu stecken = neue ID = neue Busse),
  im Betrieb auch als `betrieb.penalty`. Zustand `trips { links, fines }`. Im Team meldet nur der Host; die Meldung
  steht im Protokoll -> der Server rechnet beim Nachspielen gleich. Budget kann negativ werden (wie SLA-Strafe).
  Gemeldet wird nur, wenn die Stolperfalle an ist; Klasse «ein» erzwingt die Kabelphysik (sonst umgehbar).
  Tests: check-levels (Busse, keine doppelte, neue ID, ungueltig), Browser (Demo: Meldung, aus/ein).

## Regeln, die betroffen sind

- Team-Modus: Seilform ist reine Optik und muss nicht synchron sein; die Stolperfalle als Regel schon -> deterministisch
  (fester Teilschritt, feste Kabel-Reihenfolge) oder vom fuehrenden Spieler entschieden.
- Keine neuen 3D-Assets noetig (Kollider aus Massen/Manifest); falls Raum-Kollider aus Blender kommen sollen:
  Namenskonvention `col_*` vorher abstimmen (CLAUDE.md: melden statt still abweichen).
