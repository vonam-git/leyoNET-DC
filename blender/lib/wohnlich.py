"""Plan v17 W (User 2026-12-22): wohnliches Buero - Topfpflanzen, gerahmte Bilder (Mixtape-Cover von vonam.ch/musik,
eigene Grafiken des Users), Stiftebecher. Alles PBR (ambientCG CC0, textures.SETS), Bevel 0.5 mm, in die Lightmap der
Moebel gebacken (Blaetter als echte Blattflaechen statt Alpha: backt sauber, kein Sortieren im Spiel).

Ursprung jedes Objekts = Mitte unten (Boden bzw. Tischplatte), z nach oben. Bilder: Rueckseite an der Wand bei y = 0,
Vorderseite nach -y (wie die Geraete), Mitte auf Hoehe 0.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

from . import materials
from .props import catmull_rom, tube

# Blattkontur in Leaf001 (Color/Normal/Roughness 2K): (v, u_links, u_rechts) vom Blattende (Spitze) zum Stiel,
# aus der Opacity-Map gemessen (Schwelle 140, 6 px nach innen, damit kein Hintergrund am Rand liegt)
LEAF = [(0.8965, 0.2627, 0.2637), (0.8491, 0.2432, 0.2642), (0.8018, 0.209, 0.2627), (0.7544, 0.1553, 0.2993),
        (0.707, 0.1357, 0.3379), (0.6597, 0.1021, 0.3745), (0.6118, 0.0947, 0.4043), (0.5645, 0.0776, 0.4331),
        (0.5171, 0.062, 0.4468), (0.4697, 0.0581, 0.4531), (0.4224, 0.0732, 0.4409), (0.3745, 0.0767, 0.4248),
        (0.3271, 0.0986, 0.3945), (0.2798, 0.1143, 0.3687), (0.2324, 0.1377, 0.3398), (0.1851, 0.2427, 0.2515),
        (0.1372, 0.2461, 0.2461)]
LEAF_V0, LEAF_V1 = LEAF[-1][0], LEAF[0][0]                 # Stiel, Spitze
LEAF_RIB = 0.252                                           # Mittelrippe (u) im Bild
ATLAS_N = 4                                                # Cover-Atlas 4 x 4 (blender/data/vonam_covers/atlas.png)


class _Mesh:
    """bmesh mit Materialliste und eigener UVMap (MeshBuilder.finish wuerde die UVs neu projizieren)."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.mats = []

    def mi(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def face(self, verts, mat, uvs, smooth=True):
        f = self.bm.faces.new(verts)
        f.material_index = self.mi(mat)
        f.smooth = smooth
        for loop, uv in zip(f.loops, uvs):
            loop[self.uv].uv = uv
        return f

    def finish(self, kind="furniture", collection=None, bevel=True):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-7)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(materials.get(m))
        obj = bpy.data.objects.new(self.name, me)
        (collection or bpy.context.scene.collection).objects.link(obj)
        obj["leyonet_kind"] = kind
        if bevel:                                          # Realismus-Regel 1: Geraete/Detailteile 0.5 mm, 2 Segmente
            m = obj.modifiers.new("Bevel", "BEVEL")
            m.width, m.segments, m.limit_method = 0.0005, 2, "ANGLE"
            m.angle_limit = math.radians(40)
            m.harden_normals = False
        return obj


# ---------------------------------------------------------------- Drehkoerper (Topf, Becher)
def _lathe(mesh, profile, mat, seg=32, closed_bottom=True, inside=None):
    """Drehkoerper um z: profile [(r, z)] aussen von unten nach oben, inside [(r, z)] innen von oben nach unten.
    UV in Metern (Umfang x Hoehe) - die Materialien kacheln selbst."""
    pts = list(profile) + list(inside or [])
    rings = [[mesh.bm.verts.new((r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z))
              for k in range(seg)] for r, z in pts]
    acc = [0.0]
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        acc.append(acc[-1] + math.hypot(r1 - r0, z1 - z0))
    for i in range(len(rings) - 1):
        rm = max((pts[i][0] + pts[i + 1][0]) / 2, 1e-4)
        for k in range(seg):
            j = (k + 1) % seg
            u0, u1 = 2 * math.pi * rm * k / seg, 2 * math.pi * rm * (k + 1) / seg
            mesh.face((rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]), mat,
                      [(u0, acc[i]), (u1, acc[i]), (u1, acc[i + 1]), (u0, acc[i + 1])])
    if closed_bottom:                                      # Boden aussen (nach unten)
        r, z = pts[0]
        mesh.face(list(reversed(rings[0])), mat, [(r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg))
                                                  for k in reversed(range(seg))], smooth=False)
    if inside:                                             # Innenboden (nach oben)
        r, z = pts[-1]
        mesh.face(rings[-1], mat, [(r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg))
                                   for k in range(seg)], smooth=False)
    return rings


