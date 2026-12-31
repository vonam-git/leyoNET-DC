# G09 - Serverraum-Ausstattung und Vorfälle

Status: offen
Branch: `codex/G09-serverraum` (öffentlich) / `codex/G09-serverraum` (HD-Repo)
Priorität: 9

## Ziel

Im Serverraum sieht jedes Teil echt aus, auch Pult, Kühlung, Decke, Wände und Tür. Das gilt auch für die Vorfälle, die das
Spiel auslöst: BadUSB, Brand, Überspannung und Diebstahl.

Heute sind Racks, Geräte und Kabel fotoreal (G01, G06, G07). Was daneben steht, ist noch einfach gebaut:
- der In-Row-Kühler ist ein schwarzer Kasten mit 180 Dreiecken;
- die Einhausung besteht aus zwei grauen Flächen;
- ein Brand ist nur ein oranger Schein über dem Rack.

## Wo die Teile sind

**Raum** (`room_v3.glb`, gebacken), gebaut in `blender/lib/room_v3.py` und `blender/lib/props.py`:
- `cable_trays`: Gitterrinnen über den Rackreihen mit Abhängung;
- `fire_extinguisher`: Wandlöscher;
- `exit_sign`: Notausgang über der Tür;
- `wall_display`: Wandbildschirm;
- `light_switch_*`: Lichtschalter;
- `service_pole`: Energiesäule am Pult;
- `sprinkler_1` und `sprinkler_2`: Sprinklerleitungen;
- `subdistribution`: Unterverteilung;
- `tile_lifter` und `lifter_holder`: Plattenheber mit Halter.

Export: `blender/tasks/room_v3.py`. HD: `blender/tasks_hd/room_v3_hd.py` mit Lightmap 4096, wie bei G02.

**Bausatz** (`kit.glb`), Export `blender/tasks/kit.py`:

| Vorlage | Baufunktion | Rolle im Spiel |
|---|---|---|
| `kit_bench` | `furniture.build_bench` | Prüfrahmen 6 HE auf dem Pult, Geräte werden wie in ein Rack eingebaut |
| `kit_desk_strip` | `devices.build_desk_strip` | Steckdosenleiste 8-fach an der Pult-Hinterkante |
| `kit_table_outlet` | `devices.build_table_outlet` | Tischdose 8 × RJ45 |
| `kit_cooler` | `devices.build_inrow_cooler` | In-Row-Kühler 600 × 1200 × 2000 mm, in der Rackreihe |
| `kit_containment` | `devices.build_containment` | Kaltgang-Einhausung über dem Gang (Spiel setzt sie mittig) |
| `kit_badge` | `devices.build_badge_reader` | Badge-Leser neben der Tür (Zutritts-Levels) |
| `kit_usbstick` | `incidents.build_usb_stick` | BadUSB: gefundener Stick auf dem Pult |
| `kit_co2` | `incidents.build_co2_extinguisher` | CO₂-Löscher neben dem Pult, sobald gekauft |

**Vorfälle im Spiel** (`game/src/incidents.js`, Kern `INCIDENT_KINDS = fire, surge, theft, badUsb`):
- **BadUSB:** Ein Stick liegt auf dem Pult. Wer ihn aufhebt und einsteckt, verliert. Schutz: USB-Ports sperren (`usbLocked`).
- **Brand:** Rauch und Flammen an einem Gerät, Alarm mit 30 s Zeit. Mit dem CO₂-Löscher und E aufs Gerät wird gelöscht.
  Sonst ist das Gerät zerstört. Heute zeichnet das Spiel 26 Sprites aus einem runden Farbverlauf.
- **Überspannung** (`surge`): trifft Switch, Router, Firewall, AP und Server. Schutz: `surgeProtection`. Heute sieht man
  davon nichts.
- **Diebstahl** (`theft`): Notebook, PC, Telefon oder Server verschwinden. Schutz: abgeschlossenes Rack. Heute fehlt das
  Gerät einfach.

## Ist-Zustand

Aufnahmen aus dem Spiel, DEMOB, 10:30 Uhr, Licht an, 1600×900. Sie liegen in `docs/grafik/ist/G09/`.

