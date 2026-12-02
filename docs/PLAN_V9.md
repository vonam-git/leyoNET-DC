# Plan v9 – Beschriftung, Fehlersuche, Strom-Redundanz, Verbund-Abzeichen (Stand 2026-12-02)

Auftrag (User 2026-12-02, nach Release 1.4.0): «1 + 2, 3 und 5» aus den Update-Ideen:
Kabel-Etiketten + Abzeichen «Dokumentiert», Level «Fremdes Rechenzentrum – Fehlersuche», Strom-Redundanz/USV,
Abzeichen für Verbundaufgaben.

## Grundsatz

- Wie die Geräte-Etiketten (1.4.0): der Kern hält die Beschriftung, das Spiel zeichnet sie nur. Nachspiel auf dem
  Server bleibt gleich (Absichten im Protokoll).
- Bereits aufgebaut = bereits beschriftet (Geräte und Kabel des Szenario-Aufbaus).

## Schritte

1. **Kabel-Etiketten**: Artikel `etikett-kabel` (Kabelfahne, Paar, CHF 1), Kern-Aktion `cable_label { link, text }`
   (neu = 1 Fahne aus dem Inventar, umschreiben gratis, geht mit dem Kabel weg), Zustand `cableLabels`. Spiel: Fahne
   in der Hand + gesteckter Port anvisiert -> E -> Text (Vorschlag «SW1/07-PP1/07»). Fahnen an beiden Enden, ca. 6 cm
   vom Stecker. Netzplan zeigt Geräte-Etiketten.
2. **Abzeichen «Dokumentiert»**: alle eingebauten Geräte (ohne Racks) und alle Datenkabel (Kupfer, Glasfaser; ohne
   Strom und Konsole) beschriftet, mindestens ein Kabel.
3. **Level 16 «Fremdes Rechenzentrum – Fehlersuche»**: fertiges RZ, Etiketten teils falsch (Szenario-Aufbau mit
   eigenem Etikett-Text), ein Kabel im falschen Port, eine falsche IP. Ziele: Erreichbarkeit + «Etiketten stimmen».
4. **Abzeichen für Verbundaufgaben** (offen aus Plan v8).
5. **Strom-Redundanz / USV** (Level 17): braucht neue Assets (Server mit zwei Netzteilen, USV 2 HE) über die
   Blender-Pipeline (Bevel, PBR, Polycount, bake.py, gltf-transform) und Kern-Strom «an, wenn ein Netzteil gespeist».
   Zuletzt, weil am grössten.

## Stand

- **Schritte 1 + 2 erledigt** (2026-12-02): `etikett-kabel` (typ `kabeletikett`), Kern `cable_label { port, text }`
  (max. 20 Zeichen, Fahne geht mit dem Kabel), `cableLabels` im Zustand, Szenario-Datenkabel (`kabel`, typ patchkabel/
  glasfaser) mit Vorschlag `A-B` beschriftet (`etikett: false|Text` je Kabel). Fahnen `cableFlags` (labels.js) 7 cm
  hinter jedem Stecker, beidseitig, Schrift immer aufrecht. Netzplan: «Etikett (ID)». Abzeichen `dokumentiert`:
  Geraete ohne Racks/feste Pult-Teile + Datenkabel beschriftet, `labelsMade > 0` (fertig beschriftetes L12 allein
  zaehlt nicht). Tests check-levels (Fahnen, Abzeichen, L12).
- **Schritt 3 erledigt**: Level 16 «Fremdes Rechenzentrum: Fehlersuche» (PP1, SW1, SW2, SRV1, KVM, NB1; Etiketten SW1/SW2
  vertauscht via `aufbau[].etikett`, Fahne SRV1 nennt SW1 statt SW2, zweiter Uplink SW1/23-SW2/23 = Sturm, SRV1
  192.168.10.80). Ziel-Art `etiketten` (Kern `labelsTrue`: Etikett nennt eigene ID und keine fremde; `kabel: true`
  Fahne nennt beide Endgeraete, kein drittes). Befund: Kern-Check `noStorm` loest Broadcasts nur ueber Pings an eine
  fremde Adresse aus - ohne Gateway sendet kein Host -> NB1 hat Gateway .1. Ebenso schwach in L15 g6 (AP07/AP13 ohne
  Gateway); dort entscheidet der Ausfalltest (ohne RSTP rot). Selbstschleife (Kabel SW2->SW2) zaehlt der Kern nicht.