def _disc(mesh, r, z, mat, seg=32, tile=1.0):
    vs = [mesh.bm.verts.new((r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z)) for k in range(seg)]
    mesh.face(vs, mat, [(v.co.x / tile + 0.5, v.co.y / tile + 0.5) for v in vs], smooth=False)


# ---------------------------------------------------------------- Blatt
def _leaf(mesh, base, direction, up, length, mat, fold=0.18, curl=0.22, twist=0.0):
    """Ein Blatt: Kontur und UV aus Leaf001, leicht gefaltet (Mittelrippe tiefer) und zur Spitze nach unten gebogen.
    base: Ansatz am Stiel, direction: Richtung der Blattflaeche (normiert), up: ungefaehre Oberseite."""
    d = Vector(direction).normalized()
    side = d.cross(Vector(up)).normalized()
    if side.length < 1e-6:
        side = d.orthogonal().normalized()
    nrm = side.cross(d).normalized()
    if twist:
        rot = Matrix.Rotation(twist, 3, d)
        side, nrm = rot @ side, rot @ nrm
    k = length / (LEAF_V1 - LEAF_V0)                       # Meter je UV-Einheit (Bild ist quadratisch)
    rows = []
    for v, ul, ur in reversed(LEAF[::2]):                  # vom Stiel zur Spitze (jede zweite Zeile: 32 statt 64 Dreiecke)
        s = (v - LEAF_V0) / (LEAF_V1 - LEAF_V0)
        along = s * length
        drop = curl * length * s * s                        # Spitze haengt
        row = []
        for u in (ul, min(max(LEAF_RIB, ul), ur), ur):
            x = (u - LEAF_RIB) * k
            lift = fold * abs(x)                             # Rand hoeher als die Rippe (V-Falte)
            p = Vector(base) + d * along + side * x + nrm * (lift - drop)
            row.append((mesh.bm.verts.new(p), (u, v)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(2):
            vs = [a[i], a[i + 1], b[i + 1], b[i]]
            if len({id(x[0]) for x in vs}) < 4:
                continue
            mesh.face([x[0] for x in vs], mat, [x[1] for x in vs])


# ---------------------------------------------------------------- Pflanzen
POTS = {  # aussen (r, z) von unten nach oben, Rand, innen bis zur Erde
    "floor": dict(out=[(0.135, 0.0), (0.150, 0.02), (0.170, 0.20), (0.183, 0.330), (0.194, 0.336), (0.197, 0.362), (0.190, 0.372)],
                  inn=[(0.180, 0.372), (0.174, 0.33)], soil=0.33, saucer=0.205),
    "desk": dict(out=[(0.042, 0.0), (0.046, 0.008), (0.055, 0.075), (0.060, 0.098), (0.062, 0.102)],
                 inn=[(0.056, 0.102), (0.053, 0.088)], soil=0.088),
}


def build_plant(name="pflanze_1", kind="floor", pot="plant_pot", seed=1, collection=None):
    """Topfpflanze. kind floor: Strauch ~1.35 m mit drei Staemmen (Ficus-Art), Topf 0.38 m; desk: kleine Rosette ~0.22 m.
    Bodenpflanzen heissen plant_floor_* (Kollider im Spiel)."""
    rnd = random.Random(seed)
    m = _Mesh(name)                                         # Topf, Untersetzer, Erde (Bevel)
    lf = _Mesh(f"{name}_laub")                              # Staemme und Blaetter: organisch, ohne Bevel (Polycount)
    P = POTS[kind]
    _lathe(m, P["out"], pot, seg=36 if kind == "floor" else 28, inside=P["inn"])
    if P.get("saucer"):                                     # Untersetzer
        r = P["saucer"]
        _lathe(m, [(r - 0.02, -0.001), (r, 0.004), (r + 0.004, 0.028), (r - 0.002, 0.030)], pot, seg=36,
               inside=[(r - 0.008, 0.030), (r - 0.012, 0.008)])
    _disc(m, P["inn"][-1][0] + 0.001, P["soil"] + 0.004, "plant_soil", seg=36 if kind == "floor" else 28, tile=0.4)
    soil = P["soil"]
    if kind == "floor":
        for s in range(3):
            a = 2 * math.pi * s / 3 + rnd.uniform(-0.3, 0.3)
            top = 1.05 + 0.18 * s + rnd.uniform(-0.05, 0.05)
            lean = 0.12 + rnd.uniform(0, 0.08)
            pts = [(0.025 * math.cos(a), 0.025 * math.sin(a), soil - 0.02),
                   (0.04 * math.cos(a), 0.04 * math.sin(a), soil + 0.25),
                   (lean * 0.6 * math.cos(a + 0.4), lean * 0.6 * math.sin(a + 0.4), soil + top * 0.55),
                   (lean * math.cos(a + 0.2), lean * math.sin(a + 0.2), soil + top)]
            path = catmull_rom(pts, samples_per_m=12)
            tube(lf.bm, path, 0.009 - 0.0015 * s, lf.mi("plant_bark"), sides=6, uv_layer=lf.uv)
            n = 42 + 4 * s                                  # Blaetter ab einem Viertel der Hoehe, oben dichter
            for i in range(n):
                t = 0.22 + 0.78 * (i / (n - 1)) ** 0.7
                p = path[min(len(path) - 1, int(t * (len(path) - 1)))]
                ang = i * 2.39996 + rnd.uniform(-0.2, 0.2)  # goldener Winkel
                out = Vector((math.cos(ang), math.sin(ang), 0.35 + 0.5 * (1 - t) + rnd.uniform(-0.1, 0.25)))
                pet = p + out.normalized() * 0.025          # kurzer Blattstiel
                tube(lf.bm, [p, pet], 0.0018, lf.mi("plant_bark"), sides=3, uv_layer=lf.uv)
                _leaf(lf, pet, out, (0, 0, 1), rnd.uniform(0.14, 0.19), "plant_leaf" if t > 0.9 and rnd.random() < 0.6 else "plant_leaf_dark",
                      fold=0.22, curl=rnd.uniform(0.12, 0.30), twist=rnd.uniform(-0.25, 0.25))
            for i in range(5):                              # Krone: Blaetter um die Spitze
                ang = 2 * math.pi * i / 5 + s
                out = Vector((math.cos(ang), math.sin(ang), 1.3))
                _leaf(lf, path[-1], out, (0, 0, 1), rnd.uniform(0.09, 0.12), "plant_leaf", fold=0.2, curl=0.15)
    else:
        for i in range(16):                                 # Rosette aus der Erde, aussen haengend
            ang = i * 2.39996 + rnd.uniform(-0.15, 0.15)
            ring = i / 15
            out = Vector((math.cos(ang), math.sin(ang), 1.6 - 1.2 * ring))
            base = Vector((0.006 * math.cos(ang), 0.006 * math.sin(ang), soil))
            stem_end = base + out.normalized() * (0.025 + 0.02 * ring)
            tube(lf.bm, [base, (base + stem_end) / 2 + Vector((0, 0, 0.006)), stem_end], 0.0016, lf.mi("plant_bark"), sides=3,
                 uv_layer=lf.uv)
            _leaf(lf, stem_end, out, (0, 0, 1), rnd.uniform(0.055, 0.075), "plant_leaf" if ring < 0.3 else "plant_leaf_dark", fold=0.25,
                  curl=0.18 + 0.25 * ring, twist=rnd.uniform(-0.2, 0.2))
    obj = m.finish("furniture", collection)
    for p in obj.data.polygons:
        p.use_smooth = True
    leaves = lf.finish("furniture", collection, bevel=False)
    leaves["no_bevel"] = True                               # Buero-Builder: kein room.bevel nachtraeglich
    for p in leaves.data.polygons:
        p.use_smooth = True
    leaves.parent = obj
    return obj


# ---------------------------------------------------------------- Bilder
def _box(m, x0, x1, y0, y1, z0, z1, mat, skip=()):
    """Quader mit UV in Metern je Seite."""
    v = {(i, j, k): m.bm.verts.new((x, y, z)) for i, x in enumerate((x0, x1)) for j, y in enumerate((y0, y1)) for k, z in enumerate((z0, z1))}
    faces = {"-x": [(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)], "+x": [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)],
             "-y": [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)], "+y": [(0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)],
             "-z": [(0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)], "+z": [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)]}
    for key, idx in faces.items():
        if key in skip:
            continue
        vs = [v[i] for i in idx]
        ax = {"x": (1, 2), "y": (0, 2), "z": (0, 1)}[key[1]]
        m.face(vs, mat, [(vv.co[ax[0]], vv.co[ax[1]]) for vv in vs], smooth=False)


