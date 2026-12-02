# Plan v8 – Gamification: Abzeichen, Ränge, Zertifikat (Stand 2026-12-02)

Auftrag (User 2026-12-02): nach Plan v7 «Gamification» (Konzept Kap. 7: XP + Ränge «Patch-Azubi» -> «RZ-Architekt»,
Badges, Zertifikat-PDF pro Szenario).

## Grundsatz

- **Der Kern entscheidet.** Abzeichen kommen aus dem Endzustand des Kerns plus Lauf-Fakten (Zeit, Team, aus Spielstand).
  Dieselbe Funktion (`game/src/awards.js`, ohne DOM) läuft im Spiel (allein) und auf dem Server beim Nachspielen
  (`replay` in server-kern.js). In der Klasse zählt nur, was der Server nachgespielt hat.
- **XP sind abgeleitet, nicht gesammelt:** XP = Summe über geschaffte Level-Varianten (Level-XP) + je Variante die
  verschiedenen Abzeichen (je 25 XP). Wiederholen bringt keine XP mehr, nur fehlende Abzeichen. Kein Farmen.
- Datenschutz: nur am Pseudonym (wie die Ergebnisse), keine neuen Personendaten. Zertifikat druckt das Pseudonym;
  ein echter Name kann nur lokal im Druckfenster eingetippt werden und geht nie an den Server.

## Abzeichen (je Level-Variante, z. B. «L4» und «L4+»)

| id | Name | Regel (Endzustand Kern / Lauf) |
|---|---|---|
| sauber | Ordentlich verkabelt | Stolperfalle war die ganze Zeit an (mit Kabelphysik), keine Busse, mind. 1 Kabel gesteckt |
| sparfuchs | Sparfuchs | etwas gekauft und am Ende hoechstens CHF 20 an gekauften, unbenutzten Teilen im Inventar (Levels mit Budget) |
| fehlerfrei | Ohne Fehlgriff | kein vom Kern abgelehnter Schritt (automatische Schritte wie Takt/Störung zählen nicht) |
| schnell | Unter 10 Minuten | Lauf unter 10 min, nicht aus einem Spielstand fortgesetzt |
| team | Teamarbeit | im Team geschafft |
| tickets | Störungen im Griff | mind. 1 Ticket, am Ende alle gelöst |
| loopkiller | Loop-Killer | Schleife zwischen Switches, jede nur aus Switches mit RSTP (Level 15 Pflicht, sonst freiwillig) |

Verworfen: «Farbcode-Sauber» – die Kabelfarbe hängt im Katalog an der Länge, keine freie Wahl.
Sparfuchs als Prozent-Rest: nach dem Bauplan bleiben nur 3–12 % (gemessen), die Regel wäre Zufall. Sparfuchs «nicht mehr
als der Bauplan»: der Bauplan enthält keine Patchkabel (L1: nur 2 Notebooks) -> nie erreichbar.

## Ränge

Level-XP: 100 + 20 je Level-Nummer darüber (L1 = 100 … L14 = 360), Variante «+» die Hälfte.
Patch-Azubi 0 · Kabel-Profi 500 · Netzwerk-Techniker 1500 · Systemtechniker 3000 · RZ-Architekt 5000.

## Schritte

1. `awards.js` + Kern-Zähler (ausgegeben, Fehlgriffe, Stolperfalle beobachtet) + Tests
2. Server: `replay` liefert Abzeichen, `/api/finish` speichert sie je Ergebnis, `/api/me` liefert sie
3. Spiel: allein in localStorage («leyonet-dc.awards»), Anzeige beim Abschluss, Fenster «Profil» (Rang, XP, Abzeichen)
4. Zertifikat je Level als Druckansicht (Browser «Als PDF speichern»)
5. Admin-Board: Rang/XP/Abzeichen je Pseudonym, CSV

## Stand

- **Schritt 1 erledigt** (2026-12-02): `awards.js` (Abzeichen, XP, Raenge), Kern zaehlt `spent`, `bought`,
  `rejects` (ohne AUTO_ACTIONS: hello, fault, betrieb_tick, fire_damage, trip, attack), Stolperfalle `tripState`
  (Meldung `trip` mit `watch`). `replay` liefert `awards`. Tests `check-awards.ts` (14), u. a. Server = Spiel.
- **Schritt 2 erledigt**: `/api/finish` gibt `ms`, `resumed`, `team` ans Nachspiel, speichert `results[key].badges`
  (Vereinigung, einmal erreicht bleibt), Antwort `awards` (dieser Lauf) + `fresh` (neu). `/api/me` und Admin-Liste
  liefern `results` samt `badges`. Server-Tests: erster Lauf 3 Abzeichen, zweiter mit Fehlgriffen nichts Neues.
- **Schritt 3 erledigt**: `profile.js` (localStorage «leyonet-dc.awards», `recordRun`, `profileOf`). «Level geschafft»
  zeigt Abzeichen (neu markiert), Rang, XP (+neu); in der Klasse erst nach dem Urteil des Servers (danach `/api/me`
  neu). Menue: Knopf + Reiter «Profil» (Rang, XP-Balken, Tabelle Level x selbst/fertig aufgebaut, Legende).
  Spiel meldet `trip` mit `watch` (Stolperfalle an + Kabelphysik). Browser: L1+ allein -> 4 Abzeichen, 150 XP.
- **Schritt 4 erledigt**: Zertifikat je geschaffter Variante (Profil -> «Zertifikat»): Druckansicht `#cert` im Spiel,
  A4, `@media print` blendet alles andere aus -> Browser «Als PDF speichern». Inhalt: Pseudonym (Klasse) bzw.
  Namensfeld (allein, nur gedruckt), Level, Themen-Tags, Abzeichen, Datum (Klasse: Tag des Ergebnisses), Bestzeit
  (Klasse), Vermerk «vom Klassen-Server bestätigt» bzw. «aus diesem Browser». Headless-PDF geprueft.
- **Schritt 5 erledigt**: Admin-Board Spalte «Rang» (XP + Anzahl Abzeichen im Tooltip), Abzeichen-Symbole in den
  Level-Zellen; CSV je Level Spalte «Abzeichen». Datenschutztext: «leyonet-dc.awards», Abzeichen in der Klasse,
  Zertifikat-Name nur gedruckt. Admin-Board im Browser NICHT angesehen (Anmeldung mit TOTP), nur Build + Server-Test.
- **Level 15 + Loop-Killer** (2026-12-02): Level 15 «Ring ohne Sturm» (3 Switches im Ring, KVM, Dosen 07/13; Ziele Ping,
  RSTP auf allen, Ausfall SW1-SW2 ueber SW3 in 5 s, kein Sturm). Test: Ring ohne STP -> Sturm, Ping scheitert; klassisches
  STP -> Ping ja, Ausfall zu langsam (Sim: Max Age 6 s + 2 x 2 s); RSTP -> 7/7, Server-Nachspiel gleich. Abzeichen
  `loopkiller` allgemein (`loopGuarded(kern.t)`: Bruecken-Teilnetz mit >= so vielen Kabeln wie Geraeten = Schleife; jede
  Schleife nur Switches mit RSTP). Grenze: LAG (channel-group) zaehlt als Schleife - mit RSTP trotzdem gesichert.
- Offen / Ideen: Abzeichen fuer Verbundaufgaben.