**`hoch_ausstattung.jpg`** (Web), Bilder 1 bis 12:
- **1 Pult, 2 Prüfrahmen:**
  - Der Rahmen besteht aus glatten Vierkantstäben ohne Lochleisten-Struktur.
  - Ein schwarzes Profil ohne Käfigmuttern.
  - Die Füsse sind Klötze.
- **3 Tischleiste:** flacher schwarzer Streifen mit gemalten Buchsen.
- **4, 5 Wand rechts:**
  - Feuerlöscher: Pulverlöscher-Form mit weissem Etikett, keine Wandhalterung sichtbar.
  - Plattenheber-Halter: ein Kasten mit gelber Platte.
- **6 Unterverteilung:** schwarzer Kasten mit Schlitz, ohne Tür, Schloss oder Warnzeichen.
- **7, 8 Gitterrinnen:** Die Rinne selbst ist gut lesbar. Die Abhängung besteht aus dünnen Stäben ohne Konsole, ohne
  Gewindestange, ohne Verbinder.
- **9 Sprinkler:** ein glattes Rohr mit Punkten, keine Sprinklerköpfe.
- **10 Tür:** Notausgangsschild als grüner Streifen ohne Piktogramm-Lesbarkeit. Lichtschalter und Leser sind einfache Kästen.
- **11 Wandbildschirm:** brauchbar. Halter und Kabelweg fehlen.

**`hoch_vorfaelle.jpg`** (Web):
- **1–2 BadUSB:** Der Stick ist ein Quader mit weissem Feld und brauchbar, aber er hat keinen Bügel, keine Öse und keinen
  Köder.
- **3 CO₂-Löscher:** Form, Schlauch und Horn stimmen in den Grundzügen. Die Oberfläche ist glatt rot, ohne Etikett und ohne
  Sicherungsstift.
- **4 Oszilloskop:** gut, bleibt.
- **5–6 Brand:** Am Gerät ist nur ein oranger Schein über dem Rack zu sehen. Keine Flamme, kein Rauch, kein Russ.

**`hoch_klima_zutritt.jpg`** (Web):
- **1–2 In-Row-Kühler:**
  - eine schwarze Kiste ohne Tür, Lochung, Bedienfeld oder Lüfter;
  - in HD gibt es eine Seitenlochung (`vergleich_web_hd.jpg`).
- **3 Badge-Leser:** ein dunkles Rechteck mit Linien.
- **4–5 Einhausung:** zwei glatte, hellgraue Türblätter mit Griffen. Kein Rahmen, keine Fenster, kein Dach, keine
  Beschriftung.

**Dreiecke heute:**

| Teil | Web | HD |
|---|---:|---:|
| `kit_cooler` | 180 | 29’728 |
| `kit_containment` | 2’812 | 2’812 |
| `kit_bench` | 2’020 | 2’500 |
| `kit_desk_strip` / `kit_table_outlet` | 236 / 232 | 1’258 / 1’462 |
| `kit_badge` | 546 | 282 |
| `kit_usbstick` | 864 | 864 |
| `kit_co2` | 3’428 | 3’428 |
| `cable_trays` | 18’436 | 68’712 |
| `fire_extinguisher` / `exit_sign` | 1’012 / 2’328 | 1’012 / 5’072 |
| `sprinkler_1` + `_2` | 2’024 | 2’024 |
| `subdistribution` | 672 | 1’160 |
| `tile_lifter` / `lifter_holder` | 1’080 / 548 | 1’880 / 940 |
| `service_pole` / `wall_display` | 456 / 748 | 784 / 1’284 |
| **`room_v3` gesamt** | **191’380** | **372’240** |

**Messwerte heute** (Claude, DEMOB, 1600×900, Median aus 7×8 Bildern):

| Ansicht | Draw Calls Web | Bildzeit Web | Draw Calls HD | Bildzeit HD |
|---|---:|---:|---:|---:|
| Pult (aus 2 m) | 98 | 36.2 ms | 108 | 54.1 ms |
| Kaltgang, Blick längs | 1’033 | 61.5 ms | 1’422 | 88.2 ms |

## Referenzen

Alle in `docs/refs/`, Quellen in `docs/refs/SOURCES.md` (Abschnitt G09). Marken der Fotos **nicht** übernehmen: Auf die
Teile kommt nur «leyoNET» oder gar nichts.

