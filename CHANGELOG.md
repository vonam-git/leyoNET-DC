# Änderungen

Alle Versionen von leyoNET DC. Copyright © 2026 Mark v. A., AGPL-3.0-or-later.

## Unveröffentlicht

### Neu

- Landschaft: verschiedene Baumformen mit Rinde und offenen Kronen, Büsche mit Trieben, ein Waldrand statt einer
  Reihe gleicher Stämme, weicher Wegsaum und Wiese mit trockenen Halmen. Draussen läuft das Spiel dabei etwas flüssiger.
- Netzgeräte im Rack: Switches mit Portnummern, Kontakten und zwei LEDs je Buchse, SFP-Schächte mit Metallkäfig,
  Server mit Laufwerkseinschüben und Entriegelung, Lochblech, Rackschrauben und Beschriftung. Router, Firewall und
  WLAN-Controller tragen farbige Kennlinien. Aus der Nähe beim Stecken sind die Geräte jetzt klar lesbar.
- Kabel und Stecker: RJ45-Stecker mit klarem Körper, sichtbaren Adern und Knickschutz in der Kabelfarbe, Kabelmantel mit
  Aufdruck, Bündel aus einzelnen Leitungen und Klettbinder. Glasfaser-, Strom- und SFP-Stecker sind ebenfalls neu.
- Bürogeräte: Tower-PC mit gegliederter Front und Monitor auf rundem Fuss, IP-Telefon mit Hörer, Spiralkabel und
  beschrifteten Tasten, Konferenztelefon mit drei Armen, Multifunktionsdrucker aus glattem weissem Kunststoff, Access
  Point mit Logofeld und Dockingstation. In HD mit vertieften Lüftungs- und Lautsprechergittern.

### Behoben

- Geräte-Etiketten an Router, Firewall und WLAN-Controller kleben jetzt auf dem Logo-Feld und verdecken nicht mehr
  die Aufschrift «CONSOLE» und die Status-LEDs.
- Der Status-Ring der Access Points an der Decke leuchtet jetzt als schmaler Ring statt als hellblaues Quadrat.
- Stromkabel an der Steckdosenleiste im Rack machen hinter dem Stecker keine enge Haarnadel mehr, sondern biegen in
  einem weichen Bogen nach unten ab.
- Access Points an der Bürodecke wirken jetzt weiss wie die Rauchmelder daneben statt grau. In den Büros und im Gang
  bekommen Geräte und Figuren etwas Licht von unten, wie es von Tischen und Boden zurückkommt.
- Glasfaser-Stecker (LC) haben jetzt einen aqua Körper wie ihr OM3-Kabel. Blau steht bei Glasfaser für Singlemode.

## 2.4.0 – 2026-12-30

### Neu

- Server-Racks: Lochblechtüren, durch die man Geräte und LEDs sieht; Schrank mit Seitenwänden, Griffmulden, Sockel,
  Dach und HE-Ziffern (Web und HD). Die Türen erscheinen wie bisher nur in Levels mit Zutrittssystem.
- Serverraum: Linienleuchten über den Gängen, Doppelboden mit Fugen und Kantenschutz, Lochplatten mit echten
  Öffnungen, Sichtbeton mit Schalungsfugen, Bürostuhl mit Netzrücken, Aussenpflaster mit Sand und Moos (Web und HD).
- Gebäude aussen: ein Haus aus einem Guss mit Faserzementfassade, Flachdach mit Attika, Sockel, tiefen
  Fensterlaibungen, Eingang mit Vordach und Hausnummer, Platz aus Betonplatten (Web und HD). Schattenseiten der
  Fassade bekommen Licht vom Platz zurück statt nur blaues Himmelslicht.
- Büros: Die Bilder an den Wänden sind nicht mehr schwarz, die Bürostühle haben Netzlehnen, Tageslicht und Deckenlicht
  wirken neutraler. Dazu Kontaktschatten unter Möbeln, Kabelschlaufen, Tasse, Zettel und ein Mantel.
- leyoOS auf den Netzgeräten: Im Browser des Notebooks öffnet die Adresse eines Core-Switches, Routers oder einer
  Firewall die echte Weboberfläche von leyoOS (VLANs, Trunks, Routen, NAT, DHCP, Firewall), mit Änderungen auf Probe.
  Anmelden mit dem Benutzer, den man an der Gerätekonsole anlegt (`username … password …`).

### Behoben

- Kontaktschatten unter Geräten auf Boden und Tisch waren unsichtbar (Verlauf im falschen Farbkanal); jetzt stehen
  Rechner, Monitor, Telefon und Co. sichtbar auf ihrer Fläche.

## 2.3.1 – 2026-12-24

### Behoben

- Desktop-App: Nach einem Update startete sie weiter mit der Fassung des ersten Starts (z. B. 2.2.0). Ursache war der
  Offline-Speicher (Service Worker) der Web-Fassung, der in der App die eingebauten Dateien nicht erreichte. Die App
  verwendet ihn nicht mehr und räumt den alten beim Start weg; Einstellungen und Spielstände bleiben.

