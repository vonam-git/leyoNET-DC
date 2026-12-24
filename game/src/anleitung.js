// Anleitung zum laufenden Level (User 2026-12-15): Schritte (erste fuenf Levels), Kaufliste und gestufte Hinweise, wenn es nicht weitergeht.
// Ohne DOM (scripts/check-anleitung.ts spielt die Schritte mit genau dieser Kaufliste durch). {aktion} = aktuelle Taste.

const up = (x) => String(x ?? '').toUpperCase();
const list = (xs) => (xs ?? []).map(up).join(', ');

/**
 * Schritt: { t: Text, ziel?: Ziel-ID(s), die damit erledigt sind, cli?: Zeilen fuer die Konsole, dev?: an welchem Geraet (ohne Angabe das eine im Level), da?: (st) => schon erledigt }
 * idee: worum es geht; merke: was man danach koennen soll.
 */
const platziert = (vorlage, n = 1) => (st) => (st.placed ?? []).filter((p) => p.vorlage === vorlage).length >= n;
const an = (...ids) => (st) => ids.every((d) => st.power?.[d] === 'on');
const kabel = (a, b) => (st) => (st.links ?? []).some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
const RACK = { t: 'Rack in die Hand nehmen (Zahlentaste oder {inventory}), auf den Rack-Platz B4 beim Tisch zielen, {use}.', da: platziert('kit_rack') };

