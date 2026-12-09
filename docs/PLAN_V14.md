# Plan v14 – Ticketsystem, Funktionsprofile, Büro-Erweiterung, Telefonie/PoE, WLAN (Entwurf 2026-12-09)

Auslöser (User 2026-12-09): «Plan für Telefonie/PoE und WLAN erstellen, dann bitte auch Ticketsystem einbauen, den
Tisch im Servicedesk bei der Türe wegnehmen, der ist im Weg, dann Profile machen wie in leyoNET (alle Funktionen
aktivieren und deaktivieren), das Büro soll erweitert werden, für später mit dem WLAN soll auch ein WLAN-Controller
installiert werden, vielleicht was für leyoNET core, Ticketsystem soll als Oberfläche geöffnet werden können.»
Nachtrag (User 2026-12-09): «Es soll auch eine Art Elektrikerplan für die Hausverkabelung und Netzwerkdosen, auch
gleich für Access-Points entstehen: Man kann Elektriker beauftragen, dort und da einen Access-Point zu montieren und
dort und dort dieses Kabel zu ziehen – das kann man alles über einen Hausinstallationsplan tun.» → Etappe C3b.
Nachtrag 2 (User 2026-12-09): «Dann eine Offline-Version mit Windows- und Linux-Installer, Mac noch warten.» → Etappe C8.

**Status: Entscheidungen getroffen (User 2026-12-09). Erledigt: C0, C1, C2, C3, C3b.**

## Entscheidungen (User 2026-12-09)

| Frage | Entscheid |
|---|---|
| Büro-Erweiterung | **alles:** neue Räume, mehr Arbeitsplätze, Etagenverteiler, WLAN-Abdeckung |
| WLAN-Controller | **im leyoNET-Kern** (neuer Gerätetyp `wlc`, eigenes Repo/Release), danach im DC eingebaut |
| Grundriss Büro-Erweiterung (C3) | **Variante A – Ostflügel** (User 2026-12-09), siehe Bild unten |
| Desktop-App Windows | **zuerst unsigniert** (SmartScreen-Warnung «Unbekannter Herausgeber» in Kauf nehmen; Zertifikat später) |
| Funktionsprofile | **Spieler + Lehrperson:** allein in den Einstellungen wählbar; in einer Klasse legt die Lehrperson im Admin-Board fest, was gilt bzw. gesperrt ist |

**Abweichung von Plan v13 (bewusst, User-Entscheid):** v13 sagte «Kein Etagenverteiler im Büro, alles endet im
Serverraum». v14 führt einen Etagenverteiler (Wandschrank mit PoE-Switch) ein. Die bestehenden Levels L28–L30 bleiben
unverändert (Dosen → Gebäude-Panel im Serverraum); der Etagenverteiler kommt nur in neuen Levels vor.

## Was der Kern schon kann (vendor/leyonet, Stand 9638a50)

- Gerätetypen `ipphone`, `accesspoint`, `camera` (`model/types.ts`), PoE nach IEEE 802.3af/at/bt mit Klassen,
  Budget je Switch, Gründen für «kein Strom» (`model/poe.ts`: `poeReport`, `isPowered`, `canSupplyPoe` für `switch`/`l3switch`).
- WLAN: `WlanConfig { ssid, password, band, channel, mesh }`, `WifiClient`, Assoziation/Roaming (`sim/wlan.ts`, Tests
  `wlan.test.ts`, `roaming.test.ts`), Medium `wireless`.
- VoIP: Anrufe mit RTP, Qualität (`sim/voip.ts`), QoS (`net.qos`).
- Funktionsprofile 1–5 + «custom» (`src/ui/features.ts`) – nur UI, nicht im Kern; das DC übernimmt das **Muster**,
  nicht den Code (eigene Funktionsliste fürs Spiel).
- **Fehlt:** WLAN-Controller (zentrale SSID-Verwaltung, AP-Beitritt). → Etappe C5 im leyoNET-Repo.

## Etappen

Reihenfolge nach Nutzen und Abhängigkeit. Jede Etappe = eigener Commit (Checkpoint davor), Tests grün.

### C0 – Servicedesk: Theke bei der Tür weg (klein)

- `blender/lib/office_v1.py`: `service_counter` (Theke beim Eingang) entfernen; die zwei Support-Plätze S1/S2 an der
  Ostwand bleiben, Regal und Ticket-Bildschirm bleiben.
- Office-GLB neu bauen (`blender/tasks/office_v1.py`, Render Frontview + Turntable, Polycount-Report, bake.py-Kette),
  Kollision im Spiel prüfen (`game/src/office.js`: kein Hindernis mehr an der Tür), `check-office.mjs`.

### C1 – Ticketsystem als eigene Oberfläche

Heute: Reiter «Helpdesk» im Betriebsfenster (`ui.js _opsTab('helpdesk')`), nur Liste. Neu ein Fenster
**«Ticketsystem»** im Stil der anderen Fenster (`_win`, wie Zutrittssystem):

- **Öffnen:** am Servicedesk-PC (S1, Prompt «Ticketsystem öffnen»), am Ticket-Bildschirm an der Servicedesk-Wand, am
  Admin-Notebook (Desktop-Symbol «Tickets»), Taste/Hilfe-Eintrag. Der alte Reiter «Helpdesk» verweist auf das Fenster.
