# Status - Stand 2026-12-24 (Release 2.3.1)

## Offene Aufgaben (User 2026-12-16, nach dem HD-Test auf Windows; frühestens nächste Woche)

- [~] HD ruckelt auf Windows (F0 2026-12-22: 42 -> 54 FPS beim Gehen auf Intel HD P530; F0b: Hänger behoben bis auf seltene GPU-Staus, siehe docs/PERFORMANCE.md; Test auf dem Notebook des Users offen): Grafik stimmt, aber beim Bewegen schwankt die Anzeige zwischen 20 und 60 FPS, dazu ab und zu Stocken.
      Ursache offen. Zuerst messen: Grafikkarte erfragen, Vergleich mit «Hoch»; Verdacht: Umschalten der automatischen Auflösung,
      Hochladen der Texturen/Shader beim ersten Blick, Zeichenaufrufe (HD 267, Web 146)
- [x] Papierkorb steht in einem Möbel (Büro): Platz korrigieren, Test auf Überschneidung mit Möbeln ergänzen
      (2026-12-23: Korb stand im Sideboard, Kugel 0 unter einem Stuhl, Kugeln lagen mm-tief im Boden/Tisch. Korb neben das Sideboard,
      Kugel 0 vor den Stuhl, Höhe aus der echten Hülle. scripts/ueberlappung.mjs prüft Korb und Kugeln mit: 0 Treffer)
- [x] Netzwerkschrank an der Wand (Wandschrank 12 HE, Etagenverteiler): Tür soll sich schliessen lassen
      (2026-12-23: E auf die Glastür öffnet/schliesst, game/src/wandschrank.js; zu verdeckt sie die Ports; startet offen wie bisher;
      kein Kern-Zustand, da kein Zutrittssystem im Verteiler. Test scripts/check-wandschrank.ts)
- [x] Desktop-App: Möglichkeit zum Beenden (z. B. «Spiel beenden» im Menü, Rückfrage bei ungespeichertem Stand). Die Tauri-Hülle hat
      heute keine Rechte (capabilities leer), dafür braucht es das Recht zum Schliessen des Fensters
      (2026-12-23: Menü «Spiel beenden» nur in der App; Rückfrage mit Anzahl ungespeicherter Schritte (Zuerst speichern / Ohne
      Speichern beenden / Zurück). Schliessen über eigenen Tauri-Befehl `beenden` (app.exit) - capabilities bleiben leer.
      Nebenbei: nms_status fehlte in READ_ONLY von classroom.js und landete in jedem Spielstand. Rust nur typgeprüft)
- [x] GitHub-Actions-Minuten sparen (User 2026-12-21/22). Gemessen Dezember bis 22.: ca. 940 abgerechnete Minuten in privaten Repos,
      davon Deep-Check 735 (anderes Projekt), leyoNET-DC-hd 81, leyoNET-DC-archiv 22. leyoNET-DC selbst ist oeffentlich = kostenlos,
      darum dort KEINE Prueflaeufe gestrichen (paths-ignore wuerde zudem den Pflicht-Check im PR blockieren).
      Umgesetzt: desktop-hd.yml (privat) Cache fuer LFS-Dateien und cargo-about, neuer Start bricht alten ab; desktop.yml Cache cargo-about;
      im Archiv-Repo die taeglichen Bots leyoNET-Sync (scheiterte taeglich) und Herkunft abgeschaltet (gh workflow enable stellt sie wieder her)

- 2026-12-24 Mittag: 2.3.0 veroeffentlicht, HD-Desktop gebaut. User: «installiert immer 2.2» -> Ursache Service Worker in der
  App (WebView2 erreicht die eingebetteten Dateien aus dem SW nicht, lieferte den Cache des ersten Starts). Fix 2.3.1: in der
  App kein SW, Spiel meldet alten ab, App loescht beim Start EBWebView/Default/Service Worker (Spielstaende bleiben).
  Release 2.3.1 auf Auftrag des Users. Werbefilme neu (Geraete im Rack, Schnitt auf die Musik) + Handy-Trailer hochkant.
- 2026-12-24 Auftrag «8 bis 11, GitHub aufraeumen, Release vorbereiten» (Sprachen P3 weggelassen, nur notiert):
  BLE-Sensor kit_sensor (Web + HD-Bausatz, Sensorplatz Pult/Besprechung, ble read/list/notify, Level 48, check-ble.ts);
  HD-Buero war schon fertig (HD-Repo 61d3fe1); HD-Umgebungsverdeckung GTAO (game/src/ssao.js, Einstellung «Umgebungsverdeckung (HD)»,
  in VR aus, schaltet sich bei < 40 FPS fuer die Sitzung ab; doppelseitiges Ersatz-Material gegen durchscheinenden Doppelboden);
  freie Dosen-Platzierung (Hausplan «Dose setzen», install_dose/install_dose_remove, Kanalwaende aus den festen Dosen, Bausatz
  kit_outlet_frame Web+HD, Level 49, check-dosen.ts); show environment; Bugfix reduceState (haus/lastLoad fielen bei jedem Delta weg).
  Werbevideo: HD-Film mit GTAO neu aufgenommen (lokal ~/KI_Workspace/leyonet-dc/werbung/v2/film, alte Fassung in alt-2026-12-23/).
  GitHub: Bot-Branches bot/leyonet-0d98413 und bot/leyonet-312605d geloescht, PR #33 geschlossen (Kern auf develop neuer) - nur develop + main.
  Release 2.3.0 vorbereitet (Version ueberall, CHANGELOG datiert), PR develop -> main offen. Merge, Tag v2.3.0, Release und Plesk: User.
  Offen: Sprachen P3 (weggelassen), Windows-Installer (nicht bauen), Tests auf Geraeten des Users (HD-Ruckeln Windows, VR).
- 2026-12-23/24 Nachtsitzung (selbstaendig, User-Auftrag «alles optimieren, Kern nachziehen, neue Funktionen»):
  Kern 00c4ef6 -> 479580a (leyoNET 1.23/1.24), Tablet und Handy als echtes Smartphone. Neu im Spiel, je mit Level, Test (npm run check),
  Hilfe, Hinweisen und Browser-Kontrolle (Bilder blender/render/{https,wlan,bluetooth,doh}/):
  L42 HTTPS mit eigener CA (Server-Reiter «Zertifikate»: CA, ausstellen/installieren, widerrufen; Notebook-Reiter «Zertifikate» = Trust Store;
  Schloss/Warnung im Browser; check-https.ts) - L43 WPA3-Enterprise mit RADIUS (Controller: Sicherheit, RADIUS-IP, Gaeste-Isolation;
  Notebook: Benutzer + Passwort; check-wlan-enterprise.ts) - L44 Bluetooth (Reiter «Bluetooth»: koppeln mit PIN, drucken/Datei senden
  ohne Netz, Reichweite ~7 m; eigener Funk-Anschluss ab Index 1, Anschluss 0 bleibt Kabel/WLAN; check-bluetooth.ts) - L45 DoH/DoT
  (DNS-Reiter, Terminal nslookup/doh/dot ueber host_cmd = nur lesen; check-doh.ts). Kern-Eigenheiten: DoH ohne Zertifikat =
  opportunistisch verschluesselt; Name im Zertifikat wird nur geprueft, wenn der Server per Name angesprochen wird.
  Nebenbei: team.js READ_ONLY um nms_status/host_cmd ergaenzt. Bundle (2 MB, 623 kB gzip) bewusst nicht aufgeteilt (GLBs dominieren).
  Danach: L46 Reverse Proxy (Server-Reiter, Regeln Host/Pfad, TLS-Terminierung; check-proxy.ts); LLDP-Netzkarte auf dem Wandbildschirm
  (erkannt gruen, Luecke orange; check-nms.ts zeichnet die Wand mit Attrappe - fing einen TDZ-Fehler, den nur der Browser zeigte);
  Funktionsschalter sec.pki (Stufe 4) und net.bluetooth (Stufe 3) blenden die neuen Reiter aus.
  Router-Fenster (User 2026-12-24): Router/Firewall im Rack anvisieren + benutzen = Weboberflaeche (Uebersicht, VPN-Einwahl IKEv2);
  Notebook-Reiter «VPN»; Ziel-Art vpn; L47 (Notebook am ONT-LAN2 = «unterwegs»); check-ravpn.ts. Reiter nur mit Funktion net.vpn.
  OFFEN (Entscheid User): BLE-Sensor (neues Asset im Web- UND HD-Bausatz noetig).

