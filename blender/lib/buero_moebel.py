"""Plan v17 M (User 2026-12-22): moderne Bueromoebel, fotorealistisch, alle im selben Stil - weisse Platten mit runder
Kante, mattschwarzer pulverbeschichteter Stahl, Eiche. Ersetzt die Kloetze in office_v1/office_ext; Namen und
Spiel-Eigenschaften (desk_<ws>_top mit leyonet_desk_top, chair mit leyonet_chair und <name>_sit, Regal-/Thekennamen)
bleiben gleich, damit Kollider, Kabelauflage und Slots unveraendert funktionieren.

Bevel: Moebel 2 mm / 3 Segmente (wie furniture.build_desk), Rohre und Kleinteile 0.5 mm / 2.
"""
import math

import bpy

from . import uvtools
from .devices import MeshBuilder
from .furniture import DESK_H, SEAT_H, _bevel, _circle, _obox, _prism, _rr
from .props import catmull_rom, tube

TOP_T = 0.025          # Plattenstaerke
STEEL = "steel_black"
WHITE = "desk_white"
OAK = "shelf_oak"


def _finish(mb, collection=None, bevel=(0.002, 3), angle=None):
    obj = mb.finish("furniture", collection=collection)
    uvtools.box_project(obj, 1.0)
    if bevel:
        m = _bevel(obj, *bevel)
        if angle:                                   # runde Teile (Rohre, Rollen) nicht fasen: nur echte Kanten
            m.angle_limit = math.radians(angle)
    return obj


# ---------------------------------------------------------------- Tisch
def build_office_desk(name="desk_1", length=1.6, depth=0.8, height=DESK_H, wall=-1, collection=None, cable=False):
    """Schreibtisch mit weisser Platte (Ecken R 20 mm, Kante gerundet) auf mattschwarzem C-Fuss-Gestell:
    je Seite Bodenkufe ueber die ganze Tiefe mit Stellfuessen, Saeule an der Wandseite, Ausleger unter der Platte;
    Traverse zwischen den Saeulen, Kabelwanne unter der hinteren Kante. wall = Seite der Saeulen in lokal x
    (-1/+1); 0 = Saeule mittig (T-Fuss, Besprechungstisch). Laenge entlang y, Ursprung Boden unter Plattenmitte.
    -> Platte `<name>_top` (leyonet_desk_top), Gestell `<name>_frame` als Kind."""
    top = MeshBuilder(f"{name}_top")
    _prism(top, _rr(-depth / 2, depth / 2, -length / 2, length / 2, 0.02, 4), height - TOP_T, height, WHITE)
    top_obj = top.finish("furniture", collection=collection)
    uvtools.box_project(top_obj, 1.0)
    _bevel(top_obj, 0.004, 4)                                  # runde, griffige Kante
    fr = MeshBuilder(f"{name}_frame")
    zt = height - TOP_T                                        # Unterkante Platte
    px = wall * (depth / 2 - 0.11)                             # Saeulenachse
    ys = [-(length / 2 - 0.09), length / 2 - 0.09]
    for y in ys:
        fr.box(-depth / 2 + 0.035, depth / 2 - 0.035, y - 0.03, y + 0.03, 0.012, 0.042, STEEL)                # Kufe
        for x in (-depth / 2 + 0.06, depth / 2 - 0.06):
            _prism(fr, _circle(x, y, 0.014, 10), 0.0, 0.012, "plastic_black")                                 # Stellfuss
        fr.box(px - 0.035, px + 0.035, y - 0.03, y + 0.03, 0.042, zt - 0.035, STEEL)                          # Saeule 70 x 60
        fr.box(-depth / 2 + 0.06, depth / 2 - 0.06, y - 0.025, y + 0.025, zt - 0.035, zt - 0.001, STEEL)      # Ausleger
    fr.box(px - 0.02, px + 0.02, ys[0] + 0.03, ys[1] - 0.03, zt - 0.115, zt - 0.075, STEEL)                   # Traverse
    if wall:                                                   # Kabelwanne (Lochblech) unter der Wandkante
        x0, x1 = sorted((wall * (depth / 2 - 0.04), wall * (depth / 2 - 0.20)))
        y0, y1 = ys[0] + 0.05, ys[1] - 0.05
        fr.box(x0, x1, y0, y1, zt - 0.150, zt - 0.146, STEEL)
        for xe in (x0, x1 - 0.003):
            fr.box(xe, xe + 0.003, y0, y1, zt - 0.150, zt - 0.070, STEEL)
        if cable:
            # Eine lose Schlaufe zwischen Kabelwanne und Plattenunterseite.
            x = wall * (depth/2 - 0.22)
            path = [(x, y0+0.06, zt-0.003), (x, y0+0.09, zt-0.14),
                    (x, y0+0.22, zt-0.212), (x, y0+0.36, zt-0.16),
                    (x, y0+0.40, zt-0.046), (x+wall*0.045, y0+0.44, zt-0.045),
                    (x+wall*0.048, y0+0.47, zt-0.143)]
            tube(fr.bm, catmull_rom(path, samples_per_m=24), 0.003, fr._mi("plastic_black"), sides=8)
    fr_obj = _finish(fr, collection, (0.0015, 3))
    fr_obj.parent = top_obj
    top_obj["leyonet_desk_top"] = height
    return top_obj