- **Ansichten:** *Eingang* (offene Tickets, sortiert nach Priorität/Alter), *Meine* (übernommen), *Erledigt*, *Alle*;
  Filter nach Kategorie (Netz, Strom, Kühlung, Zutritt, Büro, Change) und Suche.
- **Ticket-Detail:** Nummer, Titel, Meldende Person + Platz (Büro-Tickets), betroffenes Gerät, Priorität (P1–P4 aus der
  Art), SLA-Uhr (Takte bis zur Strafe/Prämie), Verlauf (eröffnet, übernommen, Notizen, gelöst automatisch durch den Kern).
- **Aktionen der Lernenden:** *Übernehmen*, *Notiz/Lösungsweg schreiben*, *Rückfrage an meldende Person* (Antwort aus
  dem Ticket-Text: Hinweis wie in der Fehlersuche, kostet Prämie), *Eskalieren* (an Lehrperson, nur Klasse).
  Gelöst wird weiterhin **nur durch den Kern** (Ursache behoben) – kein «Schliessen» ohne Fix.
- **Kern:** Tickets bekommen `prio`, `category`, `reporter`, `notes[]`, `taken` (Intents `ticket_take`, `ticket_note`,
  `ticket_ask`); im Protokoll und Spielstand, vom Server nachgespielt. Abzeichen-Idee: «Sauber dokumentiert» (jedes
  gelöste Ticket mit Lösungsnotiz).
- Test `check-tickets.ts` (Intents, Spielstand, Nachspielen).

### C2 – Funktionsprofile (wie leyoNET)

- Neu `game/src/features.js` (ohne DOM, testbar): Liste der **Spiel-Funktionen** mit Gruppe und Stufe 1–5, Profile
  1–5 + «Eigene Auswahl». Gruppen und Beispiele:
  - *Physik & Anzeige:* Kabelphysik, Stolperfalle, Kabelfahnen/Etiketten, Tastenhinweise
  - *Betrieb:* Betrieb/Einnahmen, Tickets/Störungen, Fehlersuche, Changes, Zutritt, Brand/Vorfälle
  - *Infrastruktur:* Strom-Redundanz (A/B, USV), Thermik/Kühlung, Doppelboden, Bürotrakt
  - *Netz:* VLAN, STP, Routing, Firewall, NAT, DHCP, SSH, PoE, Telefonie (VoIP), WLAN, WLAN-Controller
  - *Gebäude:* Hausinstallationsplan/Elektriker, Etagenverteiler
  - *Gamification:* Abzeichen/XP, Rangliste, Budget
- **Wirkung:** ausgeschaltete Funktion = Shop-Artikel ausgeblendet, Konsole lehnt Befehle ab («im Profil
  ausgeschaltet»), Störungen dieser Art kommen nicht, Levels, die sie brauchen (`level.features`), sind gesperrt mit
  Hinweis. Standard = Stufe 5 (alles an) → bestehende Spielstände ändern sich nicht.
- **Allein:** Einstellungen → neuer Reiter «Funktionen» (Profil wählen, einzeln ein/aus, Export/Import als Datei wie
  leyoNET).
- **Klasse:** Admin-Board → Einstellungen der Klasse: Profil + «gesperrt»-Liste; die Lehrperson-Vorgabe geht vor (wie
  heute `stolperfalle: frei/ein/aus`, das in dieses System übergeht). Server prüft beim Nachspielen gegen das
  Klassenprofil.
- Tests `check-features.ts` (Profile, Sperren, Level-Freigabe), Server-Test.

### C3 – Büro-Erweiterung (Blender, neues GLB-Teil)

Ladebudget: `office_v1.glb` hat 5.1 MB (Ziel < 6 MB). Die Erweiterung kommt deshalb in ein **zweites GLB**
`assets/out/office_ext.glb` (eigener Task `blender/tasks/office_ext.py`), das erst beim Betreten des Bürotrakts nachlädt.
Ziel < 5 MB, < 150k Tris (zusammen mit office_v1 < 300k pro Raum-Verbund).

- **Mehr Arbeitsplätze:** Grossraumbüro 2 mit B7–B12 (eine Tischinsel im bestehenden Büro passt nicht: zwischen den
  Tischreihen bleibt nur der 2-m-Durchgang); jeder Platz bekommt einen Telefon-Platz (Slot für IP-Telefon).
- **Grundriss: Variante A – Ostflügel** (User 2026-12-09; Zeichnung `scripts/grundriss_v14.py`):

  ![Grundriss Variante A](bilder/plan_v14/grundriss_A.png)

  Gang um 8.4 m nach Osten verlängert (x 8.2…16.6, y −2.2…−0.2) mit Haupteingang am Ostende. Nordseite: Etagenverteiler
  (x 8.2…10.4, y 0…2.6) direkt an der Serverraum-Ostwand (kurze Glasfaser), Druck/Kopie (x 10.6…13.0), Büro Leitung
  (x 13.2…16.6, y 0…4, Platz L1). Südseite: Grossraumbüro 2 (x 8.2…13.4, y −8.4…−2.4, Plätze B7–B12 wie im
  Grossraumbüro) und Empfang (x 13.6…16.6, y −6.0…−2.4, Theke E1). Verworfen: Variante B (kompakt, nur Technik und
  Druck in der Westecke) – [Bild](bilder/plan_v14/grundriss_B.png).