- `ref_gitterrinne_decke.jpg`: Trassen unter der Decke. Die Gewindestangen sind paarweise mit einer Konsole darunter,
  dazu Stossverbinder und Kabel, die in der Rinne liegen.
- `ref_co2_loescher_wand.jpg`:
  - CO₂-Löscher an der Wand: Halter mit Bügel, Schlauch mit schwarzem Schneehorn;
  - Griff und Hebel aus Metall, Etikett mit Bedienbild;
  - **kein Manometer**: Das unterscheidet CO₂ vom Pulverlöscher.
- `ref_brand_loeschen.jpg`:
  - Flammenfarben von Weissgelb im Kern über Orange nach Rot an den Rändern;
  - dunkler Rauch darüber;
  - die weisse Wolke des Löschstrahls.
- `ref_kaltgang.jpg`: Kaltgang mit Rackreihen und Lochplatten. So sieht der Gang aus, den die Einhausung abschliesst.
- `ref_klimaschraenke.jpg`: Klimaschränke mit hellen Blechfronten, Bedienfeld, Lüftungsgittern und Fugen. Für den
  In-Row-Kühler gilt dieselbe Bauart, nur schmal und in Rackhöhe.
- `ref_sprinkler.jpg`: Sprinklerkopf mit rotem Glasfass, Bügel und gezahntem Sprühteller.
- `ref_usb_sticks.jpg`: Sticks mit Kappe, Schiebebügel und Drehbügel, alle mit Metallstecker.
- `ref_notausgang.jpg`: grünes Rettungszeichen nach ISO 7010 (Läufer, Pfeil, Tür).
- `ref_badge_leser.jpg`: Leser an der Wand, dunkles Gehäuse, Statusanzeige.
- Für die Unterverteilung (Blechschrank RAL 7035 mit Tür, Schloss, Blitzpfeil-Schild) und den Plattenheber
  (Doppel-Saugheber, zwei Gummi-Saugnäpfe, Hebel, Griff) gibt es kein Foto. Beide kennt jeder Elektriker. Leitplanken
  Kap. 2.

## Umfang

Drei Teile auf einem Branch, je Teil eigene Commits und ein Abschnitt im Bericht. Reihenfolge nach Nutzen:

**Teil A – Vorfälle** (zuerst):
1. `kit_usbstick` und `kit_co2` neu bauen (`blender/lib/incidents.py`).
2. **Neue Datei `vorfall.glb`** mit den Teilen unten. Sie ist gebaut wie `kabel.glb` (G07):
   - Baustein `blender/lib/vorfall.py`, Task `blender/tasks/vorfall.py`, Export über `bake.export_teile`;
   - Ausgabe `assets/out/vorfall.glb`, HD `assets/hd/vorfall.glb`;
   - Einbau ins Spiel macht Claude (`incidents.js`).

**Teil B – Klima, Pult, Zutritt** (`kit.glb`): `kit_cooler`, `kit_containment`, `kit_bench`, `kit_desk_strip`,
`kit_table_outlet`, `kit_badge`.

**Teil C – Raumteile** (`room_v3.glb`, mit neuem Lightmap-Bake Web und HD):
- Gitterrinnen mit Abhängung, Wandlöscher, Notausgang, Sprinkler, Unterverteilung, Plattenheber mit Halter,
  Energiesäule, Wandbildschirm-Halter;
- neu: zwei Rauchmelder an der Decke und ein Handfeuermelder neben der Tür.

**Nicht anfassen:**
- Racks und Netzgeräte (G01, G06), `kabel.glb` (G07), Endgeräte (G08);
- Böden, Wände, Licht (G02), ausser wo neue Teile Lightmap-Schatten werfen;
- `game/src/`: Vorschläge gehören in den Bericht.

## Vertrag (darf sich nicht ändern)

**Dateien:**
- `assets/out/kit.kit.json` und `assets/out/kit.ports.json` bleiben Byte für Byte gleich. Das gilt auch für
  `kit_bench` (`mount_gltf`, `u`, `z_u1`, Schienen), `kit_cooler` (Port `psu`, LEDs `alarm` und `run`, Masse) und
  `kit_containment` (2.4 × 1.2 × 2.0 m).
- `assets/out/room_v3.manifest.json` bleibt Byte für Byte gleich: Slots, Rinnen, Doppelboden, Gang, Türen.

