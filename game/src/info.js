// Plan v4 (Esc-Menue): Version, Versionsliste, Impressum, Datenschutz.
// Impressum/Datenschutz: aus den Vorlagen vendor/leyonet/website/httpdocs/{impressum,datenschutz}.vorlage.html
// uebernommen (User-Entscheid 2026-11-20). Angaben vom User (2026-11-24) -
// hier werden KEINE Adressdaten erfunden. Der DC-Abschnitt beschreibt nur, was dieses Spiel wirklich speichert.

export const VERSION = '2.4.0';

/** Versionsliste (neueste zuerst) */
export const CHANGES = [
  { v: '2.4.0', date: '2026-12-30', items: ['leyoOS auf den Netzgeräten: Im Notebook-Browser die Adresse eines Core-Switches, Routers oder einer Firewall eingeben, anmelden mit dem Benutzer aus der Gerätekonsole',
    'Server-Racks mit Lochblechtüren und detailliertem Schrank',
    'Serverraum: neues Licht, Doppelboden mit Lochplatten, Sichtbeton, Bürostuhl mit Netzrücken',
    'Gebäude aussen aus einem Guss: Faserzementfassade, Flachdach, Eingang mit Vordach, Platz aus Betonplatten',
    'Büros: Bilder nicht mehr schwarz, Netzlehnen, neutraleres Licht, Kontaktschatten unter Möbeln',
    'Kontaktschatten unter Geräten auf Boden und Tisch wieder sichtbar'] },
  { v: '2.3.1', date: '2026-12-24', items: ['Desktop-App: Nach einem Update zeigt sie die neue Version (vorher blieb sie auf dem Stand des ersten Starts stehen)'] },
  { v: '2.3.0', date: '2026-12-24', items: ['Team: Figuren in Teamfarbe, Team-Chat mit Schnellantworten und Markierungen, Team gegen Team mit Rangliste',
    'Neue Levels 42–49: HTTPS mit eigener CA, WLAN-Sicherheit (WPA3, RADIUS), Bluetooth, verschlüsseltes DNS, Reverse Proxy, VPN-Einwahl, BLE-Sensor, neue Datendose',
    'Hausinstallationsplan: neue Doppeldosen frei an den Brüstungskanal setzen («Dose setzen»)',
    'Router-Fenster mit VPN-Einwahl, Notebook-Reiter «VPN», Konsole «show environment», LLDP-Netzkarte am Wandbildschirm',
    'HD: Umgebungsverdeckung (weiche Kontaktschatten), abschaltbar', 'Flüssiger auf schwacher Grafik, Licht und Farben wie in Blender',
    'Behoben: Hausinstallationsplan verlor nach der ersten Aktion seinen Zustand'] },
  { v: '2.2.1', date: '2026-12-16', items: ['Linux-App: Wände, Boden und Geräte erscheinen nicht mehr schwarz, weiss oder ohne Textur', 'leyoNET-Kern aktualisiert'] },
  { v: '2.2.0', date: '2026-12-15', items: ['Anleitung zum Level (Taste F) mit Schritten (Levels 1–11), Kaufliste und Hinweisen; Taste G zeigt einen Hinweis zum nächsten offenen Ziel',
    'Verbundaufgaben: Die Lehrperson wählt «Selbst bauen», «Fertig aufgebaut» oder «Fehlersuche» mit Anzahl und Art der Fehler',
    'Fehlersuche üben: nach einem geschafften Level im eigenen Aufbau zufällige Fehler finden',
    'Schnellerer Start, Ladeanzeige mit Restzeit; Esc führt ins Menü und zurück, Fenster schliessen mit ihrer eigenen Taste',
    'Flüssiger auf schwacher Grafik, Auflösung passt sich selbst an',
    'Bürotrakt und Levels 28–35 gibt es nur noch in der Desktop-App (Download an den gesperrten Türen)'] },
  { v: '2.1.0', date: '2026-12-09', items: ['Ticketsystem (Taste U) mit Priorität, Kategorie, meldender Person, Notizen und Rückfragen; Funktionsprofile Stufe 1–5 für Lehrpersonen',
    'Ostflügel: Gang Ost, Etagenverteiler, Druck/Kopie, Büro der Leitung, Grossraumbüro 2 und Empfang; Hausinstallationsplan (Taste P) mit Elektriker, Offerte und Messprotokoll',
    'Telefonie: IP-Telefone mit Strom über das Kabel (PoE), Telefonanlage, QoS für Sprache; WLAN mit Decken-Access-Points, WLAN-Controller, Funkabdeckung (Taste V) und Handy mit Roaming (Taste O)',
    'Fünf neue Levels 31–35 und neue Störungen: Telefon dunkel, Gespräch abgehackt, WLAN weg, Gäste im Büro-Netz',
    'Desktop-App für Windows und Linux: läuft ohne Internet, Server für Klasse und Team in den Einstellungen'] },
  { v: '2.0.0', date: '2026-12-08', items: ['Bürotrakt hinter dem Gang: Grossraumbüro, Servicedesk und Besprechungsraum sind begehbar, mit Arbeitsplätzen und Namensschildern',
    'Netz bis an den Arbeitsplatz: Datendosen im Brüstungskanal, fest verbunden mit dem Gebäude-Panel im Serverraum; Desktop-PC, Notebook und Dockingstation',
    'Drei neue Levels 28–30: Arbeitsplätze anschliessen, Servicedesk mit Meldungen von Mitarbeitenden, Gäste-Netz im Besprechungsraum',
    'Level-Editor: Bürotrakt und Belegung der Dosen einstellbar; Lehrperson kann die Störung «Port im falschen VLAN» schicken'] },
  { v: '1.9.0', date: '2026-12-08', items: ['Die Tür des Serverraums lässt sich öffnen: dahinter ein Gang mit Servicedesk, Büros und Besprechung (bald der Bürokomplex)',
    'Unterverteilung und Saugheber hängen neu und verdecken keine Graffitis mehr',
    'Schriftzug der Sehenswürdigkeit in Schreibmaschinenschrift und warmem Kupfer; die Buchstaben leuchten von innen',
    'Netzplan-Bildschirm mit R aus- und einschalten'] },
  { v: '1.8.0', date: '2026-12-08', items: ['Racks 1,2 m tief: hinten eine Kabelführung für Datenkabel, Dachschlitz nach oben, Steckdosenleisten ganz hinten mit Zuleitung von unten',
    'Doppelboden: Stromleitungen laufen unter dem Boden; mit dem Saugheber an der Wand hebst du Bodenplatten an und setzt sie wieder ein',
    'Datenkabel zwischen Racks gehen durch den Dachschlitz in die Gitterrinne; Switch vorne zu Server hinten braucht jetzt 2 m',
    'Aussenwelt: Wiese bis zum Horizont, blauer Himmel, die Sonne geht auf und unter; draussen steht eine Sehenswürdigkeit'] },
  { v: '1.7.0', date: '2026-12-08', items: ['Kabel im Rack laufen durch Seitenspalt und Kabelkanal hinten, nie mehr durch die Geräte; Platz für die Steckdosenleiste bleibt frei',
    'Echte Kabellängen: das Spiel rechnet den Weg im Rack nach, ein zu kurzes Kabel lässt sich nicht stecken; neu im Shop Patchkabel 1,5 m',
    'Bürostuhl fährt auf einer Schiene am Pult entlang, auch im Sitzen, und springt nicht mehr weg',
    'Statistik im Admin-Board: Abschlüsse je Level seit Beginn, eigene Levels, Sicherung gegen Datenverlust'] },
  { v: '1.6.0', date: '2026-12-08', items: ['Zehn neue Levels 18–27: Kühlung, Strombudget, Change-Management, Internet und NAT, DNS, IPv6, VPN, Backup, Monitoring (NTP, SNMP), Zutritt mit Badges und Rack-Schlössern',
    'Offline spielbar und als App installierbar; Touch-Steuerung für Tablets ergänzt',
    'Level-Editor für Lehrpersonen: eigene Levels mit Startzustand, Bauplan, Sterne-Zeiten, Probelauf und Freigabe je Klasse',
    'Physik und Klang: Stuhl wegschieben, Stolpern über Kabel, Kabel unter Zug, Rack-Türen, Lüfter, Alarm und Steckerklick',
    'Note für die Kabelordnung am Level-Ende'] },
  { v: '1.5.1', date: '2026-12-02', items: ['Original-Logo von leyoNET mit Intro-Animation im Ladeschirm, in den Menüs, im Admin-Board, auf Zertifikat und Netzplan', 'Schneller: Spiel-Dateien bleiben im Browser-Cache, Levelstart ohne Stocken'] },
  { v: '1.5.0', date: '2026-12-02', items: ['Level 16: Fehlersuche im fremden Rechenzentrum – jedes Mal andere Fehler, Taste G gibt Hinweise',
    'Level 17: Strom-Redundanz mit zwei Netzteilen je Server und USV; Stromausfall und Blackout im Betrieb',
    'Kabelfahnen und Abzeichen «Dokumentiert», «Spürnase»; Netzplan zeigt eigene Etiketten', 'Verbundaufgaben zählen für den Rang (XP, zwei Abzeichen)'] },
  { v: '1.4.0', date: '2026-12-02', items: ['Geräte-Etiketten: kaufen, Gerät anvisieren, beschriften – fertig aufgebaute Geräte sind schon beschriftet',
    'Zurück-Knopf oben in jedem Fenster', 'Kabel zwischen Notebooks laufen um das Gerät herum statt hindurch', 'Startmenü: Link zum Admin-Board für Lehrpersonen'] },
  { v: '1.3.0', date: '2026-12-02', items: ['Abzeichen je Level und Ränge vom Patch-Azubi bis zum RZ-Architekt (Menü → Profil)', 'Zertifikat je Level zum Drucken oder als PDF',
    'Level 15: Ring ohne Sturm – Spanning Tree und Rapid Spanning Tree', 'Admin-Board: Rang und Abzeichen je Pseudonym, auch in der CSV'] },
  { v: '1.2.0', date: '2026-12-02', items: ['Team: bis zu 4 Personen bauen im selben Rechenzentrum (Esc → Team)', 'Sieben neue Levels (8–14): Load Balancer, VRRP, Härten, Angriff im LAN, Betrieb, zwei Standorte, physische Sicherheit',
    'Kabelphysik: Kabel hängen und liegen wie echte Kabel; Stolperfalle im Gang kostet CHF 50', 'Controller-Steuerung, Springen, Browser auf dem Notebook', 'Lehrpersonen: Live-Angriffe, Störungen als Tickets, Stolperfallen pro Klasse'] },
  { v: '1.1.0', date: '2026-11-24', items: ['Admin-Board: Statistik mit Spielern, Spielstarts, Levels, Verbundaufgaben und Klassen'] },
  { v: '1.0.0', date: '2026-11-24', items: ['Erste vollständige Version: 7 Levels, 5 Verbundaufgaben, Klassen mit Admin-Board, Spielstände', 'Lizenz- und Urheberangaben im Spiel, Aufräumen des Quelltexts', 'Startbildschirm: Projekt unterstützen'] },
  { v: '0.0.15', date: '2026-11-24', items: ['Zurück-Knöpfe: von der Level-Auswahl zum Startbildschirm, vom Level-Start zur Auswahl'] },
  { v: '0.0.14', date: '2026-11-24', items: ['ping an der Konsole von Router, Core-Switch und Firewall zeigt das Ergebnis', 'show an der Konsole zeigt den laufenden Zustand: gelernte Routen (OSPF, BGP), Nachbarn, DHCP-Adressen'] },
  { v: '0.0.13', date: '2026-11-24', items: ['Spielstände: mit Klasse auf dem Server, sonst oder wenn zu gross als Datei; jederzeit wieder öffnen', 'Willkommensmenü und Hilfe',
    'Einstellungen: Tasten frei belegen, Grafikqualität, FPS-Anzeige, Tastenhinweise ein/aus', 'Freies Bauen mit unbegrenztem Budget braucht einen Zugangscode'] },
  { v: '0.0.12', date: '2026-11-23', items: ['Verbundaufgaben: fünf gemeinsame Aufgaben (★ bis ★★★★★), freigegeben von der Lehrperson; jeder Platz baut einen Standort mit eigenen Adressen (Taste J)',
    'Dashboard für den Beamer und Abnahme im Admin-Board', 'Notebook-Terminal: curl'] },
  { v: '0.0.11', date: '2026-11-23', items: ['Kabel über den Racks sind angeschlossen: jedes Rack hat zwei Zuleitungen vom Abgangskasten durchs Dach bis zur PDU', 'Trunks reichen bis ins Patchpanel', 'Racks und Geräte besser lesbar (mehr Umgebungslicht)'] },
  { v: '0.0.10', date: '2026-11-23', items: ['Graffiti an den Wänden mit dem gesprayten ly', 'Weniger Zeichenaufrufe: der Raum läuft auf schwächeren Geräten flüssiger'] },
  { v: '0.0.9', date: '2026-11-23', items: ['Klassen mit Pseudonymen und Admin-Board für Lehrpersonen (wenn der Server läuft)', 'Speedrun-Timer mit Bestzeiten, ein- und ausschaltbar (T)', 'Level neu starten im Menü', 'Minikarte läuft auch beim Sprinten flüssig'] },
  { v: '0.0.8', date: '2026-11-23', items: ['Grosses Pult mit 19-Zoll-Gestell: Geräte vorkonfigurieren, die Konfiguration bleibt beim Umbau ins Rack',
    'Steckdosenleiste am Pult, Stromleiste 1 HE im Shop', 'Tischdose mit 8 Ports: Leitung über die Decke auf ein Patchpanel nach Wahl',
    'Trunks laufen über die Gitterrinnen statt unter dem Boden'] },
  { v: '0.0.7', date: '2026-11-23', items: ['Neuer Auftritt im Stil von leyonet.ch', 'Netzplan (N) und Minikarte (M): zeichnet mit, was gebaut wird',
    'Bildschirm an der Wand zeigt das Projekt live, wie in leyoNET', 'Lichtschalter neben der Tür', 'Steuerung per Touch (iPad)', 'Level starten: selbst aufbauen oder fertig aufgebaut',
    'Über leyoNET DC, Quellen und Lizenzen, geprüft vom Herkunfts-Bot'] },
  { v: '0.0.6', date: '2026-11-20', items: ['Esc-Menü mit Version, Impressum und Datenschutz', 'Zoom mit der rechten Maustaste',
    'Mit dem Stuhl am Pult entlangrollen (A/D)', 'Lichtschalter', 'Strom für KVM-Konsole und Server (Netzteil-Buchse)', 'leyoNET-Favicon'] },
  { v: '0.0.5', date: '2026-11-20', items: ['Bauen statt Vorfinden: Racks, Geräte und Notebooks kaufen und einbauen',
    'Raum v3: 8 × 6 m mit Glasfront, 8 Rack-Plätze, Pult mit Stuhl', 'Trunk zwischen Racks, Sandbox und Demo-Rechenzentrum',
    'Realismus: schwarze Racks, Kabeltrassen, helle Lochplatten'] },
  { v: '0.0.4', date: '2026-11-20', items: ['Erste Version auf dev-dc.leyonet.ch', 'Detailliertes Notebook', 'Inventar wählbar'] },
  { v: '0.0.3', date: '2026-11-19', items: ['Router, Firewall, Glasfaser mit SFP-Modulen, KVM, Core-Switch', 'Strom per PDU', 'Levels 4–7'] },
  { v: '0.0.2', date: '2026-11-19', items: ['leyoNET-Simulationskern eingebunden', 'Notebooks mit Netzwerk und Terminal, Konsole, Shop', 'Levels 1–3'] },
  { v: '0.0.1', date: '2026-11-19', items: ['Serverraum mit Rack im Browser', 'Ports anwählen und Kabel stecken'] },
];