def build_picture(name="bild_1", cell=0, w=0.50, h=0.50, collection=None):
    """Gerahmter Druck: Nussbaum-Rahmen 30 mm, Passepartout, Cover aus dem Atlas (Zelle `cell`), Glas davor (eigenes Objekt,
    nicht gebacken). Rueckseite bei y = 0, Mitte z = 0. -> (bild, glas)"""
    m = _Mesh(name)
    fw, fd = 0.030, 0.028                                   # Rahmenbreite, -tiefe
    x0, x1, z0, z1 = -w / 2, w / 2, -h / 2, h / 2
    for a in ((x0, x0 + fw, z0, z1), (x1 - fw, x1, z0, z1), (x0 + fw, x1 - fw, z0, z0 + fw), (x0 + fw, x1 - fw, z1 - fw, z1)):
        _box(m, a[0], a[1], -fd, 0.0, a[2], a[3], "frame_wood", skip=("+y",))
    mat_w = 0.055                                           # Passepartout-Breite
    ix0, ix1, iz0, iz1 = x0 + fw, x1 - fw, z0 + fw, z1 - fw
    px0, px1, pz0, pz1 = ix0 + mat_w, ix1 - mat_w, iz0 + mat_w, iz1 - mat_w
    yp = -0.012                                             # Passepartout-Ebene
    for a in ((ix0, px0, iz0, iz1), (px1, ix1, iz0, iz1), (px0, px1, iz0, pz0), (px0, px1, pz1, iz1)):
        _box(m, a[0], a[1], yp - 0.0015, yp, a[2], a[3], "passepartout", skip=("+y",))
    # Druck 1 mm hinter dem Passepartout, UV aus dem Atlas
    c, r = cell % ATLAS_N, cell // ATLAS_N
    e = 0.004
    u0, u1 = c / ATLAS_N + e, (c + 1) / ATLAS_N - e
    v0, v1 = 1 - (r + 1) / ATLAS_N + e, 1 - r / ATLAS_N - e
    vs = [m.bm.verts.new(p) for p in ((px0, yp + 0.001, pz0), (px1, yp + 0.001, pz0), (px1, yp + 0.001, pz1), (px0, yp + 0.001, pz1))]
    m.face(vs, "art_print", [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], smooth=False)
    _box(m, ix0, ix1, -0.006, -0.002, iz0, iz1, "passepartout", skip=("+y",))   # Rueckwand (sieht man nur schraeg)
    pic = m.finish("furniture", collection)
    g = _Mesh(f"{name}_glas")
    gv = [g.bm.verts.new(p) for p in ((ix0, -fd + 0.004, iz0), (ix1, -fd + 0.004, iz0), (ix1, -fd + 0.004, iz1), (ix0, -fd + 0.004, iz1))]
    g.face(gv, "picture_glass", [(p.co.x, p.co.z) for p in gv], smooth=False)
    glass = g.finish("prop", collection, bevel=False)
    glass.parent = pic
    return pic, glass


