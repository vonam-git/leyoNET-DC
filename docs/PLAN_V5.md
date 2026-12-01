# Plan v5 – Betrieb, Sicherheit, Störungen (Stand 2026-12-01)

Ideenliste des Users vom 2026-12-01, geordnet. Erledigt sind die schnellen Punkte (4e28191):
Shop-Budget bleibt beim Scrollen sichtbar, Inventar-Auswahl schliesst das Fenster, Ping-Ziele zählen erst
nach einem echten Ping (vorher «bereit» mit Hinweis; Ping wird jetzt protokolliert und vom Server nachgespielt).

## Reihenfolge

| # | Block | Abhängig von | Grösse |
|---|-------|--------------|--------|
| A | Core-Update leyoNET v1.6 → v1.12 (Submodul) – **erledigt**, alle Checks grün ohne Anpassung | – | – |
| B | Controller (Gamepad-API: Xbox/PlayStation, Bewegung, Blick, E/Q/R, Hotbar, Menüs) – **erledigt** (game/src/gamepad.js) | – | – |
| C | Browser auf dem Notebook (Reiter «Browser»: Webseite eines Servers öffnen, statt nur curl) – **erledigt** | A | – |
| D | Server im Rack (1–2 HE, Webserver) + Load Balancer + VRRP aus Core v1.12 – **erledigt**: Server-Port NIC1 im Bausatz, Server-Fenster, L8 (LB) + L9 (VRRP) | A | – |
| E | Level mit mehreren Standorten (L8 Load Balancer und L9 VRRP sind schon da) – **erledigt**: L13 (zwei Racks als Standorte, Trunk, Transfernetz, LB über beide); Variante Klassen-Verbund = bestehende Verbundaufgaben V1–V5 | C, D | – |
| F | Sicherheit: Angreifer-Gerät + Angriffe aus Core v1.12 (ARP-Spoofing, SYN-Flood/DDoS, Portscan, SSH-Raten, STRIDE), Abwehr – **erledigt**: Reiter «Sicherheit», DHCP am Notebook, L10 (D, E, R) + L11 (S, T); I (Portscan) ohne eigenes Ziel, nur als Live-Angriff | A | – |
| G | Lehrer-Dashboard: Live-Zustand je Spieler, Angriffe an einzelne/alle schicken, «schnell fertig» markieren – **erledigt**: Angriff je Person/alle, Spalte «Angriff» (wirkt/abgewehrt), Einstellung auto/lehrperson/aus, Bonus-Angriff unter 10 min | F | – |
| H | Physische Vorfälle: BadUSB-Stick, Brand (Rauchmelder, Löscher, Geräteschaden), Festplatte defekt (RAID, Disk tauschen) – **erledigt**: L14, Kit-Teile kit_usbstick + kit_co2, Disk ohne eigenes Modell (Einschub-LEDs zeigen das RAID) | D | – |
| I | Störungen beheben: defektes Kabel, Netzteil aus, Port err-disabled, Fehlkonfiguration – als Tickets – **erledigt**: Kabel defekt, Stromkabel heraus, Port shutdown, Webdienst gestoppt; Helpdesk-Reiter, Lehrperson schickt Störungen. Offen: Netzteil/Disk als Ersatzteil (mit H) | – | – |
| J | Geld verdienen (siehe unten) – **erledigt** als L12 «Betrieb» (Takt 15 s, Einnahmen je Dienst, SLA-Strafe nach 2 Takten, Prämien, Monitoring). Offen: Betrieb auch für Standorte aus E | E, I | – |

## Geld verdienen – Vorschlag

Das Rechenzentrum betreibt Dienste für Kunden (Webseiten aus Block E). Statt nur Startbudget:

- **Einnahmen aus Betrieb**: Jeder laufende Kundendienst bringt pro Spielminute Geld (Uptime). Fällt er aus
  (Angriff, Störung, Brand), stoppen die Einnahmen, ab einer Grenze gibt es eine SLA-Strafe.
- **Tickets**: Störungen und Vorfälle kommen als Ticket ins Helpdesk (neuer Reiter am Notebook).
  Gelöst = Prämie, schneller = mehr. Das «Werkzeug zum Geldverdienen» ist also das Helpdesk + Monitoring.
- **Monitoring-Bildschirm** (Reiter «Monitoring»): Dienste grün/rot, Einnahmen pro Minute – zeigt, wo es brennt.
- Ausgaben wie bisher im Shop; Ersatzteile (Netzteil, Disk, Kabel) neu im Katalog.

Lernziel: Verfügbarkeit hat einen Preis; Redundanz (VRRP, Load Balancer, RAID) lohnt sich messbar.

## Entscheidungen (User, 2026-12-01)

- D1 Mehrere Standorte: je nach Aufgabe im selben Raum (Racks als Standorte, WAN über Provider-Router)
  oder über den Klassen-Verbund (jeder Spieler ein Standort).
- D2 Angriffe bei schnellen Lernenden: beides – Lehrperson schickt im Dashboard, das Spiel schickt automatisch
  nach schnellem Levelabschluss. Die Lehrperson kann den Automatismus pro Klasse ab- oder umschalten.
- D3 Geld-Modell: Uptime der Kundendienste + Prämien für gelöste Störungstickets (Helpdesk + Monitoring).
- D4 Start: A (Core-Update) + B (Controller), dann weiter nach Tabelle.

## Regeln, die betroffen sind

- Neue 3D-Teile (Server, USB-Stick, Feuerlöscher, Disk, Rauchmelder) über blender/tasks + bake.py, Polycount
  max 50k Tris je Gerät, kit.glb wächst (Erstladung schon ~25 MB).
- Neue Dateien/Texturen brauchen Einträge in docs/herkunft.json.
- Core-Update ändert die AGPL-Quelle im Submodul – Lizenz bleibt AGPL-3.0-or-later.
