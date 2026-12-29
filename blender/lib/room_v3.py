"""Raum v3 (Plan v3, User-Entscheid 2026-11-20): Serverraum 8 x 6 m, 3 m lichte Hoehe, leer -
Racks, Geraete und Notebooks kauft und platziert das Spiel.

Grundriss (Raum-Koordinaten, Meter; x = Laenge 0..8, y = Tiefe 0..6, z = oben):

    y=6  +==================== Glasfront (Pfosten-Riegel) =========================+   draussen:
         |  Warmgang (1.8 m)                              [Tisch + 3 NB-Plaetze]   |   Pflaster,
    y=4.2|      [B1][B2][B3][B4]   Reihe B, Front -> -y      (Stuhl davor)          |   heller
         |      ---- Kaltgang 1.2 m (Lochplatten) ----                              |   Himmel
    y=2.0|      [A1][A2][A3][A4]   Reihe A, Front -> +y                             |
         |  Warmgang (1.0 m)                                                        |
    y=0  +--------------------------------------------------------[Tuer]-----------+
         x=0   1.6 ............ 4.0                                     6.2..7.2   x=8

- Slots: Empty `slot_rack_<n>` (n 1..8: A1..A4 = 1..4, B1..B4 = 5..8) am Rack-Ursprung
  (Boden, Mitte Frontrahmen; Rack-Lokal +y = in den Schrank), extras leyonet_slot = "rack",
  leyonet_slot_index, leyonet_row ("A"/"B"). Gelbe Bodenmarkierung um jeden Platz, Kabel-
  durchfuehrung mit Buerste hinten im Platz (Link nach unten, Doppelboden).
- `slot_nb_<n>` (1..3) auf der Tischplatte (leyonet_slot = "notebook"), Stuhl `chair_1` davor. Plan v4 D: grosses Pult
  2.8 x 0.9 m mit festen Plaetzen `slot_fix_*` (19-Zoll-Gestell, Tischdose, Steckdosenleiste), Energiesaeule zur Rinne.
- Glasfront: Alu-Pfosten alle 1.0 m, Riegel bei 2.40 m, Sockelprofil; Scheiben = room_glass.
- Draussen: Pflaster-Terrasse 14 m tief + emissiver Himmel (sky_bright) als Hintergrund.
Alle Raumteile Bevel 2 mm / 3 Seg. (Realismus-Regel 1); Materialien ambientCG (lib.textures).
"""
import math

import bpy

from mathutils import Matrix, Vector

from . import buero_moebel, details, furniture, materials, props, room, uvtools
from .devices import MeshBuilder

W, D, H = 8.0, 6.0, 3.0
DOOR = (6.20, 7.20, 2.10)
RACK_X0 = 1.60                      # linke Kante der ersten Rack-Position
RACK_W, RACK_D = 0.60, 1.20                # Plan v11: Racks 600 x 1200 mm
ROW_A_FRONT, ROW_B_FRONT = 2.10, 3.30     # Frontlinien (Kaltgang 1.2 m dazwischen; hinter A 0.9 m, hinter B 1.5 m)
CM_DEPTH = 0.925                           # Mitte der senkrechten Kabelfuehrung / des Dachschlitzes ab Rackfront
FEED_DEPTH = 1.105                         # Mitte der Bodendurchfuehrung (Strom von unten) ab Rackfront
# Plan v11 R2: Doppelboden - Stromrinnen unter den Racks, Rueckgrat zur Unterverteilung an der linken Wand
FLOOR_THICK, FLOOR_VOID = 0.030, 0.30
UF_TRAY_W, UF_TRAY_Z = 0.16, -0.20        # Stromrinne: Breite, Oberkante (unter der Platte)
UF_SPINE_X = 0.70                          # Rueckgrat entlang y (zwischen den Stuetzen x 0.4 / 1.0)
UV_LOC = (0.0, 0.95)                       # Unterverteilung an der linken Wand (x, y): zwischen Vorderwand und ly-Graffiti (y 2.0-3.2)
UV_FLOOR_X = 0.06                          # Kanal der Unterverteilung in den Boden
LIFTER_HOLDER = (W, 1.55, 1.30)            # Wandhalterung Saugheber: rechte Wand neben dem Feuerloescher (y 1.10), Blick -x
STATUE = (5.2, 17.0)                       # Buchstaben-Statue auf der Wiese, durch die Glasfront sichtbar
GARDEN_SWITCH = (0.0, 5.55, 1.10)          # Easter Egg: Schalter Lichterkette (linke Wand bei der Glasfront)
N_PER_ROW = 4
# Plan v12: Gang hinter der Tuer (spaeter Buerokomplex): ganze Gebaeudebreite, 2 m breit, 2.7 m hoch
CORR = dict(x0=0.0, x1=W, y0=-0.20 - 2.0, y1=-0.20, h=2.70)
# Aussenkante Ostfluegel bei +y (office_ext ROOMS, + Wand T 0.2): Verteiler/Druck bis 2.8, Leitung (ab x 13.0) bis 4.2
EAST_WING_Y1_VD, EAST_WING_X_STEP, EAST_WING_Y1 = 2.80, 13.0, 4.20
WEST_WING_X0, WEST_WING_Y1 = -4.60, 0.0   # Aussenkante Besprechung (office_v1 ROOMS["K"] x0 - T, y1 + T)
CORR_DOORS = (("corridor_door_servicedesk", "Servicedesk", "back", 6.70), ("corridor_door_bueros", "Büros", "back", 2.60),
              ("corridor_door_besprechung", "Besprechung", "left", -1.20),   # back: x; left/right: y
              ("corridor_door_ost", "Ostflügel", "right", -1.20))             # Plan v14 C3: Ostfluegel (office_ext.glb)