# ---------------------------------------------------------------- Stiftebecher
def build_pen_cup(name="stifte_1", seed=3, collection=None):
    """Keramikbecher 75 x 100 mm mit drei Kugelschreibern, einem Bleistift und einem Leuchtstift - schraeg an den Rand gelehnt."""
    rnd = random.Random(seed)
    m = _Mesh(name)
    _lathe(m, [(0.034, 0.0), (0.037, 0.004), (0.0375, 0.098), (0.0365, 0.100)], "pen_cup", seg=28,
           inside=[(0.034, 0.100), (0.0335, 0.008)])
    pens = [("pen_blue", 0.0045, 0.142), ("pen_black", 0.0045, 0.142), ("pen_red", 0.0045, 0.140), ("pencil_yellow", 0.0040, 0.175),
            ("pen_black", 0.0065, 0.120)]
    placed = []                                             # (foot, tip, radius): Stifte duerfen sich nicht schneiden (Plan v17 Q2)
    for i, (mat, r, length) in enumerate(pens):
        for _try in range(40):
            ang = 2 * math.pi * i / len(pens) + rnd.uniform(-0.3, 0.3)
            tilt = math.radians(rnd.uniform(8, 16))
            foot = Vector((0.016 * math.cos(ang + math.pi), 0.016 * math.sin(ang + math.pi), 0.009))
            d = Vector((math.sin(tilt) * math.cos(ang), math.sin(tilt) * math.sin(ang), math.cos(tilt)))
            tip = foot + d * length
            if all(_seg_dist(foot, tip, f2, t2) > r * 1.12 + r2 * 1.12 + 0.0008 + 0.0015 for f2, t2, r2 in placed):
                break
        placed.append((foot, tip, r))
        sides = 6 if mat == "pencil_yellow" else 10
        tube(m.bm, [foot, foot + d * (length * 0.5), tip], r, m.mi(mat), sides=sides, uv_layer=m.uv)
        if mat == "pencil_yellow":                          # Bleistift: angespitztes Holz unten (steckt im Becher, nicht sichtbar) - oben Endkappe
            _disc_at(m, tip, d, r, "pencil_wood", sides)
        else:                                               # Kappe mit Clip
            tube(m.bm, [tip - d * 0.045, tip], r * 1.12, m.mi("pen_black" if mat != "pen_black" else "pen_blue"), sides=sides, uv_layer=m.uv)
            _disc_at(m, tip, d, r * 1.12, "pen_black" if mat != "pen_black" else "pen_blue", sides)   # wie das Spitzenrohr (Plan v17 Q2)
            side = d.cross(Vector((0, 0, 1))).normalized() if abs(d.z) < 0.999 else Vector((1, 0, 0))
            off = side.cross(d).normalized() * (r * 1.12 + 0.0008)
            tube(m.bm, [tip - d * 0.040 + off, tip - d * 0.004 + off], 0.0007, m.mi("brushed_steel"), sides=4, uv_layer=m.uv)
    # Kleine Notizzettel neben dem Becher, auf zwei freien Tischenden.
    if name in ("stifte_B1", "stifte_C1"):
        for k in range(4):
            a = 0.066 + k*0.0009
            _box(m,a,a+0.078,-0.039,0.039,k*0.002,k*0.002+0.0019,"passepartout")
    if name == "stifte_L1":
        # Keramiktasse mit Henkel, gemeinsam mit dem Becher auf der Platte.
        old = set(m.bm.verts)
        _lathe(m, [(0.03,0),(0.04,0.012),(0.042,0.094),(0.041,0.096)], "pen_cup",
               inside=[(0.038,0.096),(0.036,0.011)])
        _disc(m,0.037,0.068,"frame_wood")
        tube(m.bm,catmull_rom([(0.04,0,0.079),(0.07,0,0.067),(0.069,0,0.032),(0.039,0,0.025)]),
             0.005,m.mi("pen_cup"),sides=10,uv_layer=m.uv)
        for v in set(m.bm.verts)-old:
            v.co.x += 0.116
    obj = m.finish("furniture", collection)
    return obj


