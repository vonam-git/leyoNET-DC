# Prompt für die leyoNET-Sitzung: WLAN-Controller im Kern (Plan v14 C5 des DC)

In einer **eigenen Claude-Code-Sitzung im Ordner `~/leyonet`** (Branch `develop`) einfügen:

---

Neue Funktion: **WLAN-Controller (Gerätetyp `wlc`)** im leyoNET-Kern und in der Oberfläche.

Hintergrund: leyoNET DC (Rechenzentrum-Spiel, bindet `src/core` als Submodul ein) bekommt in Plan v14 ein Büro mit
WLAN. Die Access-Points sollen wie in echt zentral von einem Controller verwaltet werden. Der Kern kann heute
`accesspoint` mit `WlanConfig { ssid, password, band, channel, mesh }`, `WifiClient`, Assoziation und Roaming
(`sim/wlan.ts`, `roaming.test.ts`), PoE (`model/poe.ts`) und Funktionsprofile (`ui/features.ts`). Ein Controller fehlt.

Ziel:
1. **Gerätetyp `wlc`** (Rolle wie ein Server/Appliance, 1–4 Ethernet-Ports, Rack-Gerät). Konfiguration:
   - WLAN-Profile: Liste `{ id, ssid, password?, vlan, band: '2.4' | '5' | 'both', hidden? }`
   - AP-Gruppen: `{ name, profiles: id[] }`, Zuordnung AP → Gruppe (Standard «default»)
   - Management-Adresse (IPv4, später IPv6 nach `ipMode`)
2. **`accesspoint` mit Betriebsart** `mode: 'standalone' | 'managed'` (Standard `standalone` = heutiges Verhalten,
   alte Projektdateien müssen unverändert laufen). Ein `managed`-AP:
   - findet den Controller per DHCP-Option 43 (Controller-Adresse) oder statisch eingetragen
     (DHCP-Server und -Pools brauchen dafür eine Option «WLAN-Controller-Adresse»)
   - Beitritt in echten Schritten nach CAPWAP (RFC 5415, Bindung an 802.11 RFC 5416): Discovery → Join →
     Configuration → Run, sichtbar im Paket-/Ereignisablauf wie die anderen Protokolle (kodiert in `wire/`, soweit
     sinnvoll vereinfacht – Vereinfachungen in der Doku nennen)
   - bekommt seine SSIDs vom Controller; jede SSID landet im konfigurierten VLAN (AP-Uplink als 802.1Q-Trunk;
     Client-Verkehr lokal ins VLAN gebridged = «FlexConnect/lokales Switching», kein zentraler Datentunnel)
   - Controller weg: AP behält die letzte Konfiguration, bestehende Clients bleiben, Status «nicht verbunden»
3. **CLI** am WLC (Cisco-ähnlich wie die übrigen Geräte, `cli/`): `wlan <id> <profil> <ssid>`, `security wpa2 psk …`,
   `vlan <n>`, `ap group …`, `show ap summary`, `show wlan summary`, `show client summary`; am AP `capwap ap controller ip
   address <ip>` und `show capwap client`.
4. **Oberfläche:** Gerät im Katalog/Shop (Preis in `docs/preise.json` nach leyoNET-Richtpreisen), Einstellungen im
   `DeviceWindow` (Reiter WLANs, APs, Clients), Funktionsschalter `device.wlc` (Stufe 4) in `features.ts` mit
   `feature.device.wlc` + `.hint`, Texte de/en, F1-Hilfe `help.wlc.*`, Wiki-Seite, Demo-Netz in `demos.ts`
   (Controller, 3 APs per PoE am Switch, SSIDs «Büro» VLAN 10 und «Gäste» VLAN 30) mit Ergebnisprüfung, eine Übung im
   Katalog mit Musterlösung.
5. **Tests:** Beitritt (DHCP-Option 43 und statisch), SSID → VLAN, Ausfall des Controllers, Roaming zwischen zwei
   verwalteten APs, alte Projektdateien ohne `mode`, PoE: AP ohne Strom tritt nicht bei.
6. **Kompatibilität:** Projektformat bleibt `netzwerk-simulator`, neue Felder optional. Öffentliche Exporte aus
   `src/core/index.ts` für das DC: Typ `wlc`, Status der APs/Clients (z. B. `wlcReport(topology, sim)`), damit das DC
   eine eigene Controller-Oberfläche zeichnen kann.

Regeln aus der CLAUDE.md beachten: RFC 5415/5416 (und ggf. IEEE 802.11) in `docs/normen.json`, Sicherheitsprüfung
(`docs/sicherheit.md`), Doku (`docs/funktionen.md`, `docs/protokolle.md`, Wiki), `npm run release` vor jedem Commit.
Erst einen kurzen Plan mit Etappen vorlegen (Datenmodell → Simulation/Beitritt → CLI → Oberfläche → Doku/Demo), dann
umsetzen; nach jeder Etappe committen und auf `develop` pushen. Am Ende sagen, welcher Commit/welche Version das DC
im Submodul `vendor/leyonet` übernehmen soll.

---

Danach im DC: Submodul heben (`git -C vendor/leyonet fetch && git -C vendor/leyonet checkout <tag>`),
`npm run check`, dann Etappe C6.