## 2.3.0 – 2026-12-24

### Neu

- Team: Die anderen erscheinen als Figur in der Teamfarbe, die geht, rennt, sich duckt und zugreift
- Team-Chat (Enter): kurze Nachrichten, Schnellantworten und «Hier!»-Markierungen im Raum; die Lehrperson kann ihn ausschalten
- Team gegen Team: Teams auf demselben Level fordern sich heraus oder die Lehrperson startet einen Wettkampf der Klasse, mit Rangliste live
- HTTPS mit Zertifikaten (leyoNET 1.23): Server als Zertifizierungsstelle, Zertifikat ausstellen, installieren und widerrufen; Notebooks vertrauen einer CA; der Browser zeigt Schloss oder Warnung. Neues Level 42
- Tablet und Handy verhalten sich im WLAN wie echte Smartphones (leyoNET 1.24)
- WLAN-Sicherheit (leyoNET 1.23): WPA3-Personal, WPA2/WPA3-Enterprise mit eigener Anmeldung über RADIUS und Gäste-Isolation am WLAN-Controller. Neues Level 43
- Bluetooth (leyoNET 1.24): koppeln mit PIN, drucken und Dateien senden ohne Netz, Reichweite etwa 7 m. Neues Level 44
- Verschlüsseltes DNS (leyoNET 1.23): DoH und DoT am DNS-Server, Terminal-Befehle nslookup, doh und dot. Neues Level 45
- Freie Dosen-Platzierung: Im Hausinstallationsplan setzt «Dose setzen» eine neue Doppeldose an den Brüstungskanal (rastet ein, Abstand, fortlaufende Nummern je Raum), der Elektriker setzt Rahmen und Keystones, danach wie jede Dose planen und anschliessen. Neues Level 49 «Neue Datendose am Empfang»
- BLE-Sensor (Bluetooth Low Energy, leyoNET 1.24): Temperatursensor im Shop, Sensorplatz im Serverraum und im Besprechungsraum, verbinden ohne Pairing im Reiter «Bluetooth», `ble read/list/notify` im Terminal, Display zeigt die Temperatur. Neues Level 48
- HD: Umgebungsverdeckung (GTAO) – weiche Kontaktschatten unter Geräten, Kabeln und Möbeln, abschaltbar unter Einstellungen → Grafik, in VR aus
- Konsole: `show environment` an Switch, Router und Firewall – Zuluft des Racks, Netzteile mit Stromquelle (Ausfall, fehlende Redundanz), Lüfter, Leistung
- Router-Fenster (Weboberfläche von Router und Firewall im Rack) mit VPN-Einwahl von unterwegs (IKEv2, leyoNET 1.23); Notebook-Reiter «VPN». Neues Level 47
- Reverse Proxy (leyoNET 1.23): Weiterleitung nach Host und Pfad, mit Zertifikat auch https (TLS-Terminierung am Proxy). Neues Level 46
- Funktionsprofile: neue Schalter «Zertifikate und HTTPS» (ab Stufe 4) und «Bluetooth» (ab Stufe 3) – die neuen Reiter erscheinen nur, wenn eingeschaltet
- Netzüberwachung: Der Wandbildschirm zeigt die LLDP-Netzkarte – erkannte Leitungen grün, Lücken orange gestrichelt

### Geändert

- Flüssiger auf schwacher Grafik: Zielen mit dem Fadenkreuz braucht kaum noch Rechenzeit, die automatische Auflösung greift auch beim Gehen
- Licht und Farben wie in der Vorlage aus Blender: Boden und Wände nicht mehr so grell; Metall, Racks und Geräte spiegeln den echten Serverraum

### Behoben

- Der Hausinstallationsplan im Spiel verlor seinen Zustand nach der ersten Aktion (Feld fehlte beim Zusammenführen der Änderungen)

## 2.2.1 – 2026-12-16

### Behoben

- Linux-App: Wände, Boden und Geräte konnten schwarz, weiss oder ohne Textur erscheinen

### Geändert

- leyoNET-Kern aktualisiert

## 2.2.0 – 2026-12-15

Hilfe, wenn man im Level nicht weiterkommt, neue Arten von Klassenaufgaben und eine schlankere Web-Version.

### Neu

- Anleitung zum Level (Taste F): Schritte für die Levels 1–11, Kaufliste und gestufte Hinweise für alle Levels; Taste G zeigt direkt einen Hinweis zum nächsten offenen Ziel
- Verbundaufgaben: Die Lehrperson wählt beim Freigeben «Selbst bauen», «Fertig aufgebaut» oder «Fehlersuche»; bei der Fehlersuche auch Anzahl und Art der Fehler (Kabel und Strom, Konfiguration, Beschriftung)
- Fehlersuche üben: Nach einem geschafften Level stecken im eigenen Aufbau zufällige Fehler, ohne Wertung und beliebig oft
- Admin-Board: Zahl der geholten Hinweise je Person und die Ziele, an denen die Klasse gerade arbeitet
- Download der Desktop-App: an den gesperrten Türen im Gang und bei den gesperrten Levels
- Ladeanzeige mit Prozent, Megabyte und Restzeit
- Alt+Shift+G gibt CHF 1000 dazu (nur allein, das Level zählt dann ohne Abzeichen und Bestzeit)

