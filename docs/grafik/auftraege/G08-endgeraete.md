# G08 - Endgeräte am Arbeitsplatz

Status: abgenommen 2026-12-31 nach Nacharbeit (PR #47, HD-PR #9), [Pruefung](../pruefung/2026-12-31-G08.md)
Branch: `codex/G08-endgeraete` (öffentlich) / `codex/G08-endgeraete` (HD-Repo)
Priorität: 8

## Ziel

Wer am Arbeitsplatz sitzt oder durchs Büro geht, sieht echte Bürogeräte:
- ein IP-Telefon mit Hörer, Spiralkabel und beschrifteten Tasten;
- ein Konferenztelefon mit geschwungenen Armen;
- einen Tower-PC mit gegliederter Front und einen Monitor mit richtigem Fuss;
- einen Multifunktionsdrucker aus weissem Kunststoff;
- einen Access Point mit weissem Gehäuse und LED an der Decke;
- eine Dockingstation, die nicht wie ein Klotz wirkt.

Heute sind das grobe Quader mit Rausch-Struktur, und HD sieht genau gleich aus wie Web.

## Wo die Geräte stehen

- Alle Endgeräte sind Vorlagen im Bausatz `kit.glb`, gebaut in:
  - `blender/lib/workplace.py`: PC mit Monitor, Dock, IP-Telefon, Konferenztelefon, Access Point, Drucker, Tablet, Raumdisplay, BLE-Sensor;
  - `blender/lib/furniture.py`: `build_notebook`.
- Export: `blender/tasks/kit.py`. HD: `blender/tasks_hd/` im HD-Repo, wie bei G06.
- Das Spiel klont die Vorlagen auf die Slots im Büro und fasst sie pro Material zu Sammelmeshes zusammen.
- DEMOB mit Büro im Dev-Server: `?buero=1`. Im Web-Build ist der Bürotrakt gesperrt, in der Desktop-App offen.
- Aufgestellt sind:
  - 17 Arbeitsplätze: Desktop-PC, Notebook mit Dock oder Notebook allein;
  - 8 IP-Telefone;
  - Konferenztelefon, Tablet und Raumdisplay im Besprechungsraum K;
  - ein Drucker in Raum B;
  - Access Points an der Decke.

## Ist-Zustand

Aufnahmen aus dem Spiel, DEMOB mit Büro, 10:30 Uhr, Licht an, 1600×900. Sie liegen in `docs/grafik/ist/G08/`.

**`hoch_arbeitsplatz.jpg`** (Web, Sitzabstand 0.75 m, Platz B1):
- Der PC ist ein schwarzer Quader. Die Front hat nur Lüftungsrillen und eine LED, keine Laufwerksblende, keine Fase, keine Taste.
- Der Monitorfuss ist eine flache Platte.
- Das Telefon wirkt wie ein Klotz.

**`hoch_buero_b.jpg`** (Web, Raumübersicht B): Aus 3–5 m lesen sich die Geräte als dunkle Blöcke, ohne Glanz an den Kanten.

**`hoch_geraete_nah.jpg`** (Web, 25–40 cm). Oben von links nach rechts:
- **IP-Telefon von vorne:**
  - Der Hörer ist ein Quader auf einem Quader.
  - Es gibt kein Spiralkabel.
  - Die Tasten sind graue Klötze ohne Beschriftung.
  - Die Oberfläche rauscht grob wie Filz.
- **IP-Telefon von hinten:** glatte Rückwand mit einer Buchse, kein Standfuss, keine Lüftungsschlitze.
- **Konferenztelefon:**
  - Kantiges Sechseck statt drei geschwungener Arme.
  - Der Lautsprecher ist eine Scheibe mit fünf Löchern.
  - Die Tasten sind Klötze.

Unten von links nach rechts:
- **Drucker:**
  - Die weissen Flächen wirken wie Putz, das Rauschen ist zu stark.
  - Alle Kanten sind scharf.
  - Die Kassette hat keine Griffmulde.
  - Es gibt keinen Dokumenteinzug.
- **Access Point von unten:**
  - Das Gehäuse wirkt grau statt weiss, ohne Logofeld.
  - Ein hellblaues Quadrat sieht aus wie ein Platzhalter. Das Spiel zeichnet LEDs als Viereck über der Hülle des
    LED-Knotens, und aus dem LED-Ring `kit_ap_led_pwr` (Ø 9.2 cm) wird so ein Quadrat. Claude hat das im Spiel behoben (20125cc, 2026-12-31): Ring-LEDs werden jetzt als Ring gezeichnet. Bleibt
    `kit_ap_led_pwr` ein flacher Kreisring mit Normale nach unten, braucht Codex nichts zu tun.
- **Dock:** ein Quader mit zwei Öffnungen.

**`vergleich_web_hd.jpg`** (oben PC, unten Telefon; jeweils links Web, rechts HD): HD ist identisch, für Endgeräte gibt es keine eigene HD-Fassung.

**Dreiecke heute** (`kit.glb` Web, je Vorlage):

| Vorlage | Dreiecke | Materialien |
|---|---:|---|
| `kit_desktop_pc` (Tower + Monitor) | 3’960 | 8 |
| `kit_ipphone` | 2’952 | 7 |
| `kit_confphone` | 3’272 | 7 |
| `kit_printer` | 3’220 | 8 |
| `kit_ap` | 2’852 | 7 |
| `kit_dock` | 1’776 | 5 |
| `kit_notebook` | 14’882 | 12 |
| `kit_tablet` / `kit_roompanel` / `kit_sensor` | 808 / 936 / 1’218 | – |

**Messwerte heute** (Claude, DEMOB mit Büro, 1600×900, Median aus 3 Läufen):

| Ansicht | Draw Calls Web | Bildzeit Web | Draw Calls HD | Bildzeit HD |
|---|---:|---:|---:|---:|
| Arbeitsplatz B1, 0.75 m | 136 | 31.3 ms | 154 | 46.7 ms |
| Büro B, Übersicht | 1’190 | 38.5 ms | 1’636 | 60.2 ms |
| Besprechung K | 163 | 34.2 ms | 187 | 51.1 ms |
| Rechenzentrum, Gangreihe (nach G07) | 923 | 54.0 ms | 1’186 | 76.9 ms |

## Referenzen

Alle in `docs/refs/`, Quellen in `docs/refs/SOURCES.md`. Marken und Logos der Fotos **nicht** übernehmen: Auf die Geräte
kommt nur «leyoNET» oder gar nichts.

- `ref_ipphone_desk.jpg` (Polycom IP 335):
  - dunkles, leicht glänzendes Gehäuse;
  - Hörer mit gerundeten Enden und Spiralkabel zur Seite;
  - schräges Display im Rahmen, Navigationskreuz, Zifferntasten mit hellem Aufdruck;
  - roter Lautlos-Knopf, Lautsprechergitter.
- `ref_konferenztelefon.jpg` (Polycom SoundStation2):
  - drei geschwungene Arme mit Mikrofonen an den Enden;
  - Lautsprechergitter in der Mitte;
  - Tastenfeld mit Display auf einem Arm;
  - mattes Dunkelgrau mit weichen Übergängen.
- `ref_drucker_mfp.jpg` (A4-Farblaser-Multifunktionsgerät):
  - weisser und hellgrauer Kunststoff, glatt, mit Glanz an gerundeten Kanten;
  - Scanner mit Dokumenteinzug oben, Bedienfeld vorne schräg;
  - Ausgabefach als Mulde, Kassette mit Griffmulde.
- `ref_ap_decke.jpg`: weisses Kunststoffgehäuse an der Decke, kleine Status-LEDs, Patchkabel.
- Für PC, Monitor und Dock: `ref_office_open_space.jpg` und Leitplanken Kap. 2. Einen 24-Zoll-Monitor und einen
  Mini-Tower kennt jeder.

## Umfang

Zu bauen in `blender/lib/workplace.py` (PC, Monitor, Telefon, Konferenztelefon, Access Point, Drucker, Dock), Export
`blender/tasks/kit.py` → `assets/out/kit.glb`:
1. `build_desktop_pc` + `build_monitor` (über `build_workstation_pc`);
2. `build_ip_phone`;
3. `build_conference_phone`;
4. `build_printer`;
5. `build_access_point`;
6. `build_dock`.

- Jeden umgebauten Baustein zuerst einzeln testen, mit einem Render (CLAUDE.md).
- `kit_notebook` nur in HD verbessern, falls Zeit bleibt: Die Web-Fassung ist gut.
- Tablet, Raumdisplay und Sensor bleiben, wie sie sind.

**HD:** `blender/tasks_hd/` → `assets/hd/kit.glb`, dieselben Vorlagen in feiner Fassung:
- runde Kanten mit mehr Segmenten;
- Tastenbeschriftung lesbar, Lautsprecher- und Lüftungslöcher als Geometrie;
- 2K-Karten.

**Nicht anfassen:**
- Netzgeräte und Racks (G06) und `kabel.glb` (G07);
- `room_v3.glb`, `office_v1.glb`, `office_ext.glb`;
- `game/src/`: Vorschläge gehören in den Bericht.

## Vertrag (darf sich nicht ändern)

- **`assets/out/kit.kit.json` bleibt Byte für Byte gleich.** Das gilt für Typen, Ports, LEDs und `footprint` (die Grundfläche):

  | Vorlage | Grundfläche |
  |---|---|
  | PC | 0.175 × 0.36 m |
  | Telefon | 0.20 × 0.19 m |
  | Access Point | 0.21 × 0.21 m, an der Decke |

- **Diese Knoten behalten Namen, Lage und Grösse**, auf 0.3 mm genau gegenüber dem heutigen `kit.glb`:
  - `<vorlage>_port_01`, `<vorlage>_led_p01`, `<vorlage>_led_pwr`;
  - `<vorlage>_screen` (PC-Monitor, Telefon, Drucker, Notebook, Tablet, Raumdisplay, Konferenztelefon, falls vorhanden);
  - `kit_desktop_pc_mon`, `kit_desktop_pc_mon_led_pwr`.

  Auf die Bildschirmflächen zeichnet das Spiel. Die Buchsen braucht das Kabelziehen.
- **Aussenmasse** jeder Vorlage höchstens ±5 mm: Sie stehen auf Tischen, unter Monitoren und an Decken.
- Ursprung und Ausrichtung wie heute:
  - Nutzer bei −Y (Front zeigt −Y);
  - z = 0 Unterseite, beim Access Point die Deckenseite;
  - Mitte in x.
- Vor jeder Umbenennung `grep -rn '<name>' game/src game/scripts`: Jeder Treffer gehört zum Vertrag.
- Kein Material von Netzgeräten umbenennen oder umfärben, die Endgeräte teilen sich heute `device_dark`, `port_black` und weitere mit
  dem Rack. Neue Materialien heissen `G08_<name>`.

## Vorgaben

**IP-Telefon (`kit_ipphone`):**
- Gehäuse mit Rundungen (Radius 3–6 mm). Das Gehäuse dunkelgrau, matt-seidig (Roughness 0.45–0.55), mit nur feinem Rauschen.
- Hörer: gerundete Hörmuschel und Sprechmuschel, Griff dazwischen schmaler. Er liegt in einer Mulde.
- Spiralkabel: CatmullRom-Kurve als Röhre, Ø 4 mm, Web ~8 Windungen. Es hängt leicht durch (Regel 5).
- Display schräg (15–25°) im Rahmen; `_screen` bleibt, wo er ist.
- Tasten:
  - 12 Zifferntasten mit Aufdruck 0–9, * und # (Atlas);
  - Navigationskreuz, 4 Funktionstasten;
  - roter Lautlos-Knopf und Lautsprechergitter (Web: Normal, HD: Löcher).
- Rückseite: Standfuss mit zwei Stellungen oder Keilfuss, Buchse `_port_01` an ihrem Platz, Typenschild-Feld.

**Konferenztelefon (`kit_confphone`):**
- Drei Arme, weich ausgerundet (keine Sechseck-Kanten), Mitte erhöht mit rundem Lautsprechergitter.
- Mikrofone als kleine Gitterfelder an den Armenden.
- Auf einem Arm Display und Tastenfeld 3×4. LEDs wie heute.

**Tower-PC und Monitor (`kit_desktop_pc`):**
- Tower:
  - Front mit Fase und abgesetzter Blende;
  - Power-Taste rund mit LED (LED-Knoten bleiben);
  - 2× USB-A, 1× USB-C, Klinke;
  - Lüftungsfeld als Lochblech-Normal (Web) bzw. Löcher (HD), Gummifüsse.
- Rückseite:
  - I/O-Blende mit USB, DisplayPort und `_port_01`;
  - Netzteil mit Kaltgerätebuchse und Lüftergitter;
  - Slotblenden.
- Monitor:
  - schmaler Rahmen (5–8 mm), unten breiter mit kleinem Logofeld;
  - Rücken leicht gewölbt mit VESA-Feld;
  - Säule mit Kabelführung, Fuss als flache Ellipse oder als Trapez mit Fase.

**Multifunktionsdrucker (`kit_printer`):**
- Kunststoff weiss und hellgrau, glatt (Roughness 0.3–0.4, Noise höchstens ±0.05). Kein Putz-Eindruck.
- Gerundete Kanten (Radius 4–10 mm).
- Oben Scanner-Deckel mit Dokumenteinzug und Ablage.
- Bedienfeld schräg vorne, `_screen` bleibt, wo er ist.
- Ausgabefach als Mulde mit einem Blatt, Kassette mit Griffmulde und Füllstand-Fenster, Fugen sichtbar.

**Access Point (`kit_ap`):**
- Weisses Kunststoffgehäuse (Roughness 0.35), rund oder rund-quadratisch, Kanten gerundet.
- Kleines eingeprägtes «leyoNET» als Normal.
- Der LED-Ring `kit_ap_led_pwr` bleibt Knoten, Lage und Grösse nach Vertrag. Das Spiel zeichnet ihn künftig als Ring
  (Claude). Darunter das Gehäuse als dezente Lichtfuge modellieren, damit der Ring auch ohne Leuchten sichtbar ist.
- Halterungsplatte und Buchse bleiben.

**Dock (`kit_dock`):**
- Gerundete Längskanten, Lüftungsschlitze an der Seite.
- Vorne Status-LED und USB, hinten RJ45 (`_port_01`), DisplayPort, HDMI und USB-C-Netzbuchse.
- Gummistreifen unten.

**Material:**
- PBR wie Leitplanken Kap. 2, ambientCG/Poly Haven CC0 oder prozedural gebacken; die Herkunft eintragen.
- Teile unter 1 cm dürfen Flat-Color haben.
- Höchstens 2 Wear-Decals je Gerät (Fingerabdrücke auf Hörer und Tasten, Staub oben auf Tower und Drucker), dezent.
- **Keine Transparenz und keine Alpha-Masken** auf grossen Flächen (G06-Lehre: Alpha-MASK kostete +12 % Bildzeit).
  Löcher in Web als Normal, in HD als Geometrie.
- Beschriftungen und Tasten über einen gemeinsamen Atlas `G08_endgeraete` (Web 1K, HD 2K), nicht je Gerät eine Karte.
- Bevel 0.5 mm, 2 Segmente (HD 3–4).

## Grenzen

**Dreiecke je Vorlage:**

| Vorlage | Web | HD |
|---|---:|---:|
| `kit_desktop_pc` (Tower + Monitor) | ≤ 9’000 | ≤ 40’000 |
| `kit_ipphone` (mit Spiralkabel) | ≤ 6’000 | ≤ 25’000 |
| `kit_confphone` | ≤ 5’000 | ≤ 20’000 |
| `kit_printer` | ≤ 8’000 | ≤ 35’000 |
| `kit_ap` | ≤ 3’000 | ≤ 10’000 |
| `kit_dock` | ≤ 3’000 | ≤ 10’000 |

Hochrechnung für das Büro: 17 Arbeitsplätze und 8 Telefone. Damit kommen im Web höchstens ~200k Dreiecke für Endgeräte
dazu, unter der Raumgrenze von 300k für Neues.

**Materialien:** höchstens 4 neue (`G08_*`) für alle Endgeräte zusammen. Jedes neue Material ist im Büro ein Sammelmesh,
also ein Draw Call mehr.

**Dateien:**
- `kit.glb` Web: höchstens +2 MB (heute siehe `kit.bake.json`).
- HD: höchstens +20 MB, Texturspeicher höchstens +64 MB (`check-hd.mjs`).

## Abnahme

**Augenmass** (dieselben Kameras wie `docs/grafik/ist/G08/`, Claude nimmt sie im Spiel auf):
- Note Web ≥ 8, HD ≥ 9;
- aus 0.75 m erkennt man Hörer mit Spiralkabel, Tastenfeld, Monitorfuss und PC-Front;
- aus 30 cm die Tastenbeschriftung in HD;
- der Drucker liest sich als Kunststoff, der Access Point als weisses Deckengerät.

**Kein SSIM-Ziel:** Die Cycles-Referenzen zeigen die Büros nicht in Nahsicht.

**Leistung** (Claude misst abwechselnd develop und Branch, Web und HD):
- Büroansichten (Arbeitsplatz, Büro B, Besprechung): Bildzeit höchstens +5 %, Draw Calls höchstens +6.
- Rechenzentrum, Gangreihe: Bildzeit höchstens +1 %. Die Endgeräte stehen dort nicht, nur der gemeinsame `kit.glb` ändert sich.

**Prüfungen:**
- `npm run check` grün;
- `check-hd.mjs` grün: gleiche Nodes Web/HD, Klickflächen und LEDs am selben Ort, `kit.kit.json` gleich;
- `ueberlappung.mjs`: 0 Treffer;
- `check_overlap` je Gerät: keine Durchdringung, kein Z-Fighting, keine Schweber;
- Vergleich der Vertragsknoten gegen das heutige `kit.glb`, auf 0.3 mm. Ein kleines Skript im Bericht nennen und das Ergebnis zeigen.

## Bericht

`docs/grafik/berichte/G08-endgeraete.md` nach Vorlage. Darin:
- Renders je Gerät von vorne, hinten, nah und als Drehbild, Web und HD;
- Polycount je Vorlage, Materialliste, Texturgrössen, `glb_report`;
- Realismus-Check gegen die vier Referenzen, je drei Unterschiede und was umgesetzt ist;
- Ergebnis des Vertragsvergleichs (Ports, LEDs, Bildschirmflächen, Aussenmasse);
- **Hinweise für Claude:** z. B. ob das Spiel Spiralkabel oder Displaywinkel kennen muss, ob ein Knoten wegfallen soll
  Claude setzt Code-Änderungen um, darunter den AP-LED-Ring.