# ---------------------------------------------------------------- Buerostuhl
def build_office_chair(name="chair_1", collection=None, mesh_sheet=False, woven=False):
    """Buerostuhl mit Netzruecken: Fuenfstern aus poliertem Aluminium, Doppelrollen, Gasfeder, Synchronmechanik,
    Sitz gepolstert (Stoff anthrazit), Rueckenrahmen schwarz mit Netzbespannung und Lordosenstuetze, 3D-Armlehnen.
    Nutzer blickt nach +Y (Lehne bei -Y), Ursprung Boden unter Sitzmitte. Kind-Empty `<name>_sit` (leyonet_sit)."""
    base = MeshBuilder(f"{name}_base")
    for k in range(5):
        a = math.pi / 2 + k * 2 * math.pi / 5
        _obox(base, 0.0, 0.0, a, 0.03, 0.30, 0.040, 0.075, 0.098, "brushed_steel")          # Fussarm Alu
        _obox(base, 0.0, 0.0, a, 0.03, 0.29, 0.026, 0.098, 0.104, "brushed_steel")          # Rippe oben
        ex, ey = 0.295 * math.cos(a), 0.295 * math.sin(a)
        for s in (-1, 1):                                                                    # Doppelrolle
            ox, oy = -math.sin(a) * 0.014 * s, math.cos(a) * 0.014 * s
            _prism(base, _circle(ey + oy, 0.025, 0.025, 8), ex + ox - 0.007, ex + ox + 0.007, "plastic_black", axis="x")
        _prism(base, _circle(ex, ey, 0.016, 8), 0.045, 0.078, "plastic_black")             # Rollengehaeuse
    _prism(base, _circle(0.0, 0.0, 0.045, 20), 0.070, 0.110, "brushed_steel")              # Nabe
    _prism(base, _circle(0.0, 0.0, 0.028, 20), 0.110, 0.300, "plastic_black")              # Teleskophuelle
    _prism(base, _circle(0.0, 0.0, 0.017, 16), 0.300, 0.390, "steel_zinc")                 # Gasfeder
    _prism(base, _rr(-0.11, 0.11, -0.13, 0.09, 0.02, 3), 0.390, 0.425, "plastic_black")    # Mechanik
    base.box(0.10, 0.19, 0.02, 0.035, 0.400, 0.410, "plastic_black")                        # Hebel
    _prism(base, _circle(0.195, 0.027, 0.011, 10), 0.394, 0.416, "plastic_black")
    for sx in (-1, 1):                                                                        # Armlehnen
        base.box(sx * 0.235 - 0.015, sx * 0.235 + 0.015, -0.10, -0.05, 0.405, 0.650, "plastic_black")
        base.box(sx * 0.19, sx * 0.25, -0.11, -0.04, 0.400, 0.418, "plastic_black")
        _prism(base, _rr(sx * 0.235 - 0.04, sx * 0.235 + 0.04, -0.17, 0.10, 0.03, 4), 0.650, 0.675, "plastic_black")
    base.box(-0.035, 0.035, -0.27, -0.12, 0.402, 0.425, "plastic_black")                    # Lehnentraeger
    base.box(-0.035, 0.035, -0.29, -0.255, 0.402, 0.497, "plastic_black")                 # endet unter der Rahmenleiste (Plan v17 Q2)
    base_obj = _finish(base, collection, (0.0015, 2), angle=50)

    seat = MeshBuilder(f"{name}_seat")
    _prism(seat, _rr(-0.24, 0.24, -0.22, 0.24, 0.06, 5), 0.425, 0.440, "plastic_black")
    _prism(seat, _rr(-0.245, 0.245, -0.225, 0.245, 0.075, 6), 0.440, SEAT_H, "chair_fabric")
    _prism(seat, _rr(-0.235, 0.235, 0.20, 0.25, 0.02, 3), 0.445, SEAT_H + 0.008, "chair_fabric")  # Wasserfallkante
    seat_obj = _finish(seat, collection)

    back = MeshBuilder(f"{name}_back")
    w, h, fw = 0.235, 0.60, 0.028                         # halbe Breite, Hoehe, Rahmenbreite
    for x0, x1, z0, z1 in ((-w, -w + fw, 0.0, h), (w - fw, w, 0.0, h), (-w, w, 0.0, fw), (-w, w, h - fw, h)):
        back.box(x0, x1, -0.018, 0.012, z0, z1, "plastic_black")                         # Rahmen
    if woven:
        # HD: zwei Hoehen fuer Kette und Schuss, unterhalb der Lordosenstuetze.
        for i in range(83):
            x = -w+fw + (i+0.5)*(2*w-2*fw)/83
            back.quad_front(x-0.0008, x+0.0008, fw, h-fw, 0.001, "chair_mesh")
        for i in range(152):
            z = fw + (i+0.5)*(h-2*fw)/152
            back.quad_front(-w+fw, w-fw, z-0.0006, z+0.0006, 0.0003, "chair_mesh")
    elif mesh_sheet:
        back.quad_front(-w + fw, w - fw, fw, h - fw, 0.001, "chair_mesh")
    else:
        back.box(-w + fw, w - fw, -0.004, 0.002, fw, h - fw, "chair_mesh")
    _prism(back, _rr(-0.17, 0.17, 0.10, 0.20, 0.04, 4), 0.002, 0.020, "plastic_black", axis="y")  # Lordose
    back_obj = _finish(back, collection)
    back_obj.location = (0.0, -0.285, 0.50)
    back_obj.rotation_euler = (math.radians(-9), 0.0, 0.0)

    for o in (seat_obj, back_obj):
        o.parent = base_obj
    sit = bpy.data.objects.new(f"{name}_sit", None)
    base_obj.users_collection[0].objects.link(sit)
    sit.parent = base_obj
    sit.location = (0.0, 0.0, SEAT_H)
    sit["leyonet_sit"] = 1
    base_obj["leyonet_chair"] = 1
    return base_obj