def _seg_dist(p1, q1, p2, q2):
    """Kleinster Abstand zweier Strecken (abgetastet, 40 Schritte reichen fuer Stifte)."""
    best = 1e9
    for k in range(41):
        a = p1 + (q1 - p1) * (k / 40)
        u = q2 - p2
        t = max(0.0, min(1.0, (a - p2).dot(u) / max(u.dot(u), 1e-12)))
        best = min(best, (a - (p2 + u * t)).length)
    return best


def _disc_at(m, centre, d, r, mat, sides):
    d = Vector(d).normalized()
    a = d.orthogonal().normalized()
    b = d.cross(a)
    vs = [m.bm.verts.new(centre + (a * math.cos(2 * math.pi * k / sides) + b * math.sin(2 * math.pi * k / sides)) * r) for k in range(sides)]
    m.face(vs, mat, [(math.cos(2 * math.pi * k / sides) * r, math.sin(2 * math.pi * k / sides) * r) for k in range(sides)], smooth=False)


# ---------------------------------------------------------------- Platz pruefen
def footprint(obj):
    """XY-Rechteck (Welt) eines Objekts samt Kindern."""
    bpy.context.view_layer.update()
    xs, ys = [], []
    for o in [obj, *obj.children_recursive]:
        if o.type != "MESH":
            continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            xs.append(w.x)
            ys.append(w.y)
    return min(xs), max(xs), min(ys), max(ys)


def assert_free(obj, others, margin=0.02, what=""):
    """Bricht ab, wenn `obj` (Grundriss) in ein anderes Objekt ragt - Pflanzen nie in Tischen, Stuehlen, Tueren."""
    a = footprint(obj)
    for o in others:
        if o is obj:
            continue
        b = footprint(o)
        if a[0] < b[1] - margin and a[1] > b[0] + margin and a[2] < b[3] - margin and a[3] > b[2] + margin:
            raise RuntimeError(f"[wohnlich] {what or obj.name} ragt in {o.name}: {tuple(round(x, 2) for x in a)} / {tuple(round(x, 2) for x in b)}")


