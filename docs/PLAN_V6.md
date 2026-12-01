# Plan v6 – Team: mehrere Personen im selben Rechenzentrum (Stand 2026-12-01)

Wunsch des Users vom 2026-12-01: «Mehrspieler-Modus, dass mehrere Benutzer an einem Datacenter arbeiten können», dazu Springen.

## Entscheidungen (User)

- Springen = Hüpfen mit der Leertaste (Controller: rechten Stick drücken) – **erledigt** (246c52e).
- Beitritt: mit Team-Code (auch ohne Klasse) **und** in der Klasse aus einer Liste offener Teams.
- Alle Levels, Ziele gelten für das ganze Team; bis zu 4 Personen.

## Umsetzung

- Server (`server/app.cjs`, `/api/team/open|join|list|sync|leave`): Protokoll der Absichten pro Team in fester Reihenfolge,
  Positionen der Figuren, nur im Speicher (Team verfällt nach 30 min ohne Aktivität). Teams einer Klasse nur für die Klasse;
  die Lehrperson schaltet Teams pro Klasse aus (Einstellung `teams`).
- Spiel (`game/src/team.js`): jede ändernde Absicht geht an den Server, alle Absichten werden in der Reihenfolge des Servers
  auf den eigenen Kern angewendet (gleicher Kern + gleiche Reihenfolge = gleiches Rechenzentrum). Wer zuerst einen Port belegt,
  hat ihn. Nur lesende Absichten (device_info, console_complete) bleiben lokal. Abfrage alle 300 ms (kein WebSocket nötig).
- Wer ein Team öffnet, nimmt den Stand des Levels mit; Beitretende spielen das Protokoll nach.
- Figuren (`game/src/avatars.js`): Körper in der Teamfarbe, Kopf mit Blickrichtung, Name darüber.
- Betriebstakt, automatische Störungen: nur die Person, die führt (beim Verlassen übernimmt die nächste).
- Klasse: geschafft zählt für alle im Team, ohne Bestzeit (Lauf mit `team: true`, keine Prüfung auf «zu schnell»).

## Offen

- Getestet mit zwei Browsern lokal (Server + Vite); nicht auf Plesk und nicht mit einer Klasse.
- Konsole: Sitzungen sind pro Spiel, die Befehle wirken aber für alle.
