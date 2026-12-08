# Plan v13 – Bürokomplex hinter dem Gang (Entwurf 2026-12-08)

Auslöser (User 2026-12-08): «dahinter ist ein Gang … dort ist dann später ein Bürokomplex mit Büro und Arbeitsplätzen,
Servicedesk und alles». Der Gang mit drei geschlossenen Türen (Servicedesk, Büros, Besprechung) steht seit 1.9.0
(Plan v12). Dieser Plan beschreibt, was hinter den Türen entsteht, wie es technisch eingebunden wird und in welchen
Etappen es kommt. **Status: Entwurf, Entscheidungen unten offen.**

## Ziel

Das Rechenzentrum bekommt «Kundschaft»: ein kleines Unternehmen mit Büros, Arbeitsplätzen, Servicedesk und
Besprechungsraum. Was die Lernenden im Serverraum bauen, wird am Arbeitsplatz sichtbar und prüfbar – vom Patchfeld bis
zum PC am Schreibtisch, und im Servicedesk kommen die Meldungen der Mitarbeitenden an. Das passt zu Konzept Kap. 1
(Einkauf → Einbau → Verdrahtung → Konfiguration → Betrieb) und schliesst die Lücke «Endgeräte und Support».

## Räume (Grundriss)

Koordinaten wie room_v3 (Blender, Meter; Gang y −2.2…−0.2, x 0…8, Gangwand bei y −2.2).

| Raum | Lage | Grösse | Inhalt |
|---|---|---|---|
| Grossraumbüro | hinter Tür «Büros» (x 2.6), x 0…5.2, y −8.4…−2.4 | 5.2 × 6 m | 6 Arbeitsplätze (Tisch, Stuhl, PC/Notebook, Bildschirm, Telefon), Bodentanks bzw. Wanddosen, Drucker, Fenster nach aussen |
| Servicedesk | hinter Tür «Servicedesk» (x 6.7), x 5.4…8, y −6.4…−2.4 | 2.6 × 4 m | Theke mit 2 Support-Plätzen, Ticket-Bildschirm an der Wand, Ersatzteilregal, Etagenverteiler (kleiner Wandschrank 12 HE) |
| Besprechung | hinter Tür «Besprechung» (Gang links), x −4.2…0, y −5.2…−0.2 | 4.2 × 5 m | Tisch für 8, Bildschirm/Beamer, Konferenztelefon, Bodendose im Tisch, Fenster |
| (Teeküche, optional) | x 5.4…8, y −8.4…−6.6 | 2.6 × 1.8 m | Atmosphäre, kein Netz |

Fenster nach aussen zeigen die Wiese (Aussenwelt deckt 400 m Radius ab, Tageslauf gilt auch dort).

## Netz-Idee (was die Lernenden tun)

- **Horizontale Verkabelung:** Jede Datendose im Büro hat eine Nummer und endet auf einem Patchpanel im
  Etagenverteiler (Servicedesk) oder im Serverraum. Das Spiel kennt das Prinzip schon von der Tischdose
  (`kit_table_outlet`, `desk_patch`/`desk_unpatch`): erweitert auf viele Dosen mit Plan an der Wand.
- **Access-Switch** im Etagenverteiler, Uplink in den Serverraum (Trunk über die Gitterrinne, gibt es schon).
- **VLANs je Bereich:** Büro, Servicedesk/IT, Besprechung/Gäste – mit Routing und Firewall-Regeln aus den bestehenden
  Levels (L4, L5, L7).
- **DHCP** für die Arbeitsplätze (Kern kann DHCP), Drucker mit fester Adresse.
- **Servicedesk-Tickets:** Mitarbeitende melden Störungen («kein Netz am Platz 3», «Drucker druckt nicht»,
  «Gast-WLAN»), die Lernenden suchen den Fehler vom Arbeitsplatz zurück bis ins Rack. Baut auf dem Ticketsystem aus
  L12 (Betrieb) auf.

## Neue Levels (Vorschlag)