export const ANLEITUNG = {
  L1: {
    idee: 'Zwei Rechner, ein Kabel, zwei Adressen: Das ist das kleinste Netzwerk, das es gibt.',
    schritte: [
      { t: 'Mit {shop} den Shop öffnen und kaufen, was auf der Kaufliste steht. {shop} schliesst ihn wieder.' },
      { t: 'Notebook in die Hand nehmen (Zahlentaste oder {inventory}), auf einen Platz am Tisch zielen, {use}. Das zweite Notebook daneben stellen.', da: platziert('kit_notebook', 2) },
      { t: 'Kabel: auf die Netzwerkbuchse links am ersten Notebook zielen, {use}, dann auf dieselbe Buchse am zweiten, {use}.', ziel: 'g1' },
      { t: 'Beide Notebooks einschalten: auf den Bildschirm zielen, {use}, Einschaltknopf.', da: an('nb1', 'nb2') },
      { t: 'NB1, Reiter «Netzwerk»: IP-Adresse 192.168.1.10, Maske 255.255.255.0, «Übernehmen». Das Gateway bleibt leer.' },
      { t: 'NB2 genauso, aber mit 192.168.1.11. Die ersten drei Zahlen müssen gleich sein, die letzte verschieden.', ziel: 'g2' },
      { t: 'NB1, Reiter «Terminal»: ping 192.168.1.11 – kommen Antworten, steht die Verbindung.', ziel: 'g3' },
    ],
    merke: 'Gleiche Maske und gleicher Netzteil (192.168.1) heisst: gleiches Netz. Dann reden die Geräte direkt miteinander.',
  },
  L2: {
    idee: 'Die Dosen in den Zimmern enden am Patchpanel. Erst ein Patchkabel zum Switch macht sie lebendig, und zwei Switches brauchen eine Verbindung untereinander.',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen.' },
      RACK,
      { t: 'Patchpanel ganz oben einbauen (Höheneinheit 42), darunter den ersten Switch (41) und den zweiten (39). Das zuerst eingebaute Gerät heisst SW1.', da: (st) => platziert('kit_patchpanel')(st) && platziert('kit_switch', 2)(st) },
      { t: 'Strom: hinter das Rack gehen. Stromkabel von einer Steckdose der PDU (senkrechte Leiste) zum Netzteil (PSU) von SW1, ein zweites zu SW2. Nimm Steckdosen auf der Höhe der Geräte, sonst ist das Kabel zu kurz.', ziel: 'gs' },
      { t: 'Vorne: Port 07 am Patchpanel mit Port 07 an SW1 verbinden.', ziel: 'g1' },
      { t: 'Port 13 am Patchpanel mit einem freien Port an SW2 verbinden (0.5 m, der Weg ist länger).', ziel: 'g2' },
      { t: 'Uplink: einen freien Port an SW1 mit einem freien Port an SW2 verbinden, zum Beispiel 24 und 24. Jetzt erreicht AP07 den PC AP13.', ziel: 'g3' },
    ],
    merke: 'Patchpanel = Ende der Hausverkabelung, Switch = verteilt. Ein Uplink macht aus zwei Switches ein Netz.',
  },
  L3: {
    idee: 'Ein neuer Switch hat noch keine Adresse. Die erste Einrichtung geht deshalb immer über das Konsolkabel.',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen.' },
      RACK,
      { t: 'Switch ins Rack einbauen, zum Beispiel auf Höheneinheit 41, und das Notebook auf den Tisch stellen.', da: (st) => platziert('kit_switch')(st) && platziert('kit_notebook')(st) },
      { t: 'Strom: hinter dem Rack ein Stromkabel von der PDU zum Netzteil (PSU) von SW1.', ziel: 'gs' },
      { t: 'Konsolkabel (hellblau) von der USB-Buchse links am Notebook zum Port CON an SW1.', da: kabel('nb1/con', 'sw1/con') },
      { t: 'Notebook einschalten ({use} auf den Bildschirm), Reiter «Konsole». Dort Zeile für Zeile eintippen:', ziel: 'g1',
        cli: ['enable', 'configure terminal', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'end'] },
      { t: 'Konfiguration speichern, sonst ist sie nach einem Stromausfall weg:', cli: ['write memory'], ziel: 'g2' },
      { t: 'Patchkabel (5 m) von der Netzwerkbuchse am Notebook zu einem freien Port an SW1, zum Beispiel 03.', da: (st) => (st.links ?? []).some((l) => [l.a, l.b].includes('nb1/01')) },
      { t: 'Notebook, Reiter «Netzwerk»: 192.168.1.10, Maske 255.255.255.0, «Übernehmen». Dann im «Terminal»: ping 192.168.1.2', ziel: 'g3' },
    ],
    merke: 'enable → configure terminal → einstellen → end → write memory. Mit ? zeigt die Konsole, was möglich ist, Tab ergänzt Wörter.',
  },
  L4: {
    idee: 'Zwei Netze können nicht direkt miteinander reden. Der Router hat in jedem Netz einen Fuss und reicht die Pakete weiter.',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen.' },
      RACK,
      { t: 'Router ins Rack einbauen (zum Beispiel Höheneinheit 35), beide Notebooks auf den Tisch stellen.', da: (st) => platziert('kit_router')(st) && platziert('kit_notebook', 2)(st) },
      { t: 'Strom: hinter dem Rack ein Stromkabel von der PDU zum Netzteil (PSU) von RT1.', ziel: 'gs' },
      { t: 'Patchkabel: NB1 an ETH0 des Routers, NB2 an ETH1.', da: (st) => kabel('nb1/01', 'rt1/01')(st) && kabel('nb2/01', 'rt1/02')(st) },
      { t: 'Konsolkabel von der USB-Buchse an NB1 zum Port CON am Router, NB1 einschalten, Reiter «Konsole». Erster Fuss im Netz 10:', ziel: 'g1',
        cli: ['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.10.1 255.255.255.0'] },
      { t: 'Zweiter Fuss im Netz 20:', ziel: 'g2', cli: ['interface eth1', 'ip address 192.168.20.1 255.255.255.0', 'end'] },
      { t: 'NB1, «Netzwerk»: 192.168.10.10, Maske 255.255.255.0, Gateway 192.168.10.1.' },
      { t: 'NB2 einschalten, «Netzwerk»: 192.168.20.10, Maske 255.255.255.0, Gateway 192.168.20.1.' },
      { t: 'NB1, «Terminal»: ping 192.168.20.10', ziel: 'g3' },
      { t: 'Zusatz (freiwillig): Router über das Netz verwalten. In der Konsole die Zeilen eingeben, dann im Terminal von NB1: ssh admin@192.168.10.1',
        cli: ['configure terminal', 'username admin password Geheim123', 'ip ssh', 'end'], extra: true },
    ],
    merke: 'Das Gateway ist die Adresse des Routers im eigenen Netz. Ohne Gateway findet ein Gerät nicht aus seinem Netz hinaus.',
  },
  L5: {
    idee: 'In der DMZ stehen Server, die von aussen erreichbar sind. Wird einer geknackt, darf der Angreifer von dort nicht ins LAN kommen.',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen.' },
      RACK,
      { t: 'Firewall ins Rack einbauen (zum Beispiel Höheneinheit 36), beide Notebooks auf den Tisch stellen.', da: (st) => platziert('kit_firewall')(st) && platziert('kit_notebook', 2)(st) },
      { t: 'Strom: hinter dem Rack ein Stromkabel von der PDU zum Netzteil (PSU) von FW1.', ziel: 'gs' },
      { t: 'Patchkabel: NB1 an den Port LAN, NB2 an den Port DMZ.', da: (st) => kabel('nb1/01', 'fw1/02')(st) && kabel('nb2/01', 'fw1/03')(st) },
      { t: 'Konsolkabel von NB1 (USB) zum Port CON an FW1, NB1 einschalten, Reiter «Konsole». eth1 ist das LAN, eth2 die DMZ:',
        cli: ['enable', 'configure terminal', 'interface eth1', 'ip address 192.168.1.1 255.255.255.0', 'interface eth2', 'ip address 192.168.2.1 255.255.255.0', 'end'] },
      { t: 'NB1, «Netzwerk»: 192.168.1.10, Maske 255.255.255.0, Gateway 192.168.1.1.' },
      { t: 'NB2 einschalten, «Netzwerk»: 192.168.2.10, Maske 255.255.255.0, Gateway 192.168.2.1. Dann von NB1: ping 192.168.2.10', ziel: 'g1' },
      { t: 'Ab Werk darf die DMZ noch ins LAN. Diese Regel verbietet es (Konsole an FW1):', ziel: 'g2',
        cli: ['configure terminal', 'firewall rule 1 deny ip any 192.168.1.0/24 in dmz', 'end'] },
      { t: 'Regeln ansehen und speichern. Zur Probe: ping von NB2 an 192.168.1.10 darf jetzt nicht mehr gehen, umgekehrt schon.', ziel: 'g3', cli: ['show firewall', 'write memory'] },
    ],
    merke: 'Die Regel gilt dort, wo das Paket hereinkommt (in dmz). Antworten auf Anfragen aus dem LAN lässt die Firewall trotzdem durch.',
  },
  L6: {
    idee: 'Über Kupfer ist bei 100 m Schluss, Glasfaser schafft Kilometer. Dafür braucht es an beiden Enden ein passendes Modul (SFP).',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen, auch zwei gleiche SFP-Module und das Glasfaserkabel.' },
      RACK,
      { t: 'Patchpanel (Höheneinheit 42) und beide Switches (41 und 39) einbauen.', da: (st) => platziert('kit_patchpanel')(st) && platziert('kit_switch', 2)(st) },
      { t: 'Strom: hinter dem Rack je ein Stromkabel von der PDU zum Netzteil (PSU) von SW1 und SW2.', ziel: 'gs' },
      { t: 'Vorne: Port 07 am Patchpanel mit Port 07 an SW1 verbinden, Port 13 am Patchpanel mit Port 13 an SW2.', ziel: ['g1', 'g2'] },
      { t: 'SFP-Modul in die Hand nehmen, an SW1 auf einen leeren Einschub (25 bis 28) zielen, {use}. Das zweite Modul genauso in SW2.', da: (st) => Object.keys(st.sfp ?? {}).length >= 2 },
      { t: 'Glasfaserkabel: auf das Modul in SW1 zielen, {use}, dann auf das Modul in SW2, {use}. Das ist der Uplink.', ziel: ['g3', 'g4'] },
    ],
    merke: 'SX und LX sind verschiedene Lichtfarben: Beide Enden brauchen dieselbe Sorte und das Kabel dazu. Glas leitet keinen Strom und stört sich nicht an Motoren.',
  },
  L7: {
    idee: 'VLANs teilen einen Switch in getrennte Netze. Ein Core-Switch kann zwischen ihnen routen, ganz ohne Router.',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen.' },
      RACK,
      { t: 'Core-Switch (Höheneinheit 37) und KVM-Konsole (34) einbauen, zwei Notebooks auf den Tisch stellen und einschalten.', da: (st) => platziert('kit_coreswitch')(st) && platziert('kit_kvm')(st) && platziert('kit_notebook', 2)(st) },
      { t: 'Strom: hinter dem Rack je ein Stromkabel von der PDU zum Netzteil von CS1 und der KVM.', ziel: 'gs' },
      { t: 'Patchkabel: NB1 an Port 1 von CS1, NB2 an Port 2.', da: (st) => kabel('nb1/01', 'cs1/01')(st) && kabel('nb2/01', 'cs1/02')(st) },
      { t: 'KVM im Rack öffnen ({use}), CS1 wählen. VLANs anlegen und die Ports zuteilen:', dev: 'cs1', ziel: ['g1', 'g2'],
        cli: ['enable', 'configure terminal', 'vlan 10', 'vlan 20', 'interface port1', 'switchport access vlan 10', 'interface port2', 'switchport access vlan 20'] },
      { t: 'CS1 bekommt in jedem VLAN eine Adresse. Das sind die Gateways:', dev: 'cs1',
        cli: ['interface vlan 10', 'ip address 192.168.10.1 255.255.255.0', 'interface vlan 20', 'ip address 192.168.20.1 255.255.255.0', 'end'] },
      { t: 'NB1, «Netzwerk»: 192.168.10.10, Maske 255.255.255.0, Gateway 192.168.10.1. NB2: 192.168.20.10, Gateway 192.168.20.1. Dann auf NB1: ping 192.168.20.10', ziel: 'g3' },
      { t: 'Verwaltung über das Netz erlauben und speichern:', dev: 'cs1', cli: ['configure terminal', 'username admin password Geheim123', 'ip ssh', 'end', 'write memory'] },
      { t: 'NB1, «Terminal»: ssh admin@192.168.10.1 und mit Geheim123 anmelden.', ziel: 'g4' },
    ],
    merke: 'Ein Port gehört zu einem VLAN. Von einem VLAN ins andere geht es nur über eine Adresse auf Layer 3, hier interface vlan 10 und interface vlan 20.',
  },
  L8: {
    idee: 'Ein Webserver allein kann ausfallen. Ein Load Balancer verteilt die Anfragen auf mehrere und lässt kaputte aus.',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen.' },
      RACK,
      { t: 'Switch (Höheneinheit 41) und drei Server (38, 37, 36) einbauen, das Notebook auf den Tisch stellen. Der zuerst eingebaute Server heisst SRV1.', da: (st) => platziert('kit_switch')(st) && platziert('kit_server', 3)(st) && platziert('kit_notebook')(st) },
      { t: 'Strom: hinter dem Rack vier Stromkabel von der PDU, zum Switch und zu jedem Server.', ziel: 'gs' },
      { t: 'Netz: NIC1 (hinten am Server) von SRV1, SRV2 und SRV3 an je einen Port von SW1, dazu NB1 an SW1.', da: (st) => ['srv1/01', 'srv2/01', 'srv3/01', 'nb1/01'].every((p) => (st.links ?? []).some((l) => [l.a, l.b].includes(p))) },
      { t: 'Adressen: {use} auf einen Server öffnet die Verwaltung. SRV1 192.168.1.80, SRV2 192.168.1.81, SRV3 192.168.1.82, NB1 192.168.1.10, überall Maske 255.255.255.0.' },
      { t: 'SRV2 und SRV3, Reiter «Webserver»: einschalten und eine Seite speichern. Schreib auf jede Seite, welcher Server es ist.' },
      { t: 'NB1, «Browser»: 192.168.1.81 und 192.168.1.82 öffnen.', ziel: ['g1', 'g2'] },
      { t: 'SRV1, Reiter «Load Balancer»: Port 80, Webserver 192.168.1.81 und 192.168.1.82 eintragen, übernehmen.' },
      { t: 'NB1, «Browser»: 192.168.1.80 mehrmals laden. Die Server wechseln sich ab.', ziel: ['g3', 'g4', 'g5'] },
    ],
    merke: 'Die Besucher kennen nur die Adresse des Load Balancers. Er selbst ist jetzt die Stelle, die nicht ausfallen darf – das löst Level 9.',
  },
  L9: {
    idee: 'Fällt das Gateway aus, steht das ganze Netz. Zwei Router teilen sich darum eine Adresse: Einer arbeitet, der andere springt ein.',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen.' },
      RACK,
      { t: 'Einbauen: zwei Switches (41, 40), zwei Router (38, 37), Server (35), KVM (33), Notebook auf den Tisch.', da: (st) => platziert('kit_switch', 2)(st) && platziert('kit_router', 2)(st) && platziert('kit_server')(st) && platziert('kit_kvm')(st) },
      { t: 'Strom: hinter dem Rack sechs Stromkabel von der PDU zu allen Geräten.', ziel: 'gs' },
      { t: 'LAN an SW1: NB1, ETH0 von RT1 und ETH0 von RT2. Servernetz an SW2: NIC1 von SRV1, ETH1 von RT1 und ETH1 von RT2.', da: (st) => ['nb1/01', 'rt1/01', 'rt2/01', 'rt1/02', 'rt2/02', 'srv1/01'].every((p) => (st.links ?? []).some((l) => [l.a, l.b].includes(p))) },
      { t: 'NB1 einschalten: 192.168.1.10, Gateway 192.168.1.1. SRV1: 192.168.2.80, Gateway 192.168.2.1, Reiter «Webserver» einschalten. Maske überall 255.255.255.0.' },
      { t: 'RT1 über die KVM. Er soll arbeiten (höhere Priorität) und abgeben, wenn sein anderes Bein ausfällt:', dev: 'rt1', ziel: 'g2',
        cli: ['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.1.2 255.255.255.0', 'vrrp 1 ip 192.168.1.1', 'vrrp 1 priority 110', 'vrrp 1 track eth1 decrement 20',
          'interface eth1', 'ip address 192.168.2.2 255.255.255.0', 'vrrp 2 ip 192.168.2.1', 'vrrp 2 priority 110', 'vrrp 2 track eth0 decrement 20', 'end', 'write memory'] },
      { t: 'RT2 genauso, aber ohne Priorität, also als Reserve:', dev: 'rt2', ziel: 'g3',
        cli: ['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.1.3 255.255.255.0', 'vrrp 1 ip 192.168.1.1',
          'interface eth1', 'ip address 192.168.2.3 255.255.255.0', 'vrrp 2 ip 192.168.2.1', 'end', 'write memory', 'show vrrp brief'] },
      { t: 'NB1, «Browser»: 192.168.2.80 öffnen. Zur Probe das LAN-Kabel von RT1 ziehen: Die Seite lädt weiter.', ziel: ['g1', 'g4'] },
    ],
    merke: 'Die Geräte kennen nur die gemeinsame Adresse .1. Wer sie gerade hat, machen die Router mit VRRP unter sich aus.',
  },
  L10: {
    idee: 'Im Ziel greift jemand deinen Webserver an. Du machst ihn Schritt für Schritt dicht: Überlastung, geratene Passwörter, fehlende Spuren.',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen.' },
      RACK,
      { t: 'Einbauen: Switch (41), Router (39), Server (37), KVM (35), Notebook auf den Tisch. Alle vier Geräte an die PDU.', ziel: 'gs' },
      { t: 'ETH0 von RT1, NIC1 von SRV1 und NB1 an SW1 anschliessen.', da: (st) => ['nb1/01', 'rt1/01', 'srv1/01'].every((p) => (st.links ?? []).some((l) => [l.a, l.b].includes(p))) },
      { t: 'SRV1: 192.168.1.80, Gateway 192.168.1.1, Reiter «Webserver» einschalten. NB1: 192.168.1.10, Gateway 192.168.1.1. Dann auf NB1 im «Browser» 192.168.1.80 öffnen.', ziel: 'g1' },
      { t: 'Überlastung (Denial of Service): SRV1, Reiter «Sicherheit», SYN-Cookies einschalten.', ziel: 'g2' },
      { t: 'RT1 über die KVM: Adresse, SSH und ein Passwort, das niemand errät (nimm ein eigenes):', dev: 'rt1', ziel: 'g4',
        cli: ['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'exit', 'username admin password Zug-nach-Sursee-17', 'ip ssh', 'end'] },
      { t: 'NB1, «Terminal»: ssh admin@192.168.1.1 und mit dem Passwort anmelden.', ziel: 'g3' },
      { t: 'Spuren sichern (Repudiation): SRV1, «Sicherheit», Syslog-Server einschalten. Dann am Router:', dev: 'rt1', ziel: 'g5', cli: ['configure terminal', 'logging host 192.168.1.80', 'end', 'write memory'] },
    ],
    merke: 'STRIDE hilft, nichts zu vergessen. Hier: D = Überlastung, E = fremde Rechte, R = niemand war es. Level 11 nimmt S und T.',
  },
  L11: {
    idee: 'Der Angreifer sitzt schon im Haus und steckt sein Gerät in den Switch. Jetzt müssen Switch und Notebook selbst aufpassen.',
    schritte: [
      { t: 'Im Shop ({shop}) alles von der Kaufliste holen.' },
      RACK,
      { t: 'Einbauen: Switch (41), Router (39), Server (37), KVM (35), Notebook auf den Tisch. Alle vier Geräte an die PDU.', ziel: 'gs' },
      { t: 'ETH0 von RT1 an Port 1 von SW1 (wichtig für später), NIC1 von SRV1 an Port 2, NB1 an einen anderen Port.', da: (st) => kabel('rt1/01', 'sw1/01')(st) && ['nb1/01', 'srv1/01'].every((p) => (st.links ?? []).some((l) => [l.a, l.b].includes(p))) },
      { t: 'RT1 über die KVM: Adresse und DHCP-Server.', dev: 'rt1',
        cli: ['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'exit', 'ip dhcp excluded-address 192.168.1.1 192.168.1.99',
          'ip dhcp pool LAN', 'network 192.168.1.0 255.255.255.0', 'default-router 192.168.1.1', 'end', 'write memory'] },
      { t: 'NB1 einschalten, «Netzwerk»: DHCP wählen. Es bekommt eine Adresse ab 192.168.1.100.', ziel: 'g1' },
      { t: 'SRV1: 192.168.1.80, Gateway 192.168.1.1, Reiter «Webserver» einschalten. Auf NB1 im «Browser» 192.168.1.80 öffnen.', ziel: 'g2' },
      { t: 'Falscher DHCP-Server (Tampering): SW1 über die KVM. Nur Port 1 darf Adressen verteilen, alle anderen Ports bekommen nur ein Gerät:', dev: 'sw1', ziel: 'g3',
        cli: ['enable', 'configure terminal', 'ip dhcp snooping', 'interface port1', 'ip dhcp snooping trust', 'exit', 'interface range port2-24', 'switchport port-security', 'end', 'write memory'] },
      { t: 'Falsches Gateway (Spoofing): NB1, «Sicherheit», ARP-Wächter einschalten.', ziel: 'g4' },
    ],
    merke: 'Snooping allein reicht nicht: Mit erfundenen Geräten leert der Angreifer den Adressvorrat. Erst zusammen mit Port-Security hält es.',
  },
};