### Geändert

- Der Raum und das Startmenü erscheinen nach der halben Datenmenge, die Geräte laden dahinter weiter
- Bürotrakt und Levels 28–35 gibt es nur noch in der Desktop-App; im Browser sind die Türen «Under construction» und die Räume werden nicht geladen
- Esc führt ins Menü und wieder zurück ins Spiel; Fenster schliessen mit derselben Taste, die sie öffnet (Shop: B)
- Texte der Levels 1–5 kürzer und klarer
- Schriftzug «vonam.ch» steht weiter weg, ist kleiner, in warmen Metalltönen und leuchtet nachts von selbst
- Flüssiger auf schwacher Grafik: Verdeckte Flächen werden nicht mehr mitberechnet, die Auflösung passt sich bei unter 48 FPS selbst an (abschaltbar unter Einstellungen → Grafik), weniger Hänger beim ersten Umdrehen und im laufenden Betrieb

## 2.1.0 – 2026-12-09

Das Büro wächst: ein Ticketsystem, der Ostflügel mit Hausinstallation, Telefone mit Strom über das Kabel und WLAN mit Controller.

### Neu

- Ticketsystem als eigenes Fenster (Taste U, Ticket-Bildschirm im Servicedesk, Reiter am PC/Notebook): Ansichten Eingang/Meine/Erledigt/Alle, Priorität P1–P4, Kategorie, meldende Person mit Platz, Notizen, eine Rückfrage je Ticket (kostet Prämie)
- Funktionsprofile wie in leyoNET: 29 Funktionen in sechs Gruppen, Stufen 1–5 oder eigene Auswahl; gesperrte Levels und Störungen kommen nicht. Die Lehrperson kann das Profil für die Klasse festlegen
- Ostflügel: Gang Ost, Etagenverteiler, Druck/Kopie, Büro der Leitung, Grossraumbüro 2 (Plätze B7–B12) und Empfang, 20 neue Datendosen
- Hausinstallationsplan (Taste P): Dosen und AP-Montagepunkte planen, Offerte, Auftrag an den Elektriker, Messprotokoll, Reklamation und Abnahme. Neue Sandbox «SBB – Büro und Hausinstallation»
- Glasfaser-Steigleitung: LWL-Panel (12 × LC-Duplex) im Server-Rack und im Wandschrank, der Elektriker zieht und misst die Fasern; danach Uplink per SFP über die Steigleitung
- Telefonie: PoE-Switch (65 W oder 370 W), Tisch- und Konferenztelefon, Telefonanlage auf dem Server, Telefon-Fenster mit Wählen und Gesprächsqualität, QoS an der Konsole («mls qos»), Wandschrank im Etagenverteiler
- WLAN: Decken-Access-Point (Strom per PoE), WLAN-Controller im Rack (SSIDs, VLAN, APs, Clients), Funkabdeckung als Heatmap (Taste V), Reiter «WLAN» am Notebook
- Handy (Taste O): WLAN mit Roaming zwischen den Access Points, Funkabdeckung, Tickets und Browser
- Level 31 Telefone mit Strom über das Kabel, Level 32 Sprache vor Daten: QoS, Level 33 Etagenverteiler, Level 34 WLAN für das Büro, Level 35 Gäste-WLAN (Zugriffsliste am Router)
- Neue Störungen: Telefon dunkel, Gespräch abgehackt, WLAN weg, Gäste sehen das Büro-Netz (auch im Admin-Board wählbar)
- Desktop-App für Windows (Installer .exe/.msi) und Linux (.deb/.AppImage): läuft ohne Internet; für Klasse, Team und Verbund trägt man unter Einstellungen → Server die Adresse ein. Noch nicht signiert

### Geändert

- Die Servicedesk-Theke bei der Serverraum-Tür ist weg
- leyoNET-Kern auf v1.16.0 mit WLAN-Controller und Zugriffslisten am Router

## 2.0.0 – 2026-12-08

Der Serverraum bekommt ein Gebäude: Hinter den Gang-Türen liegt der Bürotrakt, das Netz reicht vom Rack bis an den Arbeitsplatz.

### Neu