# ---------------------------------------------------------------- Einrichten
WALL_YAW = {"+y": math.pi, "-y": 0.0, "+x": math.pi / 2, "-x": -math.pi / 2}   # Bild-Front (lokal -y) zeigt entlang der Wandnormale


def decorate(spec, blockers=(), rooms=None, collection=None):
    """Baut die Deko eines Bueros. spec: dict mit
      floor:    [(name, x, y, seed)]                       Bodenpflanzen (Name plant_floor_*: Kollider im Spiel)
      pictures: [(name, x, y, z, normal, cell, w, h)]      Bild, Rueckseite auf der Wandflaeche (x, y), Mitte z
      desks:    [(ws, x, y, top, wall_dx, free_dy, plant)]  Stiftebecher (+ Tischpflanze) am freien Tischende
      tops:     [(name, x, y, z, pot, seed)]               Tischpflanze an fester Stelle (Theke)
    blockers: Moebel, in die kein Topf ragen darf. rooms: ROOMS des Bueros - Blaetter bleiben 3 cm vor den Waenden
    (Raum = Buchstabe nach plant_floor_). -> (meshes zum Backen, Glaeser ungebacken)"""
    baked, glass = [], []
    for name, x, y, seed in spec.get("floor", ()):
        p = build_plant(name, "floor", pot="plant_pot" if seed % 3 else "plant_pot_cream", seed=seed, collection=collection)
        p.location = (x, y, 0.0)
        p.rotation_euler.z = seed * 0.7
        if rooms:
            r = rooms[name.split("_")[2][0]]
            x0, x1, y0, y1 = footprint(p)
            p.location.x += max(0.0, r["x0"] + 0.03 - x0) - max(0.0, x1 - (r["x1"] - 0.03))
            p.location.y += max(0.0, r["y0"] + 0.03 - y0) - max(0.0, y1 - (r["y1"] - 0.03))
            x0, x1, y0, y1 = footprint(p)
            if x0 < r["x0"] or x1 > r["x1"] or y0 < r["y0"] or y1 > r["y1"]:
                raise RuntimeError(f"[wohnlich] {name} passt nicht in Raum {r['name']}")
        pot = POTS["floor"].get("saucer", 0.2) + 0.005
        px, py = p.location.x, p.location.y
        for o in blockers:
            b = footprint(o)
            if px - pot < b[1] and px + pot > b[0] and py - pot < b[3] and py + pot > b[2]:
                raise RuntimeError(f"[wohnlich] Topf {name} ({px:.2f}, {py:.2f}) steht in {o.name}")
        print(f"[wohnlich] {name} bei ({px:.2f}, {py:.2f})")
        baked += [p, *p.children]
    for name, x, y, z, normal, cell, w, h in spec.get("pictures", ()):
        pic, gl = build_picture(name, cell=cell, w=w, h=h, collection=collection)
        n = {"+y": (0, 1), "-y": (0, -1), "+x": (1, 0), "-x": (-1, 0)}[normal]
        pic.location = (x + n[0] * 0.002, y + n[1] * 0.002, z)                         # 2 mm Abstand (Aufhaenger)
        pic.rotation_euler.z = WALL_YAW[normal]
        baked.append(pic)
        glass.append(gl)
    for i, (ws, x, y, top, wall_dx, free_dy, plant) in enumerate(spec.get("desks", ())):
        cup = build_pen_cup(f"stifte_{ws}", seed=3 + i, collection=collection)
        if plant:
            pl = build_plant(f"plant_desk_{ws}", "desk", pot=("plant_pot_cream", "plant_pot")[i % 2], seed=11 + i, collection=collection)
            pl.location = (x + wall_dx * 0.20, y + free_dy * 0.64, top)
            pl.rotation_euler.z = i * 1.3
            baked += [pl, *pl.children]
            cup.location = (x - wall_dx * 0.08, y + free_dy * 0.50, top)
        else:
            cup.location = (x + wall_dx * 0.18, y + free_dy * 0.66, top)
        cup.rotation_euler.z = i * 0.9
        baked.append(cup)
    for name, x, y, z, pot, seed in spec.get("tops", ()):
        pl = build_plant(name, "desk", pot=pot, seed=seed, collection=collection)
        pl.location = (x, y, z)
        baked += [pl, *pl.children]
    return baked, glass