DOOR_OPEN = -1.55                          # rad um glTF +y: Blatt schwenkt in den Gang (glTF +z)
# Plan v4 D: grosses Pult (Laenge entlang x, Nutzer bei -y), 0.7 m Durchgang zur Glasfront (Geraete-Rueckseiten)
DESK = dict(x=6.15, y=4.85, length=2.80, depth=0.90)
NB_X = (5.50, 6.00, 6.50)
CHAIR = (6.00, 4.05)
BENCH = (7.12, 4.45)                # 19-Zoll-Tischgestell rechts auf dem Pult (Mitte x, Vorderkante y)
DESK_OUTLET = (5.20, 5.12)          # Tischdose, Steckdosenleiste (Mitte x, Vorderseite y) an der Hinterkante
DESK_STRIP = (6.22, 5.12)
POLE = (4.90, 5.24)                 # Energiesaeule: Tischdose -> Gitterrinne
LED_Y = (0.52, 2.70, 4.96)   # Warmgaenge und Mitte des Kaltgangs
MULLION = 1.0                       # Pfostenraster der Glasfront
TRANSOM_Z = 2.40

VIEWS = {
    "view_door":  ((7.40, 0.40, 1.65), (3.00, 3.20, 1.00), 16),
    "view_aisle": ((4.90, 2.60, 1.60), (1.20, 2.60, 0.90), 18),
    "view_desk":  ((6.10, 2.70, 1.60), (6.10, 6.00, 0.95), 20),
    "view_bench": ((6.30, 3.70, 1.50), (7.10, 5.00, 0.80), 28),
    "view_wall":  ((4.60, 2.20, 1.60), (8.00, 2.60, 1.40), 20),
    "view_glass": ((0.60, 0.60, 1.70), (6.50, 5.80, 1.20), 16),
    "view_corridor": ((0.50, -0.75, 1.60), (7.60, -1.90, 1.20), 18),   # Plan v12: Gang
    "view_corridor_door": ((3.40, -2.00, 1.60), (6.70, -0.20, 1.10), 18),
}


def rack_slots():
    """[(index, row, x_center, y_front, yaw)] - yaw dreht das Rack so, dass seine Front (lokal -y)
    in den Kaltgang zeigt: Reihe A Front +y -> yaw pi, Reihe B Front -y -> yaw 0."""
    out = []
    for k in range(N_PER_ROW):
        cx = RACK_X0 + RACK_W / 2 + k * RACK_W
        out.append((k + 1, "A", cx, ROW_A_FRONT, math.pi))
        out.append((N_PER_ROW + k + 1, "B", cx, ROW_B_FRONT, 0.0))
    return sorted(out)


def build_shell():
    """Decke + 3 Betonwaende (vorne mit Tuer). Die Rueckseite (y = D) ist die Glasfront."""
    shell = room.build_room_shell(w=W, d=D, h=H, door=DOOR)
    bpy.data.objects.remove(shell.pop("wall_back"))
    return shell


def build_glass_front():
    """Pfosten-Riegel-Fassade bei y = D: Sockel, Pfosten, Riegel, Kopfprofil; Scheiben separat.
    Returns (frame_obj, glass_obj)."""
    fr = MeshBuilder("glass_front_frame")
    gl = MeshBuilder("glass_front")
    p, dpt = 0.06, 0.12                      # Profilbreite / -tiefe
    y0, y1 = D, D + dpt
    fr.box(0.0, W, y0, y1, -0.32, 0.08, "window_alu")              # Sockelprofil (bis Rohboden)
    fr.box(0.0, W, y0, y1, H - 0.08, H, "window_alu")              # Kopfprofil
    xs = [k * MULLION for k in range(int(round(W / MULLION)) + 1)]
    for x in xs:
        a = min(max(x - p / 2, 0.0), W - p)
        fr.box(a, a + p, y0, y1, 0.08, H - 0.08, "window_alu")       # Pfosten
    for xa, xb in zip(xs[:-1], xs[1:]):
        fr.box(xa + p / 2, xb - p / 2, y0, y1, TRANSOM_Z - p / 2, TRANSOM_Z + p / 2, "window_alu")  # Riegel
        for za, zb in ((0.08, TRANSOM_Z - p / 2), (TRANSOM_Z + p / 2, H - 0.08)):
            gl.box(xa + p / 2, xb - p / 2, y0 + 0.055, y0 + 0.065, za, zb, "glass_front")
    return fr.finish("room"), gl.finish("room_glass")


def build_outside(hd=False):
    """Terrasse (Pflaster) + heller Himmel. Returns (paving_obj, sky_obj)."""
    mb = MeshBuilder("outside_paving")
    # Plan v11 R2b: Terrasse 6 m tief, seitlich ums Gebaeude bis zur Wiese (keine Kante ins Leere)
    mb.box(-6.0, W + 6.0, D + 0.12, D + 6.0, -0.05, 0.0, "outside_paving", skip=("-z", "-x", "+x", "-y", "+y"))
    # Westseite: neben dem Besprechungsraum (office_v1 «K», Aussenkante x -4.6, y bis 0.0) erst ab y 0.0 (Fix 2026-12-10)
    mb.box(-6.0, WEST_WING_X0, -0.40, D + 0.12, -0.05, 0.0, "outside_paving", skip=("-z", "-x", "+x", "-y", "+y"))
    mb.box(WEST_WING_X0, -0.40, WEST_WING_Y1, D + 0.12, -0.05, 0.0, "outside_paving", skip=("-z", "-x", "+x", "-y", "+y"))
    # Ostseite: erst hinter dem Ostfluegel (office_ext, Plan v14 C3: Buero Leitung bis y 4.0 + Wand 0.2). Vorher lag das
    # Pflaster auf Hoehe 0 unter Gang Ost, Etagenverteiler, Druck/Kopie und Leitung -> Z-Fighting (Boden flackerte, Fix 2026-12-10)
    sk6 = ("-z", "-x", "+x", "-y", "+y")
    mb.box(W + 0.40, EAST_WING_X_STEP, EAST_WING_Y1_VD, D + 0.12, -0.05, 0.0, "outside_paving", skip=sk6)   # hinter Verteiler/Druck
    mb.box(EAST_WING_X_STEP, W + 6.0, EAST_WING_Y1, D + 0.12, -0.05, 0.0, "outside_paving", skip=sk6)       # hinter Leitung
    from . import fassade
    paving = fassade.build(mb, hd)
    sk = MeshBuilder("outside_sky")
    sk.box(-40.0, W + 40.0, D + 14.0, D + 14.2, -1.0, 24.0, "sky_bright", skip=("+y", "-x", "+x", "-z", "+z"))
    sky = sk.finish("room_sky")
    # Geringerer indirekter Anteil durch die Glasfront, keine zusaetzliche Weltbeleuchtung.
    sky.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 3.1
    return paving, sky