**Knoten:**
- Diese Knoten behalten Namen, Lage und Grösse auf 0.3 mm:
  - `<vorlage>_port_*` und `<vorlage>_led_*` aller Teil-B-Vorlagen;
  - `wall_display_screen` (das Spiel zeichnet den Netzplan darauf);
  - `kit_oszi_screen`.
- Raumknoten, die das Spiel beim Namen sucht, bleiben mit Namen und Grundfläche (±1 cm):
  - `wall_display`, `fire_extinguisher`, `service_pole` (Kabelwege weichen ihnen aus, `cables.js`);
  - `tile_lifter`, `lifter_holder`, `floor_tile_loose` (Bodenplatten heben, `boden.js`, `main.js`);
  - `light_switch_1`, `light_switch_gang`, `light_switch_garden` (Licht, `licht.js`);
  - `desk_1*`, `chair_1*`.
- Vor jeder Umbenennung `grep -rn '<name>' game/src game/scripts`: Jeder Treffer gehört zum Vertrag.

**Masse und Lage:**
- Aussenmasse jeder Vorlage höchstens ±5 mm. Ursprung und Ausrichtung wie heute.
- Die Gitterrinnen bleiben in Lage und Höhe (`TRAY_Z`, Reihen aus dem Manifest): Darauf legt das Spiel die Kabel.
- Der Serverraum bleibt separat bakebar (eigener Licht-Bake je Lichtschalter, wie in G02).

**Materialien:**
- Kein Material von Racks, Netzgeräten, Kabeln oder Endgeräten umbenennen oder umfärben.
- Neue Materialien heissen `G09_<name>`.

## Vorgaben

### Teil A – Vorfälle

**`kit_usbstick`** (BadUSB-Köder):
- Stick mit Drehbügel aus gebürstetem Metall über dunklem Kunststoffkörper, oder mit Schiebebügel.
- USB-A-Stecker aus Metall mit den zwei Fenstern und Kontaktzunge.
- Öse mit Schlüsselring und Papieranhänger, darauf handschriftlich «Lohn 2027». Der Köder soll neugierig machen.
- Masse 55–60 × 18 × 9 mm ohne Anhänger. Der Anhänger liegt flach daneben.

**`kit_co2`** (CO₂-Löscher 2 kg zum Kaufen, steht auf dem Boden):
- Roter Stahlzylinder, glänzend lackiert (Roughness 0.25–0.35), leichte Gebrauchsspuren unten.
- Ventil mit Griff und Hebel aus Metall, gelber Sicherungsstift mit Plombe.
- Schlauch zum schwarzen Schneehorn. Das Horn steckt im Halter am Zylinder.
- Etikett mit «CO₂ 2 kg», Brandklasse B und einem einfachen Bedienbild (Atlas). **Kein Manometer.**

**`vorfall.glb`** – neue Teile, alle mit Ursprung und Achsen wie angegeben:

| Node | Was | Ursprung / Achsen |
|---|---|---|
| `vorfall_flamme` | Quad 1 × 1 m mit Flipbook 4 × 4 Bilder: Flamme, Weissgelb im Kern bis Rot am Rand, schwarzer Hintergrund (additiv) | Mitte unten, Quad in XY, +Y nach oben |
| `vorfall_rauch` | Quad 1 × 1 m mit Flipbook 4 × 4: dunkelgrauer bis schwarzer Rauch, Alpha | Mitte, XY, +Y oben |
| `vorfall_loeschwolke` | Quad 1 × 1 m mit Flipbook 4 × 4: weisse CO₂-Wolke, Alpha | Mitte, XY |
| `vorfall_russ_1u` | Decal 0.44 × 0.044 m: verrusste 1-HE-Front, Ränder ausfransend | Mitte, XY, Normale +Z |
| `vorfall_russ_spur` | Decal 0.44 × 0.25 m: Russfahne über dem Gerät, unten dicht, oben auslaufend | Mitte unten, XY, Normale +Z |
| `vorfall_schmorstelle` | Decal 0.06 × 0.06 m: braun-schwarze Schmorstelle um eine Kaltgerätebuchse (Überspannung) | Mitte, XY, Normale +Z |
| `vorfall_staubrand_1u` | Decal 0.44 × 0.044 m: hellerer Staubrand, wo ein Gerät fehlt (Diebstahl) | Mitte, XY, Normale +Z |
| `vorfall_staubrand_notebook` | Decal 0.32 × 0.22 m: sauberes Rechteck auf leicht staubigem Grund | Mitte, XY, Normale +Z |
| `usb_sperre` | USB-Port-Blocker: farbiger Einsatz mit Schlossnase, steckt in einer USB-A-Buchse | Mitte Steckfläche, +Z aus der Buchse |
| `ueberspannung_zwischenstueck` | Überspannungsschutz zwischen Netzteil und Kabel: Block 60 × 35 × 30 mm, C14 → C13, grüne Status-LED | wie `stecker_c13` in `kabel.glb` |