// ---------- Kaufliste ----------
/** was der Bauplan nicht nennt, weil man es im Level selbst waehlen soll */
const DAZU = { L1: { 'patch-cat6-1.0-gelb': 1 }, L6: { 'sfp-1g-sx': 2, 'lwl-om3-1.0': 1 } };
const KABELTYP = new Set(['patchkabel', 'stromkabel', 'konsolkabel', 'glasfaser']);

/** Stueckzahlen je Artikel, die ein Level braucht (leer = kein Bauplan bekannt) */
export function bedarf(level) {
  const plan = level?.bauplan;
  const out = { ...(level?.kauf ?? {}) }; // Verbundaufgabe: Geraete laut Auftrag
  if (Array.isArray(plan?.start)) for (const i of plan.start) { if (i.action === 'buy') out[i.item] = (out[i.item] ?? 0) + Math.max(1, Math.floor(i.qty ?? 1)); }
  else for (const [k, n] of Object.entries(plan?.kaufen ?? {})) out[k] = n;
  for (const [k, n] of Object.entries(DAZU[level?.id] ?? {})) out[k] = (out[k] ?? 0) + n;
  return Object.fromEntries(Object.entries(out).filter(([, n]) => n > 0));
}

/**
 * Kaufliste mit Stand: [{ item, name, preis, need, have }]. bought: gekaufte Stueck (Kern); ready: «fertig aufgebaut» (der Bauplan
 * ist schon da). Ein laengeres Kabel derselben Art zaehlt auch.
 */