- Bürotrakt: Grossraumbüro (sechs Plätze), Servicedesk (drei Plätze) und Besprechungsraum, begehbar über die drei Gang-Türen. Das Büro lädt im Hintergrund nach, die Minikarte zeigt ausserhalb des Serverraums den ganzen Komplex
- Gebäudeverkabelung: 28 beschriftete Datendosen im Brüstungskanal (B-01…B-14, S-01…S-08, K-01…K-06), fest verbunden mit dem Gebäude-Panel im Serverraum
- Neue Geräte: Desktop-PC mit Monitor (zeigt die per DHCP bezogene Adresse), Dockingstation für Notebooks, Datendose
- Level 28 Büro: Arbeitsplätze anschliessen – Dosen, Gebäude-Panel, DHCP für die Arbeitsplätze, Ping und Intranet
- Level 29 Servicedesk: erste Hilfe – Mitarbeitende melden Störungen mit Name und Platz (Kabel defekt, Port abgeschaltet, Port im falschen VLAN), dazu ein neuer Arbeitsplatz
- Level 30 Besprechung und Gäste – eigenes VLAN und Netz für Gäste, Internet ja, Büro nein (Zugriffsliste am Switch-Port)
- Level-Editor: Abschnitt «Bürotrakt» mit Gebäude-Panel und Port je Dose
- Admin-Board: Störung «Port im falschen VLAN» (nur in Levels mit Bürotrakt)
- Hilfe: Gang und Büros, Datendosen und Gebäude-Panel, Desktop-PC, Servicedesk

### Geändert

- Gang-Türen sind echte Türen mit Zarge, drehbarem Blatt und Schild
- Spielstand merkt sich die Position auch im Büro

## 1.9.0 – 2026-12-08

### Neu

- Gang hinter der Serverraum-Tür: Die Tür öffnet und schliesst mit E, der Gang ist begehbar. Drei Türen (Servicedesk, Büros, Besprechung) für den späteren Bürokomplex
- Leuchtbuchstaben: Der Schalter «Garten» lässt die Buchstaben der Sehenswürdigkeit von innen leuchten (statt Lichterkette)
- Netzplan-Bildschirm mit R aus- und einschalten

### Geändert

- Unterverteilung und Saugheber-Halterung neu platziert, damit sie keine Graffitis verdecken (Saugheber neben dem Feuerlöscher)
- Schriftzug in Schreibmaschinenschrift (Courier Prime) und warmem Kupfer

## 1.8.0 – 2026-12-08

### Neu

- Racks 600 × 1200 mm: hinten links und rechts eine senkrechte Kabelführung mit Fingern für Datenkabel, Dachschlitz mit Bürste, Bürstendurchführung im Rackboden, Steckdosenleisten ganz hinten mit Zuleitung von unten
- Doppelboden: Stützen, Stromrinnen und Unterverteilung an der Wand; die Zuleitungen der Racks laufen unter dem Boden. Mit dem Saugheber aus der Wandhalterung lassen sich Bodenplatten anheben und wieder einsetzen
- Aussenwelt: Wiese bis zum Horizont, Himmel mit Sonne, die auf- und untergeht (ein Tag = 24 Minuten); Sehenswürdigkeit auf der Wiese

### Geändert

- Kabelwege im Rack: Daten in der Kabelführung, Strom nie im Datenkanal; Switch vorne zu Server hinten braucht jetzt 2 m (Levels angepasst)
- Datenkabel zwischen Racks gehen durch den Dachschlitz in die Gitterrinne, die Gitterrinne trägt nur noch Daten
- Beim Levelstart sind alle Bodenplatten wieder eingesetzt

## 1.7.0 – 2026-12-08

### Neu

- Kabelweg im Rack: Kabel laufen seitlich in den Spalt und hinten durch den Kabelkanal vor der Steckdosenleiste, nie durch die Geräte. Stromkabel innen an der PDU entlang
- Echte Kabellängen: Vorschau, Spiel, Server-Prüfung und Note für die Kabelordnung rechnen denselben Weg. Ein zu kurzes Kabel lässt sich nicht stecken, die Meldung nennt die nötige Länge
- Patchkabel 1,5 m rot im Shop (Switch vorne zu Server hinten)
- Statistik: Abschlüsse je Level seit Beginn (auch aus gelöschten Klassen), eigene Levels in der Tabelle

### Geändert

- Levels 8–11, 13 und 19: vorbereitete Kabel und Baupläne auf die nötigen Längen angepasst
- Bürostuhl auf einer Schiene am Pult: seitlich anschieben, rollt im Sitzen mit, springt nicht mehr weg
- Level-Anzahl in Menü, Hilfe und README wird aus den Levels berechnet (1–27)

### Behoben

- Statistik wird nie überschrieben: Sicherung `stats.prev.json`, eine beschädigte Datei bleibt erhalten

## 1.6.0 – 2026-12-08

### Neu

- Rechenzentrum-Betrieb:
  - Level 18 Kühlung: In-Row-Kühler, Kaltgang-Einhausung, Wärme je Rack, Schutzabschaltung bei Überhitzung
  - Level 19 Strombudget: Last je PDU, Sicherung fällt bei Überlast (auch in Kaskade)
  - Level 20 Change-Management: Wartungsfenster, Gerätetausch mit Werkseinstellungen, Konfiguration auf dem TFTP-Server sichern
  - Note für die Kabelordnung am Level-Ende und Abzeichen «Ordnung im Rack»
- Netzwerk-Lehrstoff:
  - Level 21 Internet und NAT: Übergabepunkt des Providers (ONT) und Provider-Netz mit Webseite
  - Level 22 DNS: DNS-Server mit Forwarder, DNS am Notebook
  - Level 23 IPv6: Doppelbetrieb, SLAAC und feste Adressen
  - Level 24 VPN: zweiter Provider, IPsec-Tunnel Zürich–Bern
  - Level 25 Backup: Sicherungsjob und Wiederherstellung nach Totalausfall
  - Level 26 Monitoring: NTP, SNMP-Überwachung und Traps