- **Flipbooks:** Web 1K, HD 2K je Atlas; die Bildfolge läuft nahtlos im Kreis. Prozedural in Blender gerendert (Rauch-
  und Feuer-Simulation oder Rauschen) und als Textur gebacken. Die Herkunft im Bericht nennen.
- **Alpha ist hier erlaubt**, weil das Spiel diese Teile nur bei einem Vorfall zeigt, klein und einzeln. Auf Teil B und C
  gilt weiter: keine Alpha-Masken auf grossen Flächen (Lehre aus G06).
- Decals mit Alpha-Rand, Farbe und Rauheit; keine Normal-Map nötig.

### Teil B – Klima, Pult, Zutritt

**`kit_cooler`** (In-Row-Kühler, 600 × 1200 × 2000 mm):
- Front als Lochblech-Tür wie die Rack-Türen aus G01. Gleiches Material ist erwünscht (Draw Calls). Dahinter in HD
  drei Lüfterkränze schemenhaft sichtbar, im Web als dunkle Kreise in der Farbkarte.
- Oben in der Tür ein Bedienfeld mit kleinem Display (Temperaturanzeige gemalt, z. B. «22.4 °C») und den LEDs `alarm` und
  `run` an ihrer heutigen Stelle.
- Seiten glatt mit Fugen, Rückseite mit Lochblech. Unten Sockel mit Leitungsanschlüssen (Kaltwasser Vor- und Rücklauf,
  blau und rot markiert) und Kondensatablauf.
- Farbe wie die Racks (Schwarz RAL 9005, Struktur) oder Lichtgrau RAL 7035 wie in `ref_klimaschraenke.jpg`. Neben den
  Racks soll er als Teil der Reihe wirken. Entscheidung und Begründung in den Bericht.

**`kit_containment`** (Kaltgang-Einhausung 2.4 × 1.2 × 2.0 m):
- Zwei Schiebetüren an den Gangenden mit Alurahmen, Griffleisten und Bodenführung. Dazu ein Dach aus Paneelen über den
  1.2 m Gang.
- Fenster in den Türen nur als Rauchglas-Look: **opak**, dunkel, glatt (Roughness 0.05–0.1) mit Spiegelung. Kein
  Transparent-Material: Die Einhausung ist gross und steht im teuersten Blick des Spiels.
- Schild «Kaltgang» oder Pfeil-Piktogramm an der Tür, Gummidichtungen an den Kanten.

**`kit_bench`** (Prüfrahmen 6 HE):
- Vier Lochleisten mit quadratischer Lochung (9.5 mm, HE-Teilung, Nummern alle 1 HE), Käfigmuttern an zwei Stellen.
- Seitliche Streben, Bodenrahmen mit Gummifüssen, Fasen an allen Profilen.
- Schienenlage und Einbaumasse nach Vertrag.

**`kit_desk_strip` und `kit_table_outlet`:**
- Steckdosenleiste: Alu-Profil mit Endkappen, beleuchteter Wippschalter (LED `switch`), Status-LED `ok`, acht
  Buchsen mit echter Tiefe und Kabelabgang.
- Tischdose: Klappdeckel offen, acht RJ45-Keystones mit Beschriftungsfeld (`01` bis `08`).
- Ports und LEDs bleiben, wo sie sind.

**`kit_badge`** (Badge-Leser):
- Dunkles Kunststoffgehäuse 80 × 120 mm, abgerundete Kanten, Lesefeld mit Kartensymbol.
- Status-Lichtpunkt rot und grün. Das Spiel steuert ihn bei Bedarf, also als Emissive mit eigenem Material
  `G09_badge_led`.
- Zwei Schrauben unten, Wandplatte.