# ---------------------------------------------------------------- Freischwinger (Besprechung)
def build_cantilever_chair(name="meeting_chair_1", collection=None):
    """Freischwinger aus verchromtem Stahlrohr (D 22 mm, gebogen, CatmullRom), Sitz- und Rueckenschale gepolstert.
    Blick +Y, Ursprung Boden unter Sitzmitte. Gleicher Grundriss wie der alte Besprechungsstuhl (Kollider)."""
    mb = MeshBuilder(name)
    r = 0.011
    for sx in (-1, 1):
        x = sx * 0.215
        pts = [(x, -0.22, 0.86), (x, -0.235, 0.62), (x, -0.215, 0.45), (x, 0.05, 0.43), (x, 0.20, 0.42), (x, 0.245, 0.36),
               (x, 0.26, 0.12), (x, 0.25, 0.025), (x, 0.17, r), (x, -0.10, r), (x, -0.23, r)]
        tube(mb.bm, catmull_rom(pts, samples_per_m=16), r, mb._mi("steel_chrome"), sides=8)
        _prism(mb, _circle(-0.235, r, r * 0.95, 10), x - r, x + r, "plastic_black", axis="x")   # Kappe hinten
    mb.box(-0.215, 0.215, -0.235, -0.225, r - 0.004, r + 0.004, "steel_chrome")               # Querstrebe am Boden
    _prism(mb, _rr(-0.235, 0.235, -0.21, 0.235, 0.05, 5), 0.445, 0.455, "plastic_black")
    _prism(mb, _rr(-0.235, 0.235, -0.21, 0.235, 0.06, 5), 0.455, 0.50, "chair_fabric")
    _prism(mb, _rr(-0.235, 0.235, 0.56, 0.86, 0.05, 5), -0.262, -0.250, "plastic_black", axis="y")
    _prism(mb, _rr(-0.225, 0.225, 0.57, 0.85, 0.05, 5), -0.250, -0.222, "chair_fabric", axis="y")
    obj = mb.finish("furniture", collection=collection)
    uvtools.box_project(obj, 1.0)
    for p in obj.data.polygons:
        p.use_smooth = True
    _bevel(obj, 0.0015, 2).angle_limit = math.radians(50)
    return obj


