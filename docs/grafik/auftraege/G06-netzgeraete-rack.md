# G06 - Netzgeräte im Rack

Status: abgenommen 2026-12-30 nach Nacharbeit (PR #45, HD-PR #6), [Pruefung](../pruefung/2026-12-30-G06.md)
Branch: `codex/G06-geraete` (öffentlich) / `codex/G06-geraete` (HD-Repo)
Priorität: 6

## Ziel

Wer im Spiel vor dem Rack steht, sieht echte Netzwerkgeräte und keine bemalten Kisten. Das gilt aus 30–50 cm Abstand,
also beim Stecken eines Kabels.

Betroffen sind:
- Switch, Core-Switch und PoE-Switch (`build_switch_24`);
- Server (`build_server_1u`);
- Router, Firewall und WLAN-Controller (`_appliance_1u`);
- Patchpanel und LWL-Panel;
- KVM, ONT, USV und PDU 1U.

## Ist-Zustand

Aufnahmen aus dem Spiel, Demo-Level DEMOB, Rack 1, 10:30 Uhr, Licht an. Sie liegen in `docs/grafik/ist/G06/`:

- `hoch_rack1_total.jpg` (Server, Web):
  - Die Laufwerksschächte sind flache graue Rechtecke mit schwarzen Streifen, aufgemalt und unscharf.
  - Es gibt keine Tiefe, keine Griffe, keine Entriegelung und keine Schacht-LEDs.
  - Die Frontblende ist eine Fläche ohne Lochung.
- `hoch_nah_u37_core.jpg` (Core-Switch, Web):
  - Die RJ45-Buchsen sind kantige Kästen mit hellem Rahmen. Es fehlen die Rastnasen-Aussparung, die Kontaktfedern und
    die Port-LEDs je Buchse.
  - Die Portnummern fehlen.
  - Die SFP-Schächte sind leere Rechtecke ohne Metallkäfig und Federlaschen.
  - Es gibt keine Lüftungslochung, kein Logo-Feld und keine Statusleiste.
- `hd_nah_u35_fw_router.jpg` (Firewall/Router, HD):
  - Die Buchsen sind besser, sie haben Kontakte.
  - Die Lüftung besteht aus vier schwarzen Quadern.
  - Die Front ist eine glatte, gleichmässig verrauschte Platte ohne Kanten, Schrauben oder Siebdruck.
- `hoch_nah_u28_server.jpg`: wie die Totale; aus der Nähe pixelig (Textur zu klein für 40 cm Abstand).

**Dreiecke heute** (`blender/render/kit_polycount.json`, `kit_hd_polycount.json`):

| Gerät | Web | HD |
|---|---:|---:|
| switch / coreswitch / poeswitch | 436 | 7'272 |
| server | 412 | 3'334 |
| router / firewall / wlc | 332 | 1'272 |
| patchpanel | 470 | 5'664 |

Die Ports (Klickflächen) und LEDs sind eigene Quads. Das Spiel bündelt sie in je eine InstancedMesh (`game/src/batch.js`).

## Referenzen

- `docs/refs/ref_network_aisle_front.jpg`: Geräte in der Rack-Reihe. Darauf achten:
  - Lüftungslochung;
  - die hellen Port-Felder heben sich vom dunklen Gehäuse ab;
  - LED-Leisten;
  - die Rackschrauben.
- `docs/refs/ref_switch_rack_leds.jpg`: Siebdruck (Portnummern unter den LEDs, Blockklammer «PoE Ports»), LED-Reihen
  mit runden Linsen, leicht glänzendes Blech mit Spiegelung, Rackschiene mit Käfigmuttern und HE-Ziffern.
- `docs/refs/ref_lab_network_shelf.jpg`: RJ45-Reihen in Blöcken mit Portnummern, Module mit Metallkäfig und Federlaschen,
  Lüftungslochung (Rundloch), Inventar- und Asset-Etiketten, unterschiedliche Gehäusefarben.
- Marken auf den Fotos nicht übernehmen (Fantasiename «leyoNET»).

## Umfang

- `blender/lib/devices.py`: `_rj45`, `build_switch_24`, `build_server_1u`, `_appliance_1u`, `build_patchpanel_24`,
  `build_lwl_panel_12`, `build_kvm_1u`, `build_isp_ont_1u`, `build_ups_2u`, `build_pdu`.
- Neue Detail-Helfer gehören in `devices.py` oder `details.py`. Jeden Helfer zuerst einzeln mit einem Render testen
  (CLAUDE.md).
- Task `blender/tasks/kit.py` → `assets/out/kit.glb`, `kit.kit.json`.
- HD: `blender/tasks_hd/kit_hd.py` (privat) → `assets/hd/kit.glb`. Dort darf echte Geometrie stehen, wo Web mit Normal-
  und Alpha-Maps arbeitet.

## Vertrag

Darf sich nicht ändern:
- **Node-Namen:**
  - `<geraet>_port_<nn>` (Klickflächen; Lage, Grösse und Ausrichtung unverändert, das Spiel steckt dort Stecker ein);
  - `<geraet>_led_<id>`;
  - `<geraet>_screen`, `<geraet>_display*`;
  - Properties `leyonet_port`, `leyonet_port_kind`, `leyonet_kind`, `leyonet_type`.
- **kit.kit.json:** dieselben Vorlagen, Ports, LEDs und HE.
- **Masse:** Frontplatten nach `panel_z` / `PANEL_W` / `U`. Kein Teil ragt vor die Frontebene hinaus, ausser Griffe und
  Rackohren wie heute (Tür G01 muss schliessen).
- **Prüfen:**
  - `node game/scripts/check-hd.mjs` (gleiche Nodes, Klickflächen und LEDs am selben Ort);
  - `grep -rn "_port_\|_led_\|_screen" game/src` (jeder Treffer gehört zum Vertrag).
- **Rastnase:** `game/src/cables.js` (Zeile mit `switch\w*_port_`) erwartet die Rastnase in der unteren Switch-Reihe
  unten, sonst oben. So lassen.

## Vorgaben

**Alle Geräte:**
- Gehäuse aus Stahlblech, pulverbeschichtet:
  - dunkel sRGB 30–45 (Switch, Router, Firewall), Server-Blende anthrazit oder silbergrau;
  - Roughness 0.45–0.6 mit Noise;
  - feine Orange-Peel-Normal (wie Rack G01).
- Frontkanten gekantet, Bevel 0.5 mm (CLAUDE.md).
- Rackohren mit zwei Schrauben je HE, Kreuzschlitz angedeutet.
- **Siebdruck** (Alpha-Decal, weiss oder hellgrau, < 1 cm, Flat-Color erlaubt):
  - Portnummern über bzw. unter jeder Buchse (oben ungerade, unten gerade, wie echte Switches);
  - Blocknamen, «CONSOLE», «SFP+ 25–28», Modellfeld;
  - keine echten Marken, Fantasiename «leyoNET».
- **Wear:** max. 3 je Gerät (Fingerabdrücke um Ports, Staub in der Lochung, Kratzer am Ohr).

**RJ45-Buchse (`_rj45`):**
- Metallschirm mit Federlaschen oben, Öffnung mit Rastnasen-Aussparung, 8 goldene Kontakte (HD Geometrie, Web
  Normal-/Farbtextur).
- Zwei LEDs je Buchse: Link grün, Aktivität gelb. Bestehende LED-Nodes **nicht** verschieben; die zweite LED nur als Teil
  der Gerätetextur (aus).

**Switch 24-Port (`build_switch_24`):**
- 2 Reihen × 12 Buchsen in Blöcken zu 6, dazwischen schmaler Steg.
- 4 SFP+-Käfige: Metall, Federlaschen innen, Staubschutzstopfen in 2 Schächten.
- Lüftungslochung rechts und links: Rundloch 3 mm oder Waben, Web als Alpha-Maske mit Mipmaps (wie die Rack-Tür G01).
- Status-LED-Feld: SYS, PWR, FAN, PoE beim PoE-Switch.
- Mode-Taste versenkt.
- Core-Switch: zusätzliches Logo-Feld und ein zweites Netzteil-Symbol, damit man ihn vom Access-Switch unterscheidet.

**Server 1U (`build_server_1u`):**
- 8 Laufwerksschächte 2.5" mit:
  - Rahmen und Griffhebel;
  - Entriegelungsknopf mit Farbtupfer;
  - 2 Schacht-LEDs;
  - echter Tiefe (Web ≥ 1 mm Versatz, HD Geometrie).
- Blende mit Wabenlochung.
- Bedienfeld: Power-Taste mit Ring, ID-Taste, USB, VGA, Service-Tag-Lasche zum Herausziehen.

**Router, Firewall, WLC (`_appliance_1u`):**
- Lüftung als Lochfeld statt schwarzer Quader.
- Port-Beschriftung WAN/LAN/DMZ/OPT1 bzw. eth0–eth3.
- Firewall mit roter, Router mit blauer Akzentlinie, WLC mit grüner (Unterscheidung im Rack).

**Patchpanel, LWL-Panel:**
- Keystones mit Staubklappe (offen, wenn ein Kabel steckt; das macht das Spiel nicht, also offen lassen).
- Beschriftungsstreifen mit Klarsichtabdeckung.
- Kabelführungsbügel hinten (vorne unsichtbar).

**KVM, ONT, USV, PDU:** gleiche Gehäuse-Qualität. USV mit LCD-Rahmen und Lochfeld, PDU mit Steckdosen-Kragen.

**Licht:** Geräte sind unbaked (Kit). Glanz und Tiefe entstehen über Normal, Roughness und AO-Kanal (ORM). Die AO der
Vertiefungen (Ports, Lochung, Schächte) in die ORM backen.

## Abnahme

- **Augenmass** auf den Spiel-Nahaufnahmen (Claude nimmt sie neu auf, dieselben Kameras wie `docs/grafik/ist/G06/`):
  Web ≥ 8, HD ≥ 9. Aus 40 cm erkennt man Portnummern, Rastnasen, SFP-Käfige und Schacht-Griffe.
- **Kein SSIM-Ziel:** Die Cycles-Ansichten des Raums zeigen keine platzierten Geräte.
- **Grenzen je Gerät:**
  - Web: Switch ≤ 8k Tris, Server ≤ 6k, übrige 1U ≤ 4k;
  - HD: ≤ 40k (CLAUDE.md erlaubt 150k, aber im DEMOB stehen 170 Geräte);
  - `kit.glb` Web < 30 MB, HD < 200 MB, Texturspeicher HD < 512 MB.
- **Leistung** (Claude misst im Spiel, DEMOB, Blick auf Rack-Reihe und Totale):
  - Draw Calls steigen höchstens um 10;
  - Bildzeit höchstens +10 % (Web und HD).
  - Gerätematerialien wenn möglich teilen; Atlas statt vieler Einzeltexturen.
- **Vertrag:** `check-hd.mjs` grün, `npm run check` grün; Kabel stecken weiterhin sichtbar in den Ports.
- `ueberlappung.mjs` 0 Treffer.

## Bericht

`docs/grafik/berichte/G06-geraete.md` nach Vorlage: Front- und Makro-Renders je Gerät (Web und HD, vorher/nachher),
Polycount-Tabelle, Texturgrössen, Realismus-Check gegen die Referenzen.