### Teil C – Raumteile

- **Gitterrinnen** (`cable_trays`):
  - Draht Ø 4–5 mm, Maschen 50 × 100 mm, Rand mit T-Steg;
  - Abhängung paarweise Gewindestange M10 mit Konsole (Trapez) alle 1.5 m;
  - Stossverbinder mit Schrauben, Endkappen, Erdungslasche mit grün-gelbem Kabel.
  - Web: Drähte als flache Profile mit Normal-Map. HD: runde Drähte.
- **Wandlöscher** (`fire_extinguisher`): als CO₂-Löscher 5 kg mit Wandhalter. Im Serverraum gehört CO₂ hin, kein Pulver.
  Dazu das Schild F001 (rot, Löscher-Piktogramm) darüber.
- **Notausgang** (`exit_sign`):
  - Rettungszeichenleuchte: flaches Alu-Gehäuse, grünes Feld mit Läufer, Pfeil und Tür nach ISO 7010.
  - Die Leuchtfläche emissiv mit eigenem Material `G09_notlicht`. Claude lässt sie bei Stromausfall weiter leuchten.
- **Sprinkler:**
  - Leitung mit Verschraubungen und Rohrschellen an Gewindestangen;
  - Sprinklerköpfe hängend mit Rosette, rotem Glasfass (68 °C) und gezahntem Sprühteller, alle 2.5–3 m;
  - Rohr rot lackiert oder verzinkt.
- **Unterverteilung** (`subdistribution`):
  - Blechschrank RAL 7035 mit Tür, Fugen, Scharnieren, Schwenkgriff mit Schloss;
  - Warnzeichen W012 (Blitzpfeil), Beschriftung «UV Serverraum»;
  - unten Kabeleinführung in den Doppelboden.
- **Plattenheber** (`tile_lifter`, `lifter_holder`):
  - Doppel-Saugheber: zwei Gummi-Saugnäpfe Ø 120 mm, Kipphebel je Napf, Griffbügel;
  - Halter als Blechhaken mit Bezeichnung.
  - Wie heute: Griff liegt auf den Haken.
- **Energiesäule** (`service_pole`): Alu-Ovalprofil vom Pult zur Rinne mit zwei Steckdosen-Einsätzen und Deckel. Oben
  Übergang zur Rinne.
- **Wandbildschirm** (`wall_display`):
  - schmaler Rahmen, flacher Wandhalter sichtbar an der Kante;
  - Kabelkanal von unten bis zur Bodendose.
  - `wall_display_screen` bleibt unverändert.
- **Neu:**
  - zwei Rauchmelder an der Decke, frei von Rinnen, Leuchten und Sprinklern;
  - ein roter Handfeuermelder neben der Tür auf 1.4 m (Glasscheibe, «Feuer»), Stil wie die Melder im Büro
    (`office_v1.smoke_detectors`).

### Material, für alles

- PBR nach Leitplanken Kap. 2: ambientCG und Poly Haven (CC0) oder prozedural gebacken, Herkunft im Herkunftsregister.
- Teile unter 1 cm dürfen eine Flat-Color haben.
- Wear dezent:
  - höchstens 2 Decals je Teil;
  - Kratzer am Löscherfuss, Fingerabdrücke an Kühler-Display und Türgriffen, Staub auf der Rinne.
- Bevel nach CLAUDE.md:
  - Geräte und Detailteile 0.5 mm mit 2 Segmenten, in HD 3–4 Segmente;
  - Raumteile 2 mm mit 3 Segmenten.
- Beschriftungen und Piktogramme über einen gemeinsamen Atlas `G09_schilder` (Web 1K, HD 2K).

## Grenzen

**Dreiecke:**

| Teil | Web | HD |
|---|---:|---:|
| `kit_cooler` | ≤ 6’000 | ≤ 40’000 |
| `kit_containment` | ≤ 6’000 | ≤ 25’000 |
| `kit_bench` | ≤ 4’000 | ≤ 15’000 |
| `kit_desk_strip`, `kit_table_outlet` je | ≤ 1’500 | ≤ 6’000 |
| `kit_badge` | ≤ 1’000 | ≤ 4’000 |
| `kit_usbstick` | ≤ 1’500 | ≤ 5’000 |
| `kit_co2` | ≤ 4’000 | ≤ 15’000 |
| `vorfall.glb` gesamt | ≤ 5’000 | ≤ 20’000 |
| `room_v3` gesamt | ≤ 250’000 (heute 191k, Raumgrenze 300k) | ≤ 600’000 (heute 372k) |

