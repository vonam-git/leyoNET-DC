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

## T2 Textchat (offen)

## T3 Team gegen Team (offen)