| Level | Titel (Arbeitstitel) | Lernziel |
|---|---|---|
| L28 | Arbeitsplätze anschliessen | Dosen patchen, Access-Switch, Uplink, DHCP, Ping vom PC ins Rechenzentrum |
| L29 | Servicedesk: erste Hilfe | Tickets der Mitarbeitenden lösen (falsche Dose, Port im falschen VLAN, Kabel defekt) |
| L30 | Besprechung und Gäste | Gäste-VLAN, nur Internet, kein Zugriff aufs Büro (Firewall/ACL) |
| (später) | Telefonie und PoE | VoIP-Telefone mit Strom über das Netzkabel, Voice-VLAN – **braucht Kern-Erweiterung** |
| (später) | WLAN | Access-Points, SSIDs je VLAN – **braucht Kern-Erweiterung** |

## Technik

- **Eigenes GLB** `assets/out/office_v1.glb` (eigener Blender-Task `blender/tasks/office_v1.py`, Lightmaps je Raum),
  nicht im Raum-GLB: Ladebudget (Konzept Kap. 10, Erstaufruf < 25 MB) und Polycount (max 300k pro Raum) bleiben
  eingehalten. Ziel < 6 MB, < 150k Tris.
- **Nachladen:** Das Büro-GLB lädt im Hintergrund nach dem Levelstart (oder spätestens beim Öffnen einer Gang-Tür);
  bis dahin bleiben die Türen zu. Levels ohne Büro-Inhalt brauchen es nicht.
- **Türen:** Die drei Gang-Türen bekommen dasselbe Scharnier-Prinzip wie die Serverraum-Tür (gang.js,
  `corridor.doors` im Manifest). Kollider und begehbare Flächen kommen aus einem `office`-Manifest.
- **Arbeitsplätze:** PCs/Notebooks sind Kern-Geräte (`pc`), Dosen sind Slots wie `slot_fix_outlet`. Der Kern bleibt
  die einzige Wahrheit (Konzept Kap. 1): Dose ↔ Panel-Port ist eine feste, im Level definierte Verbindung, gepatcht
  wird am Panel.
- **Mitarbeitende:** zuerst ohne Figuren (Namensschild am Platz, Ticket nennt Name und Platz). Figuren (Mixamo,
  sitzend) erst später – Polycount und Ladezeit.
- **Assets nach CLAUDE.md:** Bevel, nur ambientCG/Poly-Haven-Sets (Teppich, Holz, Akustikdecke – neue Sets im
  Herkunftsregister), Referenzfotos `docs/refs/office_*` für den Realismus-Check, Kabel mit Durchhang.
- **Minikarte:** zeigt Serverraum, Gang und Büros (heute nur Serverraum).

## Etappen

| Etappe | Inhalt | Ergebnis |
|---|---|---|
| B1 | Räume bauen (Blender): Schale, Fenster, Möbel, Etagenverteiler, Dosen; Renders + Referenzvergleich | office_v1.glb, begehbar, noch ohne Netz |
| B2 | Spiel: Nachladen, Türen öffnen, Kollision, Minikarte, Licht (gebacken + Aussenfenster) | Büros im Spiel begehbar |
| B3 | Netz: Dosen ↔ Panel, Access-Switch, PCs als Kern-Geräte, Prüfungen | Grundlage für L28 |
| B4 | Levels L28–L30, Servicedesk-Tickets, Hilfe, Arbeitsblätter (lokal) | spielbar |
| B5 | Abschluss: Tests, Changelog, Release | Release 2.0.0 (grosser Schritt) |

Später, eigener Plan: Telefonie/PoE und WLAN (Erweiterung im leyoNET-Kern, Submodul `vendor/leyonet`).

## Offene Entscheidungen

1. **Umfang erster Schritt:** alle drei Räume auf einmal oder zuerst nur Grossraumbüro + Servicedesk?
2. **Arbeitsplätze:** Desktop-PC mit Bildschirm oder Notebook mit Dockingstation (Notebook gibt es schon im Bausatz)?
3. **Verkabelung im Büro:** Wanddosen an der Wand oder Bodentanks im Doppelboden (passt zum Serverraum, aufwendiger)?
4. **Etagenverteiler:** eigener kleiner Schrank im Servicedesk oder alles direkt in den Serverraum?
5. **Figuren:** Mitarbeitende als sitzende Figuren schon in B1/B2 oder erst später?
6. **Version:** grosser Sprung auf 2.0.0 oder weiter 1.x?
