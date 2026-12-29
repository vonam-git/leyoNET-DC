# G03 - Gebäude von aussen: echte Architektur statt Kisten

Status: offen - freigegeben 2026-12-29 (G02 ist auf develop)
Branch: `codex/G03-fassade`
Priorität: 3

## Ziel

Von der Wiese aus sieht man ein glaubwürdiges, modernes Firmengebäude aus einem Guss:
- Flachdach mit Attika;
- Sockel;
- durchgehendes Fassadenkonzept;
- tiefe Fensterlaibungen;
- ein erkennbarer Eingang.

## Ist-Zustand

`blender/render/qualitaet/hd/reihe_aussen_haus.png` zeigt drei unverbundene Körper:
- einen schwarzen Container (Büros West);
- einen Glaskasten (Serverraum);
- eine orange Box mit zwei Quadraten (Ostflügel).

Dazu kommt:
- Es gibt kein Dach, keine Attika und keinen Sockel.
- Die Fenster sitzen flach in der Wand.
- Der Platz ist eine glatte Fläche mit harter Kante zur Wiese.

## Referenzen

- Fehlt noch. Lade 2–3 CC0- oder CC-BY-SA-Fotos moderner ein- bis zweigeschossiger Gewerbe- oder Bürobauten herunter
  (Wikimedia Commons, Leitplanken Kap. 4). Gesucht: Holz- oder Faserzementfassade, Pfosten-Riegel-Glas, Flachdach mit Blechattika.
  Dann `docs/refs/SOURCES.md` ergänzen.

## Umfang

- Aussenhaut:
  - `blender/lib/office_ext.py` (`build_shell`: innen Raumfarbe, aussen Fassade);
  - `blender/lib/office_v1.py`;
  - `blender/lib/room_v3.py` (`build_glass_front`, `build_outside`).
- Neue Teile:
  - Attika, Sockel, Laibungen, Fensterbänke aussen;
  - Vordach am Eingang, Regenfallrohre, 2–4 Aussenleuchten;
  - Kiesstreifen 30 cm am Sockel, Rasenkante.
- HD: dieselben Teile über die HD-Tasks (`office_hd.py`, `room_v3_hd.py`).

## Vertrag

- Grundriss, Wandöffnungen, Türen und Fensterpositionen bleiben unverändert (keine Logik-Änderung, vgl. Entscheid User 2026-12-22 zu Fenstern).
- Die Glasfront des Serverraums bleibt Glas (Spielidee: man sieht von aussen hinein).
- Kollider und Begehbarkeit:
  - Neue Aussenteile dürfen keinen Weg versperren, den der Spieler heute geht (Weg, Platz).
  - `game/scripts/ueberlappung.mjs` und das Spiel ansehen.
- Prüfen: `grep -rn "outside_paving\|outside_sky\|glass_front" game/src`.

## Vorgaben

- **Ein Fassadenmaterial für alle Flügel:** Vorschlag vertikale Lärchenlattung vergraut oder anthrazit Faserzement.
  Entscheide anhand der Referenz und begründe die Wahl. Dazu Akzent Ostflügel (Empfang) in gedecktem Terrakotta statt Signal-Orange.
- **Attika:** 0.3–0.5 m über der Decke, Blechabdeckung anthrazit mit Tropfkante.
- **Sockel:** 0.3 m, Sichtbeton oder dunkler Putz, Spritzwasserflecken unten (Wear).
- **Laibungen:**
  - Fenster 15–20 cm tief zurückgesetzt.
  - Aluminium-Fensterbank aussen mit Gefälle.
  - Rahmen anthrazit, wie innen (Entscheid User 2026-12-22).
- **Eingang:** Vordach 1.2 m tief, Leuchte darunter, Fussmatte, Hausnummer (Flat-Color erlaubt).
- **Platz:**
  - Betonplatten 600 x 300 im Verband mit Fugen.
  - Rand mit Stellstein zur Wiese.
  - Keine harte Kante ins Gras: Grasbüschel überlappen den Rand leicht.
- **Licht aussen:** Tageslicht 6000 K. Die Fassade wirft Schatten aus der Attika (Lightmap oder Echtzeit-Sonne, je nachdem, was das Spiel nutzt; im Bericht festhalten).

## Abnahme

- Augenmass `reihe_aussen_haus`, `reihe_aussen_weg`: Web >= 8, HD >= 9.
  Das Gebäude liest sich als ein zusammenhängendes Haus.
- Innenansichten (`office_*`, `room_v3`): SSIM sinkt nicht. Fensterlaibungen von innen korrekt, kein Licht-Leck.
- Grenzen: Raum-Budgets je Datei Web <= 300k Tris, HD <= 1.5M.
- `ueberlappung.mjs`: 0 Treffer. Der Spieler kann weiterhin ums Haus und auf dem Weg laufen.

## Bericht

`docs/grafik/berichte/G03-fassade.md`.