def build_markings():
    """Gelbe Bodenmarkierung um jeden Rack-Platz + Kabeldurchfuehrung (Buerste) hinten im Platz.
    Returns (marking_obj, grommet_obj)."""
    mk = MeshBuilder("slot_markings")
    gr = MeshBuilder("slot_grommets")
    t, z = 0.03, 0.0006
    for idx, row, cx, yf, yaw in rack_slots():
        x0, x1 = cx - RACK_W / 2 + 0.005, cx + RACK_W / 2 - 0.005
        ya, yb = (yf - RACK_D, yf) if row == "A" else (yf, yf + RACK_D)
        for b in ((x0, x1, ya, ya + t), (x0, x1, yb - t, yb), (x0, x0 + t, ya, yb), (x1 - t, x1, ya, yb)):
            mk.box(b[0], b[1], b[2], b[3], 0.0, z, "floor_marking", skip=("-z",))
        # Bodendurchfuehrung (Buerste) unter dem Bodenblech des Racks, ueber der Stromrinne (Plan v11), 520 x 120 mm
        gc = yf - FEED_DEPTH if row == "A" else yf + FEED_DEPTH
        gy = gc - 0.06
        # bodenbuendig (Plan v17 Q2/Q7): der Rack-Sockel steht massiv darueber - Rahmen 1.2 mm, Buerste 2.4 mm
        gr.box(cx - 0.260, cx + 0.260, gy, gy + 0.12, 0.0, 0.0012, "plastic_black", skip=("-z",))
        gr.box(cx - 0.245, cx + 0.245, gy + 0.015, gy + 0.105, 0.0012, 0.0024, "port_black", skip=("-z",))
    return mk.finish("room"), gr.finish("room")


TRAY_Z = 2.32                       # Unterkante Gitterrinne (Racks 2.0 m hoch)
TRAY_W, TRAY_H = 0.30, 0.06
POWER_OFF = 0.104                   # Strom-Spur neben der Rinnenmitte


WIRE_R, WIRE_SIDES = 0.0022, 8       # Gitterrinne: runder Stahldraht 4.4 mm, 8 Seiten (45 Grad, glatt schattiert)
TRAY_BEVEL_ANGLE = 0.87              # 50 Grad: Draht-Rundung bleibt glatt, Kanten der Konsolen/Stangen-Enden bekommen die Fase


def build_cable_trays():
    """Kabeltrassen (Ref-Vergleich 2026-11-20, ref_pdc_server_room): Gitterrinnen ueber beiden Rack-Reihen
    + Querverbindung ueber dem Kaltgang, an Gewindestangen von der Decke (alle 1.2 m). Drahtgitter aus runden Draehten
    (U-Buegel alle 10 cm als ein gebogener Draht, 4 Laengsdraehte unten + 2 oben) ohne Endkappen - sie stecken im Gitter.
    STATUS 2026-12-16: als Boxen mit Fase 68.7k Tris (Grenze 50k); als Rundraht ein Bruchteil davon.
    Bevel: room.bevel(..., angle=TRAY_BEVEL_ANGLE) - der Draht ist rund (keine scharfe Kante), nur Konsolen und Stangen
    bekommen die Fase. Kabel zeichnet das Spiel (placement.js). Returns tray_obj."""
    from mathutils import Vector
    from .props import tube
    mb = MeshBuilder("cable_trays")
    x0, x1 = RACK_X0 - 0.30, RACK_X0 + N_PER_ROW * RACK_W + 0.45
    rows = [(ROW_A_FRONT - CM_DEPTH), (ROW_B_FRONT + CM_DEPTH)]           # ueber dem Dachschlitz der Racks (Plan v11)
    zinc = mb._mi("steel_zinc")

    def wire(*pts):
        tube(mb.bm, [Vector(p) for p in pts], WIRE_R, zinc, sides=WIRE_SIDES)

    def tray(a, b, c0, along_x):
        """Rinne entlang x (along_x) oder y von a bis b, Mitte quer bei c0."""
        P = (lambda u, v, z: (u, v, z)) if along_x else (lambda u, v, z: (v, u, z))
        z0, z1 = TRAY_Z + WIRE_R, TRAY_Z + TRAY_H - WIRE_R
        lo, hi = c0 - TRAY_W / 2, c0 + TRAY_W / 2
        for v in (lo, c0 - TRAY_W / 6, c0 + TRAY_W / 6, hi):                              # Laengsdraehte unten
            wire(P(a, v, z0), P(b, v, z0))
        for v in (lo, hi):                                                                # Oberkante Seiten
            wire(P(a, v, z1), P(b, v, z1))
        u = a
        while u <= b + 1e-6:                                                              # U-Buegel: ein gebogener Draht
            wire(P(u, lo, z1), P(u, lo, z0), P(u, hi, z0), P(u, hi, z1))
            u += 0.10

    def hanger(u, c0, along_x):
        P = (lambda a, b, z: (a, b, z)) if along_x else (lambda a, b, z: (b, a, z))
        for v in (c0 - TRAY_W / 2 - 0.02, c0 + TRAY_W / 2 + 0.02):                       # Gewindestangen
            (xa, ya, _), (xb, yb, _) = P(u - 0.004, v - 0.004, 0), P(u + 0.004, v + 0.004, 0)
            mb.box(xa, xb, ya, yb, TRAY_Z - 0.02, H, "steel_zinc")
        (xa, ya, _), (xb, yb, _) = P(u - 0.015, c0 - TRAY_W / 2 - 0.04, 0), P(u + 0.015, c0 + TRAY_W / 2 + 0.04, 0)
        mb.box(xa, xb, ya, yb, TRAY_Z - 0.03, TRAY_Z, "painted_steel")                     # Konsole

    for yc, xe in zip(rows, (x1, POLE[0] + TRAY_W / 2)):      # Reihe B verlaengert bis ueber das Pult (Tischdose)
        tray(x0, xe, yc, True)
        k = x0 + 0.25
        while k < xe:
            hanger(k, yc, True)
            k += 1.2
    for xc, ya, yb in ((POLE[0], rows[1] + TRAY_W / 2, POLE[1] - 0.04),
                       (x1 - TRAY_W / 2, rows[0] + TRAY_W / 2, rows[1] - TRAY_W / 2)):   # zum Pult + Querverbindung ueber dem Kaltgang
        tray(ya, yb, xc, False)
        hanger((ya + yb) / 2, xc, False)
    tray_obj = mb.finish("room")
    uvtools.box_project(tray_obj, 1.0)
    for f in tray_obj.data.polygons:                       # Draht glatt, Konsolen/Stangen flach
        f.use_smooth = f.material_index == zinc and len(f.vertices) == 4 and abs(f.normal.z) < 0.999 and f.area < 0.002
    return tray_obj