- Level 27 Zutritt:
  - Badge-Leser an der Raumtür; Badges je Raum und Rack nach Least Privilege; Zutrittsprotokoll mit Vorfall in der Nacht
  - Rack-Türen vorne und hinten zum Schliessen und Abschliessen. An einem abgeschlossenen Rack lässt sich nichts stecken oder ausbauen
- Level-Editor für Lehrpersonen (Admin-Board):
  - Eigene Levels aus einem eingebauten oder leer, mit Zielen, Katalog, Budget und Störungen
  - Startzustand im Spiel bauen, Bauplan «fertig aufgebaut», Sterne-Zeiten, Vorschau des Startzustands
  - Prüfung im Kern, Probelauf, Freigabe je Klasse, Austausch als Datei
- Physik: Bürostuhl lässt sich wegschieben, Stolpern über Kabel im Gang, Kabel ohne Durchhang rutschen im Betrieb heraus, neue Geräte gleiten ins Rack
- Klang: Lüfter je nach Last und Hitze, Alarm bei Überhitzung oder Brand, Klick beim Stecken, Türen und Badge-Leser. Lautstärke im Menü (Anzeige → Ton)
- Offline-Modus: Das Spiel startet auch ohne Internet und lässt sich als App installieren
- Touch: Knöpfe für Hüpfen, Hilfe, Tipp und Abbrechen je nach Lage; Hilfe-Reiter für Tablets
- leyoNET-Kern 1.15.0 (NTP, SNMP, TFTP, Datensicherung, VPN in der Konsole)

### Behoben

- Kollision: Bei wenigen Bildern pro Sekunde lief man nicht mehr durch Wände und Racks; Team-Figuren blockieren; die Kamera stösst an gekaufte Racks

## 1.5.1 – 2026-12-02

### Neu

- Das Original-Logo von leyoNET mit Intro-Animation im Ladeschirm (Knoten, Linien, «NET» wird getippt), im Startmenü, in der Level-Auswahl, im Admin-Board, auf dem Zertifikat und auf dem Netzplan an der Wand

### Schneller

- Spiel-Dateien (Code, 3D-Modelle) bleiben ein Jahr im Browser-Cache; ab dem zweiten Start lädt der Browser nur noch, was sich geändert hat
- Erster Aufruf rund 3,5 MB kleiner: Der Raum lädt 9,2 statt 12,7 MB (kleinere Relief-Texturen für Kleinteile und Decke)
- Levelstart: Das Spiel stockt nach dem Ladeschirm nicht mehr. Shader und Texturen werden vorbereitet, solange der Ladeschirm steht, und die Kabel-Berechnung beim Start ist etwa zehnmal schneller

## 1.5.0 – 2026-12-02

### Behoben

- Level 12–14: Das vom Szenario verlegte Notebook-Kabel kostete beim Start CHF 50 Stolperfallen-Busse. Vom Szenario verlegte Kabel kosten keine Busse mehr

### Neu

- Kabelfahnen: im Shop (Zubehör, CHF 1), Fahne in die Hand, gesteckten Port anvisieren, E und Text eintippen (Vorschlag «SW1/07-PP1/07»). Die Fahne hängt an beiden Kabelenden; fertig verlegte Datenkabel tragen schon eine
- Abzeichen «Dokumentiert»: jedes Gerät mit Etikett, jedes Datenkabel mit Fahne, mindestens eins selbst angebracht
- Netzplan zeigt eigene Geräte-Etiketten, z. B. «Core Zürich (SW1)»
- Verbundaufgaben zählen für den Rang: 150 XP je Stern, Abzeichen «Beim ersten Mal abgenommen» und «Im Zeitplan» (vergibt der Klassen-Server bei der Abnahme); im Profil und im Admin-Board (Rang, CSV)
- Level 16 «Fremdes Rechenzentrum: Fehlersuche»: jedes Mal vier andere, zufällige Fehler aus acht Arten (vertauschte Etiketten, falsche Kabelfahne, Schleife ohne Spanning Tree, falsche IP, abgeschalteter Port, Webserver aus, defektes Kabel, fehlendes Stromkabel). Taste G gibt einen Hinweis, erst allgemein, dann genau; ohne Hinweis gibt es das Abzeichen «Spürnase»
- Strom-Redundanz: Server haben zwei steckbare Netzteile (PSU1, PSU2); ein Gerät läuft, solange eines davon Strom bekommt. Neu im Shop: USV 2 HE mit Eingang und vier Ausgängen, LEDs zeigen Netz oder Akku
- Neue Störungen im Betrieb: Stromausfall einer PDU und Netzausfall im ganzen Gebäude (auch für Lehrpersonen im Admin-Board). Ohne Dienstunterbruch überbrückt, gibt es eine Prämie
- Level 17 «Strom-Redundanz: A/B-Speisung und USV»: das Rechenzentrum der Shop AG gegen PDU-Ausfall und Blackout absichern