export function kaufliste(level, { bought = {}, ready = false } = {}) {
  const cat = new Map((level?.scenario?.hardware_katalog ?? []).map((c) => [c.item, c]));
  const need = bedarf(level);
  const own = { ...(level?.scenario?.inventar ?? {}) };
  for (const [k, n] of Object.entries(bought)) own[k] = (own[k] ?? 0) + n;
  if (ready) for (const [k, n] of Object.entries(level.bauplan?.kaufen ?? {})) own[k] = (own[k] ?? 0) + n;
  if (ready && Array.isArray(level.bauplan?.start)) for (const [k, n] of Object.entries(need)) own[k] = (own[k] ?? 0) + n;
  const rows = Object.entries(need).filter(([k]) => cat.has(k)).map(([item, n]) => {
    const have = Math.min(n, own[item] ?? 0);
    own[item] = (own[item] ?? 0) - have;
    return { item, name: cat.get(item).name, preis: cat.get(item).preis ?? 0, need: n, have };
  });
  for (const r of rows) {
    const c = cat.get(r.item);
    if (!KABELTYP.has(c.typ)) continue;
    for (const [k, n] of Object.entries(own)) {
      const o = cat.get(k);
      if (r.have >= r.need || !(n > 0) || o?.typ !== c.typ || o.laenge < c.laenge) continue;
      const take = Math.min(n, r.need - r.have);
      r.have += take;
      own[k] -= take;
    }
  }
  return rows;
}