def uf_rows():
    """Mitte der Stromrinne unter jeder Reihe (Raum-y): unter der Bodendurchfuehrung der Racks."""
    return {"A": ROW_A_FRONT - FEED_DEPTH + 0.015, "B": ROW_B_FRONT + FEED_DEPTH - 0.015}


def tray_manifest():
    """Gitterrinnen fuers Spiel (Trunk-Wege ueber Kopf, nur Daten), glTF-Koordinaten (x, z, -y)."""
    x1 = RACK_X0 + N_PER_ROW * RACK_W + 0.45
    return {"z": round(TRAY_Z + 0.030, 4), "rows": {"A": round(-(ROW_A_FRONT - CM_DEPTH), 4), "B": round(-(ROW_B_FRONT + CM_DEPTH), 4)},
            "cross_x": round(x1 - TRAY_W / 2, 4), "pole": [POLE[0], -POLE[1]]}


def underfloor_manifest():
    """Doppelboden fuers Spiel (Plan v11), glTF (x, y hoch, z = -Raum-y): Plattenraster (anhebbare Platten),
    Stromrinnen (Zuleitungen der PDUs von der Unterverteilung), Saugheber-Halterung."""
    xs, ys = _grid()
    return {"cell": 0.6, "thick": FLOOR_THICK, "void": FLOOR_VOID, "xs": [round(v, 4) for v in xs], "zs": [round(-v, 4) for v in ys],
            "tray": {"y": UF_TRAY_Z, "w": UF_TRAY_W, "rows": {r: round(-y, 4) for r, y in uf_rows().items()}, "spine_x": UF_SPINE_X,
                     "x_end": round(RACK_X0 + N_PER_ROW * RACK_W + 0.10, 4)},
            "uv": {"x": UV_FLOOR_X, "z": -UV_LOC[1], "y_box": 0.45},
            "lifter": {"holder": [LIFTER_HOLDER[0], LIFTER_HOLDER[2], -LIFTER_HOLDER[1]]},
            "garden": {"switch": [GARDEN_SWITCH[0], GARDEN_SWITCH[2], -GARDEN_SWITCH[1]], "statue": [STATUE[0], 0.0, -STATUE[1]]}}


def _grid():
    """Plattenraster wie room.build_raised_floor (Ursprung Rackfront Reihe A)."""
    ox, oy, cell = RACK_X0, ROW_A_FRONT, 0.6
    xs = sorted({0.0, W} | {ox + k * cell for k in range(-20, 21) if 0.0 < ox + k * cell < W})
    ys = sorted({0.0, D} | {oy + k * cell for k in range(-20, 21) if 0.0 < oy + k * cell < D})
    return xs, ys


