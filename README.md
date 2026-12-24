<p align="center"><img src="docs/bilder/leyonet-dc.webp" alt="leyoNET DC" width="460" /></p>

<p align="center"><strong>Der Datacenter-Simulator für den Informatik-Unterricht.</strong><br />Racks bauen, verkabeln, konfigurieren – in 3D, im Browser, mit dem echten leyoNET-Simulationskern.<br /><em>A free 3D data centre simulator for teaching computer networks (German).</em></p>

<p align="center">
  <a href="https://dc.leyonet.ch/"><strong>Im Browser spielen</strong></a> ·
  <a href="https://leyonet.ch">leyonet.ch</a> ·
  <a href="CHANGELOG.md">Änderungen</a> ·
  <a href="CONTRIBUTING.md">Mitmachen</a> ·
  <a href="https://patreon.com/leyonet">Unterstützen</a>
</p>

<p align="center">
  <a href="https://github.com/vonam-git/leyoNET-DC/actions/workflows/ci.yml"><img src="https://github.com/vonam-git/leyoNET-DC/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Lizenz-AGPL--3.0--or--later-blue" alt="Lizenz AGPL-3.0-or-later" /></a>
</p>

![Kaltgang im Demo-Rechenzentrum](docs/bilder/rechenzentrum.webp)

## Was ist leyoNET DC?

DC steht für Datacenter, auf Deutsch Rechenzentrum. Im Spiel baust du eines selbst: Racks aufstellen, Switches, Router und Firewalls
einbauen, Strom und Netzwerk verkabeln und die Geräte an der Konsole einrichten. Ob dein Netz funktioniert, entscheidet der Simulationskern
von [leyoNET](https://github.com/vonam-git/leyoNET): Jeder Ping, jedes VLAN und jede BGP-Nachbarschaft wird wirklich gerechnet.

| | |
|---|---|
| ![Kabel im Rack](docs/bilder/verkabeln.webp) **Verkabeln** – Kupfer, Glasfaser mit SFP, Konsole, Strom, Trunks | ![Konsole am Notebook](docs/bilder/konsole.webp) **Konfigurieren** – Befehlszeile mit `?`, Tab, SSH und KVM |
| ![Raum](docs/bilder/raum.webp) **Bauen** – leerer Raum, Budget, Shop und Inventar | ![Netzplan](docs/bilder/netzplan.webp) **Verstehen** – der Netzplan zeichnet mit |

- **Team-Modus:** bis zu 4 Personen im selben Rechenzentrum
- **49 Levels** vom ersten Kabel über VLAN-Routing auf dem Core-Switch bis zu Webservern mit Load Balancer und Reverse Proxy, redundantem Gateway (VRRP), zwei Standorten, Abwehr von Angriffen nach STRIDE, dem Betrieb mit Störungstickets und Einnahmen, physischen Vorfällen (BadUSB, Brand, defekte Festplatte), einem Switch-Ring mit Spanning Tree, der Fehlersuche in einem fremden Rechenzentrum, Strom-Redundanz mit A/B-Speisung und USV, Kühlung, Strombudget, Change-Management, Internet und NAT, DNS, IPv6, VPN (Standorte und Einwahl von unterwegs), Backup, Monitoring (NTP, SNMP), Netzüberwachung (LLDP, IP SLA mit Alarmen, Port-Mirroring, Telemetrie, NETCONF), Signalmessung mit dem Oszilloskop, HTTPS mit eigener Zertifizierungsstelle, verschlüsseltem DNS (DoH/DoT), Zutritt mit Badges und Rack-Schlössern und einem Bürotrakt (Arbeitsplätze an Datendosen, Servicedesk-Tickets der Mitarbeitenden, Gäste-VLAN, Portzugang mit 802.1X, Drucker, Tablet und Raum-Display, IP-Telefone mit PoE und QoS, Etagenverteiler mit Elektriker, WLAN mit Controller, Gäste-WLAN und WPA3-Enterprise, Drucken per Bluetooth) – selbst gebaut oder fertig aufgebaut
- **Realistische Verkabelung**: Im Rack laufen Kabel durch Seitenspalt und Kabelkanal, nie durch die Geräte; die nötige Kabellänge zählt
- **Beschriftung**: Geräte-Etiketten und Kabelfahnen zum Kaufen und Beschreiben
- **Abzeichen, Ränge und Zertifikate**: vom «Patch-Azubi» bis zum «RZ-Architekt», Zertifikat je Level zum Drucken
- **6 Verbundaufgaben** (★ bis ★★★★★, dazu Telefonieren zwischen den Standorten): Die Klasse baut gemeinsam ein Netz aus Rechenzentren, mit Dashboard und Abnahme
- **Klassen** mit Pseudonymen, vom Server geprüfte Ergebnisse, Admin-Board für Lehrpersonen mit Level-Editor für eigene Levels
- **Spielstände** auf dem Server (mit Klasse) oder als Datei, frei belegbare Tasten, Grafikstufen, Touch-Bedienung, offline spielbar
- **Datenschutz:** keine Cookies, keine Werbung, nichts von fremden Servern, keine Namen

Die Levels und Verbundaufgaben sind kostenlos. Freies Bauen mit unbegrenztem Budget und das Demo-Rechenzentrum brauchen auf
dc.leyonet.ch einen Zugangscode.

## Selbst starten

Node.js 22 oder neuer, Git. Der Simulationskern ist ein Submodul:

```bash
git clone --recurse-submodules https://github.com/vonam-git/leyoNET-DC.git
cd leyoNET-DC/game
npm ci
npm run dev            # http://localhost:5173
npm run check          # alle Spiel-Tests
npm run build          # statische Seite in game/dist
```

Klassen und Admin-Board brauchen zusätzlich den Server (nur Node.js-Bordmittel):

```bash
cd game && npm run build:server
cd ../server && DC_ADMIN_INVITE=mindestens-16-zeichen npm start
node --test server/*.test.mjs      # im Hauptordner
```

Betrieb auf Plesk, Datenhaltung und Löschfristen: [docs/ADMIN_SERVER.md](docs/ADMIN_SERVER.md).

## Aufbau

| Ordner | Inhalt |
|---|---|
| `game/` | Spiel (three.js, Vite), Tests in `game/scripts/` |
| `server/` | Klassen, geprüfte Ergebnisse, Spielstände, Admin-Board |
| `blender/` | Skripte, die Raum und Geräte erzeugen (Blender headless) |
| `assets/out/` | fertige 3D-Modelle |
| `vendor/leyonet/` | leyoNET-Simulationskern (Submodul) |
| `docs/` | Konzept, [Protokoll](docs/SCENARIO_API.md), [Verbund](docs/VERBUND.md), [Server](docs/ADMIN_SERVER.md), [Herkunft](docs/HERKUNFT.md) |

## Entwickler und Lizenz

Copyright © 2026 **Mark v. A.** ([vonam.ch](https://vonam.ch)), entwickelt mit Hilfe von KI (Claude von Anthropic).

leyoNET DC ist freie Software unter der [GNU Affero General Public License](LICENSE), Version 3 oder neuer (`AGPL-3.0-or-later`), ohne jede
Gewährleistung. Wer eine veränderte Fassung über ein Netzwerk anbietet, muss deren Quelltext zugänglich machen. Der Name «leyoNET» und das
Logo sind davon ausgenommen. Fremdbestandteile (three.js, Texturen von ambientCG und weitere): [NOTICE.md](NOTICE.md),
[docs/HERKUNFT.md](docs/HERKUNFT.md).
