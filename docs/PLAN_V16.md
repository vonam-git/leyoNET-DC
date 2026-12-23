# Plan v16 – Team ausbauen: Figuren, Textchat, Team gegen Team (Stand 2026-12-23)

Wunsch des Users vom 2026-12-23: «weiter machen mit Plan v16».

## Entscheidungen (User, 2026-12-23)

- Bauen: **Figuren statt Markierungen**, **Textchat im Team**, **Team gegen Team**. Nicht: mehr als 4 Personen je Team.
- **Kein Sprachchat** (kein Mikrofon): nur Text.
- Figur: **Gliederpuppe ohne Rig** aus Blender (CLAUDE.md: nie selbst riggen; Mixamo darf nicht verteilt werden).

## T1 Figuren (erledigt)

- `blender/lib/figur.py` + `blender/tasks/figur.py` -> `assets/out/figur.glb` (0.74 MB, 5.3k Dreiecke, ambientCG Fabric030 /
  Plastic012A, Bevel 0.5 mm). Einzelteile mit Drehpunkt im Gelenk (Becken, Rumpf, Kopf, Muetze, Ober-/Unterarm, Hand,
  Ober-/Unterschenkel, Schuh); Masse und Gelenke in `figur.kit.json`.
- Spiel (`game/src/avatars.js`): Figur wird erst geladen, wenn man in einem Team ist (nicht im Ladebudget des Starts).
  Jacke und Muetze in der Teamfarbe. Gehen/Rennen aus der Geschwindigkeit, Ducken, Kopf folgt dem Blick, bei jeder Aktion
  der Person greift der rechte Arm nach vorn (`Team.onAct`). Bis die Datei da ist, stehen die bisherigen Kapseln.

## T2 Textchat (erledigt)

- Server (`/api/team/sync`): `say` (bis 200 Zeichen, Steuer- und Richtungszeichen entfernt) und `ping` ({ x, y, z } fuer
  «Hier!»), `chatSince` -> neue Nachrichten. Nur im Arbeitsspeicher, letzte 50 je Team, weg mit dem Team (30 min).
  Hoechstens 6 Nachrichten in 10 s je Person. Gesperrt oder zu viel: nur die Nachricht faellt weg (`chatError`), die
  Bauschritte im selben Abgleich gelten weiter. Lehrperson: Einstellung «Team-Chat erlaubt» (`chat`, Standard an).
- Spiel: Taste Enter (neue Aktion `chat`, frei belegbar) oeffnet das Fenster «Team-Chat» (auch in VR als Tafel mit Tastatur):
  Verlauf, Eingabe, Schnellantworten (Hilfe?, Komme!, Erledigt, Danke) und «📍 Hier!» (markiert die Stelle unter dem
  Fadenkreuz: Ring, Pfeil und Name im Raum, 10 s, durch Waende sichtbar). Neue Nachrichten unten links (12 s), leiser
  Doppelton, in VR als Hinweis. Text nur als Text (nie HTML).
- Datenschutztext im Spiel um einen Absatz «Team» ergaenzt (Schritte, Position, Chat, nur im Arbeitsspeicher).

## T3 Team gegen Team (erledigt)

- Ohne Lehrperson: Wer ein Team fuehrt, fordert unter Esc -> Team ein anderes Team auf demselben Level heraus
  (`/api/team/versus`, gleiche Klasse oder beide ohne Klasse, bis 8 Teams je Wettkampf).
- In der Klasse: Admin-Board -> Klasse -> «Team gegen Team (Wettkampf)»: Level waehlen, starten, beenden
  (`/api/admin/classes/:id/race`). Bestehende und neue Teams der Klasse auf dem Level sind dabei.
- Fortschritt meldet die Person, die fuehrt (erreichte Ziele); Rangliste: geloest zuerst nach Zeit seit dem Start, dann die
  meisten Ziele. «geprueft», sobald der Server die Loesung eines Teammitglieds nachgespielt hat (`/api/finish` mit Team-Lauf).
  Rangliste im HUD (oben links unter dem Team), im Team-Fenster und im Admin-Board.

## Tests

- `server/app.test.mjs`: Chat (Bereinigen, Laenge, Markierung, Grenze, Sperre durch die Lehrperson, Absicht gilt trotzdem),
  Team gegen Team (nur wer fuehrt, anderes Level, Rangliste, Wettkampf der Klasse starten/Stand/Ende). 24/24.
- `game/scripts/team-test.mjs` (lokal, Server + Dev-Server, drei Browser): Team, Puppe, Chat mit Enter, «Hier!», Herausfordern,
  Rangliste im HUD. 11/11, keine Konsolenfehler. VR-Test weiterhin 18/18.

## Admin-Board im Browser (2026-12-23)

- Mit eigenem Test-Server angemeldet (Einladung + TOTP): Wettkampf starten, Rangliste mit Rang, «Läuft seit» (Zeit vom Server),
  Beenden, Einstellung «Team-Chat erlaubt». Keine Konsolenfehler.

## Offen

- Mit echten Schulklassen testen (mehrere Teams gleichzeitig, Plesk).