def build_underfloor():
    """Unterbau des Doppelbodens (Plan v11, sichtbar unter einer angehobenen Platte): Stuetzen mit Fuss- und Kopfplatte
    an jedem Rasterpunkt, Stromrinnen (Drahtgitter) unter jeder Reihe, Rueckgrat zur Unterverteilung, Stichrinne zum
    Kanal der Unterverteilung. Returns (stuetzen, rinnen) - zwei Assets (Plan v17: je unter 50k Dreiecke mit Bevel),
    nicht gebacken: das Spiel beleuchtet sie. Das Spiel erkennt beide am Praefix «underfloor»."""
    mb = MeshBuilder("underfloor")
    xs, ys = _grid()
    z_sub, z_head = -FLOOR_VOID, -FLOOR_THICK
    for x in xs[1:-1]:
        for y in ys[1:-1]:
            mb.box(x - 0.050, x + 0.050, y - 0.050, y + 0.050, z_sub, z_sub + 0.004, "steel_zinc")          # Fussplatte
            mb.box(x - 0.011, x + 0.011, y - 0.011, y + 0.011, z_sub + 0.004, z_head - 0.006, "steel_zinc")  # Rohr
            mb.box(x - 0.045, x + 0.045, y - 0.045, y + 0.045, z_head - 0.006, z_head, "rubber")            # Kopf (Gummiauflage)
    w, z0, z1 = 0.004, UF_TRAY_Z - 0.06, UF_TRAY_Z
    stuetzen = mb.finish("room")
    uvtools.box_project(stuetzen, 1.0)
    mb = MeshBuilder("underfloor_trays")

    def tray_x(yc, xa, xb):
        for yy in (yc - UF_TRAY_W / 2, yc, yc + UF_TRAY_W / 2):
            mb.box(xa, xb, yy - w / 2, yy + w / 2, z0, z0 + w, "steel_zinc")
        for yy in (yc - UF_TRAY_W / 2, yc + UF_TRAY_W / 2):
            mb.box(xa, xb, yy - w / 2, yy + w / 2, z1 - w, z1, "steel_zinc")
        x = xa
        while x <= xb + 1e-6:
            mb.box(x - w / 2, x + w / 2, yc - UF_TRAY_W / 2, yc + UF_TRAY_W / 2, z0, z0 + w, "steel_zinc")
            for yy in (yc - UF_TRAY_W / 2, yc + UF_TRAY_W / 2):
                mb.box(x - w / 2, x + w / 2, yy - w / 2, yy + w / 2, z0, z1, "steel_zinc")
            x += 0.15
        k = xa + 0.3
        while k < xb:                                                                         # Stuetzen auf den Rohboden
            mb.box(k - 0.006, k + 0.006, yc - 0.006, yc + 0.006, z_sub, z0, "steel_zinc")
            k += 0.6

    def tray_y(xc, ya, yb):
        for xx in (xc - UF_TRAY_W / 2, xc, xc + UF_TRAY_W / 2):
            mb.box(xx - w / 2, xx + w / 2, ya, yb, z0, z0 + w, "steel_zinc")
        for xx in (xc - UF_TRAY_W / 2, xc + UF_TRAY_W / 2):
            mb.box(xx - w / 2, xx + w / 2, ya, yb, z1 - w, z1, "steel_zinc")
        y = ya
        while y <= yb + 1e-6:
            mb.box(xc - UF_TRAY_W / 2, xc + UF_TRAY_W / 2, y - w / 2, y + w / 2, z0, z0 + w, "steel_zinc")
            for xx in (xc - UF_TRAY_W / 2, xc + UF_TRAY_W / 2):
                mb.box(xx - w / 2, xx + w / 2, y - w / 2, y + w / 2, z0, z1, "steel_zinc")
            y += 0.15

    rows = uf_rows()
    x_end = RACK_X0 + N_PER_ROW * RACK_W + 0.10
    for yc in rows.values():
        tray_x(yc, UF_SPINE_X - UF_TRAY_W / 2, x_end)
    tray_y(UF_SPINE_X, rows["A"] + UF_TRAY_W / 2, rows["B"] - UF_TRAY_W / 2)
    tray_x(UV_LOC[1], UV_FLOOR_X + 0.06, UF_SPINE_X - UF_TRAY_W / 2)                           # Stich zur Unterverteilung
    obj = mb.finish("room")
    uvtools.box_project(obj, 1.0)
    return stuetzen, obj


def build_meadow():
    """Wiese um das Gebaeude (Plan v11 R2b): grosse Flaeche bis zum Horizont (Spiel: Nebel in Himmelsfarbe), 2 cm unter dem
    Pflaster. Nicht gebacken - Sonne und Himmel des Spiels beleuchten sie (Tageslauf)."""
    mb = MeshBuilder("outside_meadow")
    r = 400.0
    for (x0, x1, y0, y1) in ((-r, r, D + 6.0, r), (-r, -6.0, -r, D + 6.0), (W + 6.0, r, -r, D + 6.0), (-6.0, W + 6.0, -r, -0.40)):
        mb.box(x0, x1, y0, y1, -0.07, -0.02, "meadow_grass", skip=("-z", "-x", "+x", "-y", "+y"))
    obj = mb.finish("room")
    uvtools.box_project(obj, 1.0)
    return obj


def _slot_empty(name, loc, yaw, props):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    e.rotation_euler = (0.0, 0.0, yaw)
    e.empty_display_size = 0.2
    for k, v in props.items():
        e[k] = v
    return e


def build_loose_tile():
    """Eine ganze Doppelbodenplatte 600 x 600 x 30 mm (HPL oben, PVC-Kante, Unterseite verzinkt) als Vorlage: das Spiel
    zeigt sie als angehobene Platte (Saugheber). Ursprung Mitte der Unterseite; liegt versteckt unter dem Rohboden."""
    mb = MeshBuilder("floor_tile_loose")
    h = 0.299
    mb.box(-h, h, -h, h, FLOOR_THICK - 0.001, FLOOR_THICK, "floor_tile_hpl", skip=("-z",))
    mb.box(-h, h, -h, h, 0.0, FLOOR_THICK - 0.001, "tile_edge_pvc", skip=("+z",))
    obj = mb.finish("room")
    uvtools.box_project(obj, 1.0)
    # Ein zusammenhaengendes Feld des HPL-Atlas.
    for face in obj.data.polygons:
        if face.normal.z > 0.9:
            for index in face.loop_indices:
                uv = obj.data.uv_layers.active.data[index].uv
                uv.x += 0.30
                uv.y += 0.30
    obj.location = (1.0, 1.0, -FLOOR_VOID - 0.20)
    return obj


def _sign_text(mb_name, text, size, loc, rot_z, mat="plastic_black"):
    """Beschriftung (Blender-Schrift, 2 mm erhaben) als eigenes Mesh, liegt in der x-z-Ebene, lesbar von -y vor Rotation."""
    cu = bpy.data.curves.new(f"{mb_name}_cu", "FONT")
    cu.body = text
    cu.align_x, cu.align_y = "CENTER", "CENTER"
    cu.size = size
    cu.extrude = 0.001
    cu.resolution_u = 3                          # kleine Schilder: wenig Kurvenpunkte (Polycount)
    ob = bpy.data.objects.new(mb_name, cu)
    bpy.context.scene.collection.objects.link(ob)
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(deps))
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    me.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
    me.transform(Matrix.Rotation(rot_z, 4, "Z"))
    me.transform(Matrix.Translation(Vector(loc)))
    me.materials.clear()
    me.materials.append(materials.get(mat))
    obj = bpy.data.objects.new(mb_name, me)
    bpy.context.scene.collection.objects.link(obj)
    obj["leyonet_kind"] = "room"
    uvtools.box_project(obj, 1.0)
    return obj


CORR_DOOR_W = 1.00                           # Rohbau-Oeffnung inkl. Zarge (wie die Serverraum-Tuer)