# ---------------------------------------------------------------- Regal, Sideboard, Theke
def build_shelf(name, x0, x1, y0, y1, levels=(0.02, 0.45, 0.90, 1.35, 1.80), collection=None):
    """Regal: Rahmen aus mattschwarzem Stahl (Vierkant 30 mm), Boeden Eiche 25 mm, Kreuzverband hinten."""
    mb = MeshBuilder(name)
    h = levels[-1] + 0.05
    t = 0.03
    for x in (x0, x1 - t):
        for y in (y0, y1 - t):
            mb.box(x, x + t, y, y + t, 0.0, h, STEEL)
    long_y = (y1 - y0) >= (x1 - x0)
    for z in levels:
        mb.box(x0 + 0.004, x1 - 0.004, y0 + 0.004, y1 - 0.004, z, z + 0.025, OAK)
        if long_y:
            for x in (x0, x1 - t):
                mb.box(x, x + t, y0 + t, y1 - t, z - 0.02, z, STEEL)
        else:
            for y in (y0, y1 - t):
                mb.box(x0 + t, x1 - t, y, y + t, z - 0.02, z, STEEL)
    # Kreuzverband (Flachstahl) an der Rueckseite: lange Seite an der Wand, schraeg als duenne Prismen
    bx = x0 if long_y else None
    for a, b in ((0, 1), (1, 0)):
        if long_y:
            p0 = (y0 + t + a * (y1 - y0 - 2 * t), 0.05)
            p1 = (y0 + t + b * (y1 - y0 - 2 * t), h - 0.05)
            dy, dz = p1[0] - p0[0], p1[1] - p0[1]
            L = math.hypot(dy, dz)
            nx, nz = -dz / L * 0.008, dy / L * 0.008
            _prism(mb, [(p0[0] - nx, p0[1] - nz), (p1[0] - nx, p1[1] - nz), (p1[0] + nx, p1[1] + nz), (p0[0] + nx, p0[1] + nz)],
                   bx + 0.002, bx + 0.006, STEEL, axis="x")
    obj = _finish(mb, collection)
    return obj


def build_sideboard(name, x0, x1, y0, y1, height=0.72, front="-y", collection=None):
    """Sideboard: Korpus weiss, Sockel schwarz zurueckgesetzt, Fronten mit 3 mm Fugen und schwarzen Griffleisten oben,
    Abdeckplatte weiss (Kante gerundet). front = Seite der Tueren."""
    mb = MeshBuilder(name)
    s = 1 if front[0] == "+" else -1
    along_x = front[1] == "y"
    inset = 0.03
    if along_x:
        fy = y1 if s > 0 else y0
        mb.box(x0 + inset, x1 - inset, y0 + inset, y1 - inset, 0.0, 0.06, STEEL)                    # Sockel
        mb.box(x0, x1, y0 + (0.02 if s < 0 else 0), y1 - (0.02 if s > 0 else 0), 0.06, height - 0.025, WHITE)
        n = max(2, round((x1 - x0) / 0.45))
        wd = (x1 - x0) / n
        for k in range(n):
            a, b = x0 + k * wd + 0.0015, x0 + (k + 1) * wd - 0.0015
            yy = (fy - 0.02, fy) if s > 0 else (fy, fy + 0.02)
            mb.box(a, b, yy[0], yy[1], 0.063, height - 0.045, WHITE)                                   # Tuer
            mb.box(a + 0.02, b - 0.02, *(sorted((fy + s * 0.0015, fy - s * 0.004))), height - 0.062, height - 0.047, STEEL)  # Griffleiste (2 mm unter Tuerkante, Plan v17 Q2)
        mb.box(x0 - 0.005, x1 + 0.005, y0 - (0.005 if s < 0 else 0), y1 + (0.005 if s > 0 else 0), height - 0.025, height, WHITE)
    obj = _finish(mb, collection)
    return obj


def build_reception(name="reception_counter", collection=None):
    """Empfangstheke (wie office_ext, gleicher Grundriss): Front und Seiten weiss mit Eichen-Abdeckung als Besucherablage,
    Sockel schwarz, Arbeitsflaeche innen weiss auf 0.73 m."""
    mb = MeshBuilder(name)
    mb.box(14.04, 15.96, -4.41, -4.09, 0.0, 0.06, STEEL)
    mb.box(14.0, 16.0, -4.45, -4.05, 0.06, 1.02, WHITE)
    for x in (14.66, 15.33):                                                                      # Fugen der Frontplatten
        mb.box(x - 0.0015, x + 0.0015, -4.051, -4.049, 0.07, 1.01, STEEL)
    mb.box(13.96, 16.04, -4.49, -4.01, 1.02, 1.05, OAK)
    mb.box(14.0, 16.0, -4.85, -4.45, 0.70, 0.73, WHITE)
    for x in (14.05, 15.95):
        mb.box(x - 0.02, x + 0.02, -4.82, -4.48, 0.0, 0.70, STEEL)
    obj = _finish(mb, collection)
    obj["leyonet_desk_top"] = 0.73
    return obj