**Materialien:**
- höchstens 5 neue `G09_*` in `kit.glb`;
- höchstens 4 neue in `room_v3.glb`, gezählt nach dem Bake.
- Jedes neue Material in `kit.glb` ist ein Sammelmesh, also ein Draw Call mehr.

**Dateien:**
- `kit.glb` Web höchstens +2 MB, `room_v3.glb` Web höchstens +3 MB;
- `vorfall.glb` Web ≤ 3 MB, HD ≤ 12 MB;
- HD je GLB höchstens +20 MB und Texturspeicher höchstens +64 MB (`check-hd.mjs`).

## Abnahme

**Augenmass** (dieselben Kameras wie `docs/grafik/ist/G09/`; Claude nimmt sie im Spiel auf, auch die Vorfälle):
- Note Web ≥ 8, HD ≥ 9.
- Aus 2 m liest man:
  - den Kühler als Klimagerät mit Lochtür und Display;
  - die Einhausung als Türsystem mit Dach;
  - den Prüfrahmen als 19-Zoll-Rahmen.
- Aus 30 cm in HD:
  - den Köder-Anhänger am Stick;
  - das CO₂-Etikett ohne Manometer;
  - die Sprinklerköpfe mit Glasfass.
- Der Brand liest sich als Flamme mit Rauch am Gerät, nicht als Schein. Den Einbau macht Claude, Codex liefert die
  Flipbooks.

**Kein SSIM-Ziel:** In den Ansichten liegt die Glasfront mit Aussenblick, und die Cycles-Referenz hat dort keinen Park.

**Leistung** (Claude misst abwechselnd develop und Branch, Web und HD):
- Pult: Bildzeit höchstens +5 %;
- Kaltgang: höchstens +3 %;
- Büroansichten (G08): ±1 %.

**Prüfungen:**
- `npm run check` grün;
- `check-hd.mjs` grün, `vorfall.glb` in `check-hd` und im Desktop-HD-Paket ergänzen wie bei `kabel.glb`;
  den Code-Teil macht Claude, Codex nennt die Knoten;
- `ueberlappung.mjs`: 0 Treffer;
- `check_overlap` je Teil: keine Durchdringung, kein Z-Fighting, keine Schweber. Rauchmelder, Sprinkler und Rinnen
  dürfen sich nicht kreuzen.
- Vertragsvergleich gegen den heutigen Stand, auf 0.3 mm. Das Skript wie `check_g08.py`, für `kit.glb` und
  `room_v3.glb`, mit Ergebnis im Bericht.
- Gegenprobe Mipmaps wie in G08 (`test_g09.py -- hd kurz mip64`): kleine Flächen ohne Farbbluten aus dem Atlas.

## Bericht

`docs/grafik/berichte/G09-serverraum.md` nach Vorlage, je Teil A, B, C ein Abschnitt. Darin:
- Renders je Teil von vorne, nah und als Drehbild, Web und HD;
- die drei Flipbooks als Kontaktbogen (alle 16 Bilder);
- Polycount je Teil, Materialliste, Texturgrössen, `glb_report`, Lightmap-Grösse und Bake-Zeit;
- Realismus-Check gegen die Referenzen, je drei Unterschiede und was umgesetzt ist;
- Ergebnis des Vertragsvergleichs;
- **Hinweise für Claude:**
  - Bildrate der Flipbooks und Blending je Atlas;
  - Lage der Decals am Gerät, auch Russ und Staubrand bezogen auf `mount_gltf` und HE;
  - wo die USB-Sperre in PC, Notebook und Server sitzen soll, mit Knotennamen der USB-Buchsen, falls vorhanden;
  - ob das Kühler-Display als `_screen` gebraucht wird; das ginge nur ohne Änderung von `kit.kit.json`, sonst
    vorher fragen.

## Übergabe

Wie bei G08:
- Lokal committen auf `codex/G09-serverraum` in beiden Repos.
- Ohne Netz meldet Codex «fertig». Claude holt die Branches vom lokalen Pfad, misst, prüft, pusht und öffnet die PRs.