def _corr_door_xform(wall, pos):
    """lokal (Tuer bei x 0, Gangseite y 0, Wand bis y -0.2) -> Welt: (Drehwinkel z, Verschiebung)."""
    c = CORR
    if wall == "back":
        return 0.0, Vector((pos, c["y0"], 0.0))
    if wall == "right":                                     # Plan v14 C3: Stirnwand rechts: Gang bei -x, Ostfluegel bei +x
        return math.pi / 2, Vector((c["x1"], pos, 0.0))
    return -math.pi / 2, Vector((c["x0"], pos, 0.0))      # Stirnwand links: Gang bei +x, Buero bei -x


def build_corridor():
    """Plan v12/v13 (User 2026-12-08): Gang ueber die ganze Gebaeudebreite, begehbar. Drei Tueren (Servicedesk, Bueros,
    Besprechung) mit echter Oeffnung, Zarge und drehbarem Blatt (Ursprung im Scharnier, schwenkt vom Gang weg in den
    Buerokomplex, office_v1.glb). Schilder an der Wand neben der Tuer. Nur Innenflaechen (Lightmap).
    Returns (shell, lights, doors[list], signs[list], glasses[list])."""
    c = CORR
    x0, x1, y0, y1, hc = c["x0"], c["x1"], c["y0"], c["y1"], c["h"]
    t = 0.20
    hw, dh = CORR_DOOR_W / 2, DOOR[2]
    mb = MeshBuilder("corridor_shell")
    keep = lambda f: tuple(k for k in ("+x", "-x", "+y", "-y", "+z", "-z") if k != f)
    mb.box(x0, x1, y0, y1, -0.05, 0.0, "corridor_floor", skip=keep("+z"))
    mb.box(x0, x1, y0, y1, hc, hc + 0.05, "ceiling_paint", skip=keep("-z"))
    # Rueckwand mit Tueroeffnungen (Gangseite +y), Laibungen in der Wanddicke
    holes = sorted(pos for _, _, wall, pos in CORR_DOORS if wall == "back")
    a = x0
    for pos in holes:
        mb.box(a, pos - hw, y0 - t, y0, 0.0, hc, "corridor_paint", skip=keep("+y"))
        mb.box(pos - hw, pos + hw, y0 - t, y0, dh, hc, "corridor_paint", skip=keep("+y"))
        a = pos + hw
    mb.box(a, x1, y0 - t, y0, 0.0, hc, "corridor_paint", skip=keep("+y"))
    # Stirnwand links mit Oeffnung (Gangseite +x)
    lpos = [pos for _, _, wall, pos in CORR_DOORS if wall == "left"]
    b = y0
    for pos in sorted(lpos):
        mb.box(x0 - t, x0, b, pos - hw, 0.0, hc, "corridor_paint", skip=keep("+x"))
        mb.box(x0 - t, x0, pos - hw, pos + hw, dh, hc, "corridor_paint", skip=keep("+x"))
        b = pos + hw
    mb.box(x0 - t, x0, b, y1, 0.0, hc, "corridor_paint", skip=keep("+x"))
    # Stirnwand rechts mit Oeffnung zum Ostfluegel (Plan v14 C3, Gangseite -x)
    rpos = [pos for _, _, wall, pos in CORR_DOORS if wall == "right"]
    b = y0
    for pos in sorted(rpos):
        mb.box(x1, x1 + t, b, pos - hw, 0.0, hc, "corridor_paint", skip=keep("-x"))
        mb.box(x1, x1 + t, pos - hw, pos + hw, dh, hc, "corridor_paint", skip=keep("-x"))
        b = pos + hw
    mb.box(x1, x1 + t, b, y1, 0.0, hc, "corridor_paint", skip=keep("-x"))
    d0, d1, ddh = DOOR                                                                   # Serverraum-Wand, Gangseite
    yw = y1
    mb.box(x0, d0, yw, yw + 0.001, 0.0, hc, "corridor_paint", skip=keep("-y"))
    mb.box(d1, x1, yw, yw + 0.001, 0.0, hc, "corridor_paint", skip=keep("-y"))
    mb.box(d0, d1, yw, yw + 0.001, ddh, hc, "corridor_paint", skip=keep("-y"))
    # Sockelleisten (8 cm), an den Tueren unterbrochen
    for a0, a1 in ((x0, d0 - 0.05), (d1 + 0.05, x1)):
        mb.box(a0, a1, yw - 0.010, yw, 0.0, 0.08, "tile_edge_pvc", skip=("+y", "-z"))
    a = x0
    for pos in holes + [None]:
        e = (pos - hw - 0.05) if pos is not None else x1
        if e > a:
            mb.box(a, e, y0, y0 + 0.010, 0.0, 0.08, "tile_edge_pvc", skip=("-y", "-z"))
        if pos is not None:
            a = pos + hw + 0.05
    b = y0
    for pos in sorted(lpos) + [None]:
        e = (pos - hw - 0.05) if pos is not None else y1
        if e > b:
            mb.box(x0, x0 + 0.010, b, e, 0.0, 0.08, "tile_edge_pvc", skip=("-x", "-z"))
        if pos is not None:
            b = pos + hw + 0.05
    b = y0
    for pos in sorted(rpos) + [None]:
        e = (pos - hw - 0.05) if pos is not None else y1
        if e > b:
            mb.box(x1 - 0.010, x1, b, e, 0.0, 0.08, "tile_edge_pvc", skip=("+x", "-z"))
        if pos is not None:
            b = pos + hw + 0.05
    shell = mb.finish("room")
    uvtools.box_project(shell, 1.0)
    # Deckenleuchten: Panels 1.2 x 0.3 m laengs, mittig
    lb = MeshBuilder("corridor_lights")
    ym = (y0 + y1) / 2
    for xc in (1.2, 3.4, 5.6, 7.4):
        lb.box(xc - 0.60, xc + 0.60, ym - 0.15, ym + 0.15, hc - 0.030, hc, "brushed_steel", skip=("+z",))
        lb.box(xc - 0.585, xc + 0.585, ym - 0.135, ym + 0.135, hc - 0.034, hc - 0.030, "led_diffuser", skip=("+z",))
    lights = lb.finish("room")
    uvtools.box_project_aligned(lights, 1.0)
    doors, signs, glasses = [], [], []
    for name, label, wall, pos in CORR_DOORS:
        frame, leaf, glass = room.build_door(x0=-hw, x1=hw, height=dh, split=True, name=name, style="office")  # Plan v17 M
        rz, off = _corr_door_xform(wall, pos)
        R = Matrix.Rotation(rz, 4, "Z")
        for o in (frame, leaf, glass):
            o.location = (R @ Vector(o.location)) + off
            o.rotation_euler = (0.0, 0.0, rz)
            if o is not leaf:                          # Blatt behaelt die Furnier-UVs aus build_door (Maserung senkrecht)
                uvtools.box_project(o, 1.0)
        doors += [frame, leaf]
        glasses.append(glass)
        # Schild an der Wand rechts neben der Tuer (vom Gang aus), 30 x 12 cm
        sb = MeshBuilder(f"{name}_plate")
        sb.box(hw + 0.12, hw + 0.42, 0.0, 0.006, 1.50, 1.62, "label_white", skip=("-y",))
        plate = sb.finish("room")
        uvtools.box_project(plate, 1.0)
        plate.location, plate.rotation_euler = off, (0.0, 0.0, rz)
        signs.append(plate)
        txt = _sign_text(f"{name}_sign", label, 0.055, (hw + 0.27, 0.0065, 1.56), math.pi)
        txt.location, txt.rotation_euler = off, (0.0, 0.0, rz)
        signs.append(txt)
    return shell, lights, doors, signs, glasses


