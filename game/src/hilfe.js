// Texte: Willkommen + Hilfe. {aktion} wird durch die aktuelle Taste ersetzt (settings.fill).
import { LEVEL_COUNT } from './levels.js';
const H = (h) => ({ h });
const P = (p) => ({ p });

export const WILLKOMMEN = {
  titel: 'Datacenter Simulator leyoNET',
  lead: 'DC steht für Datacenter, auf Deutsch Rechenzentrum: der Raum, in dem die Server und Netzwerkgeräte stehen, über die Websites, Schulplattformen und Chats laufen.',
  text: 'Hier baust du so einen Raum selbst. Du kaufst Racks, Switches, Router und Kabel, baust alles ein, schliesst den Strom an und konfigurierst die Geräte wie in echt. '
    + 'Ob dein Netz funktioniert, entscheidet der leyoNET-Simulationskern: Jeder Ping und jedes VLAN wird wirklich gerechnet.',
  schritte: ['Level wählen. Level 1 braucht nur zwei Notebooks und ein Kabel.', 'In den Raum klicken: Die Maus schaut jetzt um dich herum, mit {forward} {left} {back} {right} gehst du.',
    'Mit {shop} einkaufen, mit {use} oder Linksklick einbauen und einstecken.', 'Links oben stehen die Ziele. Esc öffnet jederzeit das Menü mit Speichern, Einstellungen und Hilfe.'],
  hinweis: 'Unten im Bild zeigt eine Leiste die wichtigsten Tasten. Sie lässt sich mit {hints} aus- und wieder einblenden. Was {use} gerade tun würde, steht immer beim Fadenkreuz.',
  touch: 'Auf dem Tablet: links mit dem Daumen gehen, rechts wischen zum Umsehen, antippen zum Benutzen, Daumen ganz nach vorn = rennen. Knöpfe: Hüpfen, C ducken, R ausbauen, Q abbrechen (nur mit angefangenem Kabel), Tipp (Hinweis zum nächsten Ziel). In der Hand-Leiste unten antippen, was du in die Hand nehmen willst. Über das Teilen-Menü des Browsers «Zum Home-Bildschirm» installieren, dann läuft das Spiel auch offline. Ein Controller (Xbox, PlayStation) geht auch: siehe Hilfe → Controller.',
};