- **Neue Räume:**
  - Einzelbüro Leitung (1 Platz, Telefon, Drucker klein)
  - Empfang mit Theke (Gäste melden sich an → Gäste-WLAN-Voucher in L32)
  - Druck-/Kopierraum (Multifunktionsdrucker, feste IP)
  - **Etagenverteiler** (kleiner Technikraum oder Nische): Wandschrank 12 HE mit Patchpanel, PoE-Switch, USV klein,
    Glasfaser-Uplink zum Serverraum (Gebäude-Trunk)
- **WLAN-Abdeckung:** Montagepunkte an der Decke (Slots `slot_ap_*`) in jedem Raum, Datendose an der Decke daneben.
- Realismus-Regeln 1–5, Ref-Vergleich (Regel 3) gegen `docs/refs/` (Büro-Referenzfotos ergänzen, nur CC0/eigene).

### C3b – Hausinstallationsplan (Elektriker beauftragen)

Heute ist die Gebäudeverkabelung fest im Level (`scenario.gebaeude: { panel, dosen }`). Neu wird sie **im Spiel
geplant und in Auftrag gegeben** – wie in echt: Die Lernenden zeichnen, der Elektriker zieht die Kabel.

- **Oberfläche «Hausinstallationsplan»** (Fenster, Grundriss von oben aus dem Manifest von office_v1/office_ext und
  room_v3): Räume, Wände, Brüstungskanäle, Bodentanks, Decke. Werkzeuge:
  - *Datendose setzen* (an Kanal/Bodentank/Wand, Doppeldose, Name automatisch B-12, E-01 …)
  - *Access-Point-Montagepunkt* (Decke, mit Datendose daneben)
  - *Kabel ziehen* Dose/AP-Punkt → Patchpanel (Serverraum oder Etagenverteiler), Port wählen; Trasse folgt Kanal bzw.
    Decke, Länge wird berechnet (max. 90 m Festverkabelung nach Norm, sonst Warnung)
  - *Glasfaser-Steigleitung* Serverraum ↔ Etagenverteiler
  - Legende, Beschriftung, Druckansicht/PDF als «Installationsplan» (Dokumentation, zählt für Abzeichen)
- **Auftrag an den Elektriker:** Plan → «Offerte» (Material + Arbeit nach leyoNET-Richtpreisen, CHF je Dose, je m
  Kabel, je AP-Punkt) → «Beauftragen» (Budget wird belastet) → Ausführung dauert einige Takte (Baustelle sichtbar:
  Leiter, offene Deckenplatte) → «Abnahme»: Messprotokoll je Leitung (Länge, Durchgang ok); Zufallsfehler möglich
  (vertauschte Etiketten, eine Leitung ohne Durchgang) → Reklamation an den Elektriker = wie in echt.
- **Kern:** Intents `install_plan` (Entwurf speichern), `install_order` (Auftrag, Kosten), `install_done` (vom Takt),
  `install_claim` (Reklamation); feste Leitungen entstehen als `trunks` mit `building: true` wie heute, Dosen-IDs
  dynamisch. Bestehende Levels mit festem `scenario.gebaeude` bleiben unverändert (Plan dort nur lesbar).
- **Level-Editor:** «Elektriker erlaubt», Budget für die Installation, vorgegebene Mindestabdeckung (z. B. «jeder
  Arbeitsplatz eine Dose, jeder Raum WLAN»).
- **APs:** In C6 werden Access-Points **nur an Montagepunkten** angebracht, die per Hausinstallationsplan existieren
  (der Elektriker montiert die Halterung und zieht das Kabel; das Gerät selbst baut man ein oder lässt es mitmontieren).
- Funktionsschalter (C2): «Hausinstallation» (Stufe 3).
- Test `check-hausplan.ts` (Plan → Offerte → Auftrag → Abnahme → Link, Längenprüfung, Reklamation, Nachspielen).

### C4 – Telefonie und PoE

- **Bausatz** (`blender/tasks/kit.py`, je < 50k Tris): IP-Telefon (Tisch), Konferenztelefon (Besprechung),
  PoE-Switch 24 Port (Frontetikett «PoE+», PoE-LED je Port), Wandschrank 12 HE (Etagenverteiler).
- **Kern-Abbildung** (`embedded-kern.js`): `ph<n>` → leyoNET `ipphone`, PoE-Switch → `switch` mit PoE-Budget
  (`poeBudget`, Standard 802.3at); Strom kommt nur über PoE (`isPowered`). Konsole: `power inline`, `show power inline`,
  `switchport voice vlan`, `mls qos trust`. Telefon an PC-Durchschleif-Port (PC hinter dem Telefon) wie in echt.