def corridor_manifest():
    """Fuer das Spiel (glTF: z = -y): begehbare Flaeche, Tuer Serverraum (Scharnier, Oeffnungswinkel), Buero-Tueren."""
    c = CORR
    lx0 = DOOR[0] + 0.05 + 0.005
    return {"x0": c["x0"], "x1": c["x1"], "z0": -c["y1"], "z1": -c["y0"], "h": c["h"],
            "door": {"x0": DOOR[0], "x1": DOOR[1], "hinge": [lx0, 0.065], "open": DOOR_OPEN},
            "doors": [_corr_door_manifest(n, l, w, p) for n, l, w, p in CORR_DOORS]}


def _corr_door_manifest(name, label, wall, pos):
    """Tuer im Gang fuer das Spiel (glTF z = -y): Scharnier, Oeffnung, Winkel (schwenkt in den Buerokomplex)."""
    rz, off = _corr_door_xform(wall, pos)
    R = Matrix.Rotation(rz, 4, "Z")
    hinge = R @ Vector((-CORR_DOOR_W / 2 + 0.055, -0.065, 0.0)) + off
    a = R @ Vector((-CORR_DOOR_W / 2, 0.0, 0.0)) + off
    b = R @ Vector((CORR_DOOR_W / 2, -0.20, 0.0)) + off
    return {"node": name, "label": label, "wall": wall, "hinge": [round(hinge.x, 4), round(-hinge.y, 4)], "open": DOOR_OPEN,
            "box": [round(min(a.x, b.x), 4), round(max(a.x, b.x), 4), round(min(-a.y, -b.y), 4), round(max(-a.y, -b.y), 4)]}