- **Schritt 3b (User 2026-12-02: «immer andere Fehler, Hilfe anfordern»)**: `fehlersuche.js` - Kern-Absicht
  `puzzle { seed }` (Spiel schickt sie einmal beim Start, Startwert im Protokoll -> Server-Nachspiel gleich, AUTO_ACTION),
  mulberry32, 4 Fehler: 1-2 Dokumentation (swap, flag) + Netz (loop, ip, shutdown, web, cable, power), Schleife zuletzt,
  nie zweimal dasselbe Ziel. Je Fehler `fixed()` und 2 Hinweise; `hint` -> naechster offener Fehler, erst allgemein, dann
  genau (Taste G, Ziel-Panel «noch x von 4 offen»). Abzeichen `spuernase` (ohne Hinweis). L16-Grundaufbau jetzt sauber.
  Test: 40 Startwerte, alle 8 Arten, jede Mischung mit Reparaturen geloest, gleicher Startwert = gleiche Fehler.
  Nebenbei: vom Szenario verlegte Kabel (`preset`) kosten keine Stolperfallen-Busse (L12-14 zogen beim Start CHF 50 ab).
- **Schritt 4 erledigt**: Verbund-Abzeichen `erstabnahme` (bestanden ohne vorher gescheiterte Abnahme), `imzeitplan`
  (ms <= dauer), XP 150 je Stern (`verbundXp`), «einmal bestanden» bleibt (`ever`). Server: Abnahme ruft
  `verbundAwards` (server-kern-Export), speichert `badges`, `ever`; `/api/me` und Admin-Tabelle liefern
  `verbundResults` (ohne Runde/fehlende Ziele), CSV-Verbundspalte mit Abzeichen. Profil: Tabelle Verbundaufgaben,
  Rang inkl. Verbund; Admin-Rang ebenso. Tests: check-awards (4), Server `/api/me` liefert `verbundResults`.
  Nicht getestet: Abnahme-Durchlauf (Server-Tests dazu brauchen die Musterloesungen, nicht im Repo).
- **Schritt 5 erledigt** (2026-12-02): Blender: `build_server_1u` Port `psu2` (PSU2), neu `build_ups_2u` (kit_ups,
  2 HE, 426 Tris; Port `psu` = Eingang IN, `01`-`04` = Ausgaenge; LEDs line/batt/fault/load1-4), einzeln getestet
  (`test_ups.py`), Kit neu (29k Tris, Run C, kit.glb 7.9 MB). Kern: `_powerSync()` berechnet Strom (an = fest verdrahtet
  oder ein Netzteil an lebender Steckdose; PDU lebt ohne `pdu_fail`/`blackout`; USV-Ausgang lebt, solange der
  USV-Eingang verkabelt ist - der Akku ueberbrueckt jeden Ausfall im Spiel; ohne Eingangskabel ist die USV aus).
  USV nicht hintereinander. Vorfaelle `pdu_fail`, `blackout` (nur mit Betrieb, enden nach `OUTAGE_TICKS` 3/2 Takten),
  Ticket `how` «überbrückt» (Praemie) oder «Dienste ausgefallen» (0), wenn waehrend des Ausfalls ein Dienst aus war.
  Ziel-Arten `redundant` (>= 2 Quellen je Geraet) und `usv`. Shop `usv-2u` (CHF 900). Level 17 (BETRIEB_RZ, Vorfaelle
  Takt 8 PDU2, Takt 14 Blackout, `nochmal` bis ueberbrueckt). Admin: Stoerungen pdu_fail/blackout. Test L17 (16 Checks,
  Server-Nachspiel gleich). Browser: USV im Rack, Kabel an IN und OUT1-4, Display/Lastbalken.
- **Schritt 5 – Entwurf** (vor dem Bau): Bestand: `build_server_1u` hat schon 2 Hot-Swap-PSUs im Modell, nur PSU1 ist
  Port `psu` -> PSU2 als Port `psu2` ergaenzen. Neu: USV 2 HE (`build_ups_2u`: Front mit Display/LEDs, hinten
  Eingang `psu` + 4 Ausgaenge als Steckdosen). Kern: Strom heute ereignisbasiert (Kabel an PSU = an) -> berechnet:
  Geraet an, wenn irgendein Netzteil an einer lebenden Steckdose haengt; PDU-Steckdose lebt, wenn ihre PDU nicht
  ausgefallen ist; USV-Ausgang lebt, wenn die USV gespeist ist oder ihr Akku reicht. Neue Vorfaelle `pdu_fail` (eine
  Seite aus) und `blackout` (Netz aus, nur USV). Level 17: Server mit A/B-Speisung, Core an der USV, beide Vorfaelle
  ueberstehen. Betrifft alle Levels (Strommodell) -> volle Testsuite + Kit neu (bake.py, gltf-transform Run C).