- **Spiel:** Telefon-Display zeigt «Kein Strom» / «Registriere…» / Nummer; Anruf zwischen zwei Telefonen (VoIP-Kern,
  Qualität sichtbar), PoE-LED am Switch-Port, PoE-Last im Betriebsfenster.
- **Levels:**
  - L31 «Telefone mit Strom über das Kabel» – PoE-Switch, Telefone, Budget reicht nicht für alle (Klassen wählen).
  - L32 «Voice-VLAN und QoS» – PC hinter dem Telefon, Voice-VLAN, Anruf in guter Qualität bei Last.
- Störungen/Tickets: «Telefon dunkel» (PoE am Port aus / Budget), «Gespräch abgehackt» (kein QoS).

### C5 – WLAN-Controller im leyoNET-Kern (Repo leyoNET, eigenes Release)

Arbeit im Repo `vonam-git/leyoNET` (lokal `~/leyonet`), dortige Regeln gelten (CLAUDE.md dort: `npm run release`,
i18n de/en, Hilfe, Wiki, Funktionsschalter, Normen in `docs/normen.json`, Sicherheitsprüfung).

- Neuer Gerätetyp **`wlc`** (Wireless LAN Controller): zentrale WLAN-Profile (SSID, Sicherheit, VLAN, Band), AP-Gruppen,
  Liste der verbundenen APs und Clients.
- `accesspoint` bekommt Betriebsart `standalone` (heute) | `managed` (holt die Konfiguration vom Controller).
  Beitritt per Discovery im Management-VLAN (Controller-Adresse per DHCP-Option 43 oder statisch), Tunnel nach
  CAPWAP (RFC 5415/5416, in `docs/normen.json` eintragen) – vereinfacht, aber mit echten Schritten im Ablauf
  (Discovery → Join → Configuration → Run).
- Ausfall des Controllers: APs behalten die letzte Konfiguration (lokales Switching), neue Clients je nach Modus.
- CLI am WLC (`wlan <id> <ssid>`, `show ap summary`, `show client summary`), Funktionsschalter `device.wlc` (Stufe 4),
  Hilfe, Wiki, Demo-Netz, Tests.
- Danach im DC: Submodul `vendor/leyonet` auf das neue Release heben (Kern-Tests `check-core.ts`).

### C6 – WLAN im DC

- **Bausatz:** Access-Point (Decke, Status-LED-Ring), WLAN-Controller 1 HE (Rack).
- **Kern-Abbildung:** `ap<n>` → leyoNET `accesspoint` (managed), `wc<n>` → `wlc`; APs per PoE (C4) am PoE-Switch im
  Etagenverteiler. Notebooks/Handys verbinden sich per WLAN (`WifiClient`).
- **Spiel:** AP an einem Montagepunkt aus dem Hausinstallationsplan (C3b) anbringen (selbst per E von unten oder
  den Elektriker mitmontieren lassen), Funkabdeckung als
  einblendbare Heatmap am Boden (Funktion «WLAN-Abdeckung»), WLC-Oberfläche als Fenster (SSIDs, APs, Clients).
- **Levels:**
  - L33 «Etagenverteiler» – Hausinstallationsplan: Steigleitung und Dosen der neuen Räume beim Elektriker bestellen,
    PoE-Switch im Wandschrank, Abnahme mit Messprotokoll.
  - L34 «WLAN für das Büro» – APs montieren, WLC, SSID «leyoNET-Büro» im Büro-VLAN (WPA2).
  - L35 «Gäste-WLAN» – SSID «Gäste» im Gäste-VLAN, nur Internet, Voucher am Empfang.
- Störungen/Tickets: «WLAN im Sitzungszimmer weg» (AP ohne Strom / nicht am Controller), «Gäste sehen das Büro-Netz»
  (falsches VLAN).

### C8 – Offline-Version als Desktop-App (Windows + Linux; macOS später)

Heute: Service Worker (Plan v10 P1) – Einzel-Levels laufen offline im Browser, wenn man die Seite einmal geladen hat.
Neu: eine **installierbare App**, die ohne Internet startet. Vorbild ist leyoNET (`vendor/leyonet/src-tauri`,
Workflow `desktop.yml`), das gleiche Werkzeug: **Tauri 2** (kleiner als Electron, nutzt die WebView des Systems).

- `desktop/` (eigener Ordner, nicht im Spiel-Code): `tauri.conf.json`, Rust-Hülle minimal (Fenster, kein Netz nötig),
  liefert `game/dist` inkl. `assets/out/*.glb` lokal aus (ca. 30 MB App-Inhalt + Laufzeit).
- **Windows:** NSIS-Installer (`.exe`, Startmenü, Deinstallation) und MSI (für Schulen mit Softwareverteilung).
  Die WebView2-Laufzeit ist bei Windows 10/11 vorhanden; der Installer bringt den Bootstrapper für Ausnahmen mit.
- **Linux:** `.deb` (Ubuntu/Debian) und `.AppImage` (läuft überall ohne Installation); `.rpm` optional.
- **macOS:** wartet (User-Entscheid). Braucht Apple-Signierung/Notarisierung.
- **Build:** GitHub-Workflow `desktop.yml` (Matrix `windows-latest`, `ubuntu-22.04`), läuft beim Tag `v*` und hängt die
  Installer an den Release-Entwurf. Lokal auf der VM nur der Linux-Build (Windows baut die CI).
