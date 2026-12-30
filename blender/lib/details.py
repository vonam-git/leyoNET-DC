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


# G06. Alle Masse im Frontbau in Millimetern, y waechst ins Gehaeuse.
class Faceplate:
    def __init__(self, key, hd):
        from . import geraete_atlas as art
        self.art, self.key, self.hd = art, key, hd
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.holes = []

    def face(self, coords, surface, masked=False):
        vs = [self.bm.verts.new((x/1000,y/1000,z/1000)) for x,y,z in coords]
        f = self.bm.faces.new(vs)
        f.material_index = int(masked)
        for loop,(x,y,z) in zip(f.loops,coords):
            if surface == "print":
                u,v = 250+x,self.art.bottom(self.key)-z
            elif isinstance(surface, tuple):
                a,b,c,d,x0,z0,w,h = surface
                u,v = a+c*(x-x0)/w,b-d*(z-z0)/h
            else:
                u,v = self.art.tile(surface)
                u += (x+y)*0.027
                v -= (z+y)*0.027
            loop[self.uv].uv = (u*self.art.S/self.art.SIZE,1-v*self.art.S/self.art.SIZE)

    def plate(self,x,z,w,h,y,surface,masked=False):
        self.face([(x+i*w/2,y,z+j*h/2) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))],surface,masked)

    def bridge(self,a,b,c):
        for i in range(len(a)):
            self.face([a[i-1],b[i-1],b[i],a[i]],c)

    def part(self,x,z,w,h,y,end,c,r=0.22,side=None,n=4):
        # Gefaste Vorderkante, kleine Bauteile mit entsprechend kleinerem Radius.
        def ring(t,delta):
            if n==4:
                return [(x+i*(w/2-delta),t,z+j*(h/2-delta)) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
            return [(x+math.cos(i*math.tau/n)*(w/2-delta),t,z+math.sin(i*math.tau/n)*(h/2-delta)) for i in range(n)]
        r = 0 if not self.hd and min(w,h)<2 else min(r,w*0.22,h*0.22,(end-y)*0.48)
        a = ring(y,r)
        self.face(a,c)
        if r:
            b = ring(y+r,0)
            self.bridge(a,b,side or c)
            a = b
        self.bridge(a,ring(end,0),side or c)

    def socket(self,x,z,w,h,y,c,notch=0,contacts=False):
        # Umlaufender Schirm, Ausschnitt und versenkte Kontaktbank.
        p = [(-w/2,-h/2),(w/2,-h/2),(w/2,h/2)]
        if notch:
            p += [(2.1,h/2),(2.1,h/2+2.1),(-2.1,h/2+2.1),(-2.1,h/2)]
        p += [(-w/2,h/2)]
        if notch<0:
            p = [(i,-j) for i,j in reversed(p)]
        a = [(x+i,y,z+j) for i,j in p]
        b = [(i,y+4.8,j) for i,_,j in a]
        self.bridge(b,a,"black")
        self.face(b,"shade")
        if contacts:
            s = notch or 1
            if self.hd:
                for i in range(8):
                    t=x+(i-3.5)*1.02
                    self.part(t,z-s*2.55,0.49,2.85,y+2.25,y+4.8,"gold",0.09)
                    self.face([(t-0.24,y+2.25,z-s*1.15),(t+0.24,y+2.25,z-s*1.15),
                               (t+0.24,y+4.8,z-s*0.35),(t-0.24,y+4.8,z-s*0.35)],"gold")
            else:
                cz = z-s*2.3
                self.plate(x,cz,10.6,3.3,y+2.7,(560,251,41,26,x,cz,10.6,3.3))
        for s in (-1,1):
            if s == notch:
                self.part(x,z+s*(h/2+2.57),4.5,0.96,y,y+1,c,0.1)
            else:
                self.part(x,z+s*(h/2+0.5),w+2,1,y,y+1,c,0.12)
        for sign in (-1,1):
            self.part(x+sign*(w/2+0.5),z,1,h,y,y+1,c,0.1)

    def jack(self,x,z,y,s,patch=False,console=False):
        c = "blue" if console else "zinc"
        self.holes.append((x-6.65,x+6.65,z-4.98-(s<0)*2.1,z+4.98+(s>0)*2.1))
        self.socket(x,z,11.6,8.2,y,c,s,True)
        for side in (-1,1):
            self.part(x+side*4.45,z+s*5.7,4.5,3.2,y+0.04,y+0.9,c,0.13)
            if not patch and not console:
                self.plate(x+side*4.6,z+s*5.65,2.2,1.45,y-0.045,"amber" if side==1 else "green")
            self.plate(x+side*3.9,z-s*4.58,1.4,0.44,y-0.04,"brushed")
        if patch:
            self.part(x,z+8.4,13.8,1.5,y-0.12,y+1.6,"edge")
            self.part(x,z+9.35,12,0.55,y-0.11,y+1.2,"brushed")

    def cage(self,x,z,y,plug):
        self.holes.append((x-7,x+7,z-4.6,z+4.6))
        self.socket(x,z,12.4,7.5,y,"zinc")
        for s in (-1,1):
            for i in range(3):
                self.part(x+s*5.83,z-2.4+2.4*i,0.66,1,y+0.45,y+3,"brushed",0.12)
        if plug:
            self.part(x,z,11.1,7.1,y+0.08,y+4.6,"black")
            self.part(x,z,7.6,2.9,y-0.15,y+0.08,"edge",0.08)
        else:
            self.part(x,z-2.9,10,0.45,y+2,y+4.8,"gold")

    def bay(self,x,z,i):
        self.holes.append((x-36.8,x+36.8,z-9,z+9))
        self.part(x,z,74,18.2,-23.2,-18,"black",0.45)
        self.part(x,z,72.4,16.8,-24.1,-23.2,"edge",0.36)
        self.part(x,z,70.6,15.2,-24.6,-24.1,"shade")
        self.plate(x-4,z,48,13,-25.35,(640,316,155,39,x-4,z,48,13),masked=True)
        for s in (-1,1):
            self.part(x-3+s*26,z,3.8,12.8,-26.25,-24.6,"brushed",0.42)
        self.part(x-3,z-4.2,49,3.9,-26.5,-25.1,"zinc",0.48,"brushed")
        self.part(x-32,z,5.3,11.9,-26,-24.6,"black")
        self.part(x-32,z+2,3.7,4.6,-26.35,-26,"orange")
        self.part(x+29.7,z,10.3,13.8,-26.35,-24.6,"case")
        self.plate(x+29.7,z-0.5,3.5,1.4,-26.45,"amber")
        self.plate(x+29.7,z-4.3,6.2,3.6,-26.44,(550+i*22,390,13,7,x+29.7,z-4.3,6.2,3.6))
        for s in (-1,1):
            self.part(x-3+s*26,z+2.5,2.6,2.6,-26.5,-26.25,"black",0.1,n=10)

    def sheet(self,w,h,y):
        # Blechstreifen zwischen den realen Ausschnitten, ohne verdeckende Frontquads.
        cuts_all = self.holes.copy()
        for x,z,width,height in self.art.VENTS.get(self.key, ()):
            cuts_all.append((x-width/2,x+width/2,z-height/2,z+height/2))
            self.plate(x,z,width,height,y,"print",masked=True)
        levels = sorted({0.9,h-0.9,*(v for hole in cuts_all for v in hole[2:])})
        for a,b in zip(levels,levels[1:]):
            if b-a<0.001:
                continue
            start = -w
            cuts = sorted((l,r) for l,r,lo,hi in cuts_all if lo<(a+b)/2<hi)
            for l,r in cuts+[(w,w)]:
                if l-start>0.001:
                    self.plate((start+l)/2,(a+b)/2,l-start,b-a,y,"print")
                start = max(start,r)
        self.plate(0,h/2,2*w,h-0.8,y+8,"shade")

    def finish(self,obj):
        from . import retrofit, textures
        import bpy
        prefix = "front"
        spec = textures.PANEL_ATLASES[prefix]
        key = spec["material"]
        mat = bpy.data.materials.get(key+"_panel")
        if not mat:
            paths = {t: self.art.DEST / f"{prefix}_{t}.png" for t in spec["maps"]}
            # Blender enthaelt kein Pillow. Der System-Interpreter erzeugt die Karten lokal.
            import subprocess
            from pathlib import Path
            script = Path(self.art.__file__)
            if any(not p.exists() or p.stat().st_mtime < script.stat().st_mtime for p in paths.values()):
                subprocess.run(["python3",str(script)],check=True)
            mat = retrofit.panel_material(key, paths, spec["size"])
            mat["texset"] = {"source":"procedural G06","maps":"color+normal+orm"}
            nt = mat.node_tree
            bs = nt.nodes["Principled BSDF"]
            group = bpy.data.node_groups.new("glTF Material Output","ShaderNodeTree")
            group.interface.new_socket(name="Occlusion",in_out="INPUT",socket_type="NodeSocketFloat")
            node = nt.nodes.new("ShaderNodeGroup")
            node.node_tree = group
            sep = bs.inputs["Roughness"].links[0].from_node
            nt.links.new(sep.outputs["Red"],node.inputs["Occlusion"])
        slot = len(obj.data.materials)
        obj.data.materials.append(mat)
        # Nur die Lochfelder benoetigen den Alpha-Test. Beide Materialien teilen die Bilder.
        if any(f.material_index for f in self.bm.faces):
            mask = bpy.data.materials.get(key+"_vent")
            if mask is None:
                mask = mat.copy()
                mask.name = key+"_vent"
                nt = mask.node_tree
                bs = nt.nodes["Principled BSDF"]
                tex = bs.inputs["Base Color"].links[0].from_node
                alpha = nt.nodes.new("ShaderNodeMath")
                alpha.operation = "ROUND"
                nt.links.new(tex.outputs["Alpha"],alpha.inputs[0])
                nt.links.new(alpha.outputs[0],bs.inputs["Alpha"])
                mask.surface_render_method = "DITHERED"
            obj.data.materials.append(mask)
        for f in self.bm.faces:
            f.material_index += slot
        self.bm.from_mesh(obj.data)
        self.bm.to_mesh(obj.data)
        self.bm.free()
        obj.data.update()

    def enclosure(self,he,depth):
        from .devices import PANEL_W, HOLE_PITCH_X, HOLE_OFFSETS, U, panel_z
        lo,hi = (1000*v for v in panel_z(he))
        h = U*1000*he
        panel = self.key in ("lwl","patchpanel")
        w = 217.5 if self.key=="server" else 219.5
        y = {"server":-22,"ups":-8.5,"lwl":-2,"patchpanel":-2}.get(self.key,-2.5)
        self.sheet(w-0.5,h,y)
        def ring(delta,t):
            return [(i*(w-delta),t,h/2+j*((hi-lo)/2-delta)) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
        a,b,c = ring(0.5,y),ring(0.14645,y+0.14645),ring(0,y+0.5)
        self.bridge(a,b,"edge")
        self.bridge(b,c,"case")
        self.bridge(c,ring(0,0 if panel else depth*1000),"case")
        for s in (-1,1):
            self.part(s*(PANEL_W*500+w)/2,h/2,PANEL_W*500-w,hi-lo,-2.5,0,"case",0.5)
            for i in range(he):
                for dz in HOLE_OFFSETS[::2]:
                    x,z = s*HOLE_PITCH_X*500,(i*U+dz)*1000
                    self.part(x,z,10,10,-3.1,-2.5,"black",0.24,n=12)
                    self.part(x,z,8,8,-4.3,-3.1,"brushed",0.45,n=16 if self.hd else 10)
                    self.plate(x,z,4.8,1,-4.35,"shade")
                    for sign in (-1,1):
                        self.plate(x,z+sign*1.4,1,1.8,-4.35,"shade")
        if panel:
            span = 210 if self.key=="patchpanel" else 163
            length = depth*1000
            # Reflektierende Kanten der Beschriftungsschiene, die Glanzzone liegt im ORM.
            for z in (29,41):
                self.part(0,z,2*span,0.8,-2.65,-2,"brushed",0.16)
            for x in (-span,span):
                self.part(x,35,1.2,12,-2.65,-2,"edge",0.14)
            self.part(0,20,2*span,34,0,35,"black")
            self.face([(i*span,35,20+j*17) for i,j in ((-1,1),(1,1),(1,-1),(-1,-1))],"black")
            for s in (-1,1):
                self.part(s*(span+2),19,4,31,0,length,"edge")
            self.part(0,9,2*span,6,length-10,length,"edge")
            if self.key=="lwl":
                self.part(0,24,2*span,22,35,length-12,"case")

    def controls(self,ports):
        key = self.key
        for pid,kind,x0,x1,z0,z1,y,side,_ in ports:
            if side>0:
                continue
            x,z,y = (x0+x1)*500,(z0+z1)*500,y*1000
            if kind in ("rj45","keystone","console"):
                s = -1 if key in self.art.SW and pid.isdigit() and int(pid)%2==0 else 1
                self.jack(x,z,y,s,kind=="keystone",kind=="console")
            elif kind=="sfp":
                self.cage(x,z,y,int(pid)>26)
            elif kind=="lc":
                self.holes.append((x-6.5,x+6.5,z-5,z+5))
                for dx in (-3.25,3.25):
                    self.socket(x+dx,z,4.4,8,y,"aqua")
                    self.part(x+dx,z+6,5.9,1.8,y+0.2,-2,"blue")
            elif kind=="power":
                self.holes.append((x-7.7,x+7.7,z-9,z+9))
                self.socket(x,z,15.2,18,y,"edge")
                for dx in (-4,4):
                    self.part(x+dx,z,3.6,19,y+0.14,y+0.7,"black")
                    self.plate(x+dx,z,1.3,5,y+0.08,"shade")
                self.part(x,z+3,4,11,y+0.28,y+1,"black")
        if key in self.art.SW:
            self.part(117,18,7.4,7.4,-2.7,-2.5,"shade",n=18)
            self.part(117,18,5.3,5.3,-2.84,-2.7,"brushed",n=18)
        elif key=="server":
            for i in range(8):
                self.bay(-123+76*(i//2),12.1+20.2*(i%2),i)
            self.part(-201.5,22.2,11.5,11.5,-26,-22,"zinc",0.48,n=28)
            self.part(-201.5,22.2,9.5,9.5,-26.15,-26,"black",n=24)
            self.part(-190.5,22.2,6,6,-26,-22,"brushed",n=18)
            self.part(-171.5,16,8,16,-25,-22,"zinc")
            self.plate(-171.5,16,6.5,14,-25.1,"black")
            self.plate(-170,16,1.5,12,-25.2,"blue")
            self.part(156,24,21,10,-25.1,-22,"brushed")
            self.part(156,24,18.5,8,-25.4,-25.1,"blue")
            for i in range(15):
                self.plate(149+3.2*(i%5)+0.8*(i//5%2),21.7+2.25*(i//5),1.25,1.25,-25.5,"shade")
            self.part(156,13,21,4.5,-26.4,-22,"aqua")
        elif key=="isp":
            self.part(-195,22,15,24,-6.5,-2.5,"green")
            self.part(-195,22,9,16,-12.5,-6.5,"black")
            self.part(-195,22,6,6,-12.7,-12.5,"green",n=16)
        elif key=="kvm":
            for s in (-1,1):
                self.part(205*s,22,8,32,-9.5,-2.5,"brushed",0.5)
            self.part(0,13,118,12,-2.74,-2.5,"shade")
            self.part(0,17,114,3,-3.8,-2.74,"edge")
        elif key=="pdu":
            self.part(-198,22,20,25,-4,-2.5,"edge")
            self.part(-159,22,44,22,-2.85,-2.5,"black")
            self.plate(-159,22,41,19,-2.9,"lens")
        elif key=="ups":
            self.part(-20,56,104,32,-8.8,-8.5,"edge")
            self.plate(-20,56,100,28,-8.9,"lens")
            for i in range(3):
                self.part(54+15*i,48,8,8,-10,-8.5,"brushed",0.4,n=20)