// ---------- Hinweise ----------
const STROM = 'Strom kommt von der PDU (senkrechte Steckdosenleiste hinten im Rack) mit einem Stromkabel zum Netzteil (PSU) des Geräts.';
const NETZ = 'Von unten nach oben prüfen: Strom an? LED am Port an? IP-Adresse und Maske richtig? VLAN und Gateway richtig? Der Netzplan ({plan}) zeigt, was wirklich verbunden ist.';
const CHECKS = {
  // Plan v17 K3/K4/K1: neue Pruefbausteine aus leyoNET 1.19-1.22
  lldpNeighbor: (c) => [`${up(c.device)} kennt ${up(c.neighbor)} noch nicht als Nachbarn.`, `Auf beiden Geräten LLDP einschalten (configure terminal, lldp run), dann auf ${up(c.device)}: show lldp neighbors.`],
  slaOk: (c) => [`${up(c.device)} misst ${up(c.target)} noch nicht als erreichbar.`, `An ${up(c.device)}: ip sla 1 icmp-echo <Adresse von ${up(c.target)}>, prüfen mit show ip sla.`],
  mirror: (c) => [`${up(c.analyzer)} sieht den Verkehr von ${up(c.source)} noch nicht.`, `An ${up(c.device)}: monitor session 1 source interface <Port von ${up(c.source)}> und monitor session 1 destination interface <Port von ${up(c.analyzer)}>. Prüfen mit show monitor.`],
  telemetrySubscribed: (c) => [`Bei ${up(c.collector)} kommt von ${up(c.device)} noch keine Telemetrie an.`, `Am Server den Telemetrie-Collector einschalten (Reiter «Dienste»), an ${up(c.device)}: telemetry destination <Adresse des Servers> tls.`],
  netconfEnabled: (c) => [`${up(c.device)} bietet noch keine Programmierschnittstelle.`, 'configure terminal, netconf-yang (oder restconf). Prüfen mit show netconf-yang status.'],
  dot1x: (c) => [`${up(c.device)} ist noch nicht per 802.1X angemeldet.`, 'Am Switch: radius-server host <RADIUS-Server> key <Geheimnis>, am Port dot1x port-control auto. Am Server den RADIUS-Dienst mit Benutzer einrichten, am Gerät die Anmeldung (Reiter «Netzwerk»).'],
  faultFixed: (c) => [`${up(c.to)} ist von ${up(c.from)} aus noch nicht wieder erreichbar, oder es steckt noch ein Defekt im Netz.`, 'Fehlerzähler ansehen (show interfaces counters errors), defekte Kabel tauschen, von defekten Ports umstecken.'],
  connected: (c) => [`Ein Patchkabel von ${up(c.a)} zu ${up(c.b)}: ersten Port anvisieren, {use}, zweiten Port anvisieren, {use}.`],
  sameNetwork: (c) => [`${list(c.devices)} brauchen Adressen im selben Netz: gleiche Maske, gleicher vorderer Teil, hinten verschieden.`, 'Beispiel: 192.168.1.10 und 192.168.1.11, beide mit Maske 255.255.255.0 (Reiter «Netzwerk» am Notebook).'],
  inNetwork: (c) => [`${up(c.device)} hat noch keine Adresse im verlangten Netz.`, 'Adresse im Reiter «Netzwerk» prüfen oder DHCP einschalten; kommt nichts, fehlt der Pool oder das Kabel.'],
  ping: (c) => [`Der Ping von ${up(c.from)} nach ${up(c.to)} kommt nicht durch. ${NETZ}`, 'Mit ping schrittweise weiter weg testen: zuerst das eigene Gateway, dann das Ziel. Wo es aufhört, sitzt der Fehler. Liegt das Ziel in einem anderen Netz, brauchen beide Seiten ein Gateway.'],
  noPing: (c) => [`${up(c.from)} soll ${up(c.to)} gerade nicht erreichen. Dafür braucht es eine Regel (Firewall oder Access-Liste).`, 'Die Regel sitzt dort, wo das Paket hereinkommt. Das Ziel zählt erst, wenn die erlaubte Richtung schon funktioniert.'],
  http: (c) => (/^https:/i.test(c.url ?? '')
    ? [`${up(c.from)} soll ${c.url} mit Schloss 🔒 öffnen. Im Browser zeigen die Schritte, woran es hängt (TCP 443, Zertifikat, Vertrauen).`,
      'Port 443 abgewiesen: Auf dem Webserver ist noch kein Zertifikat installiert. Warnung «nicht vertraut»: im Notebook unter «Zertifikate» die CA eintragen. «passt nicht»: Das Zertifikat muss genau auf die Adresse lauten.']
    : [`${up(c.from)} soll ${c.url} öffnen. Zuerst den Weg prüfen: Geht ein Ping an die Adresse?`, 'Geht der Ping, aber nicht die Seite: Läuft der Webserver (E auf den Server → «Webserver»)? Blockiert eine Firewall Port 80? Steht ein Name in der Adresse, muss DNS ihn auflösen.']),
  wlanSecurity: (c) => [`Das WLAN «${c.ssid}» hat noch nicht das Verfahren ${c.security.toUpperCase()}.`, 'Am WLAN-Controller (E auf den Controller → «WLANs»): beim Profil die Sicherheit wählen; Enterprise braucht statt Schlüssel die IP des RADIUS-Servers, dann «Übernehmen».'],
  wlanJoined: (c) => [`${up(c.device)} ist nicht im WLAN «${c.ssid}».`, 'Im WLAN-Reiter des Geräts SSID wählen und anmelden. Bei Enterprise: Benutzer und Passwort müssen beim RADIUS-Server angelegt sein (Server → Sicherheit).'],
  btPiconet: (c) => [`${up(c.device)} hat noch keine Bluetooth-Verbindung.`, 'Auf beiden Geräten im Reiter «Bluetooth» einschalten, dann koppeln: die PIN der Gegenstelle eingeben (der Drucker zeigt sie im Display). Bluetooth reicht nur etwa 7 m.'],
  bleRead: (c) => [`${up(c.from)} hat ${up(c.to)} noch nicht gelesen.`, `Sensor auf den Sensorplatz stellen (er sendet sofort). Auf ${up(c.from)} im Reiter «Bluetooth» unter «Sensoren» verbinden, dann im Terminal: ble read ${up(c.to)}. Ein Sensor hält nur eine Verbindung – andere Geräte zuerst trennen.`],
  btFile: (c) => [`${up(c.from)} kann ${up(c.to)} noch nichts per Bluetooth schicken.`, `Bluetooth auf ${up(c.from)} und ${up(c.to)} einschalten und die beiden koppeln (gleiche PIN), dann «Datei senden».`],
  secureDns: (c) => [`${up(c.from)} kann ${c.name} noch nicht verschlüsselt (${(c.protocol ?? 'doh').toUpperCase()}) bei ${up(c.server)} auflösen.`, `Am DNS-Server ${up(c.server)}: Reiter «DNS», ${(c.protocol ?? 'doh') === 'dot' ? 'DNS over TLS' : 'DNS over HTTPS'} einschalten. Dazu braucht er ein Zertifikat auf seine IP-Adresse (Reiter «Zertifikate» der CA), dem ${up(c.from)} vertraut. Testen im Terminal: ${c.protocol ?? 'doh'} <Server-IP> ${c.name}.`],
  certIssued: (c) => [`${up(c.ca)} hat noch kein gültiges Zertifikat für «${c.subject}» ausgestellt.`, `E auf ${up(c.ca)} → «Zertifikate»: Zertifizierungsstelle einschalten, Name «${c.subject}» eintragen, ausstellen und auf dem Webserver installieren.`],
  address: (c) => [`${up(c.device)} braucht die Adresse ${c.address} auf einer Schnittstelle.`, 'Konsole: enable, configure terminal, interface …, ip address <Adresse> <Maske>. /24 ist 255.255.255.0, /30 ist 255.255.255.252.'],
  configSaved: (c) => [`Die Konfiguration von ${up(c.device)} ist noch nicht gespeichert.`, 'An der Konsole end und dann write memory. Nach jeder Änderung nochmals speichern.'],
  dhcpLease: (c) => [`${up(c.device)} bekommt keine Adresse per DHCP.`, 'Es braucht einen Pool (ip dhcp pool …, network …, default-router …) im Netz des Geräts und einen durchgehenden Weg zum DHCP-Server. Stimmt das VLAN am Port?'],
  hostVlan: (c) => [`Der Switch-Port von ${up(c.device)} soll in VLAN ${c.vlan} liegen.`, `Am Switch: interface <Port>, switchport mode access, switchport access vlan ${c.vlan}. Welcher Port es ist, zeigt der Netzplan ({plan}).`],
  trunk: (c) => [`Zwischen ${up(c.a)} und ${up(c.b)} braucht es einen Trunk, der die VLANs ${(c.vlans ?? []).join(', ')} überträgt.`, 'Am Switch-Port: switchport mode trunk. Am Router je VLAN ein Subinterface mit encapsulation dot1q <VLAN>.'],
  defaultRoute: (c) => [`${up(c.device)} weiss nicht, wohin mit unbekannten Zielen.`, `ip route 0.0.0.0 0.0.0.0 ${c.gateway}`],
  dnsRecord: (c) => [`Dem DNS-Server ${up(c.server ?? c.device)} fehlt ein Eintrag.`, 'E auf den Server → Reiter «DNS»: Dienst einschalten und den Namen mit seiner Adresse (Typ A) anlegen.'],
  noStorm: () => ['Im Netz kreisen Broadcasts: Es gibt zwei Wege zwischen denselben Switches.', 'Das überzählige Kabel abziehen oder Spanning Tree auf allen Switches einschalten.'],
  rstp: () => ['Der Ring braucht Spanning Tree in der schnellen Variante.', 'Auf jedem Switch: configure terminal, spanning-tree, spanning-tree mode rapid-pvst. Danach show spanning-tree.'],
  vrrp: () => ['Zwei Router sollen sich eine gemeinsame Gateway-Adresse teilen (VRRP).', 'Auf beiden Routern am LAN-Anschluss dieselbe Gruppe und dieselbe virtuelle Adresse einstellen, die Priorität entscheidet, wer aktiv ist. Prüfen mit show vrrp.'],
  failover: () => ['Hier zählt, dass es beim Ausfall eines Geräts weitergeht. Was hängt noch an nur einem Weg?', 'Gibt es für jedes Gerät auf dem Weg einen Ersatz, und wissen die Endgeräte davon (gemeinsames Gateway, mehrere Server hinter dem Load Balancer)?'],
  balanced: () => ['Die Anfragen landen noch nicht auf mehreren Webservern.', 'E auf den Server → «Load Balancer»: alle Webserver mit ihren Adressen eintragen. Jeder muss einzeln eine Seite liefern.'],
  resist: () => ['Der Angriff kommt noch durch. Welcher Schutz passt zu dieser Angriffsart?', 'Reiter «Sicherheit» an Server und Notebook ansehen, dazu die Schutzfunktionen am Switch (DHCP-Snooping, ARP-Inspection) bzw. am Router.'],
  logged: () => ['Die Meldungen kommen noch nicht beim Syslog-Server an.', 'Am Server «Sicherheit» den Syslog-Server einschalten und am Gerät logging host <Adresse> eintragen.'],
  poePowered: (c) => [`${up(c.device ?? c.devices?.[0])} bekommt keinen Strom über das Netzwerkkabel.`, 'Der Weg muss an einem PoE-Switch enden, und dessen Budget muss reichen: show power inline.'],
  call: () => ['Der Anruf kommt nicht zustande oder klingt schlecht.', 'Beide Telefone brauchen Strom (PoE), eine Adresse und die Telefonanlage. Bei Aussetzern: QoS am Engpass (mls qos).'],
  verbundSite: () => ['Die Zentrale erreicht deine WAN-Adresse nicht.', 'Steckt die Übergabe (PP1, Dose 24) an ETH0 bzw. WAN? Stimmt die Adresse mit /30? Führt die Standardroute zum Provider?'],
  neighbors: (c) => [`${up(c.device)} findet noch keinen ${up(c.protocol)}-Nachbarn.`, c.protocol === 'bgp' ? 'router bgp <eigenes AS>, neighbor <Adresse> remote-as <AS des Providers>. Zuerst muss der Ping zum Nachbarn gehen.' : 'router ospf 1, network <Netz> <Wildcard> area 0 – auf beiden Seiten des Transitnetzes.'],
  routeLearned: (c) => [`${up(c.device)} hat die Route zu ${c.network} noch nicht gelernt.`, 'Steht die Nachbarschaft? Wird das Netz angekündigt (network …) bzw. weiterverteilt (redistribute …)? Prüfen mit show ip route.'],
};
const TYPEN = {
  power: (g) => [`Ohne Strom: ${list(g.devices)}. ${STROM}`, 'Geh hinter das Rack. Stromkabel in die Hand, Steckdose an der PDU, {use}, dann PSU am Gerät, {use}. Heisst es «Kabel zu kurz», eine Steckdose auf der Höhe des Geräts nehmen.'],
  link: (g) => [`Es fehlt ein Kabel zwischen ${up(g.a)} und ${up(g.b)}.`, 'PP = Patchpanel, SW = Switch, hinter dem Schrägstrich steht die Portnummer. Ist der Port belegt, zieht {use} das alte Kabel ab.'],
  link_any: (g) => [`Von ${up(g.a)} muss ein Kabel zu ${up(g.b_device)} führen, der Port dort ist frei wählbar.`, 'Ist das Kabel zu kurz, sagt es das Spiel: dann ein längeres nehmen.'],
  mgmt_address: (g) => [`${up(g.device)} braucht die Verwaltungsadresse ${g.ip} auf VLAN ${g.vlan}.`, `Konsole: enable, configure terminal, interface vlan ${g.vlan}, ip address ${g.ip} ${g.mask}, end.`],
  fiber_link: (g) => [`Zwischen ${up(g.a_device)} und ${up(g.b_device)} fehlt die Glasfaser.`, 'Auf beiden Seiten das gleiche SFP-Modul einsetzen (SX zu SX oder LX zu LX), dann das Glasfaserkabel stecken.'],
  ssh_login: (g) => [`Es fehlt eine Anmeldung per SSH an ${up(g.device)}.`, 'Am Gerät: username admin password …, ip ssh. Dann im Terminal von NB1: ssh admin@<Adresse des Geräts>.'],
  no_default: (g) => [`${up(g.device)} hat noch eine statische Standardroute.`, 'Mit no ip route 0.0.0.0 0.0.0.0 <Gateway> entfernen. Die Wege kommen per BGP.'],
  tickets: () => ['Es sind noch Tickets offen. Im Ticketsystem ({tickets}) steht, was gemeldet wurde.', 'Ein Ticket schliesst sich selbst, sobald die Ursache behoben ist. Eine Rückfrage im Ticket gibt einen Tipp.'],
  verdient: () => ['Geld kommt herein, solange die Dienste laufen. Jeder Ausfall kostet.', 'Störungen (Tickets) rasch beheben und das Netz laufen lassen, der Betrag wächst mit jedem Takt.'],
  etiketten: (g) => [g.kabel ? 'Mindestens eine Kabelfahne fehlt oder nennt das falsche Gerät.' : 'Mindestens ein Geräte-Etikett fehlt oder ist falsch.', 'Den Port bzw. das Gerät anvisieren und mit dem Netzplan ({plan}) vergleichen. Etikett in die Hand, {use}: umschreiben ist gratis.'],
  redundant: (g) => [`${list(g.devices)}: PSU1 und PSU2 müssen an zwei verschiedenen Stromquellen hängen.`, 'PSU1 an die linke PDU, PSU2 an die rechte (oder an die USV).'],
  usv: (g) => [`${list(g.devices)} gehört an einen Ausgang der USV.`, 'Die USV selbst braucht ein Stromkabel von der PDU an ihren Eingang (IN).'],
  strombudget: () => ['Eine PDU trägt höchstens 3.7 kW. Wie viel hängt an welcher?', 'PDU anvisieren: Dort steht die Last. Geräte gleichmässig auf beide PDUs verteilen.'],
  temperatur: () => ['In mindestens einem Rack ist die Zuluft zu warm.', 'Es braucht Kühler in der Reihe (mit Strom) und eine Einhausung, damit sich warme und kalte Luft nicht mischen.'],
  einhausung: () => ['Die Kaltgang-Einhausung fehlt.', 'Im Shop unter Hardware kaufen, in die Hand nehmen und auf den Kaltgang zwischen den Reihen zielen.'],
  config_backup: (g) => [`Von ${list(g.devices)} liegt keine Sicherung auf dem TFTP-Server.`, 'Am Server den TFTP-Dienst einschalten («Dienste»), dann an der Konsole: copy running-config tftp://<Adresse des Servers>/<Dateiname>.'],
  backup: (g) => [`${list(g.devices)} ist noch nicht gesichert.`, 'Am Sicherungsserver den Dienst einschalten («Dienste»), am Server im Reiter «Sicherung» dessen Adresse eintragen und «Jetzt sichern».'],
  ntp: (g) => [`${list(g.devices)} kennt die richtige Uhrzeit noch nicht.`, 'Am Zeitserver den Dienst einschalten, am Switch: ntp server <Adresse>. Prüfen mit show ntp status.'],
  metrics: (g) => [`${up(g.server)} erreicht noch nicht alle Ziele (${list(g.targets)}).`, 'An den Zielen im Reiter «Dienste» «Kennzahlen anbieten» einschalten, am Metrik-Server die Adressen eintragen. Die erste Abfrage kommt nach 15 Sekunden.'],
  // Plan v17 K5: Drucker / Raum-Display
  printed: (g) => (g.via === 'bluetooth' ? [`Bei ${up(g.printer)} ist noch kein Bluetooth-Auftrag${g.from ? ` von ${up(g.from)}` : ''} angekommen.`, `${g.from ? up(g.from) : 'Den Rechner'} mit dem Drucker koppeln (Reiter «Bluetooth»), dann im Reiter «Drucken» «über Bluetooth» wählen.`] : [`Bei ${up(g.printer)} ist noch kein Auftrag${g.from ? ` von ${up(g.from)}` : ''} angekommen.`, `${g.from ? up(g.from) : 'Einen Rechner'} öffnen, Reiter «Drucken», Drucker wählen und drucken. Kommt nichts an: Hat der Drucker eine Adresse (Reiter «Netzwerk»)? Steckt sein Kabel in der Dose, ist der Panel-Port auf den Switch gepatcht?`]),
  gemessen: (g) => [`Noch nicht an ${(g.min ?? 1) > 1 ? `${g.min} defekten Ports` : 'einem defekten Port'} gemessen.`, 'Oszilloskop im Shop kaufen (Sicherheit), mit der Zifferntaste in die Hand nehmen und E auf den Switch-Port des gemeldeten Geräts. Ein geschlossenes Auge oder ein abbrechendes Signal zeigt den Defekt – gemessen werden muss, solange er besteht.'],
  panel: (g) => [`${up(g.device)} zeigt die Seite noch nicht an.`, 'Am Raum-Display im Reiter «Anzeige» die Adresse der Seite eintragen. Lädt sie nicht: Kabel zur Dose, Patch am Panel, Adresse per DHCP – und gibt es die Seite auf dem Webserver?'],
  alarm: (g) => [`Der Alarm von ${up(g.server)} hat noch nie ausgelöst – oder er ist noch aktiv.`, 'Am Metrik-Server den Alarm «Ziel nicht erreichbar» einschalten, zum Test ein Kabel eines Ziels ziehen (Wandbildschirm wird rot), dann wieder einstecken.'],
  snmp: () => ['Die Überwachung erreicht das Gerät noch nicht.', 'Am Switch snmp-server community <Name> ro, am Server im Reiter «Dienste» Adresse und dieselbe Community eintragen.'],
  trap: () => ['Der Switch meldet Ausfälle noch nicht von sich aus.', 'Am Switch: snmp-server host <Adresse des Servers> version 2c <Community> und snmp-server enable traps.'],
  badge_rights: () => ['Die Rechte eines Badges stimmen noch nicht.', 'Am Badge-Leser neben der Tür ({use}): jedem Badge nur den Raum und die Racks geben, die er braucht.'],
  badge_inactive: () => ['Ein Badge, den niemand mehr braucht, ist noch aktiv.', 'Am Badge-Leser neben der Tür ({use}) sperren.'],
  racks_locked: () => ['Mindestens ein Rack ist nicht abgeschlossen.', 'Beide Türen schliessen ({use}), dann mit {remove} abschliessen.'],
  ap: () => ['Der Access Point meldet sich noch nicht beim Controller.', 'Er braucht Strom (PoE), eine Adresse per DHCP und die Adresse des Controllers (option 43 im Pool).'],
  ble: (g) => [`${up(g.from)} hat ${up(g.sensor)} noch nicht gelesen.`, `Sensor auf den Sensorplatz stellen (er sendet sofort). Auf ${up(g.from)} im Reiter «Bluetooth» unter «Sensoren» verbinden, dann im Terminal: ble read ${up(g.sensor)}. Ein Sensor hält nur eine Verbindung – andere Geräte zuerst trennen.`],
  vpn: (g) => [`Die VPN-Verbindung von ${up(g.device)} steht noch nicht.`, `Am Router im Rack (anvisieren, benutzen) im Reiter «VPN-Einwahl» Adressbereich, geschütztes Netz und einen Zugang anlegen. Dann auf ${up(g.device)} im Reiter «VPN» die öffentliche Adresse des Routers, Benutzer und Passwort eintragen. «Keine Antwort» heisst: falsche Adresse oder kein Weg übers Internet.`],
  wlan: (g) => [`${up(g.device)} ist noch nicht im WLAN «${g.ssid}».`, 'Am Controller das WLAN anlegen, am Notebook im Reiter «WLAN» verbinden. Das Netzwerkkabel muss weg, es hat Vorrang.'],
  abdeckung: () => ['Das Funksignal reicht noch nicht überall hin.', 'Die Abdeckung ({wlan}) zeigt die Lücken. Dort fehlt ein Access Point.'],
  fehler: () => ['Es sind noch nicht alle Fehler behoben.', '{clue} gibt einen Hinweis zum nächsten Fehler: zuerst allgemein, beim zweiten Mal genau.'],
  haus: () => ['Die Leitungen sind noch nicht fertig und abgenommen.', 'Im Hausinstallationsplan ({hausplan}) beauftragen, Messprotokoll prüfen, Mängel reklamieren, dann abnehmen. Fehlt eine Dose: «Dose setzen» und an den Brüstungskanal klicken.'],
};