- **Funktionsumfang offline:** alle Einzel-Levels, Sandbox, Level-Editor, Speichern als Datei bzw. im App-Speicher.
  Klasse/Team/Verbund brauchen weiterhin den Server; in der App kann man eine Server-Adresse eintragen (z. B.
  dc.leyonet.ch oder ein Schulserver), sonst bleiben diese Menüs grau.
- **Zugangscodes** (Sandbox/Demo-RZ) gelten in der App gleich wie im Web.
- **WebGL-Prüfung:** Startbildschirm meldet, wenn die WebView kein WebGL2 hat (alte Windows-Grafiktreiber).
- **Signierung Windows:** ohne Code-Signing-Zertifikat warnt SmartScreen («Unbekannter Herausgeber»). Offene Frage an den
  User: Zertifikat beschaffen oder zuerst unsigniert verteilen.
- **Updates:** zuerst manuell (neue Version installieren); automatische Updates (Tauri-Updater mit Signatur) später.
- Lizenz/Herkunft: AGPL-Quellcode-Link im «Über»-Fenster der App, Rust-Abhängigkeiten in einer Lizenzliste
  (wie leyoNET `THIRD_PARTY_RUST.md`).
- Unabhängig von C3–C6, kann jederzeit nach C2 kommen.

### C7 – Release

- Version: **2.1.0** nach C0–C2 (Ticketsystem, Profile, Theke) – sinnvoll früh, weil unabhängig von Kern-Arbeit;
  Desktop-App (C8) als **2.1.x** oder mit dem nächsten Release, sobald die Installer in der CI laufen;
  **2.2.0** nach C3, C3b, C4 (Büro-Erweiterung, Hausinstallationsplan, Telefonie/PoE); **3.0.0** nach C5–C6 (WLAN mit Controller, neues Kern-Release).
- Je Release: `npm run check`, `vite build`, `build:server`, Server-Tests, Herkunft-Prüfung, CHANGELOG, STATUS,
  PR develop → main nur mit Go des Users.

## Stand C1 (2026-12-09)

- Fenster «Ticketsystem» (`game/src/tickets.js`, `ui.openTickets`): Taste U, Ticket-Bildschirm im Servicedesk (E), Reiter
  «Tickets» am PC/Notebook (ersetzt «Helpdesk»). Ansichten Eingang/Meine/Erledigt/Alle, Kategorie-Filter, Suche,
  Detail mit Priorität, Kategorie, meldender Person, Gerät, Status, Verlauf.
- Kern: `_addTicket` setzt `prio` (P1–P4), `category`, `reporter` (Büro: «Name (Platz B2)»), `taken`, `asks`, `notes[]`;
  Intents `ticket_take`, `ticket_note` (max. 500 Zeichen, 20 Notizen, Steuerzeichen raus), `ticket_ask` (einmal je
  Ticket, Hinweis wo suchen, −CHF 30 von der Prämie). Lösen weiterhin nur durch den Kern.
- `el` liegt jetzt in `dom.js` (ui.js exportiert es weiter), damit Node-Tests Fenster-Module laden können.
- Test `check-tickets.ts`. Nicht umgesetzt (offen): «Eskalieren» an die Lehrperson, Abzeichen «Sauber dokumentiert».

## Stand C2 (2026-12-09)

- `game/src/features.js`: 29 Funktionen in 6 Gruppen (Netzwerk, Dienste, Sicherheit, Infrastruktur, Betrieb, Spiel),
  Stufen 1–5 + «eigene»; Level-Sperre über die Level-Tags (`levelMissing`), Sandbox/Demo nie gesperrt.
  Stufe 1 = L1–L3, Stufe 5 = alles (Standard, bestehende Spielstände unverändert).
- Wirkung: gesperrte Levels (Level-Liste «⊘ im Profil aus»), Zufallsstörungen nur erlaubter Arten (`FAULT_FEATURE`),
  automatische Angriffe, Hinweis-Taste, Kabelphysik, Stolperfallen, Abzeichen-Meldung allein.
- Einstellungen → Reiter «Funktionen» (Profil, Schalter, Datei `leyonet-dc-features` speichern/laden).
- Klasse: Admin-Board «Funktionen: …» + «fest»; Server `settings.features` (geprüft mit `cleanProfile` aus dem
  Kern-Bundle), `featureLocked` → `levelLocked` bei Lauf, Spielstand, Team. Nicht umgesetzt: Shop-Artikel
  ausblenden und Konsolenbefehle sperren (in Levels kaum nötig, da diese gesperrt sind; Sandbox zeigt alles).
- Tests `check-features.ts`, Server-Test in `app.test.mjs`.

## Stand C3 (2026-12-09)