- 2026-12-16: H2 fertig: Grafikstufe «HD» (nur mit HD-Paket), HD-Bausatz (35 Vorlagen, 34.7 MB), feine Kabel und Stecker, Test check-hd.mjs.
  HD-Grenzen bestaetigt (User). App mit HD wird im PRIVATEN Repo gebaut (desktop-hd.yml), nie im oeffentlichen (Artefakte waeren oeffentlich).
  FEHLER in v2.2.0 (Linux-App, WebKitGTK): Texturen schwarz/weiss, weil ASTC gemeldet, aber falsch dargestellt wird. Behoben (main.js: BC7 vor ASTC),
  kommt mit v2.2.1 (PR offen, User merged und taggt). LFS-Hooks im HD-Repo hatten nach dem Umzug kein Ausfuehrrecht -> GLBs fehlten auf GitHub (nachgeladen).
  OFFEN: Test auf Windows (User), danach Tauri und Verteilung entscheiden; Schatten/SSAO; Buero in HD.
  Nach dem Umzug: desktop/src-tauri/target ist unbrauchbar (Ausfuehrrechte fehlen) -> loeschen oder CARGO_TARGET_DIR setzen; xvfb fehlt.

- 2026-12-16: H1 HD-Testraum gebaut und gemessen (docs/PLAN_V15.md «Ergebnis H1»): 88 MB, 46 FPS auf Intel P530 (Web 60), Nodes/Manifest gleich.
  Lohnt sich vor allem bei Geraeten, weniger beim Raum. Ansehen: Dev-Server mit `?hd=1`.
  WERKZEUGE nach dem Umzug: Blender = `/snap/bin/blender` (offiziell, 5.3.1). Das Ubuntu-Paket `blender` 5.0.1 hat weder numpy noch
  OpenImageDenoise: Lightmaps blieben verrauscht, bake.py bricht dort jetzt ab. KTX-Software 4.4.2 neu in ~/.local/opt.
  ~~ACHTUNG Web-Neubau room_v3: `cable_trays` 68 712 Tris (Grenze 50k)~~ erledigt 2026-12-23: Gitterrinne aus Rundraht (8 Seiten,
  glatt, ohne Endkappen; Fase nur an Konsolen/Stangen, room.bevel angle=50 Grad) -> 18 436 Tris (test_cable_trays.py). room_v3.glb
  neu gebaut 2026-12-24 (191 380 Tris, 0 Ueberlappungen, 13.6 MB, SSIM web 0.862 wie vorher).
  Polycount aller Raeume mit Blender 5.3.1 (nur Aufbau, ohne Lightmaps): room_v3 191 380, office_v1 272 875, office_ext 267 686 - alle < 300k.
  OFFEN: Entscheide v15 (HD-Grenzen, Tauri auf Windows messen, Verteilung), H2, loesungen.json auf dem Server. (PR #28 gemergt, v2.2.0 getaggt.)

- 2026-12-15: Web-Umbau auf develop (User-Liste): Buerotrakt + L28-L35/SBB nur Desktop-App (`BUERO_OFFEN` in desktop.js, im Dev-Server
  `?buero=1`), Bauzaun vor den Gang-Tueren, Ladeanzeige mit Restzeit, Esc/B schliessen, Schriftzug kleiner/farbig, Anleitung + Kaufliste +
  Hinweise (anleitung.js, Tasten F und G), Geld-Taste Alt+Shift+G (Absicht `cash`, Server ignoriert sie), Verbund-Modi bauen/fertig/fehler
  (docs/VERBUND.md). Neuer Test scripts/check-anleitung.ts.
  ABWEICHUNG von CLAUDE.md «kein Level darf etwas voraussetzen, das nur in HD geht»: Buero-Levels setzen jetzt die Desktop-App voraus (User).
  Danach (gleicher Tag): Performance-Messrunde (docs/PERFORMANCE.md; Intel P530 Full HD 30 -> 56 FPS), Download-Fenster, Schriftzug warm +
  Nachtleuchten. PR #27 gemergt ohne Versionssprung, PR #28 = Release 2.2.0 (User merged, danach Tag v2.2.0).
  Abend: Anleitungen L6-L11, Fehlersuche allein ueben (uebung.js, ohne Wertung, nicht speicherbar), Anzahl/Arten der Fehler je Verbundaufgabe
  (`c.verbund.fehler`), Hinweise + offenes Ziel im Lebenszeichen (nur Arbeitsspeicher, Admin-Board), Raum vor Bausatz laden
  (main.js loadKit/kitReady, `room.bereit`), HD-Schalter `?hd=1` (hd.js, nur Dev-Server).
  OFFEN: loesungen.json auf dem Server pruefen (sonst ist «Fehlersuche» gesperrt), Entscheid Repo privat, PR develop -> main (User),
  danach Performance-Messrunde und H1.

- 2026-12-10 Mittag: Release 2.1.0 veroeffentlicht (Tag v2.1.0 auf ad7429b = PR #26, mit Boden-Fix und Verbund-Fix).
  GitHub-Release mit Web/Server/Quelltext und Desktop-Installern (Windows exe/msi, Linux deb/AppImage; von Hand
  angehaengt, desktop.yml fand die Unterordner der Artefakte nicht -> gefixt cdc1c28). Leerer Doppel-Release geloescht.
  Bot-PR #24 (Kern ab213af, inhaltlich = cd86687) nach develop gemergt. Verbund-Pruefung: Cache-Schluessel mit Lauf
  des Partners (6db0aca, CI-Test war wacklig).
  OFFEN: privates Repo leyoNET-DC-hd, H1 HD-Testraum (nach Go), Entscheide v15, freie Dosen-Platzierung, Werbevideo,
  Sichttest Papierkorb/LWL-Panel/Leiter/Boden Ostfluegel, Reiter «Server» in der Desktop-App, alter Entwurf v1.4.0.
  Nachtrag: privates Repo leyoNET-DC-hd angelegt (User), Grundstruktur gepusht, lokal /home/kiadmin/leyonet-dc-hd mit
  Symlinks assets/hd + blender/tasks_hd. git-lfs installiert (inkl. Hooks im HD-Repo).
  NAECHSTE WOCHE (ab 2026-12-14): 1. Performance - Spiel stockt spuerbar (User), Messrunde FPS je Raum + Profiler,
  Basiswerte Web; 2. danach H1 HD-Testraum.

- 2026-12-10: Bugfix Boden flackert im Ostfluegel (User): Terrassen-Pflaster (room_v3 build_outside) lag auf Hoehe 0 unter
  Gang Ost, Etagenverteiler, Druck/Kopie, Leitung und am Rand der Besprechung -> Z-Fighting. Pflaster spart beide
  Fluegel aus. Dazu: Fensterbank 6 mm hoeher (Oberkante fiel mit dem Bruestungskanal zusammen), Sockelleisten enden an den
  Zargen. Gefunden mit einem Koplanar-Pruefer ueber die Raw-GLBs. room_v3, office_v1, office_ext neu gebaut.
  Plan v15 (docs/PLAN_V15.md): eine Codebasis, HD als Grafik-Update der Desktop-App, HD-Assets im privaten Repo;
  Regeln in CLAUDE.md «HD-Stufe».
  OFFEN: Tag v2.1.0 (User), Bot-PR #24 (Kern ab213af) pruefen, **H1 HD-Testraum (nach Go)**, privates Repo
  leyoNET-DC-hd anlegen (User), Entscheide v15 (Tauri/Electron, Verteilung), freie Dosen-Platzierung, Werbevideo,
  Sichttest Papierkorb/LWL-Panel/Leiter, Reiter «Server» in der Desktop-App.

- 2026-12-09 Abend: PR #25 (Release 2.1.0) auf main gemergt (547347f), CI auf main laeuft (Deploy-Pull dc.leyonet.ch).
  NAECHSTE SITZUNG ZUERST: Tag v2.1.0 auf main setzen und pushen (User) -> release.yml + desktop.yml legen den Entwurf an,
  User veroeffentlicht von Hand. Danach offen: freie Dosen-Platzierung (grosser Umbau, nach Go), Werbevideo leyonet.ch,
  kurzer Sichttest im Spiel (Papierkorb, LWL-Panel, Leiter), Reiter «Server» in der Desktop-App von Hand pruefen.

- 2026-12-09: C8 Desktop-App (desktop/, Tauri 2): Linux-Build lokal gruen und gestartet, Windows ueber .github/workflows/desktop.yml. Server-Adresse in der App (Einstellungen → Server), CORS fuer die App am Server. Doku docs/DESKTOP.md.

- 2026-12-09: Release 2.1.0 vorbereitet (Version, CHANGELOG, Herkunft: office_ext im Register). npm run check 981 OK, vite build, build:server, Server-Tests 21/21, Herkunft in Ordnung. Kern: leyoNET develop cd86687 (noch kein Tag v1.17.0). PR develop -> main wartet auf das Go des Users.

- 2026-12-09: Plan v14 (docs/PLAN_V14.md): Ticketsystem, Funktionsprofile, Buero-Erweiterung, Hausinstallationsplan, Telefonie/PoE, WLAN mit Controller (leyoNET-Kern), Desktop-App Windows/Linux. Erledigt auf develop: C1 Ticketsystem, C2 Funktionsprofile; C0 Servicedesk-Theke entfernt (office_v1.glb 5.09 MB, 106k Tris); C3 Ostfluegel (office_ext.glb 5.15 MB, 98k Tris, 6 Raeume, 20 Dosen wd29-wd48, Plaetze B7-B12/L1/E1); C3b Hausinstallationsplan (Taste P, Elektriker-Auftraege, Messprotokoll, Sandbox SBB). C4 Telefonie/PoE (PoE-Switch, IP- und Konferenztelefon, Wandschrank, Telefonanlage, QoS, Levels L31/L32). Kern auf leyoNET v1.16.0 (C5). C6 WLAN (Decken-AP, WLAN-Controller, Funkabdeckung Taste V, Levels L33-L35). C6b Handy mit Roaming (Taste O, Tickets auf dem Handy), Abdeckung im WLAN-Controller. C6 Rest: Stoerungen Telefon dunkel, Gespraech abgehackt, WLAN weg, Gaeste im Buero-Netz. Naechstes Release 2.1.0 (User). Offen u. a.: Easteregg Papierkorb-Minispiel, neues Werbevideo leyonet.ch (siehe PLAN_V14 «Offene Punkte»). Prompt fuer die leyoNET-Sitzung (WLAN-Controller): docs/prompts/leyonet-wlc.md

- 2026-12-08: Release 2.0.0 veröffentlicht (PR #23, Tag v2.0.0; Plan v13 B1–B5, docs/PLAN_V13.md): Buerotrakt mit Grossraumbuero, Servicedesk und Besprechung, Datendosen + Gebaeude-Panel, Desktop-PC/Dock, Levels 28–30. Offen: Arbeitsblaetter L28–L30 (lokal), Telefonie/PoE und WLAN (eigener Plan), `show environment`, Sprachen P3

- 2026-12-08: Release 1.9.0 veröffentlicht (PR #20, Tag v1.9.0; Plan v12, docs/PLAN_V12.md). Offen: Buerokomplex hinter den Gang-Tueren (eigener Plan), `show environment`, Sprachen P3

- 2026-12-08: Release 1.8.0 veröffentlicht (PR #19, Tag v1.8.0). Plan v11 R1–R4 (docs/PLAN_V11.md): Rack 1,2 m mit Kabelfuehrung und Dachschlitz, Doppelboden (boden.js, Unterverteilung, Stromrinnen), Aussenwelt (aussen.js: Sky, Wiese, Tageslauf, Statue mit Lichterkette). Offen: `show environment`, Sprachen P3

- 2026-12-08: Release 1.7.0 vorbereitet (PR develop -> main). Kabelweg im Rack (rackweg.js, kit.ports.json), Kabellaengen vom Kern geprueft, Levels angepasst, LEVEL_COUNT, Statistik nie ueberschrieben. Offen: Doppelboden (eigenes Release, Plan in docs/PLAN_V10.md «Offene Punkte»), `show environment` in core, Sprachen P3.

- 2026-12-08: Release 1.6.0 live (PR #17, Tag v1.6.0, GitHub-Release veroeffentlicht; dc.leyonet.ch bf08a13 nach manuellem Plesk-Pull; Bot-PR #16 geschlossen, ueberholt durch core 1.15.0). Plan v10 komplett, docs/PLAN_V10.md "Stand"; offen: `show environment` in core, Sprachen P3).

- 2026-12-02: Release 1.5.1 live (PR #13, Tag v1.5.1, GitHub-Release veroeffentlicht; dc.leyonet.ch 8f5c904, `/assets/` immutable bestaetigt).
- 2026-12-02: Performance 1.5.1 - Levelstart ohne Haenger (Shader/Texturen hinter dem Ladeschirm, `warmShaders`;
  `solveSag` Bisektion 0.5 mm/50 Stuetzstellen, 1.26 s -> 0.12 s), `/assets/` Cache-Header unter mod_headers.
  Raum neu gebaut (room_v3.py, `textures.NORMAL_SIZE`): Normals 512 fuer PaintedMetal004, Plastic012A, Metal009,
  Metal027, PaintedPlaster017 (Boden/Wand/Lochplatte bleiben 1K) -> room_v3.glb **12.70 -> 9.24 MB**, Erstaufruf
  ~17.5 MB statt 21 MB. Nebenbei: props._part-Fix (01.12.) jetzt im Raum (Notausgang-Schild: label_white__props).
  Ref-Vergleich (Regel 3): 1. Decke dunkel verputzt statt hell/Raster (offen, Punkt 4), 2. Waende roher Beton statt
  weiss gestrichen, 3. keine Sprinkler-/Rohrleitungen an der Decke. Nicht umgesetzt (Auftrag war Ladegroesse) -> User.

- 2026-12-02: 1.5.0 (PR #12, Tag v1.5.0) - Plan v9 fertig (docs/PLAN_V9.md): Kabelfahnen + Abzeichen Dokumentiert,
  L16 Fehlersuche (Zufallsfehler, Hinweise G, Spuernase), Verbund-Abzeichen + Verbund-XP, Strom-Redundanz (PSU2, USV 2 HE,
  pdu_fail/blackout, L17). Danach auf develop (unveroeffentlicht): Original-Logo mit Intro-Animation (logo.js/logo.css)
  in Ladeschirm, Menues, Admin, Zertifikat, Netzplan.

- 2026-12-02: 1.4.0 - Geraete-Etiketten (Kern-Aktion label, Artikel etikett-geraet, Aufbau beschriftet), Zurueck-Knopf im
  Fensterkopf, Admin-Board-Link im Startmenue, Notebook-Huellen (Kabel hinten/vorne herum). Danach (User): Plan v9 =
  Kabel-Etiketten + Dokumentiert-Abzeichen, Level Fehlersuche, Strom-Redundanz/USV, Verbund-Abzeichen.

- 2026-12-02: Plan v8 Gamification fertig (docs/PLAN_V8.md): Abzeichen aus dem Kern (Spiel + Server-Nachspiel),
  XP/Raenge, Profil, Zertifikat (Druckansicht/PDF), Admin-Board + CSV, Level 15 STP + Loop-Killer. Release 1.3.0 (User-Go).

- 2026-12-02: Release 1.2.0 (User-Go): Version ueberall 1.2.0, CHANGELOG-Abschnitt datiert. Noch offen nach dem Release:
  Team-Modus auf Plesk + mit einer echten Klasse testen.
  Tags v1.2.0 (73e5e89, PR #9) und v1.1.0 nachgesetzt (5e96b10, PR #3 vom 2026-11-24); beide Releases als Entwurf
  auf GitHub (User veroeffentlicht). Plesk-Pull hatte 1.2.0 um 11:00 noch nicht geholt (live a8d69a6).

- 2026-12-02: Release-Texte fuer 1.2.0 im CHANGELOG (Abschnitt «Unveroeffentlicht», gegliedert). Versionsnummer wird erst
  beim Release erhoeht (check-version). Inhalt: Plan v5 (Levels 8-14, Controller, Browser, Sicherheit, Betrieb, Vorfaelle)
  und Plan v6 (Team-Modus, Springen). Offen vor Release: Team-Test auf Plesk + mit Klasse; Tag v1.1.0 fehlt auf GitHub.
- 2026-12-02: Plan v7 Kabelphysik fertig (docs/PLAN_V7.md): Kollision mit Rack, Geraeten, Raum und anderen Kabeln;
  Physik ist Standard (Schalter Einstellungen -> Grafik, `?physik=0/1` geht vor); Stolperfalle (gelber Ring + Hinweis,
  Schalter Einstellungen -> Anzeige, Klasse frei/ein/aus im Admin-Board). Stolperfalle kostet CHF 50 je
  Kabel (Kern-Aktion `trip`). Release 1.2.0: User-Go 2026-12-02.

- v1.1.0: Statistik im Admin-Board (`/api/admin/stats`, `admin-statistik.js`, `stats.json`), Versionsnummer im Startbildschirm -> admin.html. Live geht nur `main`.

- Release v1.0.0 vorbereitet: README, NOTICE (Copyright Mark v. A.), CHANGELOG, CONTRIBUTING, SECURITY, Vorlagen, Workflow `release.yml` (Tag -> Entwurf).
- Aus dem Repo genommen (lokal vorhanden): character.glb (Mixamo), alte Testraeume, Referenzfotos ohne Quelle. Alte Plaene in docs/archiv/.
- dc.leyonet.ch laeuft mit Klassen-Server. Offen: Git-Historie vor einer Veroeffentlichung (siehe CONTRIBUTING/Release).

- v0.0.14: `ping` und `show` an der Konsole rechnen mit der leyoNET-Simulation (`EmbeddedKern._liveSim`); beim Nachspielen (quiet) nicht.

## 2026-11-24 - Spielstände, Willkommen, Einstellungen, Hilfe, Zugangscode

- `saves.js`/`menus.js`/`settings.js`/`hilfe.js`/`freischaltung.js`; Server `/api/saves` (docs/ADMIN_SERVER.md). Tests `check-save.ts`, `app.test.mjs`.
- Willkommensmenü statt Level-Liste beim Start; Tasten frei belegbar (Tausch bei Doppelbelegung), Grafik niedrig/mittel/hoch, FPS-Anzeige,
  Tastenhinweise (K), Hilfe (H). Verbundaufgaben brauchen kein Speichern (laufend auf dem Server).
- Sandbox + Demo-RZ nur mit Zugangscode (zwei Codes, nur Prüfsummen im Repo).
- Nicht getestet: echtes Plesk (Node noch nicht eingerichtet), iPad, schwache iGPU.

## 2026-11-20 - Ref-Vergleich Raum v3 (Realismus-Regel 3) + Ladegroesse

Render/Screenshots (Demo-RZ) vs. `docs/refs/` - Unterschiede:
1. Rack-Gehaeuse gebuerstet grau statt matt schwarz (ref_network_aisle_front) -> **behoben**: `rack_powder`
   (Metal027, RAL 9005 matt, Albedo 0.04; `rack_black` 0.012 wirkte im Spiel wie ein Loch).
2. Lochplatten im Kaltgang fast schwarz (metal = 1 nimmt kein Lightmap-Licht) -> **behoben**: hell
   pulverbeschichtet, metal 0, 1K.
3. Keine Kabeltrassen ueber den Racks (ref_pdc_server_room) -> **behoben**: Gitterrinnen ueber beiden Reihen +
   Querverbindung, Gewindestangen alle 1.2 m, Kabelbuendel mit Durchhang + Binder (Regel 5),
   lib-Test `test_cable_trays.py`; dazu Feuerloescher + Notausgang-Schild (props.py).
4. Rasterdecke mit Paneelen fehlt (offen). 5. Vertikale Kabelfuehrungen zwischen Racks fehlen (offen).
- Spiel: Bausatz-Materialien envMapIntensity 3.0 (keine Lightmap). Vorher/Nachher `blender/render/compare/room_v3_*`.
- Ladegroesse: Normal-Maps per `nsize` (Boden-Albedo bleibt 2K, Relief 1K; Pflaster-Normal 512, Lochplatte 1K)
  -> room_v3.glb 16.61 -> **12.87 MB** trotz Trassen (Raum 73'014 Tris); Erstaufruf **21 MB** (< 25 MB).

## 2026-11-20 - Plan v3: Bauen statt Vorfinden (docs/archiv/PLAN_V3.md)

- **Linksklick = E** (sobald die Maus gefangen ist; der erste Klick faengt nur die Maus ein).
- **Bausatz** `assets/out/kit.glb` (5.53 MB, `blender/tasks/kit.py`, Export `bake.export_kit` ohne Lightmap):
  je Typ eine Vorlage (Rack 42 HE + 2 PDU-0U, Switch, Core-Switch, Patchpanel, Server, Router, Firewall, KVM,
  Blindplatten 1/2 HE, Notebook), `kit.kit.json` mit Ports/LEDs/Teilen/Einbau-Massen (glTF-Koordinaten).
  **gltf-transform optimize flacht die Hierarchie ab** (Overlays/PDUs/Deckel als Wurzel-Nodes, leere Nodes
  werden entfernt) -> `placement.js` haengt sie per Namenspraefix wieder an die Vorlage (alle im Ursprung).
- **Raum v3** `assets/out/room_v3.glb` (16.61 MB, `blender/lib/room_v3.py`, `blender/tasks/room_v3.py`):
  8 x 6 m, Beton, lange Seite Glasfront (Pfosten-Riegel), draussen Pflaster (PavingStones070) + heller
  Himmel (Emissive `sky_bright`), 2 Reihen a 4 Rack-Plaetze mit gelber Markierung + Kabeldurchfuehrung,
  Kaltgang mit Lochplatten, Tisch mit 3 Notebook-Plaetzen, Buerostuhl (`furniture.build_chair`, Fabric030,
  lib-Test `test_chair.py`). Slots im Manifest (`slots`, glTF-Koordinaten). Raum 0 Geraete.
  Sitzpunkt: Empty wird beim Optimieren entfernt -> Spiel nimmt die Oberkante der Sitzflaeche.
- **Kern** (`kern.js`/`embedded-kern.js`): Intents `install { item, slot }` / `{ item, rack, u }`,
  `uninstall { device }`, `trunk { a, b, item }`, `untrunk { device }`; Kern-IDs je Rolle in Einbau-Reihenfolge
  (sw1, pp1, nb1 ...; Rack bringt pdu = L, R); gekaufte Netzgeraete starten ohne Strom; `scenario.aufbau`/
  `kabel`/`trunks` fuer fertige Szenarien; `budget: null` = unbeschraenkt. Zustand enthaelt `placed`, `devices`.
- **Spiel**: `placement.js` (Klonen, Umbenennen, Geister-Vorschau gruen/rot, Zielwahl Rack-Platz / HE /
  Tisch-Platz), Neuaufbau der Geraete-Gruppe bei jeder Aenderung (Batch, Labels, Ports, Kabel, Displays),
  R = ausbauen (nur ohne Kabel; Rack nur leer), Stuhl (E: hinsetzen, Augenhoehe 1.17 m; im Sitzen E auf den
  Bildschirm = Notebook, sonst aufstehen), Trunk: in die Hand, E auf Patchpanel A, E auf B (anderes Rack),
  Buendel faellt hinten im Rack durch die Bodendurchfuehrung (CatmullRom, Klett alle 30 cm).
- **Levels**: L1-L7 starten leer mit Budget (leyoNET-Richtpreise) und `bauplan`; NB1 ist Admin-Laptop;
  neu `SB` (Sandbox, Budget unbeschraenkt) und `DEMO` (8 Racks, 146 Geraete, 78 Kabel, 2 Trunks).
- Tests: `npm run check` 167 OK (neu `check-install.ts`: Einbau/Ausbau/Trunk/Aufbau; `check-levels.ts`
  kauft+baut den Bauplan jedes Levels im Budget; `check-room.mjs` auf Raum v3). Browser (Playwright):
  Rack/Switch/PP/Notebook ueber die echte Zielwahl, Trunk, Stuhl, Demo-RZ 62 Draw Calls, 0 Fehler.
- **Offen**: Erstaufruf 25 MB (Raum 16.6 + Bausatz 5.5) = Konzept-Grenze -> Raum-Lightmap 2048 auf 1536
  oder Boden-Normal 1K pruefen; Kit-Geraete ohne Lightmap wirken etwas flach (Helligkeit im Browser
  abstimmen); Server haben keine Ports; Aussenbereich: Horizont-Kante sichtbar (Begruenung/Fernsicht).

## 2026-11-20 - Raum neu gebaut + Notebook-Detail + Inventar + Hosting-Vorbereitung

- **Raum neu gebaut** (`blender/tasks/test_room_rack_pbr.py` + `bake.OPTIMIZE_CMD`): Core-Switch U37
  (`cs1`), PSU-/PDU-Ports, neues Notebook. GLB **16.93 MB**, Raum **64'584 Tris** (Limit 300k),
  45 Lightmap-Materialien. Manifest: cs1 fw1 kvm1 nb1-3 pdu1-3 pp1-3 rt1 srv1-4 sw1-2.
- **Notebook-Detail-Pass** (`furniture.build_notebook`, Node-Namen unveraendert): Alu-Unibody mit
  gerundeten Ecken auf Gummifuessen, Tastenbeschriftung (Flat `key_legend` < 1 cm), Pfeil-T,
  Touchpad mit Diamantschliff-Kante + Fingerspuren (Regel 4, `touch_glass` wear 0.20), Lochraster-
  Lautsprecher, Scharnier-Walze, Ports mit Innenleben (RJ45-Kontakte/Rastnase, USB-3-Zungen, USB-C,
  HDMI, Laden + LED, Klinke, SD, Kensington), duenner Display-Rahmen mit Gummidichtung, Webcam mit
  Linse/IR/LED, rundes Deckel-Logo. 14.9k + 1.6k Tris pro Notebook (vorher ~3.7k; Limit 50k).
  Neues Material `rubber` (Plastic012A, dunkel -> kein eigenes Bild). Nahaufnahme: `blender/render/nb_close_turntable/`.
- **Inventar waehlbar:** Taste I = Fenster "Material" Tab Inventar (Karten anklicken = in der Hand,
  "Auto" = kuerzestes passendes Kabel), B = Tab Shop. Hotbar-Slots anklickbar, solange die Maus
  frei ist (Fenster offen); 1-9 / Mausrad wie bisher.
- **Bugfix Displays schwarz:** Screen-Quads hatten im GLB keine UVs (Export verwirft die UV-Map,
  weil `screen_dark` keine Textur hat) -> Canvas sampelte nur Pixel (0,0). `ui.attachScreens`
  erzeugt jetzt planare UVs, falls sie fehlen. Browser-Test: NB1 an zeigt Desktop, NB2/3 aus = schwarz.
- Tests: `npm run check` gruen (132 OK). Angepasst: `check-cables` (U37 heisst jetzt
  `r1_coreswitch_U37`), `check-embedded` (nur Port-LEDs muessen aus sein; System-LEDs eingeschalteter
  Geraete sind seit dem Strom-Feature an). Browser (Playwright, Scratchpad): Strom sw1/psu -> pdu3/01
  ack + pwr-LED an + Kabel sichtbar, Inventar-Klick/Hotbar-Klick, Notebook-Boot, Displays, 0 Konsolenfehler.
- **Hosting (erste Version) vorbereitet** - Upload selbst geht von der VM nicht (KONZEPT Kap. 11):
  - `vite.config.js` `base: './'` (Root oder Unterordner), Build `game/dist` ~19 MB (< 25 MB Budget).
  - `game/public/.htaccess` (landet in dist): MIME wasm/glb/ktx2, CSP ohne externe Quellen
    (`wasm-unsafe-eval` + `worker-src blob:` fuer Draco/KTX2-Decoder), HSTS, nosniff, DENY,
    Cache: index.html no-cache, `/assets/*` (Hash-Namen) 1 Jahr immutable, Deflate.
  - Deploy = PULL (Entscheid 2026-11-20, Variante A; Port 22 ist fuer GitHub gesperrt und bleibt es):
    Job `deploy-dev` in `.github/workflows/ci.yml` legt nach gruenen Checks auf develop
    `dev-dc.tar.gz` (+ `.sha256`, `version.txt`) ins Pre-Release `dev-latest`; der Server holt es per
    Plesk-Geplante-Aufgabe alle 5 Min. mit `scripts/dev-dc-pull.sh` (HTTPS ausgehend, Repo privat ->
    fine-grained Token "Contents: Read-only" als `github-token` neben dem Skript). Skript lokal gegen Mock-API
    getestet: Erst-Deploy, unveraendert = nichts, Update loescht alte Dateien nur in assets/ + decoders/.
  - Manuell (Plesk): Inhalt von `game/dist/` in den Dokumentstamm der Subdomain hochladen.
  - **LIVE seit 2026-11-20:** https://dev-dc.leyonet.ch (6479131). Plesk-Cron (vom Admin angelegt):
    `bash /var/www/vhosts/<abo>/deploy_leyoNET-DC/dev-dc-pull.sh
    /var/www/vhosts/<abo>/dev-dc.leyonet.ch`. Headless-Browser-Test live: laedt in
    4.6 s, Level-Menue, 0 Konsolen-/CSP-Fehler; MIME glb/wasm ok, CSP/nosniff/DENY/no-cache aktiv.
    Offen (klein): JS (1 MB) wird ohne gzip ausgeliefert, `/assets/` bekommt kein immutable-Cache,
    HSTS doppelt (Plesk setzt eigenen) -> .htaccess nachschaerfen. Token-Ablauf beachten.

## Fertig

- **Figur:** `assets/out/character.glb` - 7.57 MB, 21 Mixamo-Clips auf einer
  Armature (`mixamorig9:`), 49'960 Tris. walking/running/crouched_walking in place.
  Clip-Namen = Dateiname snake_case (`walking`, `running`, `crouch_idle_01`,
  `crouched_walking` ...), NICHT `walk`/`run` -> im Spiel Alias-Tabelle noetig.
  Task: `blender/tasks/character.py`, Kontrolle `blender/render/character_animations.png`.
- **Texturen (Realismus-Regel 2):** alle Materialien ambientCG-Sets
  (`blender/lib/textures.py`), Download per `python3 blender/fetch_ambientcg.py`
  nach `assets/textures/<id>/`. Flat nur noch LED-Emissives + Teile < 1 cm.
  Rack-Gehaeuse Brushed Steel (Metal009), Boden Plastic018A (Tile 60 cm), Waende Concrete030.
- **Run A (ORM-Migration):** pro Material Base Color JPG + Normal JPG + EINE ORM-JPG
  (R=AO, G=Roughness, B=Metallic). Groessenklassen: 2K nur Boden/Wand/Lochblech,
  sonst 1K. Tint-Bug behoben (helle Zielfarben bekommen eigene Albedo, dunkle ->
  baseColorFactor).
  - Testszene Raum + 1 Rack: `blender/tasks/test_room_rack_pbr.py`
  - raw 136.26 MB -> 44.98 MB (ORM) -> **40.85 MB** nach Draco + KTX2
    (`assets/out/test_room_rack_pbr.glb`), 26'779 Tris
  - Ziel < 20 MB **verfehlt** -> Run C
- **Tools:** KTX-Software 4.4.2 in `~/.local/opt`, Links `~/.local/bin/{ktx,toktx,ktxinfo}`
  (kein sudo auf der VM). Report-Skript: `python3 blender/glb_report.py <glb>`.

## Offen (Reihenfolge)

### Run C - Textur-Optimierung - ERLEDIGT 2026-11-19 (Option 1)
`assets/out/test_room_rack_pbr.glb`: 40.85 MB -> **19.03 MB** (Ziel < 20 MB erreicht), 26'781 Tris,
33 Bilder (25x 1K, 6x 2K, 2x 512). Normals UASTC (2K Boden/Wand bleiben), Rest + Lightmaps ETC1S.
- `textures.py`: ORM pro ambientCG-Set geteilt (`<asset>_shared_orm.jpg`, G auf max. Ziel-Rauheit
  des Sets normiert, B = 1), Material-Unterschied via Math-Multiply -> roughnessFactor/metallicFactor
  (lib-Test `blender/tasks/test_orm_shared.py`: Faktoren + Bild-Sharing im Export OK).
  Wear-Materialien behalten eigene ORM. ORM ueberall 1K. subfloor_concrete 2K (teilt Wand-Bilder),
  Glas-Smear-Sets 512.
- `bake.OPTIMIZE_CMD` (+ CLAUDE.md): optimize ohne Draco/Textur-Kompression, `--join/--palette/--instance
  false` -> uastc `--slots normalTexture` -> etc1s `--slots '!normalTexture'` -> draco ZULETZT
  (uastc/etc1s dekodieren Draco sonst). RDO wirkt bei Normals nicht (gltf-transform schaltet es fuer
  normalTexture ab) - daher entfernt.
- Gewicht jetzt: 2K-Normals Wand 5.2 MB + Boden 4.6 MB = Hauptposten. Naechster Hebel falls noetig:
  Boden-Normal 1K (Fliesen-Relief ist fein) oder Normal-Detail backen.
- Auffaellig (vorbestehend, schon in Run A): Lightmap `rack_1` hat coverage 0.0 / mean 0 -> Rack
  bekommt kein gebackenes Licht. Vermutlich Teil von ISSUE-001 Dunkelheit -> beim Ref-Vergleich pruefen.
- `.raw.glb` bewusst NICHT neu committet (Git-Aufraeumen offen), nur das optimierte GLB.

### Run B - Spielgeruest - ERLEDIGT 2026-11-19
`game/`: Vite 8.3.5 + three 0.170.0 (exakt gepinnt). `npm run dev -- --host 0.0.0.0`.
- `src/main.js`: Renderer (pixelRatio <= 1.5, ACES, sRGB), Platzhalter-Boden + 0.6-m-Raster,
  GLTFLoader mit Draco + KTX2 (Decoder self-hosted, `scripts/copy-decoders.mjs` -> `public/decoders/`,
  laeuft als predev/prebuild, gitignored). WASD relativ zum Yaw, Pointerlock, Shift rennen,
  C ducken (standing_to_crouch / crouch_to_standing als One-Shot), V third/ego (camPos.lerp,
  Kopf 1.62 m / geduckt 1.0 m, Figur im Ego unsichtbar), 1/2/3 = push/pickup/grab.
  FPS-Mittel alle 10 s in der Konsole.
- `src/character.js`: `CLIP_ALIAS` (walk -> walking usw.), Crossfade 0.2 s, One-Shots blockieren Bewegung.
- `npm run check`: headless Node-Test - 15 Alias-Clips binden (0 unbound), Hoehe 1.78 m,
  Zustandsmaschine ok; Hips-Drift walking/running/crouched_walking = 0.
- Nicht im Browser getestet (headless Firefox haengt auf der VM) -> visuell pruefen.
- Bundle 640 kB (ganzes three); Code-Splitting/Lazy-Imports spaeter.

### Spiel: Raum-Integration - ERLEDIGT 2026-11-19 (Branch develop)
- `game/src/room.js`: Raum-GLB (Draco + KTX2) geladen, Lightmap-Rekonstruktion nach bake.py
  (sRGB, Intensitaet x PI), PMREM-Environment, XZ-Kollision (Waende, Rack, Einhausung; Stirnseiten
  der Einhausung 0.9 m offen bis Schiebetueren per E oeffnen), Kamera-Kollision inkl. Glas,
  Blob-Schatten, Spawn vor der Einhausung.
- Tests: `npm run check` (Figur + Raum-Kollision, Node headless) und Browser-Check mit
  Playwright-Chromium (headless shell, SwiftShader): laedt fehlerfrei, ~15 FPS Software-Rendering.
  Playwright liegt NICHT im Repo (Scratchpad), Chromium in `~/.cache/ms-playwright`.
  Dev-Handle `window.__dc` nur im Dev-Server.
- bake.py: Lightmaps jetzt sRGB-kodiert (Banding-Fix, ISSUE-001 Teil-Fix). GLB 19.06 MB.
- ISSUE-002 (Rack-Lightmap leer) GELOEST: Ebenen-Lightmap-UV fuer Geraete, siehe docs/archiv/issues.md.
  GLB jetzt 19.14 MB, alle 32 Materialien mit Lightmap. Naechster Spielschritt laut Roadmap: Interaktion
  (Raycast aus Kameramitte, E-Taste, Port-Highlight, Einhausungs-Tueren) - braucht
  Devices-Retrofit (Ports/LEDs als benannte Nodes `<geraet>_led_p<nn>`).

### Devices-Retrofit - ERLEDIGT 2026-11-19 (KONZEPT Kap. 3)
- `blender/lib/retrofit.py`: Detail-Geometrie pro Geraetetyp per Cycles selected-to-active auf ein
  Low-Poly-Gehaeuse gebacken (Albedo/Rauheit/Metallic via EMIT, Normal tangent), Panel-Atlas
  front v 0..0.75 / rear 0.75..1, Cache `assets/build/devices/<typ>_*.png` per Geometrie-Hash.
  High wird vor dem Bake mit 0.5 mm / 2 Seg. gebevelt (sonst flache Normal-Map), Low hat den Bevel
  als Modifier (Realismus-Regel 1 jetzt auch fuer Geraete).
- Tris pro Geraet (Low + Overlays): switch 434 (vorher 1'846), server 406 (1'170), patchpanel 470
  (1'340), pdu_0u ~405 (1'722), pdu_1u 332 (652), blank 108 (120). Raum 26'914 -> 13'958 Tris.
- Overlays als Kind-Nodes (im GLB 171 LEDs, 162 Ports, 3 Displays, Namen eindeutig, Extras erhalten):
  `<geraet>_led_p<nn>` (eine LED pro Port: Link/Aktivitaet/Aus), `<geraet>_led_<func>` fuer
  System-LEDs (pwr, sys, fan, poe, mgmt, health, fault, bay01..08, psu1/2, nic1..4, switch, ok),
  `<geraet>_port_<nn>` (switch 01..24 oben ungerade/unten gerade, 25..28 SFP+, con, mgmt;
  patchpanel 01..24), `<geraet>_display` (7-Segment). Extras: leyonet_overlay, leyonet_port,
  leyonet_port_kind, leyonet_led_state. Nicht in der Lightmap (`room.split_overlays`).
- Texturgroessen (Entscheid 2026-11-19): **Boden 2K** (HPL + Lochblech; groesste Flaeche im
  Ego-Modus, spiegelt spaeter via PMREM), **Waende 1K**, **Devices 1K** (alle Panel-Atlanten
  1024 lange Seite, pdu_0u 64x1024). GLB `test_room_rack_pbr.glb` **15.55 MB**.
- Kontroll-Render `test_room_rack_pbr_front.png` zeigt jetzt die Rack-Elevation (ISSUE-004 geloest).
- Spiel, `game/src/batch.js` (Loader-Loesung, wie empfohlen): LEDs -> EINE InstancedMesh
  (Zustand = Instanzfarbe, HDR fuer Bloom, `room.batch.setLed(name, 'on'|'act'|'off')`),
  Ports -> EINE InstancedMesh, alle statischen Meshes pro Material zusammengefuehrt.
  `hitName(hit)`: instanceId -> `<geraet>_led_*`/`_port_*`, Merge-Treffer -> Quellobjekt.
  Eine InstancedMesh pro SZENE statt pro Geraet: pro Geraet waeren es 10+ Draw Calls nur fuer LEDs.
- Messung (Playwright + SwiftShader = Software-Rendering, nur relativ aussagekraeftig, 640x360):
  | Ansicht | Draw Calls | CPU in render() | FPS |
  |---|---|---|---|
  | Spawn third, ohne -> mit Buendeln | 139 -> 43 | 4.01 -> 2.16 ms | 1.89 -> 1.49 |
  | Rack Ego, ohne -> mit | 401 -> 27 | 4.43 -> 1.37 ms | 0.21 -> 0.59 |
  | Raum-Uebersicht (1280x720) | 47 -> 37 | - | - |
  SwiftShader ist fuellraten-/vertexgebunden; der leichte FPS-Rueckgang am Spawn kommt
  vermutlich vom verlorenen Pro-Objekt-Frustum-Culling der Merge-Meshes. Echte Messung auf
  dem Ziel-Laptop (Intel iGPU) steht aus. Vergleich jederzeit: Dev-Server mit `?nobatch`.
- Bugfix FPS-Log: mittelte das auf 0.1 s geklemmte dt statt Echtzeit -> bei langsamen Frames bis
  10x zu hoch (die frueher berichteten "~15 FPS" waren real ~1 FPS). Log zeigt jetzt auch
  Draw Calls und CPU-ms von render().
- Tests: `blender/tasks/test_retrofit_device.py -- <typ>` (Einzeltyp + Renders); Spiel: alle Port-
  und LED-Nodes per `scene.getObjectByName` adressierbar.
- Offen: Namens-Kollision `_led_pwr`/`_led_poe` beginnen ebenfalls mit `p` (Regex `_led_p\d\d`
  verwenden). Wear-Decals auf Geraeten (Regel 4) noch nicht. ~330 Overlay-Nodes pro Rack =
  viele Draw Calls -> im Spiel beim Laden zu InstancedMesh zusammenfassen (Interaktions-Schritt).
  ISSUE-004 (Task-Frontview schwarz).

### Wear-Decals Geraete (Realismus-Regel 4) - ERLEDIGT 2026-11-19
- `retrofit.WEAR`: pro Geraetetyp max. 3 Decals als reine ROUGHNESS-Variation im Panel-ORM
  (ambientCG CC0 Fingerprints002 Roughness / SurfaceImperfections015 Opacity), weicher Rand,
  |Delta| <= 0.12 (`WEAR_CAP`). Fingerabdruecke an Ohren/Griffen, Konsole, Patch-Feld, PDU-Schalter
  und -Breakern (glatter), feine Kratzer/Staub an Oberkanten, Label-Leiste, Blanks (rauer).
- Nachbearbeitung statt Neu-Bake: `<typ>_orm_base.png` (Bake) -> `<typ>_orm.png` (+ Wear), eigener
  Wear-Hash; Decal-Aenderungen backen nicht neu. Versatz deterministisch (crc32).
- Test `blender/tasks/test_wear_decals.py`: Limits geprueft (<= 3, Cap), Falschfarben-Delta-Karten
  pro Typ in `blender/render/test_wear_decals/`. Im Frontal-Render bewusst kaum sichtbar
  (Rauheit zeigt sich in Reflexen).
- Dabei gefunden + behoben: transponierter Atlas der pdu_0u legte die 1.7-m-Laenge auf die 64-px-
  Seite (26 mm/px, Front unscharf seit dem Retrofit) -> `retrofit.VERSION = 3`.
- Spuren sind pro TYP identisch (alle Switches gleich) - pro Instanz variieren braeuchte eigene
  Texturen; bei Bedarf spaeter per UV-Spiegelung/Offset.
- GLB 15.56 MB, Raum 13'958 Tris.

### Interaktion: E-Taste auf Ports - ERLEDIGT 2026-11-19 (Teil 1, KONZEPT Kap. 4)
- `game/src/interact.js` (`PortInteraction`): Raycast aus der Kameramitte gegen die Port-
  InstancedMesh + blickdichte Merge-Meshes (Glas/Geraete/Waende verdecken); anwaehlbar nur,
  wenn der Port das naechste Objekt ist und <= 1.3 m vom Kopf der Figur liegt (Third + Ego).
- Fadenkreuz + Prompt unter der Bildmitte ("r1_switch_U41 · Port 07 RJ45 — E: anwaehlen"),
  Hover-Marker (cyan), angewaehlt (orange, bleibt). E waehlt an/ab; Switch-Port: LED
  `<geraet>_led_p<nn>` Link <-> Aus (Startzustand aus den LED-Extras); Third-Person: Figur spielt
  `button_pushing`. `interact.selected` = Menge der angewaehlten Ports (Vorbereitung Kabel A -> B).
- Browser-Test (Playwright): Spawn -> kein Prompt (ausser Reichweite); Ego vor dem Rack: Hover
  `r1_switch_U41_port_07` in 0.72 m, E -> angewaehlt + LED aus -> Link, E -> ab + LED aus;
  Patchpanel `r1_patchpanel_U42_port_13` ebenso.
- Teil 2 (Kabelziehen) siehe unten; die An-/Abwaehl-Logik aus Teil 1 ist durch den Kabel-Zustand ersetzt.

### Interaktion: Kabelziehen Port A -> B - ERLEDIGT 2026-11-19 (Teil 2)
- `game/src/cables.js` (`CableManager`): E auf freien Port = Kabel anstecken (oranger Marker,
  Vorschau folgt der Hand / dem anvisierten Ziel), E auf kompatiblen freien Port = verbinden,
  E auf Port A oder Q = abbrechen, E auf belegten Port = abziehen.
- Kompatibel: RJ45 <-> Keystone (Kupfer), SFP+ <-> SFP+, Konsole <-> Konsole; sonst Hinweis
  "passt nicht: SFP+ -> Kupfer (RJ45)". > 5 m: "zu weit".
- "Gequantelte Kurve": Laenge rastet auf Patchkabel 0.25/0.5/1/1.5/2/3/5 m; Durchhang per
  Bisektion so, dass die CatmullRom-Kurve exakt diese Laenge hat (Regel 5: nie straff), gerader
  Auslauf 6 cm entlang der Port-Normalen, leichte Woelbung nach vorn; RJ45-Stecker an beiden Enden.
  Alle Kabel = EINE gemergte Mesh (Vertex-Farben), Vorschau = 1 weitere.
- Switch-Port-LEDs spiegeln den Kabelzustand (Link bei Kabel, sonst aus); beim Start werden die
  zufaelligen Bake-Zustaende der `_led_p<nn>` auf aus gesetzt. `cables.connections()` liefert
  die Verbindungen (fuer Szenario-Engine / WS-Bridge).
- Tests: `npm run check` (+ `check-cables.mjs`: Standardlaenge +-1 %, Durchhang > 0, gerader
  Auslauf, > 5 m abgelehnt) und Browser-Ablauf: Switch U41/07 -> Patchpanel U42/07 (0.25 m,
  LED Link), SFP 25 -> Keystone abgelehnt, Q bricht ab, Abziehen (LED aus).
- Kollision (2026-11-19): `deviceHulls()` = AABB pro Geraet (hoechster Vorfahre mit Praefix
  `r<n>_`/`rack_<n>_blank_`), Kurve alle ~1 cm gegen Huellen (+Kabelradius+2 mm) und Boden
  geprueft (je 5 cm Auslauf am Port ausgenommen). Ausweichen: Woelbung nach vorn in 2-cm-Schritten
  bis +30 cm, Durchhang je Schritt neu geloest (Laenge bleibt Standard), sonst naechste Laenge,
  sonst Ablehnung "kein freier Weg (<geraet> im Weg)". Route pro Port-Paar gecacht; Vorschau ohne
  Zielport ohne Kollisionssuche; blockierte Vorschau halbtransparent.
- Kabelbinder alle 30 cm (Regel 5), schwarzer Klett-Ring, nicht naeher als 8 cm am Stecker.
- Tests `check-cables.mjs`: synthetischer 15-cm-Kabelmanager (naiv kollidiert -> Route frei),
  geschlossene Wand -> abgelehnt mit Grund, Binder-Anzahl; echtes Rack (Roh-GLB, 29 Huellen):
  alle 216 Switch->Patchpanel-Paare frei. Befund: im aktuellen Raum kollidiert auch die naive
  Route nie (6 cm Auslauf > 25 mm Server-Bezel) - relevant ab Kabelmanagern / Mehr-Rack.
- Port-Marker (2026-11-19): Hover-Port x1.6, weich pulsierend 1.2 Hz (Deckkraft 0.45-0.7, nie 0);
  Cluster = alle Ports NUR des anvisierten Geraets in Reichweite (1.7 m), dezent 0.8 Hz
  (0.08-0.18), eine InstancedMesh; Kabel-Startport ruhig orange. Browser-Test: U41 -> 30 Ports,
  Blindplatte -> kein Cluster.
- Offen: Einhausungs-Tueren per E (bewusst NACH der WS-Bridge).

### Szenario-API (Spiel <-> Kern) - ERLEDIGT 2026-11-19 (Entwurf v1)
- `docs/SCENARIO_API.md`: Bezeichner (PortRef `r1_switch_U41/07`, LedRef `.../led_p07`), Intents
  `link`/`unlink`/`hello`, Antworten `ack`/`reject` (codes)/`state`/`delta`, Validierungs-Split
  Spiel (UI) vs. Kern (verbindlich), YAML-Zieltypen `link`/`link_any`/`no_loop`, offene Fragen.
- `game/src/kern.js` `LocalKern`: In-Browser-Kern mit denselben Regeln + Protokoll bis zur
  WS-Bridge. `CableManager` ist jetzt reine Darstellung: E -> Intent -> `kern.send()`; Kabel und
  LEDs nur aus `applyState(state)` (rev-geprueft). Ziele-HUD oben links (Dev-Szenario L1, 2 Ziele).
- Tests: `check-kern.mjs` (13 Faelle: ack/reject-Codes, LEDs, Ziele, rev) + Browser-Ablauf ueber den
  Kern (link ack rev 1 -> Kabel + LED + Ziel g1, unlink ack rev 2).
- E1-E3 umgesetzt (2026-11-19): Raum-Manifest beim Bake (`assets/out/test_room_rack_pbr.manifest.json`,
  sw1 = U41 ... pp1 = U42), `hello`-Handshake mit Validierung, Katalog-Modus mit Inventar (Dev-Szenario:
  0.25 m x3, 0.5 m x2, 1 m x1), Deltas mit `reason`/`by`, `injectFault()`; Vorschau bis ack.
  Browser-Loop getestet (verbinden -> Ziel, Stoerung -> Grund im HUD, erneut, abziehen).
- Naechster grosser Block: WS-Bridge (`WsKern`, MessagePack, JWT) - ersetzt nur `LocalKern`.

### Git-Aufraeumen - TEIL ERLEDIGT 2026-11-19 (0118767)
`*.raw.glb` per `git rm --cached` aus dem Index (Datei bleibt lokal); `assets/src/mixamo/` war
schon nicht getrackt. Weiter getrackt (braucht eigene Freigabe): `assets/src/ambientcg/` 453 MB,
`assets/textures/`, `assets/build/` (Teile), `blender/lib/__pycache__/`. Historie unveraendert
(kein Force-Push).

### Danach / zurueckgestellt
- Ref-Vergleich (5 Unterschiede, Fix 1+2, Vorher/Nachher nach `blender/render/compare/`)
  inkl. **ISSUE-001 Dunkelheit** (`docs/archiv/issues.md`: Environment, Bake, Tone Mapping).
  Keine Lichtfixes vor Run B.
- Realismus-Regel 4/5: `blender/lib/props.py` fertig + lib-getestet (3 Catmull-Rom-
  Patch-Buendel mit Durchhang + Kabelbinder alle 30 cm, Feuerloescher, Exit-Schild,
  Karton) - noch NICHT in `room.build_room_smb()` eingebaut, Renders von
  `test_props` noch nicht ausgewertet. Offen: Wear-Decals Geraete, Port-Nummern 1-24.
- AO-/Lightmap-Bake 256 Samples + `game/`-Post-Processing (Bloom, SSAO, PMREM, Bobbing).
  Offene Frage: glTF hat nur einen occlusionTexture-Slot, heute = Lightmap.
- Geraete haben noch keinen 0.5-mm-Bevel (Realismus-Regel 1).