/** Installer der Desktop-App: feste Namen im neuesten GitHub-Release (desktop.yml) */
const DL = 'https://github.com/vonam-git/leyoNET-DC/releases/latest/download/';
export const DOWNLOADS = [
  { id: 'win', name: 'Windows', text: 'Installer (.exe)', url: `${DL}leyoNET-DC-Windows-Setup.exe` },
  { id: 'deb', name: 'Linux (Debian, Ubuntu)', text: 'Paket (.deb)', url: `${DL}leyoNET-DC-Linux.deb` },
  { id: 'app', name: 'Linux (andere)', text: 'AppImage, ohne Installation', url: `${DL}leyoNET-DC-Linux.AppImage` },
];
export const LINKS = {
  entwickler: 'https://vonam.ch', projekt: 'https://leyonet.ch', patreon: 'https://patreon.com/leyonet', quelltext: 'https://github.com/vonam-git/leyoNET-DC',
};

const P = (t) => ({ p: t });
const H = (t) => ({ h: t });

export const UEBER = [
  H('Entwickelt von Mark v. A. · vonam.ch'),
  P('Mit Hilfe von KI. Die Ideen, der Unterricht und das letzte Wort kommen von Mark. Die KI (Claude von Anthropic) hat '
    + 'Racks geschraubt, Kabel gebogen und Switches angemalt. Sie hat dabei kein einziges Kabel verknotet und nie nach Kaffee gefragt.'),
  P('Wenn trotzdem etwas nicht läuft: zuerst Layer 1 prüfen (steckt das Kabel?), dann Layer 8 (das sind wir). '
    + 'Beides lässt sich per E-Mail melden, die Adresse steht im Impressum.'),
  H('Unter der Haube'),
  P('Jeder Ping, jedes VLAN und jede Befehlszeile läuft im echten leyoNET-Simulationskern. Das Rechenzentrum drumherum ist nur die schönere Zeichenfläche.'),
  H('Lizenz'),
  P('leyoNET DC, Copyright © 2026 Mark v. A. Freie Software unter der GNU Affero General Public License, Version 3 oder neuer (AGPL-3.0-or-later), '
    + 'ohne jede Gewährleistung. Du darfst sie unter diesen Bedingungen weitergeben und verändern; den Quelltext findest du unten unter «Quelltext». '
    + 'Der Name leyoNET und das Logo sind ausgenommen.'),
  H('Woher kommt was?'),
  P('Das prüft ein Bot bei jeder Änderung: Herkunft und Lizenz von Software, Texturen und Modellen. Was er nicht kennt, kommt nicht ins Spiel. '
    + 'Seine Liste steht im Reiter «Quellen».'),
];