## 1.4.0 – 2026-12-02

Neue Funktionen; alte Spielstände und Ergebnisse bleiben gültig.

### Neu

- Geräte-Etiketten: im Shop kaufen (Zubehör, CHF 1), Gerät anvisieren, E und Text eintippen. Das Etikett klebt vorne am Gerät (Rack-Geräte auf der Front, Notebooks auf der Handballenauflage); umschreiben ist gratis. Fertig aufgebaute Geräte sind schon mit ihrem Namen beschriftet
- Zurück-Knopf oben links in jedem Fenster statt am Ende der Seite
- Startmenü: Link «Für Lehrpersonen: Admin-Board» unten

### Behoben

- Kabel zwischen zwei Notebooks liefen durch das Gerät. Jetzt führen sie hinten herum, bei einem zu kurzen Kabel vorne herum

## 1.3.0 – 2026-12-02

Neue Funktionen; alte Spielstände und Ergebnisse bleiben gültig (Abzeichen gibt es ab dem nächsten geschafften Lauf).

**Höhepunkte:** Abzeichen, Ränge vom «Patch-Azubi» bis zum «RZ-Architekt», Zertifikate zum Drucken und ein neues Level 15
mit Spanning Tree.

### Neues Level

- Level 15 «Ring ohne Sturm (Spanning Tree)»: drei Switches im Ring. Ohne Spanning Tree legt ein Broadcast-Sturm das Netz lahm, mit klassischem STP dauert die Umschaltung nach einem Kabelausfall zu lange, mit Rapid Spanning Tree geht sie in Sekunden

### Abzeichen, Ränge und Zertifikate

- Abzeichen je Level: Ordentlich verkabelt (Stolperfallen an, keine Busse), Sparfuchs (nichts Unnötiges gekauft), Ohne Fehlgriff, Unter 10 Minuten, Teamarbeit, Störungen im Griff, Loop-Killer (Switch-Schleife mit Rapid Spanning Tree gesichert, in jedem Level). In einer Klasse vergibt sie der Server nach dem Nachspielen
- Ränge von «Patch-Azubi» bis «RZ-Architekt»: XP für jedes geschaffte Level und jedes neue Abzeichen; Wiederholen bringt nur fehlende Abzeichen
- Menü → Profil: Rang, XP und Abzeichen je Level; «Level geschafft» zeigt neue Abzeichen und den neuen Rang
- Zertifikat je Level zum Drucken oder als PDF (mit Pseudonym; ohne Klasse mit einem Namen, der nur gedruckt wird)
- Admin-Board: Rang je Pseudonym, Abzeichen in der Tabelle und in der CSV

## 1.2.0 – 2026-12-02

Neue Funktionen; alte Spielstände bleiben gültig.

**Höhepunkte:** Mehrspieler im selben Rechenzentrum, sieben neue Levels (8–14) mit Servern, Redundanz, Sicherheit,
Betrieb und physischen Vorfällen, Kabelphysik mit Stolperfallen, Controller-Steuerung und ein Browser auf dem Notebook.

### Mehrspieler

- Team: bis zu 4 Personen bauen im selben Rechenzentrum (Esc → Team). Team öffnen gibt einen Code, die anderen treten bei (in einer Klasse auch aus einer Liste); die anderen erscheinen als Figur mit Namen, alles Gebaute sehen alle sofort. Geschafft zählt für das ganze Team, ohne Bestzeit. Die Lehrperson kann Teams pro Klasse ausschalten
- Springen: Leertaste (auf dem Controller rechten Stick drücken), etwa 45 cm hoch; die Taste lässt sich in den Einstellungen ändern

### Neue Levels

- Level 8 «Webserver mit Load Balancer» und Level 9 «Zwei Router, ein Gateway (VRRP)», je mit Ausfalltest
- Level 10 «Webserver härten» (STRIDE D, E, R: SYN-Flood, SSH-Passwort raten, Nachweis per Syslog) und Level 11 «Angriff im LAN» (S, T: ARP-Spoofing, falscher DHCP-Server)
- Level 12 «Betrieb»: ein laufendes Rechenzentrum übernehmen. Kundendienste bringen alle 15 s Geld, Ausfälle kosten SLA-Strafen, Störungen kommen von selbst; Reiter «Monitoring» mit Verfügbarkeit und Einnahmen. Der Server prüft, dass die Betriebstakte nicht schneller als die Uhr kamen
- Level 13 «Zwei Standorte, ein Webauftritt»: Zürich (Rack B4) und Bern (Rack A1), verbunden per Trunk über die Gitterrinne und statische Routen; der Load Balancer verteilt auf beide Standorte, fällt Zürich aus, liefert Bern
- Level 14 «Physische Sicherheit»: fremder USB-Stick auf dem Tisch (melden statt einstecken – sonst tippt er als BadUSB Befehle, Notebook neu aufsetzen), defekte Festplatte im RAID 1 (Server → Speicher, Hot-Swap; fallen beide aus, sind die Daten weg), Brand mit Rauch und Alarm (30 s, CO₂-Löscher, sonst ist das Gerät Schrott). Neu im Shop: CO₂-Löscher und Ersatz-Festplatte; neue 3D-Teile USB-Stick und CO₂-Löscher