- Ostfluegel als eigenes GLB `assets/out/office_ext.glb` (5.15 MB, 97'939 Tris; mit office_v1 zusammen ~204k < 300k),
  Lib `blender/lib/office_ext.py`, Task `blender/tasks/office_ext.py`, Lib-Test `blender/tasks/test_office_ext.py`.
- Raeume (Variante A): Gang Ost (G), Etagenverteiler (V), Druck/Kopie (D), Buero Leitung (L), Grossraumbuero 2 (C),
  Empfang (E). Vom Gang Ost aus Durchgaenge ohne Tuerblatt (Manifest `openings`); Glas-Haupteingang bleibt zu.
- room_v3: 4. Gang-Tuer `corridor_door_ost` in der Stirnwand (wall 'right'), room_v3.glb neu gebacken.
- 20 neue Dosen C-01..C-12, L-01..L-04, E-01/02, D-01/02 -> Kern wd29..wd48. Reihenfolge `DOSE_ORDER` ('BSKCLED')
  jetzt nur noch in kern.js, site.js importiert sie (vorher zwei Kopien -> falsche Panel-Ports, L28/L29 rot).
- 29 Plaetze: B7..B12, L1, E1 (Arbeitsplaetze), slot_phone_* (fuer C4), slot_printer_D, slot_wallrack_V (C4),
  slot_ap_* (Montagepunkte fuer C3b/C6).
- Spiel: Office laedt beide GLBs, site.js `mergeOffice`, Kollider fuer Theke/Drucktisch/Regale, Gang-Wand rechts
  mit Oeffnung, Hilfe nachgefuehrt. Tests: check-office (Ostfluegel begehbar, alle Plaetze/Dosen erreichbar),
  check-buero (48 Dosen, Ostfluegel hinten). npm run check gruen, Server-Tests 23/23.
- Referenz-Vergleich (Regel 3): docs/refs/ hat nur Serverraum-Fotos, kein Buero. Gegen uebliche Bueros:
  1. Waende leer (keine Pinnwand/Bilder/Uhr), 2. Tische ohne Bildschirme/Telefone (kommen ueber Kit/C4),
  3. Etagenverteiler leer (Wandschrank kommt mit C4). Kein Fix jetzt: 2 und 3 sind Spielinhalt der naechsten
  Etappen; 1 als Feinschliff vormerken (Buero-Ref-Foto in docs/refs/ ergaenzen).

## Stand C3b (2026-12-09)

- Logik `game/src/hausplan.js` (Richtpreise, Trassenlaenge, Offerte, deterministische Elektriker-Fehler, Messung),
  Oberflaeche `game/src/hausplan-ui.js` (Grundriss SVG, Entwurf, Offerte, Auftraege, Messprotokoll, Drucken/PDF).
- Kern (embedded-kern.js): `install_plan`, `install_order`, `install_done`, `install_claim`, `install_accept`;
  Zustand `haus` (Ziele mit Status, Panels mit belegten Ports, Entwurf, Offerte, Auftraege). Dosen-Leitungen werden
  feste Leitungen (`trunks`, building: true) wie in Plan v13 B3; AP-Punkte stehen in `haus.ap` bereit fuer C6.
- Fehler des Elektrikers (40 % je Auftrag ab 2 Leitungen, aus Szenario-ID + Auftrag, also gleich beim Nachspielen):
  Leitung ohne Durchgang (Protokoll zeigt es) oder vertauschte Etiketten (Protokoll ok, Plan zeigt «verkabelt»).
  Reklamation behebt gratis, unberechtigte kostet die Anfahrt; Abnahme nur ohne Maengel und ohne offene Reklamation.
- Der Elektriker braucht 12 s (main.js schickt `install_done`). Taste P, Notebook-Reiter «Hausplan»,
  Funktionsschalter `infra.hausplan` (Stufe 3). Neue Sandbox «SBB – Büro und Hausinstallation» (scenario.elektriker).
  Levels mit vorgegebener Verkabelung (L28–L30): Plan nur lesbar.
- Test `check-hausplan.ts` (in npm run check). npm run check 887 OK, Server 23/23.
- Abweichungen vom Plan, offen: Dosen nur an den Positionen, die im GLB schon sitzen (kein freies Setzen);
  Baustelle (Leiter, offene Deckenplatte) nicht sichtbar; Level-Editor-Schalter «Elektriker erlaubt» und
  Mindestabdeckung fehlen noch; Installationsplan zaehlt noch fuer kein Abzeichen; Glasfaser-Steigleitung kommt mit
  dem Wandschrank im Etagenverteiler (C4).

## Regeln, die zu beachten sind

- Polycount: Geräte < 50k Tris, Raum-Verbund < 300k; Erstaufruf < 25 MB (Büro-GLBs laden nach).
- Kit-Export ohne join/palette/instance (LED-Nodes `<geraet>_led_p<nn>` müssen bleiben).
- Neue Kern-Funktionen nur im leyoNET-Repo, nie im Submodul `vendor/leyonet` direkt ändern.
- Arbeitsblätter zu neuen Levels bleiben lokal (nicht im Repo).

## Offene Fragen (vor der jeweiligen Etappe klären)

1. ~~C3: Lage der neuen Räume~~ → Variante A Ostflügel (User 2026-12-09).
2. C5: Soll der WLC in leyoNET zusätzlich als Cloud-Controller-Variante (ohne Rack-Gerät) kommen?
3. C3b: Sollen Stromleitungen (Steckdosen, Sicherungen) auch in den Plan, oder nur Daten (Dosen, APs, Glasfaser)?
   Vorschlag: zuerst nur Daten; Strom im Büro ist heute nicht simuliert.
4. ~~C8: Zertifikat oder unsigniert?~~ → zuerst unsigniert (User 2026-12-09).
5. C1: Soll die Lehrperson Tickets auch selbst schreiben können (freier Text an eine Person/Klasse)?

## Stand C4 (2026-12-09)

- Bausatz (kit.glb, 22 Vorlagen): `kit_poeswitch` (24 Ports, gelbe Blende, 65 W oder 370 W je Shop-Artikel),
  `kit_ipphone` (3.0k Tris), `kit_confphone` (3.3k Tris), `kit_wallrack` (12 HE, Glastuer, im Etagenverteiler Ost).
  Telefon-Plaetze `slot_phone_<Platz>` neben jedem Arbeitsplatz, `slot_conf_K` im Besprechungsraum.
- Kern (embedded-kern.js): PoE ueber `setPoe`/`setPoeClass` (Tischtelefon Klasse 2 = 7 W, Konferenz Klasse 3 = 15.4 W),
  Intents `phone_voip`, `server_sip`, `phone_call` (5 s, optional mit Last aus `scenario.last`), `qos`, `port_rate`
  (nur im Level-Aufbau). Konsole: `mls qos`, `no mls qos`, `mls qos trust dscp|cos`, `no mls qos trust`, `show mls qos`
  (vom DC abgefangen, der Kern hat dafuer keine CLI).
- Oberflaeche: Telefon-Fenster (E auf das Display: Rufnummer, Anlage, Waehlen, Qualitaet/Verlust/Laufzeit/Jitter,
  Reiter Netzwerk), Display im Raum zeigt Nummer/Anmeldung/IP, Server-Reiter «Telefonanlage» mit Anmeldungen.
- Levels L31 «Telefone mit Strom über das Kabel» (65-W-Switch, Budget, `power inline never`, Telefonanlage)
  und L32 «Sprache vor Daten: QoS» (1-Mbit/s-Engpass am Router, Backup-Download, `mls qos`). Funktionsschalter
  `svc.telefonie` (Stufe 3), Hilfe-Eintrag.
- Abweichungen vom Plan (Kern-Grenzen, leyoNET 1.15): kein Voice-VLAN (`switchport voice vlan`) und kein PC-Durchschleifen
  am Telefon (eine Schnittstelle) - das Telefon bekommt deshalb eine eigene Dosen-Buchse; keine PoE-LEDs je Port am
  Switch-Modell. Offen: Tickets «Telefon dunkel» / «Gespräch abgehackt» (folgen mit C6).

## Stand C6 (2026-12-09)

- leyoNET-Kern auf v1.16.0 (WLAN-Controller, C5 erledigt); alle Tests gruen, Kern-Code unveraendert.
- Bausatz: `kit_ap` (Decken-Access-Point, 2.9k Tris, LED-Ring `_led_pwr`, RJ45 seitlich), `kit_wlc` (WLAN-Controller 1 HE,
  MGMT + P2-P4); kit.glb 10.5 MB. Lib-Test `blender/tasks/test_c6_kit.py`.
- Kern (embedded-kern.js): `ap<n>` = leyoNET `accesspoint` (managed, PoE), `wc<n>` = `wlc`. AP nur an Montagepunkten mit Kabel
  (`haus.ap` vom Elektriker oder `scenario.gebaeude.ap: { B: 21 }`), feste Leitung AP -> Panel-Port. Funkmodell `game/src/wlan.js`
  (Entfernung + Waende); das DC waehlt den staerksten AP und legt die Funkverbindung im Kern an, Kabel hat Vorrang.
  Intents `wifi`, `wlc_config`, `wifi_aps` (lesen); Zieltypen `haus`, `ap`, `wlan`; Konsole des Controllers ueber die KVM.
- Oberflaeche: Fenster WLAN-Controller (Netzwerk, WLANs, Access Points, Clients), Access-Point-Status (E von unten),
  Reiter «WLAN» am Notebook, Heatmap «WLAN-Abdeckung» (Taste V, `coverage.js`), Hausplan auch mit dem Panel im Wandschrank.
- Levels L33 «Etagenverteiler» (Elektriker, Wandschrank, PoE), L34 «WLAN für das Büro» (APs, WLC, Option 43, SSID),
  L35 «Gäste-WLAN» (VLAN 30, Trunk zum AP). Funktionsschalter `infra.wlan` (Stufe 3), Hilfe, Test `check-wlan.ts`.
- Abweichungen: Steigleitung (Glasfaser) im Hausplan noch nicht; Voucher am Empfang = fester WPA2-Schluessel;
  die Zugriffsliste fuer Gaeste liegt seit dem Kern-Stand cd86687 am Router (ETH2 eingehend).

## Stand C6b (2026-12-09)

- Handy `hd1` (Kern: WLAN-Client wie ein Notebook, DHCP) in allen Buero-Levels, Taste O: Reiter WLAN (mit Roaming-Liste),
  Abdeckung, Tickets, Browser. Der Standort folgt dem Spieler (`handy_move`, nur lokal: nicht im Spielstand, nicht nachgespielt,
  aendert keine Ziele). Roaming mit Hysterese (`WLAN.roam` 35 %, `WLAN.hyst` 12 Punkte), Hinweis beim Wechsel.
- WLAN-Controller: Reiter «Abdeckung» = Grundriss mit Heatmap, APs und Clients samt Zuordnung (`coveragePlan` in coverage.js).

## Stand C6 Rest (2026-12-09)

- Vier neue Stoerungen im Kern (embedded-kern.js, Ticket, Rueckfrage, Admin-Menue, Funktionsschalter):
  `poe_phone` «Telefon dunkel» (PoE am Switch-Port aus, Meldung von der Person am Platz; geloest mit «power inline auto»),
  `voice_qos` «Gespräch abgehackt» (DSCP-Vertrauen weg; «mls qos trust dscp»), `ap_down` «WLAN weg» (AP ohne PoE, Text nennt
  den Raum, z. B. Sitzungszimmer), `guest_vlan` «Gäste sehen das Büro-Netz» (Gaeste-SSID im Buero-VLAN; VLAN am WLC zurueck).
  Kommen nur, wenn es Telefone, QoS, APs bzw. ein Gaeste-WLAN gibt. Test `check-stoerungen-c6.ts`.
- Release-Entscheid (User 2026-12-09): naechstes Release ist **2.1.0** (statt 2.1/2.2/3.0 einzeln), danach C8 und die kleinen Punkte.
  Release-Vorbereitung 2.1.0 erledigt (C7), PR develop -> main offen.

## Stand C8 (2026-12-09)

- `desktop/` (Tauri 2, Rust 1.100 auf der VM): Linux-Build lokal gruen (`.deb` 31 MB, `.AppImage` 113 MB), App startet im xvfb und zeigt
  den Raum aus den lokalen Dateien. Windows (NSIS, MSI) baut `.github/workflows/desktop.yml`, haengt die Installer beim Tag an den Entwurf.
- Spiel: `desktop.js` (App erkennen, Server-Adresse unter Einstellungen → Server, WebGL2-Pruefung), Server: CORS nur fuer die App-Urspruenge,
  nie /api/admin (Server-Test). Rust-Lizenzen `THIRD_PARTY_RUST.md` (cargo-about), Version in check-version. Doku `docs/DESKTOP.md`.
- Offen: Reiter «Server» in der App von Hand pruefen (im xvfb kein Klick-Werkzeug); erster CI-Lauf fuer Windows; Lizenzliste der
  Rust-Pakete im «Über»-Fenster verlinken (liegt heute nur im Installer).

## Offene Punkte (Stand 2026-12-09)

- Router-ACL: erledigt (Kern auf leyoNET develop cd86687, L35 mit «ip access-group GAESTE in» am Router ETH2). Offen: Submodul auf das Tag v1.17.0 heben, sobald es erscheint.
- Hausplan: ~~Glasfaser-Steigleitung~~ erledigt (2026-12-09): `kit_lwlpanel` (1 HE, 12 LC-Duplex, Kern 'pp', Ports Klasse sfp),
  Shop «LWL-Panel», Plan-Zeile «Steigleitung» LWL-Panel <-> LWL-Panel (anderer Standort, 1-12 Fasern, OM3 bis 300 m, Spleisse + OTDR),
  Elektriker zieht sie als Gebaeude-Trunk (Faser n = Port n). Test in check-hausplan.ts.
  ~~Level-Editor-Schalter~~ erledigt: «Elektriker erlaubt» (scenario.elektriker) im Abschnitt Buerotrakt, neue Ziel-Art
  `abdeckung` { raeume, min_signal, anteil } (1-m-Raster, Signal des besten AP mit SSID; Kern kennt die Buero-Raeume ueber
  siteManifest().office.rooms), Pruefung in levelcheck.
  ~~Baustellen-Darstellung~~ erledigt: `kit_baustelle` (Alu-Stehleiter 5 Stufen + offene Deckenplatte, 2.1k Tris), `game/src/baustelle.js`
  stellt je offenem Auftrag eine Leiter beim ersten Ziel auf (Dose 0.7 m vor der Wand, AP darunter, Steigleitung am Panel).
  Test `check-baustelle.ts`. Offen: freie Dosen-Platzierung.
- ~~Easteregg Papierkorb~~ erledigt (2026-12-09): `kit_papierkorb` (1.5k Tris, Kunststoff schwarz, Rollrand) und `kit_papierkugel`
  (~350 Tris, verknittertes Ikosaeder) im Bausatz, Lib-Test `blender/tasks/test_papierkorb.py`. Spiel `game/src/papierkorb.js`:
  Korb an der Rueckwand des Grossraumbueros, 5 Kugeln verstreut; E aufheben, E/Klick werfen (Bogen), Q fallen lassen; Treffer,
  Serie und Rekord (nur lokal, nicht im Kern/Spielstand). Test `check-papierkorb.ts`.
- **Werbevideo (User 2026-12-09):** neues Werbevideo für die Website leyonet.ch (Büro, Telefonie, WLAN, Hausplan zeigen).