def build_room_v3(hd=False):
    """Kompletter leerer Raum. Returns dict mit groups (Bake), unbaked, slots, parts."""
    from . import rz_finish
    rz_finish.install(hd, paving=False)
    shell = build_shell()
    tiles, perf, sub = room.build_raised_floor(
        w=W, d=D, origin=(RACK_X0, ROW_A_FRONT), thick=FLOOR_THICK, void=FLOOR_VOID,
        perforated=((RACK_X0, RACK_X0 + N_PER_ROW * RACK_W), (ROW_A_FRONT, ROW_B_FRONT)),
        worn=((5.4, W), (0.0, 4.0)), rz=True, hd=hd)
    door_frame, door, door_glass = room.build_door(x0=DOOR[0], x1=DOOR[1], height=DOOR[2], split=True)
    corr_shell, corr_lights, corr_doors, corr_signs, corr_glass = build_corridor()
    # Freiraum an den Aufhaengungen der Gittertrassen. Die sechs Namen bleiben gleich.
    leds = [rz_finish.aisle_light(f"led_band_{2*i+k+1}", a, b, y, H)
            for i, y in enumerate(LED_Y) for k, (a, b) in enumerate(((0.38, 4.05), (4.56, 7.62)))]
    frame, glass = build_glass_front()
    paving, sky = build_outside(hd)
    marks, grommets = build_markings()
    trays = build_cable_trays()
    # Plan v11: Strom kommt aus dem Doppelboden (Unterverteilung + Stromrinnen), keine Abgangskaesten an der Decke mehr
    under, under_trays = build_underfloor()
    uv_box = props.build_subdistribution((UV_LOC[0], UV_LOC[1], 0.0))
    holder = props.build_lifter_holder(LIFTER_HOLDER)
    holder.rotation_euler = (0.0, 0.0, math.pi / 2)    # Blick -x (rechte Wand)
    lifter = props.build_tile_lifter("tile_lifter")
    lifter.location = (LIFTER_HOLDER[0] - 0.075, LIFTER_HOLDER[1], LIFTER_HOLDER[2] + 0.052 - 0.130)   # Griff liegt auf den Haken, Naepfe unten
    lifter.rotation_euler = (0.0, 0.0, math.pi / 2)
    loose = build_loose_tile()
    meadow = build_meadow()
    letters, statue_base = props.build_letter_statue("vonam.ch", loc=(STATUE[0], STATUE[1], 0.0))
    # Easter Egg: Schalter fuer die Leuchtbuchstaben an der linken Wand bei der Glasfront (Blick +x)
    garden_switch = props.build_light_switch(loc=GARDEN_SWITCH, name="light_switch_garden")
    garden_switch.rotation_euler = (0.0, 0.0, -math.pi / 2)
    extinguisher = props.build_fire_extinguisher(loc=(W, 1.10, 0.0))   # rechte Wand, beim Tisch-Bereich; Wandplatte an der Wand (Plan v17 Q2: schwebte 15 mm)
    exit_sign = props.build_exit_sign(loc=((DOOR[0] + DOOR[1]) / 2, 0.0, DOOR[2] + 0.20))
    # Plan v4: Wandbildschirm (Netzplan) an der rechten Wand, Lichtschalter innen neben der Tuer
    display, screen = props.build_wall_display(loc=(W, 3.0, 1.60))
    switch = props.build_light_switch(loc=(DOOR[1] + 0.22, 0.0, 1.10))
    # Plan v17 Q4: Gang-Schalter auf der Gangseite derselben Wand, links der Tuer (rechts sitzt der Badge-Leser)
    switch_gang = props.build_light_switch(loc=(DOOR[0] - 0.22, CORR["y1"], 1.10), name="light_switch_gang", facing="-y")
    hydrant = details.mount(details.build_hydrant_cabinet("corridor_hydrant"), (3.4, CORR["y1"], 0.0), "-y")   # Plan v17 Q5
    pole = props.build_service_pole(POLE, z0=furniture.DESK_H, z1=H)
    sprinklers = [props.build_sprinkler(x, 0.15, D - 0.15, z_ceiling=H, name=f"sprinkler_{i + 1}") for i, x in enumerate((2.80, 5.60))]
    desk = buero_moebel.build_office_desk("desk_1", length=DESK["length"], depth=DESK["depth"], wall=1)   # Plan v17 M
    desk.location = (DESK["x"], DESK["y"], 0.0)
    desk.rotation_euler = (0.0, 0.0, math.pi / 2)      # Laenge entlang x
    chair = buero_moebel.build_office_chair("chair_1", mesh_sheet=True)
    chair.location = (CHAIR[0], CHAIR[1], 0.0)          # Blick +y zum Tisch / zur Glasfront
    bpy.context.view_layer.update()

    uvtools.box_project(door, 1.0)
    uvtools.box_project(door_frame, 1.0)
    for o in (*leds, frame):
        uvtools.box_project_aligned(o, 1.0)
    for o in (door_glass, glass, marks, grommets, exit_sign):
        uvtools.box_project(o, 1.0)
    parts = [*shell.values(), tiles, perf, sub, door, door_frame, corr_shell, corr_lights, *corr_doors, *leds, frame, marks, grommets, door_glass, glass, paving,
             exit_sign]
    for o in parts:
        if o == paving:
            # Keine Zusatzsegmente an Kies und Rundrohren.
            room.bevel(o, width=0.001, segments=2, angle=1.45)
        elif hd and o == perf:
            # Die schraege Lochkante bildet selbst die Fase. Nur den Aussenrand abrunden.
            room.bevel(o, width=0.0015, angle=1.4)
        else:
            room.bevel(o)
    for o in (display, switch, switch_gang, hydrant, pole, under, under_trays, uv_box, holder, lifter, garden_switch, *[x for x in corr_signs if x.name.endswith("_plate")]):       # Detailteile: 0.5 mm / 2 Segmente
        room.bevel(o, width=0.0005, segments=2)
    room.bevel(trays, width=0.0005, segments=2, angle=TRAY_BEVEL_ANGLE)    # Rundraht ohne Fase, Konsolen/Stangen mit
    for o in (loose, statue_base):
        room.bevel(o)

    slots = []
    for idx, row, cx, yf, yaw in rack_slots():
        slots.append(_slot_empty(f"slot_rack_{idx}", (cx, yf, 0.0), yaw,
                                 {"leyonet_slot": "rack", "leyonet_slot_index": idx, "leyonet_row": row}))
    top_z = desk["leyonet_desk_top"]
    for k, x in enumerate(NB_X):
        slots.append(_slot_empty(f"slot_nb_{k + 1}", (x, DESK["y"] - 0.18, top_z), 0.0,
                                 {"leyonet_slot": "notebook", "leyonet_slot_index": k + 1}))
    # Plan v4 D: feste Plaetze auf dem Pult - das Spiel stellt die Bausatz-Vorlage selbst hin (nicht ausbaubar)
    for name, tpl, (x, y) in (("slot_fix_bench", "kit_bench", BENCH), ("slot_fix_outlet", "kit_table_outlet", DESK_OUTLET),
                              ("slot_fix_strip", "kit_desk_strip", DESK_STRIP)):
        slots.append(_slot_empty(name, (x, y, top_z), 0.0, {"leyonet_slot": "fixed", "leyonet_slot_index": 1, "leyonet_vorlage": tpl}))
    furn = [o for root in (desk, chair) for o in room._descendants(root)]
    groups = {
        "room": [*shell.values(), tiles, perf, sub, door, door_frame, *leds, frame, marks, grommets],
        "corridor": [corr_shell, corr_lights, *corr_doors, *corr_signs],   # Plan v12: eigene Lightmap
        "desk_1": [o for o in furn if o.type == "MESH"],
        "props": [trays, extinguisher, exit_sign, display, switch, switch_gang, hydrant, pole, *sprinklers, uv_box, holder, garden_switch],   # Ref-Vergleich: Trassen + Alltagsobjekte
    }
    # Plan v11: aussen (Tageslauf) und unter dem Boden beleuchtet das Spiel selbst; Saugheber und lose Platte bewegt es
    unbaked = [door_glass, *corr_glass, glass, sky, screen, *slots, *[o for o in furn if o.type == "EMPTY"],
               paving, meadow, letters, statue_base, under, under_trays, lifter, loose]
    return {"groups": groups, "unbaked": unbaked, "underfloor": underfloor_manifest(), "corridor": corridor_manifest(), "slots": slots, "parts": parts, "shell": shell,
            "desk": desk, "chair": chair, "sky": sky}