### Server, Netz und Sicherheit

- Server im Rack: Netzwerkanschluss NIC1, Verwaltung mit E (IP, Webserver, Load Balancer)
- Notebook: neuer Reiter «Browser» – Webseiten von Servern im simulierten Netz öffnen, mit Ablauf (DNS, TCP, HTTP), Quelltext, Links und Zurück; curl zeigt jetzt den Seiteninhalt
- Sicherheit: Reiter «Sicherheit» an Notebook und Server (ARP-Wächter, SYN-Cookies, Syslog-Server, Warnungen, empfangene Meldungen); Notebooks auch per DHCP
- leyoNET-Kern auf v1.12.0 (Sicherheits-Szenarien, Redundanz und Lastverteilung als Grundlage für neue Levels)

### Für Lehrpersonen

- Stolperfallen pro Klasse: frei wählbar, für alle ein oder für alle aus (Admin-Board → Einstellungen). Eingeschaltet kostet jedes Kabel im Gang CHF 50
- Live-Angriffe: Die Lehrperson schickt im Admin-Board einen Angriff an eine Person oder alle; wer ein Level in unter 10 Minuten schafft, bekommt einen Bonus-Angriff. Oben links steht, ob er wirkt und was hilft; das Board zeigt «wirkt» / «abgewehrt». Pro Klasse: automatisch, nur Lehrperson oder aus
- Störungen als Tickets: Kabel defekt, Stromkabel heraus, Switch-Port abgeschaltet, Webdienst gestoppt. Ticket oben links und im Reiter «Helpdesk» am Notebook, es schliesst sich, sobald der Fehler behoben ist (Prämie). Defekte Kabel landen nicht mehr im Inventar. Die Lehrperson kann Störungen und physische Vorfälle an eine Person oder alle schicken

### Bedienung

- Controller (Xbox, PlayStation, Gamepad-API): gehen, umsehen, benutzen, Hotbar, Shop/Inventar/Netzplan/Menü, Fenster mit Steuerkreuz bedienen; Hilfe-Reiter «Controller»
- Shop: Filter, Budget und Meldung bleiben beim Scrollen oben sichtbar
- Inventar: Artikel anklicken nimmt ihn in die Hand und schliesst das Fenster direkt

### Kabelphysik

- Kabel hängen wie echte Kabel durch und liegen auf dem Boden, auf dem Tisch und übereinander. Sie gehen nicht durch Rack-Wände, Geräte, Raumwände, Tischbeine oder andere Kabel. Standard ist an; abschalten unter Einstellungen → Grafik («Kabelphysik»), dann lädt ein volles Rechenzentrum schneller
- Stolperfalle: Liegt ein Kabel im Gang auf dem Boden, markiert ein gelber Ring die Stelle, und es kostet eine Busse von CHF 50 (einmal je gestecktem Kabel). Ein Hinweis schlägt ein kürzeres Kabel oder den Weg über Patchpanel und Trunk vor. Abschaltbar unter Einstellungen → Anzeige; die Lehrperson kann es im Admin-Board pro Klasse für alle ein- oder ausschalten («für alle ein» schaltet auch die Kabelphysik ein)

### Korrekturen

- Kabel: ein gestecktes Kabel zeigt seine echte Länge – ein 2-m-Kabel hängt tiefer als ein 1-m-Kabel zwischen denselben Ports (vorher immer die kürzeste passende Länge). Kabel ändern ihre Form nicht mehr, wenn anderswo eines abgezogen wird (vorher hing die Form vom Inventar ab)
- Ping-Ziele von Notebooks zählen erst, wenn der Ping auch ausgeführt wurde; vorher steht das Ziel auf «bereit» mit Hinweis. Webseiten-Ziele zählen erst, wenn die Seite im Browser des Notebooks geöffnet wurde
- Server-Tests: Level 1 im Test pingt jetzt
- Herkunfts-Bot: Adressen im simulierten Netz (privat, Dokumentation) brauchen keinen Registereintrag

## 1.1.0 – 2026-11-24

- Admin-Board: Statistik mit Spielern (jetzt, insgesamt, online, aktiv), Spielstarts, Levels, Verbundaufgaben, Klassen und Verlauf über 30 Tage; nur Zahlen
- Live (dc.leyonet.ch) geht nur noch `main`
- Unauffälliger Link vom Startbildschirm ins Admin-Board

## 1.0.0 – 2026-11-24

Erste vollständige Version, spielbar auf <https://dc.leyonet.ch>.