/** Hinweise zu einem Ziel, vom allgemeinen zum genauen (immer mindestens einer) */
export function zielHinweise(ziel, level = null) {
  const g = ziel ?? {};
  const own = g.typ === 'core' ? CHECKS[g.check?.type]?.(g.check) : TYPEN[g.typ]?.(g);
  const out = [...(own ?? [NETZ])];
  const step = ANLEITUNG[level?.id]?.schritte.find((s) => [s.ziel].flat().includes(g.id)); // erste fuenf Levels: zuletzt der genaue Schritt
  if (step) out.push(`${step.t}${step.cli ? ` ${step.cli.join(' · ')}` : ''}`);
  return out;
}
/** hat dieses Ziel einen eigenen Text? (Test) */
export const hatHinweis = (g) => (g.typ === 'core' ? !!CHECKS[g.check?.type] : !!TYPEN[g.typ]);

/** naechstes offenes Ziel: eines, dessen Voraussetzung schon erfuellt ist */
export function naechstesZiel(level, goals = []) {
  const done = new Set(goals.filter((g) => g.done).map((g) => g.id));
  const open = (level?.scenario?.ziele ?? []).filter((z) => !done.has(z.id));
  return open.find((z) => !z.requires || done.has(z.requires)) ?? open[0] ?? null;
}

