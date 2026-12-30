"""Plan v17 Q5: Details je Raum - Heizkoerper, Raffstoren, Whiteboard, Garderobe, Wasserloeschposten.

Alle Teile werden lokal gebaut: x entlang der Wand (Mitte 0), y in den Raum (0 = Wandflaeche), z nach oben (0 = Boden).
mount() setzt sie an eine Wand (Blickrichtung wie props.SWITCH_YAW). Bevel macht der Aufrufer (Detailteil 0.5 mm / 2)."""
import math

import bmesh
from mathutils import Matrix

from . import uvtools
from .devices import MeshBuilder
from .props import SWITCH_YAW


def mount(obj, wall_point, facing):
    """wall_point = (x, y, z) auf der Wandflaeche, facing = Blick in den Raum (+x/-x/+y/-y)."""
    obj.location = wall_point
    obj.rotation_euler = (0.0, 0.0, SWITCH_YAW[facing])
    return obj


def _cyl_z(mb, cx, cy, r, z0, z1, mat, seg=12):
    """senkrechter Zylinder mit Deckeln (bmesh-Kegel mit gleichen Radien)"""
    mi = mb._mi(mat)
    res = bmesh.ops.create_cone(mb.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=z1 - z0,
                                matrix=Matrix.Translation((cx, cy, (z0 + z1) / 2)))
    faces = {f for v in res["verts"] for f in v.link_faces}
    for f in faces:
        f.material_index = mi
    return faces