export const IMPRESSUM = [
  H('Verantwortlich für den Inhalt'),
  P('Mark v. A.\n4944 Auswil\nSchweiz\nE-Mail: info(at)leyonet.ch'),
  H('Kontakt'),
  P('Fragen zum Einsatz im Unterricht, Musterlösungen für Lehrpersonen, Fehler oder Ideen: am einfachsten per E-Mail an die Adresse oben.'),
  H('Projekt'),
  P('leyoNET ist ein nicht kommerzielles Projekt von Mark und Mika für den Informatik-Unterricht. Das Programm ist kostenlos und '
    + 'quelloffen unter der Lizenz GNU AGPL 3.0 oder neuer. Der Quellcode liegt auf GitHub. leyoNET DC ist das 3D-Rechenzentrum '
    + 'dazu und steht ebenfalls unter der AGPL 3.0 oder neuer.'),
  P('Der Name «leyoNET» und das Logo sind von der Lizenz ausgenommen und dürfen nicht für abgeleitete Programme verwendet werden.'),
  H('Gewährleistung'),
  P('leyoNET wird kostenlos und ohne jede Gewährleistung zur Verfügung gestellt, wie es die Lizenz GNU AGPL in den Abschnitten '
    + '15 und 16 festhält, soweit das Gesetz dies zulässt.'),
  H('Haftung'),
  P('leyoNET ist ein Lernwerkzeug. Es bildet Netzwerke vereinfacht nach und ersetzt keine Planung oder Prüfung echter Netze. '
    + 'Die Inhalte werden sorgfältig erstellt; für Richtigkeit, Vollständigkeit und Aktualität wird keine Gewähr übernommen. '
    + 'Für Inhalte verlinkter Seiten sind deren Betreiber verantwortlich.'),
  H('3D-Modelle und Texturen'),
  P('Texturen von ambientCG (CC0). Alle Modelle sind für dieses Projekt erstellt.'),
];