/**
 * Alle Hinweise zur jetzigen Lage: zuerst, was zum Bauen noch fehlt, dann das naechste offene Ziel.
 * -> { ziel, key, texte } oder null (alles geschafft)
 */
export function hinweise(level, st, opts = {}) {
  const z = naechstesZiel(level, st?.goals ?? []);
  if (!z) return null;
  const fehlt = kaufliste(level, opts).filter((r) => r.have < r.need);
  const texte = zielHinweise(z, level);
  if (fehlt.length) texte.unshift(`Auf der Kaufliste fehlt noch: ${fehlt.map((r) => `${r.need - r.have}× ${r.name}`).join(', ')} (Shop: {shop}).`);
  return { ziel: z, key: `${level.id}/${z.id}/${fehlt.length ? 'kauf' : ''}`, texte };
}

/** Stand der Schritte: true, sobald Ziel bzw. Zustand erreicht ist; Schritte ohne eigenes Merkmal gelten mit dem naechsten erledigten */
export function schrittStand(level, st) {
  const steps = ANLEITUNG[level?.id]?.schritte ?? [];
  const done = new Set((st?.goals ?? []).filter((g) => g.done).map((g) => g.id));
  const raw = steps.map((s) => (s.ziel ? [s.ziel].flat().every((z) => done.has(z)) : s.da ? !!s.da(st ?? {}) : null));
  return raw.map((r, i) => r ?? raw.slice(i + 1).some((x, k) => x === true && !steps[i + 1 + k].extra));
}