export const HILFE = {
  Start: [
    H('Worum geht es?'), P('Jedes Level gibt dir einen Raum, ein Budget und Ziele. Wenn alle Ziele abgehakt sind, ist das Level geschafft. Wie du dorthin kommst, ist dir überlassen.'),
    H('Bewegen'), P('{forward} {left} {back} {right} gehen, {run} rennen, {jump} springen, {crouch} ducken. Rechte Maustaste halten: zoomen. Esc gibt die Maus frei und öffnet das Menü.'),
    H('Nicht weiter?'), P('{guide} öffnet die Anleitung zum Level mit Schritten (in den ersten elf Levels), Kaufliste und Hinweisen. {clue} zeigt direkt einen Hinweis zum nächsten offenen Ziel, jeder weitere Druck einen genaueren.'),
    H('Selbst oder fertig aufgebaut?'), P('«Selbst aufbauen» beginnt im leeren Raum. Bei «Fertig aufgebaut» stehen die Geräte schon, du verkabelst und konfigurierst.'),
  ],
  Bauen: [
    H('Einkaufen und einbauen'), P('{shop} öffnet den Shop. Gekauftes liegt unten in der Leiste: mit 1–9 oder dem Mausrad in die Hand nehmen, oder mit {inventory} auswählen. '
      + 'Dann einen Rack-Platz, eine Höheneinheit oder den Tisch anvisieren. Grün heisst: passt. {use} oder Linksklick baut ein.'),
    H('Ausbauen'), P('{remove} baut aus, sobald kein Kabel mehr steckt. Das Gerät kommt ins Inventar und behält seine Konfiguration.'),
    H('Kabel'), P('Port anvisieren, {use}, zweiten Port anvisieren, {use}. {cancel} bricht ab. Nochmals {use} auf einen belegten Port zieht das Kabel ab. Auf «Auto» nimmt das Spiel das kürzeste passende Kabel.'),
    H('Strom'), P('Switch, Router, Firewall, KVM und Server brauchen ein Stromkabel von einer Steckdose der PDU (hinten im Rack) zum Netzteil. Notebooks haben einen Akku und werden am Bildschirm eingeschaltet.'),
    H('Glasfaser'), P('Zuerst auf beiden Seiten das gleiche SFP-Modul einsetzen, dann das Glasfaserkabel stecken.'),
    H('Beschriften'), P('Damit man sieht, welches Gerät welches ist: Geräte-Etikett im Shop kaufen (Zubehör, CHF 1), in die Hand nehmen, Gerät anvisieren, {use} und Text eintippen. '
      + 'Mit einem Etikett in der Hand lässt sich der Text später gratis ändern. Fertig aufgebaute Geräte sind schon mit ihrem Namen beschriftet. '
      + 'Kabel bekommen eine Kabelfahne (Zubehör, CHF 1): Fahne in die Hand, einen gesteckten Port anvisieren, {use} – sie hängt an beiden Enden, üblich ist «SW1/07-PP1/07». '
      + 'Der Netzplan an der Wand zeigt deine Etiketten. Alles beschriftet ergibt das Abzeichen «Dokumentiert». {remove} auf den Bildschirm schaltet ihn aus und wieder ein.'),
    H('Strom-Redundanz'), P('Server haben zwei Netzteile (PSU1, PSU2): an zwei verschiedene PDUs gesteckt, darf eine Seite ausfallen. Eine USV (Shop, 2 HE) hat einen Eingang (IN, an eine PDU) und vier Ausgänge; fällt der Strom aus, laufen die Geräte an ihren Ausgängen auf Akku weiter (LED orange). Stromausfälle gibt es nur im Betrieb (Level 17).'),
    H('Internet und NAT'), P('Der Provider liefert das Internet über seinen Übergabepunkt (ONT) im Rack: Anschluss LAN1, Transfernetz 203.0.113.0/30 (Provider .1, wir .2). Der eigene Router braucht dort eine Adresse, eine Default-Route (ip route 0.0.0.0 0.0.0.0 203.0.113.1) und NAT: ip nat outside am Anschluss zum Provider, ip nat inside innen. Private Adressen (192.168.x.x, 10.x.x.x) werden im Internet nicht geroutet – erst NAT ersetzt sie durch die öffentliche Adresse des Routers. Die Seite 198.51.100.10 im Browser des Notebooks zeigt, ob es klappt.'),
    H('Zutritt'), P('Am Badge-Leser neben der Raumtür (E) stellst du ein, welcher Badge in den Raum und an welches Rack darf – nur so viel wie nötig (Least Privilege). Das Protokoll zeigt jede Benutzung. Rack-Türen: E öffnet und schliesst, R schliesst ab (beide Türen müssen zu sein). An einem abgeschlossenen Rack lässt sich nichts stecken oder ausbauen.'),
    H('Kabelweg im Rack'), P('Im Rack läuft ein Kabel nie durch die Geräte. Hinter der hinteren Schiene sitzt links und rechts eine senkrechte Kabelführung mit Fingern: Datenkabel gehen vom Port seitlich bzw. hinten heraus in diese Führung, darin auf die Höhe des Ziels und wieder hinaus. Stromkabel laufen nie in der Datenführung, sondern dahinter zur Steckdosenleiste ganz hinten. So lang muss ein Kabel mindestens sein – vom Switch vorne zum Server hinten rund 1,6 m (also 2 m), zwischen zwei Servern hinten rund 0,6 m (also 1 m). Die Vorschau zeigt die nötige Länge; ein zu kurzes Kabel lässt sich nicht stecken. Kabel zwischen zwei Geräten vorne hängen wie bisher vor dem Rack.'),
    H('Doppelboden'), P('Unter dem Boden liegen die Stromzuleitungen der Racks: von der Unterverteilung an der linken Wand durch Stromrinnen bis unter jedes Rack und durch die Bürstendurchführung zur Steckdosenleiste. Datenkabel zwischen Racks laufen oben durch den Dachschlitz in die Gitterrinne. Den Saugheber holst du an der Wand neben der Tür ({use}); damit hebst du eine ganze Bodenplatte an und setzt sie wieder ein. Eine offene Stelle ist ein Loch – nicht hineintreten. Unter Racks und Möbeln bleibt der Boden zu.'),
    H('Gang und Büros'), P('Den Bürotrakt (Levels 28–35) gibt es nur in der Desktop-App, im Browser sind diese Türen gesperrt. '
      + 'Die Tür des Serverraums öffnest und schliesst du mit {use}. Dahinter liegt ein Gang mit vier Türen – Servicedesk, Büros, Besprechung und am Ende der Ostflügel –, die du ebenfalls mit {use} öffnest. '
      + 'Im Ostflügel gehen vom Gang Ost der Etagenverteiler, Druck/Kopie, das Büro der Leitung, das Grossraumbüro 2 (Plätze B7–B12) und der Empfang ab; der Haupteingang bleibt zu. '
      + 'Ausserhalb des Serverraums zeigt die Minikarte den ganzen Bürotrakt.'),
    H('Datendosen und Gebäude-Panel'), P('In den Büros sitzen beschriftete Datendosen im Brüstungskanal (B-01 … Büros, S-01 … Servicedesk, K-01 … Besprechung; im Ostflügel C-01 … Grossraumbüro 2, L-01 … Leitung, E-01 … Empfang, D-01 … Druck/Kopie). '
      + 'Jede Dose ist fest mit einem Port des Gebäude-Panels im Serverraum verbunden – welcher, zeigt der Hinweis beim Anvisieren der Dose oder des Panel-Ports. '
      + 'Am Platz steckst du das Kabel vom PC, vom Notebook oder von der Dockingstation in die Dose, im Serverraum patchst du den Panel-Port auf den Switch. '
      + 'Steckt ein Notebook in der Dockingstation, hat es über das Dock Netz; sein eigener Netzwerkanschluss bleibt dann frei.'),
    H('WLAN mit Controller'), P('Access Points (Shop) hängen an Montagepunkten an der Decke (AP-B, AP-K …). Ein Montagepunkt braucht ein Kabel zum Patchpanel – '
      + 'das zieht der Elektriker (Hausplan, Taste P) oder das Level gibt es vor. Der AP bekommt den Strom per PoE (Klasse 4 = 30 W) vom Switch, an den du den Panel-Port patchst. '
      + 'Er ist «verwaltet»: Seine Funknetze holt er vom WLAN-Controller im Rack (CAPWAP, RFC 5415). Dazu braucht er eine Adresse per DHCP und die Adresse des Controllers – '
      + 'am DHCP-Pool «option 43 ip <Controller>», sonst findet er ihn nur im selben Netz. Am Controller (E darauf) legst du im Reiter «WLANs» die Netze an: SSID, Sicherheit (WPA2/WPA3 mit Schlüssel oder Enterprise mit eigener Anmeldung über den RADIUS-Server), VLAN. '
      + 'Ein WLAN in einem anderen VLAN als 1 braucht am Switch-Port des APs einen Trunk (switchport mode trunk). Am Notebook verbindest du dich im Reiter «WLAN»; '
      + 'ein Kabel hat Vorrang. Wände dämpfen das Signal. Taste V blendet die Funkabdeckung am Boden ein: grün gut, gelb mittel, orange schwach, rot keins. '
      + 'An der Rack-Konsole: «show ap summary», «show wlan summary», «show client summary».'),
    H('Handy und Roaming'), P('Im Bürotrakt hast du ein Smartphone dabei (Taste O). Im Reiter «WLAN» verbindest du es mit einem Funknetz. Wenn du gehst, '
      + 'wechselt es den Access Point (Roaming) – aber erst, wenn das Signal unter 35 % fällt oder ein anderer AP deutlich stärker ist, wie bei echten Geräten. '
      + 'Die Wechsel stehen in einer Liste. Der Reiter «Abdeckung» (auch am WLAN-Controller) zeigt den Grundriss mit Funkabdeckung, Access Points und Clients. '
      + 'Offene Tickets der Mitarbeitenden siehst du auf dem Handy im Reiter «Tickets».'),
    H('Telefonie, PoE und QoS'), P('IP-Telefone (Shop: IP-Telefon, Konferenztelefon) stellst du neben einen Arbeitsplatz bzw. auf den Besprechungstisch und steckst sie in eine Datendose. '
      + 'Sie haben kein Netzteil: Den Strom liefert ein PoE-Switch über das Netzwerkkabel (IEEE 802.3at, Tischtelefon Klasse 2 = 7 W, Konferenztelefon Klasse 3 = 15.4 W). '
      + 'Jeder PoE-Switch hat ein Budget (65 W oder 370 W); verteilt wird nach Portnummer. An der Rack-Konsole: «show power inline» zeigt Ports, Klassen und Budget, '
      + '«power inline never» schaltet PoE an einem Port ab, «power inline auto» wieder ein. Mit {use} auf das Display öffnest du das Telefon: Rufnummer, Telefonanlage, Wählen; '
      + 'nach dem Anruf stehen Qualität, Verlust, Laufzeit und Jitter da. Die Telefonanlage (SIP) schaltest du auf einem Server ein (Server-Fenster, Reiter «Telefonanlage»). '
      + 'QoS: Die Telefone markieren Sprache mit DSCP EF (46). Am Engpass (Router oder Switch) mit «configure terminal», «mls qos» Prioritäts-Warteschlangen einschalten – '
      + 'dann geht Sprache vor Daten. «show mls qos» zeigt den Stand, «no mls qos trust» setzt die Markierung auf 0, «no mls qos» schaltet aus. '
      + 'Im Etagenverteiler des Ostflügels hängt ein Wandschrank mit 12 Höheneinheiten.'),
    H('Hausinstallationsplan und Elektriker'), P('Mit {hausplan} (oder im Notebook-Reiter «Hausplan») öffnest du den Grundriss des Bürotrakts von oben: '
      + 'Kreise sind Datendosen, Quadrate Montagepunkte für Access Points an der Decke, graue Kästchen die Patchpanels im Serverraum. '
      + 'In Levels mit Elektriker (z. B. «Sandbox – Büro und Hausinstallation») klickst du freie Dosen oder Montagepunkte an – jede bekommt den nächsten freien Port '
      + 'des gewählten Panels; die Trassenlänge wird berechnet (Festverkabelung höchstens 90 m). Die Offerte zeigt Anfahrt, Dosen, Kabel je Meter und Messung. '
      + 'Fehlt an einer Stelle eine Dose, setzt der Elektriker eine neue: «Dose setzen» wählen und in den Raum klicken – die Doppeldose rastet am nächsten Brüstungskanal ein '
      + '(mindestens 12 cm neben der nächsten Dose) und bekommt die nächsten Nummern des Raums, z. B. E-03/E-04. Solange sie nur geplant ist, lässt sie sich wieder entfernen. '
      + '«Elektriker beauftragen» belastet das Budget; nach kurzer Zeit ist die Arbeit gemacht und das Messprotokoll da. '
      + 'Wie in echt passieren Fehler: eine Leitung ohne Durchgang (steht im Protokoll) oder zwei vertauschte Etiketten (Protokoll ok, aber die Dose kommt am falschen Port an – mit Ping oder der Link-LED prüfen). '
      + 'Mängel reklamierst du, der Elektriker kommt gratis nach; eine unberechtigte Reklamation kostet die Anfahrt. Am Schluss den Auftrag abnehmen. '
      + '«Drucken / PDF» erzeugt den Installationsplan als Dokumentation. In Levels mit vorgegebener Verkabelung ist der Plan nur zum Ansehen. '
      + 'Steigleitung: Zwischen Serverraum und Etagenverteiler (Wandschrank) läuft im Gebäude meist Glasfaser. Je ein LWL-Panel (Shop, 12 LC-Duplex) ins Server-Rack und in den Wandschrank einbauen, '
      + 'im Plan «Steigleitung» die beiden Panels und die Anzahl Fasern wählen – der Elektriker spleisst beide Enden und misst jede Faser (OTDR, bis 300 m). '
      + 'Danach mit Glasfaser-Patchkabeln von einem SFP-Modul im Switch an Port n des einen Panels – am anderen Panel kommt dieselbe Faser n an.'),
    H('Kabel unter Zug'), P('Ein Kabel braucht etwas Durchhang. Ist es so knapp, dass es gespannt ist, zeigt der Hinweis «Kabel unter Zug». Im Betrieb rutscht so ein Stecker nach einigen Takten heraus (Ticket), und die Kabelordnung zieht ab. Ein Kabel länger nehmen. Kabel, die im Gang auf dem Boden liegen, sind Stolperfallen – darüber stolpert man auch selbst.'),
    H('Monitoring'), P('NTP: Ein Server mit «Zeitserver» (Reiter Dienste) gibt allen Geräten dieselbe Uhrzeit – am Switch ntp server <IP>, show ntp status. Ohne gemeinsame Zeit lassen sich Protokolle verschiedener Geräte nicht vergleichen. SNMP: Der Überwachungsserver fragt Switches und Router regelmässig ab (Name, Laufzeit, Ports) – am Gerät snmp-server community <Community> ro. Traps meldet das Gerät von sich aus (snmp-server host <IP> version 2c <Community>, snmp-server enable traps), z. B. wenn ein Port ausfällt. Syslog sammelt Meldungen (logging host <IP>), z. B. Verstösse gegen Port-Security.'),
    H('Backup'), P('RAID schützt vor einer defekten Festplatte, eine Sicherung vor Datenverlust. Ein Rechner wird Sicherungsserver (Reiter «Dienste»). Am Server im Reiter «Sicherung» dessen Adresse eintragen und «Jetzt sichern» – gesichert werden Webseiten, DNS-Zone, Load Balancer und DHCP. Nach einem Totalausfall: Disks tauschen, Sicherungsserver wieder eintragen, die letzte Sicherung zurückholen. Faustregel 3-2-1: drei Kopien, zwei Medien, eine ausser Haus.'),
    H('VPN'), P('Ein Site-to-Site-VPN verbindet zwei Standorte über das Internet: Die Router verschlüsseln den Verkehr zwischen den privaten Netzen (IPsec mit IKEv2) und schicken ihn an die öffentliche Adresse der Gegenseite. Auf beiden Routern im Konfigurationsmodus: crypto vpn <Name> peer <öffentliche IP der Gegenseite> local <eigenes Netz/Länge> remote <Netz der Gegenseite/Länge> key <gemeinsamer Schlüssel>. Beide Seiten brauchen denselben Schlüssel und gespiegelte Netze. show crypto session zeigt den Tunnel.'),
    H('IPv6'), P('IPv6-Adressen sind 128 Bit lang und werden hexadezimal geschrieben, z. B. 2001:db8:10::80 (:: = Nullen weggelassen). Ein Netz hat meist das Präfix /64. Der Router bekommt pro Schnittstelle eine Adresse (ipv6 address 2001:db8:1::1/64) und kündigt das Netz an (Router Advertisement). Endgeräte bilden daraus selbst eine Adresse (SLAAC) – im Netzwerk-Fenster «IPv6 automatisch». Server bekommen feste Adressen. Im Browser stehen IPv6-Adressen in eckigen Klammern: [2001:db8:10::80].'),
    H('DNS'), P('DNS übersetzt Namen (shop.firma.test) in IP-Adressen. Am Server im Reiter «DNS»: Dienst einschalten, Einträge anlegen (A = IPv4, AAAA = IPv6, CNAME = anderer Name) und eine Weiterleitung (Forwarder) zum DNS-Server des Providers (198.51.100.53) eintragen – dann kennt er auch Namen im Internet. Am Notebook im Netzwerk-Fenster den eigenen DNS-Server als «Bevorzugter DNS-Server» eintragen.'),
    H('Change und Wartungsfenster'), P('Ein Change ist ein geplanter Umbau (Ticket «Change» im Ticketsystem). Im angekündigten Wartungsfenster ist das Gerät weg, dafür gibt es keine SLA-Strafe. Ein neues Gerät kommt mit Werkseinstellungen. Deshalb vorher die Konfiguration sichern: Am Server im Reiter «Dienste» den TFTP-Server einschalten, dann an der Konsole: copy running-config tftp://<Server-IP>/<Datei>. Danach zurückholen: zuerst eine Adresse im Netz des Servers geben, dann copy tftp://<Server-IP>/<Datei> running-config. show running-config zeigt, ob alles wieder da ist.'),
    H('Kabelordnung'), P('Am Ende eines Levels gibt es eine Note für die Kabelordnung (6 = sehr gut): passende Längen im selben Rack (das kürzeste Kabel, das reicht), zwischen Racks über Patchpanel statt direkt, Kabelfahnen auf allen Datenkabeln, Strom aus der PDU im eigenen Rack und zwei Netzteile an zwei PDUs, kein Kabel im Gang. Ab Note 5.5 gibt es das Abzeichen «Ordnung im Rack».'),
    H('Strombudget'), P('Jede 0U-PDU hat eine 16-A-Sicherung: höchstens 3.7 kW. Wird es mehr, löst sie aus und alles daran ist aus, bis die Last wieder passt. Ein Server braucht rund 400 W, ein Switch 80 W, ein Kühler 600 W. PDU anvisieren oder der Reiter «Monitoring» zeigen die Last. Bei A/B-Speisung teilt ein Server seine Last auf beide PDUs – fällt eine aus, trägt die andere alles. Deshalb jede Seite nur bis etwa zur Hälfte belasten.'),
    H('Kühlung'), P('Jedes laufende Gerät gibt Wärme ab (ein Server rund 400 W). Das Raumklima schafft nur wenige kW. Ein In-Row-Kühler (Shop) steht auf einem freien Rack-Platz in der Reihe und braucht Strom (hinten IN an eine PDU); er kühlt 6 kW, am stärksten das Rack direkt daneben. Die Kaltgang-Einhausung (Türen + Dach) trennt kalte und warme Luft – ohne sie wirken nur 70 % der Kühlleistung. Das Display am Kühler und der Reiter «Monitoring» zeigen die Zuluft: bis 27 °C gut, über 35 °C schaltet sich das Rack nach einer Weile selbst ab. Fällt ein Kühler aus, muss der Rest reichen (N+1).'),
    H('Kabellänge'), P('Die Simulation kennt die Länge jeder Verbindung: das gesteckte Patchkabel, bei einer festen Leitung dazu das Patchkabel am anderen Ende und die vom Elektriker gemessene Hausleitung. '
      + 'Jeder Meter verlängert die Laufzeit (rund 0.01 ms pro Meter – im Ping sichtbar), und das Oszilloskop zeigt, wie das Signal mit der Länge schwächer und runder wird. Kupfer (Twisted Pair) ist bis 100 m zugelassen, Glasfaser trägt viel weiter.'),
    H('Netzüberwachung (NMS)'), P('LLDP: Netzgeräte melden ihren Nachbarn Namen und Port (lldp run, show lldp neighbors) – so stimmt die Doku wieder. IP SLA: Der Router pingt ein Ziel regelmässig (ip sla 1 icmp-echo <IP>, show ip sla). '
      + 'Kennzahlen: Ein Server mit «Kennzahlen anbieten» stellt /metrics bereit, der Metrik-Server holt sie alle 15 s und schlägt Alarm, wenn ein Ziel nicht antwortet – auch auf dem Wandbildschirm. '
      + 'Telemetrie: Der Router schickt seine Werte von sich aus an einen Collector (telemetry destination <IP> tls). SPAN: Ein Switch kopiert den Verkehr eines Ports auf einen anderen, wo ein Analyse-Notebook mitschneidet (monitor session 1 source interface … / destination interface …). '
      + 'NETCONF/RESTCONF: Konfiguration per Programm statt Befehlszeile (netconf-yang). Flussdaten: ip flow-export destination <IP>, am Server «Flussanalyse».'),
    H('Drucker, Tablet, Raum-Display'), P('Ein Netzwerkdrucker hängt per Kabel an einer Datendose und bezieht seine Adresse per DHCP; Rechner und Tablets schicken ihre Aufträge an diese Adresse (Reiter «Drucken»). '
      + 'Im echten Betrieb bekommt der Drucker eine feste Zuweisung am DHCP-Server, damit sich die Adresse nie ändert. Das Tablet verbindet sich per WLAN (Reiter «WLAN»). '
      + 'Das Raum-Display an der Wand zeigt eine Seite vom Intranet-Webserver an (Reiter «Anzeige») – fällt der Server oder das Netz aus, steht dort «keine Daten».'),
    H('SIP-Trunk: Telefonieren nach aussen'), P('Damit die Telefonanlage über den eigenen Standort hinaus telefoniert, meldet sie sich mit einem Konto beim Provider an '
      + '(Server, Reiter «Telefonanlage», Abschnitt «SIP-Trunk»: Provider-Adresse, Benutzer, Passwort, Durchwahl). Der Wählplan legt fest, welche Nummern '
      + 'über den Trunk gehen – «0.» heisst: alles, was mit 0 beginnt. Von aussen ist eine Nebenstelle unter Durchwahl + Nebenstelle erreichbar (0805 + 201 = 0805201). '
      + 'Bleibt der Trunk bei «meldet sich an …», erreicht die Anlage den Provider nicht (Standardroute, NAT); «abgelehnt» heisst falsches Konto. Verbundaufgabe V6.'),
    H('Oszilloskop'), P('Das Hand-Oszilloskop (Shop, Sicherheit) zeigt, was elektrisch auf einem Kabel passiert: in die Hand nehmen (Zifferntaste), E auf einen Port. Oben der Zeitverlauf, unten das Augendiagramm '
      + '(viele Bitzeiten übereinander). Ein offenes Auge heisst: Der Empfänger unterscheidet die Pegel sicher. Je länger die Leitung, desto kleiner das Auge (bis 100 m ist es noch offen); '
      + 'ein beschädigtes Kabel (CRC-Fehler) schliesst es, ein Wackelkontakt lässt das Signal abbrechen. 100BASE-TX nutzt drei Pegel (MLT-3), 10BASE-T Manchester; Gigabit (vier Paare, PAM-5) ist hier nicht abgebildet.'),
    H('Portzugang 802.1X'), P('Mit 802.1X lässt der Switch an einem Port nichts durch, bis sich das Gerät angemeldet hat. Der Switch (Authenticator) fragt dafür den RADIUS-Server: '
      + 'radius-server host <IP> key <Geheimnis>, dot1x system-auth-control, am Port dot1x port-control auto. Am Server im Reiter «Dienste» das gleiche Geheimnis und die Benutzer eintragen '
      + '(name:passwort, optional :VLAN – dann landet das Gerät nach der Anmeldung in diesem VLAN). Am Notebook oder PC im Reiter «Netzwerk» Benutzer und Passwort. show authentication sessions zeigt, wer angemeldet ist.'),
    H('Port-Defekte'), P('Nicht jede Störung ist Konfiguration: Ein Switch-Port kann kaputt sein. CRC-Fehler = die Link-LED leuchtet, aber jeder Rahmen kommt kaputt an (defekte Buchse). '
      + 'Duplex-Konflikt = eine Seite sendet gleichzeitig, die andere nicht: etwa jedes zweite Paket geht verloren, alles ist «langsam». Flackernder Link = die LED blinkt orange, alle paar Sekunden ist die Verbindung weg. '
      + 'An der Konsole zeigt show interfaces counters errors die Fehlerzähler je Port (FCS-Err, Late-Col, Link-Flaps). Duplex: am Port duplex auto. Defekte Buchse oder flackernder Link: die Gegenstelle auf einen freien Port umstecken und diesen gleich konfigurieren. '
      + 'show environment zeigt an Switch, Router und Firewall die Zuluft des Racks, die Netzteile mit ihrer PDU (Ausfall, fehlende A/B-Redundanz), Lüfter und Leistung.'),
    H('Fehlersuche'), P('In Level 16 stecken jedes Mal andere Fehler. Nicht weiter? {clue} zeigt einen Hinweis zum nächsten offenen Fehler – erst allgemein, beim zweiten Mal genau. Wer ohne Hinweis durchkommt, bekommt das Abzeichen «Spürnase».'),
  ],
  Konfigurieren: [
    H('Notebook'), P('{use} auf den Bildschirm. «Netzwerk» setzt IP-Adresse, Maske und Gateway (oder DHCP), «Terminal» kennt ping, ssh und curl. «Browser» öffnet Webseiten von Servern im Netz und zeigt Schritt für Schritt, was dabei passiert (DNS, TCP, HTTP).'),
    H('Konsole'), P('Konsolkabel vom Notebook (USB) zum CON-Port stecken, dann am Notebook den Reiter «Konsole» öffnen. Eine KVM im Rack geht auch ohne Konsolkabel.'),
    H('Server'), P('{use} auf einen Server im Rack öffnet seine Verwaltung: «Netzwerk» (IP für NIC1 hinten), «Webserver» (Seite in HTML schreiben) und «Load Balancer» (verteilt Anfragen auf mehrere Webserver). Netzwerkkabel an NIC1, Strom an PSU.'),
    P('Verschlüsseltes DNS: Am DNS-Server im Reiter «DNS» DNS over HTTPS (DoH, Port 443) und DNS over TLS (DoT, Port 853) einschalten. Im Terminal des Notebooks: nslookup <Name> <Server> (Klartext), doh <Server> <Name> und dot <Server> <Name>. Mit einem Zertifikat einer vertrauten CA meldet es «Verbindung ist sicher».'),
    P('Bluetooth: Notebook, PC, Tablet, Handy und Drucker haben einen Reiter «Bluetooth». Einschalten, Gerät in der Nähe wählen, mit der PIN koppeln (der Drucker zeigt sie im Display). Danach druckt man ohne Netz (Reiter «Drucken», Weg «Bluetooth») oder schickt Dateien. Reichweite etwa 7 m; Bluetooth gibt keinen Zugang zum Netz.'),
    P('BLE-Sensor: Temperatursensor mit Bluetooth Low Energy, kein Kabel, Knopfzelle. Er sendet seine Kennung (Advertising); Notebook, PC oder Tablet verbinden sich im Reiter «Bluetooth» unter «Sensoren» ohne Pairing. Lesen im Terminal: ble read <Sensor>, ble list. Ein Sensor hält genau eine Verbindung, Reichweite wenige Meter.'),
    P('VPN-Einwahl: Router oder Firewall im Rack anvisieren und benutzen: Weboberfläche, Reiter «VPN-Einwahl» – Adressbereich für die Clients, geschütztes Netz, Zugänge. Auf dem Notebook Reiter «VPN»: öffentliche Adresse des Routers, Benutzer, Passwort. Der Tunnel bringt nur ins geschützte Netz.'),
    P('Reverse Proxy: Im Server-Reiter «Reverse Proxy» Regeln anlegen – Host und/oder Pfad-Anfang (z.B. /shop) und das Ziel (IP des Webservers). Ein Eingang für mehrere Webserver; mit Zertifikat auf dem Proxy auch https, die Server dahinter bleiben bei http (TLS-Terminierung).'),
    P('HTTPS: Im Reiter «Zertifikate» wird ein Server zur Zertifizierungsstelle (CA) und stellt Zertifikate aus – der Name muss genau zur Adresse im Browser passen. Auf dem Webserver installiert, antwortet er auf https:// (Port 443). Das Notebook vertraut der CA erst, wenn du sie in seinem Reiter «Zertifikate» einträgst: dann zeigt der Browser das Schloss 🔒, sonst eine Warnung.'),
    H('Desktop-PC'), P('{use} auf den Monitor eines Arbeitsplatz-PCs: gleiche Reiter wie am Notebook (Netzwerk, Terminal, Browser …). Der PC hängt an der Bürosteckdose und ist immer an.'),
    H('Servicedesk'), P('Im Büro melden sich die Mitarbeitenden selbst: Das Ticket nennt Name und Platz und beschreibt, was sie sehen («kein Netz», «die Lampe am Anschluss ist aus», '
      + '«ich komme nicht auf den Server»). Verfolge den Weg vom Platz zurück: Kabel am Platz → Datendose → Gebäude-Panel → Switch-Port (show interfaces status, show vlan) → Router.'),
    H('Ticketsystem'), P('Alle Tickets an einem Ort: {tickets} drücken, am Ticket-Bildschirm im Servicedesk {use}, oder am PC/Notebook der Reiter «Tickets». «Eingang» zeigt neue Tickets (P1 sofort … P4 geplant), «Meine» die übernommenen. '
      + 'Im Ticket: «Übernehmen», Notizen zum Lösungsweg schreiben (was geprüft, was war die Ursache) und einmal eine «Rückfrage» an die meldende Person – sie gibt einen Hinweis, kostet aber CHF 30 Prämie. '
      + 'Schliessen kann man ein Ticket nicht von Hand: Es ist gelöst, sobald der Fehler wirklich behoben ist.'),
    H('Funktionen (Profile)'), P('Esc → Einstellungen → Funktionen: wie in leyoNET jede Funktion des Spiels ein- und ausschalten. Stufe 1 (Einstieg) zeigt nur das Nötigste, Stufe 5 alles; «Eigene Auswahl» für einzelne Schalter. '
      + 'Levels, die eine ausgeschaltete Funktion brauchen, sind gesperrt, ausgeschaltete Störungen kommen nicht. In einer Klasse kann die Lehrperson das Profil vorgeben oder fest einstellen. Als Datei speichern und weitergeben geht auch.'),
    H('Helpdesk und Betrieb'), P('Geht im Rechenzentrum etwas kaputt (Kabel defekt, Stromkabel heraus, Port abgeschaltet, Webdienst gestoppt), kommt ein Ticket: oben links und im Ticketsystem. Das Ticket schliesst sich, sobald der Fehler behoben ist; ein defektes Kabel ziehst du ab und ersetzt es mit einem neuen. Im Level 12 laufen Kundendienste: Jeder laufende Dienst bringt Geld, Ausfälle kosten SLA-Strafen – der Reiter «Monitoring» zeigt, was läuft.'),
    H('Team'), P('Esc → Team: bis zu 4 Personen bauen im selben Rechenzentrum. «Team öffnen» nimmt das laufende Level mit und zeigt einen Code; die anderen geben ihn unter «Beitreten» ein (in einer Klasse steht das Team auch in einer Liste). Die anderen siehst du als Figur mit Namen. Was jemand baut, sehen alle sofort; wer zuerst einen Port belegt, hat ihn. '
      + '{chat} öffnet den Team-Chat: kurze Nachrichten, Schnellantworten und «📍 Hier!» markiert die Stelle, auf die du schaust. '
      + 'Team gegen Team: Wer ein Team führt, fordert unter Esc → Team ein anderes Team auf demselben Level heraus (in der Klasse startet die Lehrperson einen Wettkampf); '
      + 'die Rangliste steht dann oben links.'),
    H('Physische Vorfälle'), P('Ein fremder USB-Stick wird gemeldet, nie eingesteckt: Er kann sich als Tastatur ausgeben und Befehle tippen (BadUSB). Server haben zwei gespiegelte Festplatten (RAID 1, Reiter «Speicher»): Fällt eine aus, im laufenden Betrieb tauschen, bevor die zweite auch ausfällt. Bei Brandalarm bleiben 30 Sekunden: CO₂-Löscher im Inventar, {use} auf das brennende Gerät – Wasser und Pulver zerstören Elektronik.'),
    H('Sicherheit'), P('Notebook und Server haben den Reiter «Sicherheit»: ARP-Wächter, SYN-Cookies und (Server) Syslog-Server. Dort stehen auch die Warnungen des Wächters. Ab Level 10 greift ein virtueller Angreifer an, je ein Angriff pro STRIDE-Kategorie. Bist du schnell fertig, folgt ein Bonus-Angriff auf dein Rechenzentrum; in einer Klasse kann auch die Lehrperson angreifen. Oben links steht dann, ob er wirkt und was hilft.'),
    H('Befehlszeile'), P('enable, dann configure terminal. Mit ? siehst du, was möglich ist, Tab ergänzt angefangene Wörter. Mit write speicherst du die Konfiguration im Gerät.'),
    H('Es geht nicht?'), P('Von unten nach oben prüfen: Hat das Gerät Strom? Leuchtet die LED am Port? Stimmen IP-Adresse und Maske? Stimmen VLAN und Gateway? Der Netzplan ({plan}) zeigt alle Verbindungen.'),
  ],
  Controller: [
    H('Im Raum'), P('Linker Stick gehen, rechter Stick umsehen, linker Stick drücken ducken, rechter Stick drücken springen. A oder rechter Trigger benutzen, B abbrechen, X ausbauen, Y Inventar. '
      + 'LB/RB oder Steuerkreuz links/rechts wechseln den Artikel in der Hand. Linker Trigger halten: zoomen. Steuerkreuz hoch Shop, runter Karte, Ansicht-Taste Netzplan, Menü-Taste Menü.'),
    H('In Fenstern'), P('Steuerkreuz oder linker Stick wählt einen Knopf, A drückt ihn, B schliesst das Fenster. LB/RB wechselt den Reiter, rechter Stick scrollt. '
      + 'IP-Adressen und Befehle tippst du weiterhin mit der Tastatur.'),
  ],
  Tablet: [
    H('Im Raum'), P('Links mit dem Daumen gehen (ganz nach vorn = rennen), rechts wischen zum Umsehen, kurz antippen = benutzen. '
      + 'Rechts unten: E benutzen, R ausbauen, Zoom, Hüpfen, C ducken; Q (abbrechen) erscheint nur, wenn ein Kabel oder Trunk angefangen ist. '
      + 'Oben: Menü, Shop, Inventar, Netzplan, Hilfe; «Tipp» erscheint nur in der Fehlersuche. Die Minikarte antippen wechselt Raum/Netzplan/aus.'),
    H('Hand-Leiste'), P('Unten antippen, was du in die Hand nehmen willst; die Leiste lässt sich seitwärts wischen.'),
    H('Eintippen'), P('IP-Adressen, Etiketten und Befehle: ins Feld tippen, dann erscheint die Bildschirmtastatur. An der Konsole gibt es Knöpfe für Tab (ergänzen) und Pfeil hoch/runter (frühere Befehle).'),
    H('Installieren und offline'), P('Im Browser «Teilen» → «Zum Home-Bildschirm» (iPad) bzw. «App installieren» (Android, Chrome). Nach dem ersten Start läuft das Spiel auch ohne Netz; '
      + 'Klasse, Team und Verbundaufgaben brauchen den Server. Speichern geht offline als Datei.'),
  ],
  Spielstand: [
    H('Speichern'), P('Im Menü (Esc) «Spielstand speichern». Mit Klasse liegt er auf dem Server, bis zu fünf Stück. Ohne Klasse, ohne Server oder wenn er zu gross ist (über 128 KB), wird er als Datei heruntergeladen.'),
    H('Öffnen'), P('Im Willkommensmenü oder im Menü «Spielstand öffnen». Alles wird wieder aufgebaut, wie du es verlassen hast; offene Konsolen musst du neu öffnen.'),
    H('Was zählt?'), P('Aus einem Spielstand gibt es keine Bestzeit, denn in der Pause steht die Uhr still. In einer Klasse zählt ein Level aus einem Server-Spielstand als geschafft, aus einer Datei nicht.'),
    H('Verbundaufgaben'), P('Die musst du nicht speichern: Sie liegen laufend auf dem Server.'),
  ],
  Grafik: [
    H('Es ruckelt'), P('Einstellungen → Grafik → «Niedrig». Dort siehst du auch, wie viele Bilder pro Sekunde (FPS) dein Gerät gerade schafft. Ab etwa 30 spielt es sich angenehm.'),
    H('FPS anzeigen'), P('Der Schalter «FPS im Spiel anzeigen» blendet die Zahl dauernd ein.'),
    H('Tastenhinweise'), P('{hints} blendet die Leiste unten aus und wieder ein. Andere Tasten kannst du unter Einstellungen → Tasten wählen.'),
  ],
};

export const FREI = {
  titel: 'Freies Bauen',
  text: 'Freies Bauen mit unbegrenztem Budget gibt es auch: kein Ziel, kein Limit, dein eigenes Rechenzentrum. Dafür braucht es einen Zugangscode.',
  woher: `Wer leyoNET auf Patreon unterstützt, kann dort nach dem Code fragen. Die Levels 1–${LEVEL_COUNT} und die Verbundaufgaben bleiben für alle kostenlos.`,
};