export const DATENSCHUTZ = [
  P('Kurz gesagt: leyoNET DC setzt keine Cookies, verwendet keine Analyse- oder Werbedienste und lädt nichts von fremden '
    + 'Servern, auch keine Schriften. Es gilt das Schweizer Datenschutzgesetz (revDSG) und, soweit anwendbar, die DSGVO.'),
  H('Verantwortlich'),
  P('Mark v. A.\n4944 Auswil, Schweiz\ninfo(at)leyonet.ch'),
  H('Aufruf der Seite'),
  P('Beim Aufruf jeder Website übermittelt der Browser technisch bedingt Angaben an den Webserver, darunter die IP-Adresse, '
    + 'Datum und Uhrzeit, die aufgerufene Seite und die Browserkennung. Der Webserver unseres Hosting-Anbieters speichert diese '
    + 'Angaben in Protokolldateien, um den Betrieb und die Sicherheit zu gewährleisten. Sie werden nach 7 Tagen gelöscht und nicht '
    + 'mit anderen Daten zusammengeführt.'),
  P('Der Server steht im Rechenzentrum der Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, in Deutschland. '
    + 'Hosting-Anbieter und Rechenzentrum bearbeiten die Daten nur in unserem Auftrag und nur, soweit es für den Betrieb nötig '
    + 'ist. Deutschland bietet einen dem Schweizer Recht gleichwertigen Datenschutz.'),
  H('Das Spiel'),
  P('Das Spiel läuft vollständig in deinem Browser, auch der Netzwerk-Simulator. Es gibt kein Konto und keinen Namen. '
    + 'Ohne Klasse werden nur deine geschafften Levels, deine Abzeichen, deine Bestzeiten und ob der Timer eingeschaltet ist gespeichert – im Speicher deines '
    + 'Browsers (localStorage, Einträge «leyonet-dc.won», «leyonet-dc.awards», «leyonet-dc.best», «leyonet-dc.timer», «leyonet-dc.settings» mit Tasten, Grafik und Lautstärke, «leyonet-dc.frei» nach dem '
    + 'Freischalten), nicht auf dem Server. Ein als Datei gespeicherter Spielstand liegt nur bei dir. Du kannst sie jederzeit '
    + 'über die Browser-Einstellungen löschen. Damit das Spiel auch ohne Internet startet, legt der Browser die Spieldateien (Code, 3D-Modelle) in seinen Cache; darin sind keine Angaben über dich. Lehrpersonen: Der Level-Editor merkt sich einen Probelauf und einen gebauten Aufbau nur in diesem Browser («leyonet-dc.probe», «leyonet-dc.startzustand»). Ein Name, den du auf ein Zertifikat tippst, wird nur gedruckt und nirgends gespeichert.'),
  H('Klassen'),
  P('Wer mit einem Klassencode beitritt, erhält vom Server ein zufälliges Pseudonym; einen Namen kann man nicht eingeben. Gespeichert werden '
    + 'Pseudonym, Klassenbezeichnung, bestätigte Levels mit Bestzeit, Anzahl, Datum und Abzeichen sowie Prüfsummen der Zugangscodes. Welche Person hinter einem '
    + 'Pseudonym steckt, weiss nur die Lehrperson; der Server erfährt es nicht. Zum Bestätigen schickt das Spiel die Spielschritte eines Levels an den '
    + 'Server; er prüft sie und behält sie nicht (ausser in einem Spielstand, den du selbst speicherst). Bitte in der Simulation keine echten Passwörter verwenden.'),
  P('Die Lehrperson sieht, wer online ist, welches Level läuft, wie viele Ziele erreicht sind, welches Ziel gerade offen ist und wie viele Hinweise du geholt hast, und kann deinen Netzplan live ansehen. Das Spiel zeigt '
    + 'an, solange jemand zuschaut. Der Live-Stand liegt nur im Arbeitsspeicher.'),
  P('Statistik: Der Server zählt, wie oft das Spiel geladen wird, wie viele beitreten, wie viele Levels und Abnahmen bestanden werden und wie viele gleichzeitig '
    + 'online sind. Das sind reine Zahlen je Tag (400 Tage) ohne Bezug zu einer Person; auch wer ohne Klasse spielt, wird nur so mitgezählt.'),
  P('Der Server speichert keine IP-Adressen und setzt keine Cookies. Gegen Missbrauch zählt er Anfragen mit einem gesalzenen Hash der Adresse, nur kurz im '
    + 'Arbeitsspeicher. Im Browser liegen dein Zugang und dein eigener Code (localStorage, «leyonet-dc.klasse»), bis du dich abmeldest.'),
  P('Verbundaufgaben: Gibt die Lehrperson eine Verbundaufgabe frei und beginnst du sie, schickt das Spiel deine Spielschritte laufend an den Server, '
    + 'damit er deinen Standort nachspielen und im Verbund der Klasse prüfen kann. Die Lehrperson sieht Stufe, Ziele und Netzplan deines Standorts (auch auf '
    + 'einem Beamer, mit deinem Pseudonym). Schritte und Netze liegen nur im Arbeitsspeicher und werden spätestens nach 24 Stunden oder mit einem Neustart '
    + 'gelöscht. Gespeichert werden deine Platznummer und das Ergebnis einer Abnahme (erfüllte und fehlende Ziele, Zeit, Datum).'),
  P('Team: Bist du in einem Team, schickt das Spiel deine Spielschritte, deine Position im Raum und deine Nachrichten im Team-Chat '
    + '(höchstens 200 Zeichen, auch «Hier!»-Markierungen) an den Server. Sehen können das nur die Personen im selben Team (mit Pseudonym oder als «Gast»); '
    + 'im Wettkampf sehen die anderen Teams nur Team-Code, Namen und Anzahl erreichter Ziele. Alles liegt nur im Arbeitsspeicher und ist 30 Minuten '
    + 'nach der letzten Aktivität oder mit einem Neustart weg; die letzten 50 Nachrichten je Team werden dabei mitgelöscht. Die Lehrperson kann Teams '
    + 'und den Chat für die Klasse ausschalten. Bitte im Chat keine persönlichen Angaben schreiben.'),
  P('Spielstände: Speicherst du in einer Klasse einen Spielstand, liegen Level, Spielschritte, Position und Zeit verschlüsselt auf dem Server, höchstens '
    + 'fünf Stück, verknüpft mit deinem Pseudonym. Du kannst sie einzeln löschen; sonst werden sie mit dem Pseudonym gelöscht.'),
  P('Löschung: jederzeit selbst mit «Klasse verlassen und Daten löschen», sonst automatisch drei Monate nach dem eingestellten Semesterende. Das '
    + 'Protokoll der Lehrpersonen-Aktionen (Konto, Aktion, Klasse oder Pseudonym) wird nach zwei Jahren gelöscht.'),
  H('Links'),
  P('Erst ein Klick auf «Quelltext» oder auf einen Download der Desktop-App verbindet den Browser mit GitHub (GitHub Inc., USA), ein Klick auf «Unterstützen» oder «Projekt unterstützen» mit Patreon '
    + '(Patreon Inc., USA) und ein Klick auf «vonam.ch» oder «leyonet.ch» mit diesen Seiten. Die angeklickte Seite erhält dabei technisch '
    + 'bedingt die IP-Adresse und die Browserkennung, und es gelten ihre eigenen Datenschutzbestimmungen. Eingebunden wird nichts davon.'),
];