- 7 Levels: Kabel und Ping, Rack und Uplink, Konsole, Router, Firewall, Glasfaser, Core-Switch mit VLAN-Routing und SSH
- 5 Verbundaufgaben für die ganze Klasse, vom Server geprüft, mit Dashboard und Abnahme
- Klassen mit Pseudonymen, Admin-Board mit Zwei-Faktor-Anmeldung, Löschfristen
- Spielstände (Server oder Datei), Willkommensmenü, Hilfe, frei belegbare Tasten, Grafikstufen, Touch
- Freies Bauen und Demo-Rechenzentrum mit Zugangscode
- Startbildschirm mit Knopf «Projekt unterstützen» (Patreon)
- Alle Adressen, Befehle und Verbindungen rechnet der leyoNET-Simulationskern

Bekannte Grenzen: auf dem iPad und auf schwachen Grafikkarten noch wenig erprobt; Server im Rack haben noch keine Netzwerkports.

## 0.0.15 – 2026-11-24

- Zurück-Knöpfe: von der Level-Auswahl zum Startbildschirm, vom Level-Start zur Auswahl

## 0.0.14 – 2026-11-24

- ping an der Konsole von Router, Core-Switch und Firewall zeigt das Ergebnis
- show an der Konsole zeigt den laufenden Zustand: gelernte Routen (OSPF, BGP), Nachbarn, DHCP-Adressen

## 0.0.13 – 2026-11-24

- Spielstände: mit Klasse auf dem Server, sonst oder wenn zu gross als Datei; jederzeit wieder öffnen
- Willkommensmenü und Hilfe
- Einstellungen: Tasten frei belegen, Grafikqualität, FPS-Anzeige, Tastenhinweise ein/aus
- Freies Bauen mit unbegrenztem Budget braucht einen Zugangscode

## 0.0.12 – 2026-11-23

- Verbundaufgaben: fünf gemeinsame Aufgaben (★ bis ★★★★★), freigegeben von der Lehrperson; jeder Platz baut einen Standort mit eigenen Adressen (Taste J)
- Dashboard für den Beamer und Abnahme im Admin-Board
- Notebook-Terminal: curl

## 0.0.11 – 2026-11-23

- Kabel über den Racks sind angeschlossen: jedes Rack hat zwei Zuleitungen vom Abgangskasten durchs Dach bis zur PDU
- Trunks reichen bis ins Patchpanel
- Racks und Geräte besser lesbar (mehr Umgebungslicht)

## 0.0.10 – 2026-11-23

- Graffiti an den Wänden mit dem gesprayten ly
- Weniger Zeichenaufrufe: der Raum läuft auf schwächeren Geräten flüssiger

## 0.0.9 – 2026-11-23

- Klassen mit Pseudonymen und Admin-Board für Lehrpersonen (wenn der Server läuft)
- Speedrun-Timer mit Bestzeiten, ein- und ausschaltbar (T)
- Level neu starten im Menü
- Minikarte läuft auch beim Sprinten flüssig

## 0.0.8 – 2026-11-23

- Grosses Pult mit 19-Zoll-Gestell: Geräte vorkonfigurieren, die Konfiguration bleibt beim Umbau ins Rack
- Steckdosenleiste am Pult, Stromleiste 1 HE im Shop
- Tischdose mit 8 Ports: Leitung über die Decke auf ein Patchpanel nach Wahl
- Trunks laufen über die Gitterrinnen statt unter dem Boden

## 0.0.7 – 2026-11-23

- Neuer Auftritt im Stil von leyonet.ch
- Netzplan (N) und Minikarte (M): zeichnet mit, was gebaut wird
- Bildschirm an der Wand zeigt das Projekt live, wie in leyoNET
- Lichtschalter neben der Tür
- Steuerung per Touch (iPad)
- Level starten: selbst aufbauen oder fertig aufgebaut
- Über leyoNET DC, Quellen und Lizenzen, geprüft vom Herkunfts-Bot

## 0.0.6 – 2026-11-20

- Esc-Menü mit Version, Impressum und Datenschutz
- Zoom mit der rechten Maustaste
- Mit dem Stuhl am Pult entlangrollen (A/D)
- Lichtschalter
- Strom für KVM-Konsole und Server (Netzteil-Buchse)
- leyoNET-Favicon

## 0.0.5 – 2026-11-20

- Bauen statt Vorfinden: Racks, Geräte und Notebooks kaufen und einbauen
- Raum v3: 8 × 6 m mit Glasfront, 8 Rack-Plätze, Pult mit Stuhl
- Trunk zwischen Racks, Sandbox und Demo-Rechenzentrum
- Realismus: schwarze Racks, Kabeltrassen, helle Lochplatten

## 0.0.4 – 2026-11-20

- Erste Version auf dev-dc.leyonet.ch
- Detailliertes Notebook
- Inventar wählbar

## 0.0.3 – 2026-11-19

- Router, Firewall, Glasfaser mit SFP-Modulen, KVM, Core-Switch
- Strom per PDU
- Levels 4–7

## 0.0.2 – 2026-11-19

- leyoNET-Simulationskern eingebunden
- Notebooks mit Netzwerk und Terminal, Konsole, Shop
- Levels 1–3

## 0.0.1 – 2026-11-19

- Serverraum mit Rack im Browser
- Ports anwählen und Kabel stecken
