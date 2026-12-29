# leyoOS im Spiel

Stand 2026-12-29. Entscheid User: Die Netzgeräte im Spiel zeigen die echte Weboberfläche von leyoOS, dem
Netzwerk-Betriebssystem der leyo-Familie. Sie darf ins öffentliche Repo. Im Spiel bedient man so dasselbe Gerät, das es
später als leyoBOX gibt.

## So kommt man hin

Im Notebook unter **Browser** die Adresse des Geräts eingeben, zum Beispiel `192.168.20.1`. Das Spiel prüft in der
Simulation, ob das Notebook die Adresse erreicht (Ping, Routen, Firewall). Wenn ja, lädt leyoOS. Wenn nein, kommt «Seite
nicht erreichbar».

Möglich ist das bei:
- Core-Switch (Rolle Switch);
- Router und Firewall (Rolle Router).

L2-Switches haben im leyoNET-Kern noch keine Verwaltungsadresse und bleiben bei Konsole und KVM.

**Anmeldung als Übung:** Ab Werk gibt es kein Konto, leyoOS meldet «Noch kein Konto eingerichtet». Das Konto entsteht an
der Gerätekonsole mit `username <name> password <passwort>`. Es sind dieselben Benutzer wie für SSH. Nach 5 falschen
Passwörtern sperrt die Anmeldung 30 Sekunden.

## Was geht

| leyoOS-Bereich | im Spiel |
|---|---|
| Schnittstellen | Anschlüsse mit Beschriftung, Link wie im Rack; Zähler bleiben 0 |
| Switch | VLANs anlegen und benennen, Access/Trunk, erlaubte VLANs, Native VLAN, Anschluss aus, STP und Priorität |
| Router | Adressen, NAT, VLAN-Unterschnittstellen, feste Routen, Portweiterleitung, DHCP-Pools, Firewall-Regeln, OSPF |
| Probe | Jede Änderung gilt sofort auf Probe. Ohne «Bestätigen» kehrt das Gerät nach der Frist (1–10 min) zurück. |
| Mitschnitt, Messung, Sonde, Austausch, Werkszustand | Meldung «gibt es im Spiel nicht» |

**Mischbetrieb:** Was leyoOS nicht kennt, bleibt am Gerät und gilt weiter. Dazu gehören ACL, Port-Security, 802.1X,
VLAN-Schnittstellen, VRRP, VPN und IPv6. Diese Teile stellt man weiterhin an der Konsole ein.

Nicht angenommen werden Felder, die der leyoNET-Kern noch nicht kennt: BPDU Guard, Adresse aussen per DHCP, DNS
weiterreichen, Firewall-Regel mit VLAN als Eingang. Die Oberfläche meldet dann «gibt es im Spiel noch nicht».

## Aufbau

| Datei | Aufgabe |
|---|---|
| `game/scripts/leyoos-sync.mjs` | Holt die Oberfläche aus dem leyoOS-Repo daneben (`LEYOOS_REPO`), immer den committeten Stand, nach `game/public/leyoos/`. Mit `--check` meldet es, ob die Kopie dem Commit entspricht. |
| `game/public/leyoos/einbettung.js` | Läuft im Rahmen vor `app.js`. Leitet `fetch('/api/…')` per `postMessage` ans Spiel; ergänzt Spiel-Texte. |
| `game/src/leyoos-adapter.js` | Spielt den leyoOS-Server (wie `leyoos/src/server.ts`): Sitzung, CSRF, Anmeldebremse, Probe/Frist, Antworten im leyoOS-Format. |
| `game/src/leyoos-kern.js` | Kern-Aktionen `leyoos_ziel`, `leyoos_stand`, `leyoos_anmelden`, `leyoos_setzen`. Switch über die geprüften Setter des Kerns (gleiche Regeln wie die Konsole), Router über Ersetzen der leyoOS-Felder und Einlesen als Projekt. |
| `game/scripts/check-leyoos.ts` | Test in `npm run check` |

Die Oberfläche von leyoOS wird nicht verändert. Lesende Aktionen stehen in `READ_ONLY` (Klasse, Team, Server-Kern) und
kommen nicht in Spielstände. `leyoos_setzen` ist eine gewöhnliche Absicht: Das Nachspielen auf dem Server ergibt dasselbe
Rechenzentrum. Die Rückkehr nach Ablauf der Frist schickt der Adapter ebenfalls als Absicht.

**Sicherheit:**
- Nachrichten zwischen Rahmen und Spiel werden in beide Richtungen auf Absender (`event.source`) und Herkunft
  (`location.origin`) geprüft.
- POST-Anfragen brauchen das CSRF-Merkmal der Sitzung.
- Eingaben prüft der Kern; ungültige Konfigurationen ändern nichts.
- Downloads (`/api/…`-Links) öffnen sich im Rahmen nicht.

## Aktualisieren

```sh
cd game && node scripts/leyoos-sync.mjs && npm run check
```

Danach im Browser ansehen, wenn sich die Oberfläche von leyoOS geändert hat, und die Herkunft prüfen:
`node scripts/herkunft-bot.mjs --check`.