def _cyl_x(mb, x0, x1, cy, cz, r, mat, seg=10):
    """liegender Zylinder entlang x (Stifte auf der Ablage)"""
    mi = mb._mi(mat)
    m = Matrix.Translation(((x0 + x1) / 2, cy, cz)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    res = bmesh.ops.create_cone(mb.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=x1 - x0, matrix=m)
    for f in {f for v in res["verts"] for f in v.link_faces}:
        f.material_index = mi


def _stroke(mb, xa, za, xb, zb, y0, y1, t, mat):
    """Strich von (xa, za) nach (xb, zb) in der Ebene y0..y1, Breite 2t (gedrehtes Prisma)"""
    mi = mb._mi(mat)
    L = math.hypot(xb - xa, zb - za)
    ux, uz = (xb - xa) / L, (zb - za) / L
    px, pz = -uz * t, ux * t
    pts = [(xa + px, za + pz), (xb + px, zb + pz), (xb - px, zb - pz), (xa - px, za - pz)]
    lo = [mb.bm.verts.new((x, y0, z)) for x, z in pts]
    hi = [mb.bm.verts.new((x, y1, z)) for x, z in pts]
    faces = [mb.bm.faces.new(hi), mb.bm.faces.new(lo[::-1])]
    for i in range(4):
        j = (i + 1) % 4
        faces.append(mb.bm.faces.new((lo[i], lo[j], hi[j], hi[i])))
    cen = sum((v.co for v in lo + hi), lo[0].co * 0) / 8
    for fc in faces:                                  # Normalen ausdruecklich nach aussen
        fc.material_index = mi
        fc.normal_update()
        if fc.normal.dot(fc.calc_center_median() - cen) < 0:
            fc.normal_flip()


def _finish(mb, kind="furniture"):
    obj = mb.finish(kind)
    uvtools.box_project(obj, 1.0)
    return obj


# ---------------------------------------------------------------------------------------------------------------------
def build_radiator(name, length, z0=0.14, height=0.50, gap=0.040, valve="+x"):
    """Kompakt-Heizkoerper Typ 22 (zwei Platten, Konvektorblech dazwischen, Abdeckgitter oben, Seitenblenden),
    profilierte Front (senkrechte Sicken alle 50 mm), Thermostatkopf an einem Ende, zwei Anschlussrohre zum Boden
    mit Rosetten. Abstand zur Wand `gap` (verdeckte Konsolen)."""
    mb = MeshBuilder(name)
    L, z1 = length / 2, z0 + height
    yb, yf = gap, gap + 0.100                                  # Rueckplatte .. Frontplatte (Bautiefe 100 mm)
    M = "radiator_white"
    mb.box(-L, L, yb, yb + 0.012, z0, z1, M)                                        # Rueckplatte
    mb.box(-L, L, yf - 0.012, yf, z0, z1, M)                                        # Frontplatte
    n = int(length / 0.05)
    for i in range(n):                                                             # Sicken (Profil der Front)
        x = -L + (i + 0.5) * length / n
        mb.box(x - 0.011, x + 0.011, yf, yf + 0.0025, z0 + 0.025, z1 - 0.025, M)
    mb.box(-L - 0.004, -L, yb, yf, z0, z1, M)                                       # Seitenblenden
    mb.box(L, L + 0.004, yb, yf, z0, z1, M)
    for k in range(6):                                                             # Abdeckgitter: Laengsstaebe
        ya = yb + 0.012 + 0.002 + k * 0.0125
        mb.box(-L, L, ya, ya + 0.008, z1 - 0.004, z1, M)
    mb.box(-L, L, yb + 0.012, yf - 0.012, z0 + 0.010, z0 + 0.012, "steel_black")    # Konvektorblech unten (sieht man von oben)
    # Thermostat: Ventilkoerper auf der Seite `valve`, Kopf waagrecht nach vorne
    s = 1 if valve == "+x" else -1
    vx = s * (L + 0.030)
    mb.box(L + 0.004 if s > 0 else vx - 0.010, vx + 0.010 if s > 0 else -L - 0.004, (yb + yf) / 2 - 0.008, (yb + yf) / 2 + 0.008,
           z1 - 0.080, z1 - 0.064, "steel_chrome")                                 # Anschlussstueck
    _cyl_z(mb, vx, (yb + yf) / 2, 0.011, z1 - 0.110, z1 - 0.050, "steel_chrome")    # Ventil
    _cyl_z(mb, vx, (yb + yf) / 2, 0.024, z1 - 0.050, z1 + 0.025, M, seg=16)         # Thermostatkopf
    # Anschlussrohre nach unten (Vorlauf/Ruecklauf) mit Rosetten
    for x in (-L + 0.050, L - 0.050):
        _cyl_z(mb, x, (yb + yf) / 2, 0.0075, 0.004, z0, M)
        _cyl_z(mb, x, (yb + yf) / 2, 0.020, 0.0, 0.004, M, seg=16)
    return _finish(mb)


def build_blind(name, width, z_top, drop, wall_t, slat=0.080, pitch=0.072):
    """Raffstore aussen vor dem Fenster (Arbeitsstellung, Lamellen waagrecht), lokal y < -wall_t = aussen.
    Fuehrungsschienen ueber die ganze Fensterhoehe (z_top - 1.40 .. z_top), Endschiene unten an der Behanghoehe."""
    mb = MeshBuilder(name)
    W = width / 2
    yo = -wall_t                                              # Aussenflaeche der Wand
    y0, y1 = yo - 0.015 - slat, yo - 0.015                    # Lamellentiefe
    M = "window_alu"
    for x in (-W - 0.022, W):                                 # Fuehrungsschienen 22 x 30 mm an der Fassade
        mb.box(x, x + 0.022, yo - 0.045, yo, z_top - 1.40, z_top, "window_anthracite")
    n = max(1, int(drop / pitch))
    for i in range(n):
        z = z_top - 0.030 - i * pitch
        mb.box(-W, W, y0, y1, z - 0.0012, z, M)               # Lamelle 80 mm
    zb = z_top - 0.030 - n * pitch
    mb.box(-W, W, y0 - 0.005, y1, zb - 0.020, zb, "window_anthracite")     # Endschiene
    mb.box(-W - 0.022, W + 0.022, yo - 0.130, yo, z_top, z_top + 0.020, "window_anthracite")  # Blende Storenkasten
    return _finish(mb, "room")


# Netzwerkskizze auf dem Whiteboard: Rechtecke (x, z, b, h) und Linien ((x0, z0), (x1, z1)) relativ zur Tafelmitte
_SKIZZE_BOX = [(0.0, 0.30, 0.22, 0.10), (-0.28, 0.02, 0.20, 0.09), (0.28, 0.02, 0.20, 0.09),
               (-0.40, -0.26, 0.12, 0.07), (-0.16, -0.26, 0.12, 0.07), (0.28, -0.26, 0.12, 0.07)]
_SKIZZE_LINE = [((0.0, 0.25), (-0.28, 0.065)), ((0.0, 0.25), (0.28, 0.065)), ((-0.28, -0.025), (-0.40, -0.225)),
                ((-0.28, -0.025), (-0.16, -0.225)), ((0.28, -0.025), (0.28, -0.225)), ((-0.18, 0.02), (0.18, 0.02))]


def build_whiteboard(name, width=1.0, height=1.0, z0=1.02):
    """Wand-Whiteboard: Alu-Rahmen, Email-Flaeche, Ablage mit Stiften und Schwamm; darauf eine Netzwerkskizze
    (Core, zwei Switches, Endgeraete) in Blau, Rot und Schwarz - Striche 3 mm breit, 0.8 mm erhaben."""
    mb = MeshBuilder(name)
    W, z1 = width / 2, z0 + height
    f, d = 0.018, 0.016                                       # Rahmenbreite, Bautiefe
    mb.box(-W, W, 0.0, 0.004, z0, z1, "painted_steel")                             # Rueckwand
    mb.box(-W + f, W - f, 0.004, d - 0.004, z0 + f, z1 - f, "whiteboard_enamel")   # Tafel
    for a0, a1, b0, b1 in ((-W, W, z0, z0 + f), (-W, W, z1 - f, z1), (-W, -W + f, z0 + f, z1 - f), (W - f, W, z0 + f, z1 - f)):
        mb.box(a0, a1, 0.004, d, b0, b1, "window_alu")
    # Ablage unter der Tafel
    mb.box(-0.30, 0.30, 0.0, 0.060, z0 - 0.020, z0 - 0.008, "window_alu")
    mb.box(-0.30, 0.30, 0.054, 0.060, z0 - 0.008, z0 + 0.004, "window_alu")
    for i, mat in enumerate(("pen_blue", "pen_red", "pen_black")):                 # Stifte hintereinander (Kappe 12 mm)
        xs = -0.28 + i * 0.145
        _cyl_x(mb, xs, xs + 0.012, 0.030, z0 - 0.008 + 0.0085, 0.0085, mat)
        _cyl_x(mb, xs + 0.012, xs + 0.135, 0.030, z0 - 0.008 + 0.0075, 0.0075, mat)
    mb.box(0.165, 0.285, 0.012, 0.052, z0 - 0.008, z0 - 0.002, "chair_fabric")     # Schwamm: Filz unten
    mb.box(0.165, 0.285, 0.012, 0.052, z0 - 0.002, z0 + 0.014, "plastic_black")    # Griff
    # Skizze: 3 mm breite Striche, 0.8 mm vor der Tafel
    cz, ys = z0 + height / 2, d - 0.004
    t, e = 0.0015, 0.0008
    for i, (x, z, b, h) in enumerate(_SKIZZE_BOX):
        mat = "pen_blue" if i == 0 else ("pen_black" if i < 3 else "pen_red")
        x0, x1, zz0, zz1 = x - b / 2, x + b / 2, cz + z - h / 2, cz + z + h / 2
        mb.box(x0 - t, x1 + t, ys, ys + e, zz0 - t, zz0 + t, mat)
        mb.box(x0 - t, x1 + t, ys, ys + e, zz1 - t, zz1 + t, mat)
        mb.box(x0 - t, x0 + t, ys, ys + e, zz0 + t, zz1 - t, mat)
        mb.box(x1 - t, x1 + t, ys, ys + e, zz0 + t, zz1 - t, mat)
    for (xa, za), (xb, zb) in _SKIZZE_LINE:      # Verbindungen eine Strichstaerke weiter vorne (keine gleiche Ebene)
        _stroke(mb, xa, cz + za, xb, cz + zb, ys + 2 * e, ys + 3 * e, t, "pen_blue")
    return _finish(mb)


def build_coat_rack(name, width=0.90, z=1.62):
    """Wandgarderobe: Eichenleiste mit fuenf Doppelhaken (Chrom), darueber eine Hutablage aus Rundstaeben."""
    mb = MeshBuilder(name)
    W = width / 2
    mb.box(-W, W, 0.0, 0.022, z, z + 0.110, "shelf_oak")                           # Leiste
    for i in range(5):
        x = -W + 0.09 + i * (width - 0.18) / 4
        mb.box(x - 0.007, x + 0.007, 0.022, 0.030, z + 0.030, z + 0.080, "steel_chrome")     # Rosette
        mb.box(x - 0.004, x + 0.004, 0.030, 0.085, z + 0.050, z + 0.058, "steel_chrome")     # unterer Haken
        mb.box(x - 0.004, x + 0.004, 0.077, 0.085, z + 0.058, z + 0.080, "steel_chrome")     # Spitze
        mb.box(x - 0.004, x + 0.004, 0.030, 0.055, z + 0.066, z + 0.072, "steel_chrome")     # oberer Haken
    # Hutablage: zwei Konsolen, drei Rundstaebe
    for x in (-W + 0.04, W - 0.04):
        mb.box(x - 0.010, x + 0.010, 0.0, 0.260, z + 0.280, z + 0.300, "steel_chrome")
        mb.box(x - 0.010, x + 0.010, 0.0, 0.020, z + 0.200, z + 0.280, "steel_chrome")
    for y in (0.07, 0.15, 0.23):
        _cyl_x(mb, -W, W, y, z + 0.310, 0.010, "steel_chrome")
    # Am mittleren Haken gefalteter Wollmantel mit unregelmaessigem Saum.
    rings = []
    for height, width, depth in ((1.70,0.033,0.012),(1.61,0.115,0.043),(1.53,0.192,0.057),
                                 (1.28,0.157,0.055),(0.97,0.156,0.059),(0.61,0.172,0.064)):
        ring = []
        for k in range(36):
            a = k*math.tau/36
            fold = 1+0.15*math.sin(9*a+height)+0.055*math.cos(5*a)
            ring.append((width*math.cos(a),0.102+depth*math.sin(a)*fold,
                         height+0.013*math.sin(3*a)*(1.7-height)))
        if rings:
            for k in range(36):
                a = (k-0.5)*math.tau/36
                mb._face([rings[-1][k-1], rings[-1][k], ring[k], ring[k-1]],
                         (math.cos(a),math.sin(a),0),mb._mi("chair_fabric")).smooth = True
        rings.append(ring)
    for sign in (-1,1):
        from .props import tube, catmull_rom
        tube(mb.bm, catmull_rom([(sign*x,y,h) for x,y,h in
            [(0.13,0.11,1.54),(0.185,0.12,1.45),(0.196,0.17,1.22),(0.156,0.18,0.98)]]),
            0.038,mb._mi("chair_fabric"),sides=12)
    return _finish(mb)


def build_umbrella_stand(name):
    """Schirmstaender (Stahl schwarz, Zylinder 0.22 m, 0.50 m hoch, oben offen mit Einsatz)."""
    mb = MeshBuilder(name)
    _cyl_z(mb, 0.0, 0.0, 0.110, 0.0, 0.50, "steel_black", seg=24)
    _cyl_z(mb, 0.0, 0.0, 0.100, 0.50, 0.503, "plastic_black", seg=24)     # Einsatz (Deckel mit dunkler Oeffnung)
    return _finish(mb)


def build_hydrant_cabinet(name, recess=0.18):
    """Wasserloeschposten (CH), Unterputz: rote Tuer buendig + 15 mm, Schildfeld mit Haspel-Piktogramm, Griff, Schild darueber.
    Ragt nur 15 mm in den Gang (kein Kollider noetig). Lokal y < 0 liegt in der Wand (recess)."""
    mb = MeshBuilder(name)
    w, h, z0 = 0.70, 0.80, 0.90
    W = w / 2
    mb.box(-W - 0.020, W + 0.020, 0.0, 0.004, z0 - 0.020, z0 + h + 0.020, "hydrant_red")       # Zarge (Wandkragen)
    mb.box(-W, W, 0.004, 0.015, z0, z0 + h, "hydrant_red")                                      # Tuer
    mb.box(-W + 0.12, W - 0.12, 0.015, 0.017, z0 + 0.38, z0 + 0.70, "window_alu")                    # Fensterrahmen
    mb.box(-W + 0.13, W - 0.13, 0.017, 0.0178, z0 + 0.39, z0 + 0.69, "label_white")                  # Schildfeld (kein Glas: dahinter waere nichts)
    zc = z0 + 0.54                                                                                    # Piktogramm Schlauchhaspel
    mb.cyl_y(0.0, zc, 0.095, 0.0178, 0.0012, "hydrant_red", seg=24, cap="back")
    mb.cyl_y(0.0, zc, 0.040, 0.0190, 0.0010, "label_white", seg=20, cap="back")
    mb.box(W - 0.06, W - 0.03, 0.015, 0.025, z0 + 0.30, z0 + 0.42, "steel_chrome")                   # Griff
    mb.box(-0.10, 0.10, 0.0, 0.003, z0 + h + 0.06, z0 + h + 0.26, "hydrant_red")                # Schild
    mb.box(-0.085, 0.085, 0.003, 0.004, z0 + h + 0.075, z0 + h + 0.245, "label_white")               # Piktogramm-Feld
    return _finish(mb, "room")


# ---------------------------------------------------------------------------------------------------------------------
_DROPS = (0.50, 0.95, 0.30, 0.70, 1.20, 0.40)       # Behanghoehe der Storen je Fenster (nicht alle gleich)


def window_details(rooms, wins, wall_plane, wall_t, prefix, no_radiator=()):
    """Heizkoerper unter und Raffstoren vor jedem Fenster. wins: [(Raum, Seite, a0, a1)] (a entlang der Wand),
    wall_plane = office_v1._wall_plane; no_radiator: Raeume mit Moebeln unter dem Fenster. -> (heizkoerper, storen)
    Heizkoerper 0.5 m kuerzer als das Fenster (Ventil und Nachbarmoebel zwischen den Fenstern haben Platz)."""
    rads, blinds = [], []
    for i, (key, side, a0, a1) in enumerate(wins):
        ax, c, n, _ = wall_plane(rooms[key], side)
        am = (a0 + a1) / 2
        pt = (am, c, 0.0) if ax == "y" else (c, am, 0.0)
        if key not in no_radiator:
            rad = build_radiator(f"{prefix}_radiator_{key}{i + 1}", (a1 - a0) - 0.50, valve="+x" if i % 2 == 0 else "-x")
            rads.append(mount(rad, pt, n))
        bl = build_blind(f"{prefix}_blind_{key}{i + 1}", a1 - a0, 2.35, _DROPS[i % len(_DROPS)], wall_t)
        blinds.append(mount(bl, pt, n))
    return rads, blinds


def desk_bins(desks, prefix):
    """Papierkorb unter jedem Arbeitsplatz: desks [(Name, Tischmitte x, y, Blick -x|+x)], Korb 0.5 m zum einen
    Tischende, 0.1 m zur Nutzerseite (frei von Saeule/Traverse an der Wand)."""
    from .workplace import build_wastebasket
    out = []
    for name, x, y, face in desks:
        b = build_wastebasket(f"{prefix}_bin_{name}")
        b.location = (x + (0.10 if face == "-x" else -0.10), y + 0.50, 0.0)
        out.append(b)
    return out
