"""Plan v17 A (User 2026-12-22): Landschaft um das Gebaeude, fotorealistisch - Laubbaeume, Buesche, Fernbaeume (Waldrand
am Horizont) und ein Kiesweg mit Stahlkante zur Statue. Alles PBR (ambientCG CC0: Bark007, Leaf001, Gravel022, Metal027).
Export als Vorlagen ohne Lightmap (bake.export_kit -> aussen_natur.glb); das Spiel setzt sie als Instanzen (aussen_natur.js)
und beleuchtet sie mit Sonne und Himmel des Tageslaufs.

Blaetter sind echte Blattflaechen (Kontur aus Leaf001, wie wohnlich._leaf), aber grob: wenige Zeilen, ~10 Dreiecke.
Ursprung: Stammfuss, z nach oben.
"""
import math
import random

from mathutils import Vector

from .props import catmull_rom
from .wohnlich import LEAF, LEAF_RIB, LEAF_V0, LEAF_V1, _Mesh

# Wegachse (Blender x, y; Spiel: x, z = -y) von der Terrasse zur Statue - dieselben Punkte stehen in game/src/aussen_natur.js
WEG = [(5.2, 12.0), (5.6, 18.0), (4.3, 26.0), (5.9, 35.0), (4.8, 44.0), (5.2, 52.0), (5.2, 56.5)]
WEG_BREITE = 1.4


def _taper(m, path, r0, r1, mat, sides=7):
    """Rohr entlang path mit Radius r0 -> r1 (Ast, Stamm), UV in Metern (Rinde)."""
    from .props import _frames
    frames = _frames(path)
    rings, s = [], 0.0
    for i, (p, (t, n, b)) in enumerate(zip(path, frames)):
        if i:
            s += (p - path[i - 1]).length
        r = r0 + (r1 - r0) * i / max(1, len(path) - 1)
        rings.append([(m.bm.verts.new(p + (n * math.cos(a) + b * math.sin(a)) * r), (k / sides * 2 * math.pi * r0 / 0.6, s / 0.6))
                      for k, a in enumerate(2 * math.pi * k / sides for k in range(sides + 1))])
    for i in range(len(rings) - 1):
        for k in range(sides):
            a, b, c, d = rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]
            m.face([a[0], b[0], c[0], d[0]], mat, [a[1], b[1], c[1], d[1]])


def _leaf_lo(m, base, direction, up, length, mat, step=8, curl=0.2):
    """Grobes Blatt: jede step-te Konturzeile von Leaf001, Mittelrippe, leichte Biegung (~10 Dreiecke)."""
    d = Vector(direction).normalized()
    side = d.cross(Vector(up))
    side = side.normalized() if side.length > 1e-6 else d.orthogonal().normalized()
    nrm = side.cross(d).normalized()
    k = length / (LEAF_V1 - LEAF_V0)
    rows_src = list(reversed(LEAF))[::step]
    if rows_src[-1] is not LEAF[0]:
        rows_src.append(LEAF[0])
    rows = []
    for v, ul, ur in rows_src:
        s = (v - LEAF_V0) / (LEAF_V1 - LEAF_V0)
        p0 = Vector(base) + d * (s * length) - nrm * (curl * length * s * s)
        row = []
        for u in (ul, min(max(LEAF_RIB, ul), ur), ur):
            x = (u - LEAF_RIB) * k
            row.append((m.bm.verts.new(p0 + side * x + nrm * (0.15 * abs(x))), (u, v)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(2):
            vs = [a[i], a[i + 1], b[i + 1], b[i]]
            if (vs[0][0].co - vs[1][0].co).length < 1e-5 and (vs[2][0].co - vs[3][0].co).length < 1e-5:
                continue
            if (vs[0][0].co - vs[1][0].co).length < 1e-5:
                m.face([vs[0][0], vs[2][0], vs[3][0]], mat, [vs[0][1], vs[2][1], vs[3][1]])
            elif (vs[2][0].co - vs[3][0].co).length < 1e-5:
                m.face([vs[0][0], vs[1][0], vs[2][0]], mat, [vs[0][1], vs[1][1], vs[2][1]])
            else:
                m.face([x[0] for x in vs], mat, [x[1] for x in vs])


def _crown_leaves(lf, rnd, twigs, n, size, mats, step):
    """Blaetter an den Zweigenden verteilen (aussen dichter), Blattflaeche nach aussen/oben."""
    for i in range(n):
        p, out = twigs[rnd.randrange(len(twigs))]
        jitter = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.7))) * size * 0.9
        pos = p + jitter
        dirv = (out + Vector((rnd.uniform(-0.8, 0.8), rnd.uniform(-0.8, 0.8), rnd.uniform(-0.3, 0.6)))).normalized()
        mat = mats[0] if rnd.random() < 0.55 else mats[1]
        _leaf_lo(lf, pos, dirv, (0, 0, 1), size * rnd.uniform(0.8, 1.2), mat, step=step, curl=rnd.uniform(0.1, 0.3))


def build_tree(name="baum_1", seed=1, height=7.5, leaves=1800, leaf=0.17, step=8, collection=None, crown=(0.35, 0.28, 0.64)):
    """Laubbaum (Ahorn/Linde-Art): Stamm, 5-7 Hauptaeste, je 3-4 Zweige, Blaetter an den Zweigen.
    Krone ~ Ellipsoid: crown = (Radius, Halbhoehe, Mitte) als Anteil der Hoehe; Plan v17 Q6: schmal und hoch = Pappel."""
    rnd = random.Random(seed)
    m = _Mesh(name)
    h = height
    trunk_top = Vector((rnd.uniform(-0.15, 0.15), rnd.uniform(-0.15, 0.15), h * 0.42))
    trunk = catmull_rom([Vector((0, 0, -0.1)), Vector((0.02, 0.0, h * 0.15)), trunk_top * 0.8, trunk_top], samples_per_m=2.5)
    _taper(m, trunk, 0.03 * h, 0.018 * h, "tree_bark", sides=9)
    # Wurzelanlauf: kurze, flache Wuelste
    for k in range(5):
        a = 2 * math.pi * k / 5 + rnd.uniform(-0.3, 0.3)
        root = [Vector((0, 0, 0.35)), Vector((0.25 * math.cos(a), 0.25 * math.sin(a), 0.08)), Vector((0.5 * math.cos(a), 0.5 * math.sin(a), -0.05))]
        _taper(m, catmull_rom(root, samples_per_m=8), 0.012 * h, 0.004 * h, "tree_bark", sides=5)
    crown_c = Vector((0, 0, h * crown[2]))
    rx, rz = h * crown[0], h * crown[1]
    twigs = []
    nb = rnd.randint(5, 7)
    for b in range(nb):
        a = 2 * math.pi * b / nb + rnd.uniform(-0.35, 0.35)
        el = rnd.uniform(-0.15, 0.55)
        tip = crown_c + Vector((math.cos(a) * math.cos(el) * rx * 0.85, math.sin(a) * math.cos(el) * rx * 0.85, math.sin(el) * rz * 0.9))
        start = trunk_top + Vector((0, 0, rnd.uniform(-0.5, 0.4)))
        mid = start.lerp(tip, 0.5) + Vector((0, 0, h * 0.06))
        path = catmull_rom([start, start.lerp(mid, 0.5), mid, tip], samples_per_m=2.0)
        _taper(m, path, 0.010 * h, 0.003 * h, "tree_bark", sides=6)
        for z in range(rnd.randint(3, 4)):              # Zweige
            t = rnd.uniform(0.45, 0.9)
            p = path[int(t * (len(path) - 1))]
            out = (p - crown_c)
            out.z *= 0.6
            out = (out.normalized() + Vector((rnd.uniform(-0.5, 0.5), rnd.uniform(-0.5, 0.5), rnd.uniform(0.0, 0.5)))).normalized()
            q = p + out * rnd.uniform(0.6, 1.2)
            _taper(m, [p, p.lerp(q, 0.5) + Vector((0, 0, 0.1)), q], 0.004 * h, 0.0012 * h, "tree_bark", sides=4)
            twigs += [(q, out), (p.lerp(q, 0.6), out)]
        twigs.append((tip, (tip - crown_c).normalized()))
    lf = _Mesh(f"{name}_laub")
    n_tw = int(leaves * 0.3)
    _crown_leaves(lf, rnd, twigs, n_tw, leaf, ("tree_leaf", "tree_leaf_dark"), step)
    # Krone dicht: Blaetter in der Ellipsoid-Schale (aussen dichter, oben heller), unregelmaessig ausgebeult
    bumps = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.6, 1))).normalized(), rnd.uniform(0.75, 1.1)) for _ in range(14)]
    for i in range(leaves - n_tw):
        v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
        bulge = max(f * max(0.0, v.dot(d)) ** 4 for d, f in bumps)
        r = (0.72 + 0.28 * rnd.random() ** 0.35) * (0.62 + 0.48 * bulge) * (0.85 if v.z < -0.3 else 1.0)
        pos = crown_c + Vector((v.x * rx * r, v.y * rx * r, v.z * rz * r))
        if pos.z < h * 0.40:
            continue
        out = (v + Vector((rnd.uniform(-0.7, 0.7), rnd.uniform(-0.7, 0.7), rnd.uniform(-0.2, 0.7)))).normalized()
        mat = "tree_leaf" if (v.z > 0.1 and rnd.random() < 0.7) or rnd.random() < 0.3 else "tree_leaf_dark"
        _leaf_lo(lf, pos, out, (0, 0, 1), leaf * rnd.uniform(0.8, 1.25), mat, step=step, curl=rnd.uniform(0.1, 0.3))
    obj = m.finish("aussen", collection, bevel=False)
    lv = lf.finish("aussen", collection, bevel=False)
    for o in (obj, lv):
        for p in o.data.polygons:
            p.use_smooth = True
    lv.parent = obj
    obj["leyonet_natur"] = "baum"
    return obj


def build_conifer(name="baum_fichte", seed=1, height=11.0, leaves=6000, leaf=0.14, step=8, collection=None):
    """Plan v17 Q6: Fichte - gerader Stamm bis in die Spitze, Astquirle alle ~0.45 m (unten lang und leicht haengend,
    nach oben kuerzer), Nadelbueschel als kleine, dunkle Blattflaechen an den Aesten; Kegel-Silhouette."""
    rnd = random.Random(seed)
    m = _Mesh(name)
    h = height
    trunk = catmull_rom([Vector((0, 0, -0.1)), Vector((0.03, 0.0, h * 0.4)), Vector((-0.02, 0.02, h * 0.8)), Vector((0, 0, h))],
                        samples_per_m=2.0)
    _taper(m, trunk, 0.022 * h, 0.002 * h, "tree_bark", sides=8)
    twigs = []
    z = h * 0.18
    while z < h * 0.97:
        u = (z - h * 0.18) / (h * 0.80)                         # 0 unten .. 1 Spitze
        reach = (1.0 - u) * h * 0.30 + 0.25
        nb = rnd.randint(5, 7)
        for b in range(nb):
            a = 2 * math.pi * b / nb + rnd.uniform(-0.4, 0.4) + z * 1.7
            d = Vector((math.cos(a), math.sin(a), 0.0))
            p0 = Vector((0, 0, z))
            tip = p0 + d * reach + Vector((0, 0, -reach * (0.25 - 0.35 * u) + rnd.uniform(-0.1, 0.1)))
            mid = p0.lerp(tip, 0.5) + Vector((0, 0, reach * 0.08))
            path = catmull_rom([p0, mid, tip], samples_per_m=3.0)
            _taper(m, path, 0.004 * h * (1.0 - 0.6 * u), 0.0008 * h, "tree_bark", sides=4)
            side = Vector((-d.y, d.x, 0.0))
            for k in range(1, len(path)):
                t = k / (len(path) - 1)
                twigs.append((path[k], (d + Vector((0, 0, -0.3))).normalized()))
                if t > 0.25:                                    # Seitenzweige: Nadelmassen statt Gerippe
                    w = reach * 0.22 * (1.15 - t)
                    for sgn in (-1, 1):
                        q = path[k] + side * sgn * w + Vector((0, 0, -w * 0.25))
                        twigs.append((q, (d + side * sgn * 0.8 + Vector((0, 0, -0.2))).normalized()))
        z += rnd.uniform(0.38, 0.52)
    lf = _Mesh(f"{name}_laub")                  # Spiel sucht <baum>_laub (Hierarchie nach optimize flach)
    for i in range(leaves):
        p, out = twigs[rnd.randrange(len(twigs))]
        pos = p + Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.45))) * leaf * 1.5
        o = (out + Vector((rnd.uniform(-0.8, 0.8), rnd.uniform(-0.8, 0.8), rnd.uniform(-0.6, 0.3)))).normalized()
        mat = "conifer_needle" if rnd.random() < 0.6 else "conifer_needle_dark"
        _leaf_lo(lf, pos, o, (0, 0, 1), leaf * rnd.uniform(0.8, 1.2), mat, step=step, curl=rnd.uniform(0.0, 0.2))
    obj = m.finish("aussen", collection, bevel=False)
    lv = lf.finish("aussen", collection, bevel=False)
    for o in (obj, lv):
        for p in o.data.polygons:
            p.use_smooth = True
    lv.parent = obj
    obj["leyonet_natur"] = "baum"
    return obj


def build_bush(name="busch_1", seed=1, size=1.1, leaves=700, collection=None):
    """Busch (Hainbuche-/Liguster-Art): kurze Triebe aus dem Boden, Blaetter als Halbkugel."""
    rnd = random.Random(seed)
    m = _Mesh(name)
    twigs = []
    for k in range(9):
        a = rnd.uniform(0, 2 * math.pi)
        r = rnd.uniform(0.3, 0.9) * size * 0.55
        tip = Vector((math.cos(a) * r, math.sin(a) * r, size * rnd.uniform(0.45, 0.85)))
        path = [Vector((0, 0, -0.05)), Vector((tip.x * 0.3, tip.y * 0.3, tip.z * 0.4)), tip]
        _taper(m, catmull_rom(path, samples_per_m=5), 0.018, 0.006, "tree_bark", sides=4)
        twigs += [(tip, Vector((tip.x, tip.y, tip.z * 0.8)).normalized()), (path[1].lerp(tip, 0.6), Vector((tip.x, tip.y, 0.3)).normalized())]
    lf = _Mesh(f"{name}_laub")
    ls_ = 0.09 * size / 1.1
    _crown_leaves(lf, rnd, twigs, leaves // 4, ls_, ("bush_leaf", "tree_leaf_dark"), 8)
    c = Vector((0, 0, size * 0.32))
    for i in range(leaves - leaves // 4):                  # Halbkugel-Schale
        v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), abs(rnd.gauss(0, 1)) * 0.9 - 0.1)).normalized()
        r = 0.6 + 0.4 * rnd.random() ** 0.3
        pos = c + Vector((v.x * size * 0.6 * r, v.y * size * 0.6 * r, v.z * size * 0.55 * r))
        if pos.z < 0.04:
            continue
        out = (v + Vector((rnd.uniform(-0.7, 0.7), rnd.uniform(-0.7, 0.7), rnd.uniform(-0.1, 0.6)))).normalized()
        _leaf_lo(lf, pos, out, (0, 0, 1), ls_ * rnd.uniform(0.8, 1.2), "bush_leaf" if v.z > 0.2 or rnd.random() < 0.35 else "tree_leaf_dark",
                 step=8, curl=rnd.uniform(0.1, 0.3))
    obj = m.finish("aussen", collection, bevel=False)
    lv = lf.finish("aussen", collection, bevel=False)
    for o in (obj, lv):
        for p in o.data.polygons:
            p.use_smooth = True
    lv.parent = obj
    obj["leyonet_natur"] = "busch"
    return obj


def build_path(name="aussen_weg", collection=None):
    """Kiesweg (Gravel022) entlang WEG, 1.4 m breit, 1 cm ueber der Wiese, Kanten aus Flachstahl (anthrazit, 6 mm)."""
    m = _Mesh(name)
    pts = catmull_rom([Vector((x, y, 0.0)) for x, y in WEG], samples_per_m=1.5)
    hw = WEG_BREITE / 2
    s = 0.0
    prev = None
    rows = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = Vector((-t.y, t.x, 0.0))
        if prev is not None:
            s += (p - prev).length
        prev = p
        rows.append((p, n, s))
    z = -0.012
    for (p0, n0, s0), (p1, n1, s1) in zip(rows, rows[1:]):
        a, b = p0 - n0 * hw, p0 + n0 * hw
        c, d = p1 + n1 * hw, p1 - n1 * hw
        V = [m.bm.verts.new((q.x, q.y, z)) for q in (a, b, c, d)]
        m.face(V, "path_gravel", [(-hw / 1.2, s0 / 1.2), (hw / 1.2, s0 / 1.2), (hw / 1.2, s1 / 1.2), (-hw / 1.2, s1 / 1.2)])
        for sg in (-1, 1):                               # Stahlkante: 6 mm stark, 3 cm ueber den Kies
            e0, e1 = p0 + n0 * sg * hw, p1 + n1 * sg * hw
            o0, o1 = e0 + n0 * sg * 0.006, e1 + n1 * sg * 0.006
            for (q0, q1, qa, qb) in ((e0, e1, o1, o0),):
                top = [m.bm.verts.new((q.x, q.y, 0.018)) for q in (q0, q1, qa, qb)]
                m.face(top if sg > 0 else list(reversed(top)), "path_edge", [(0, s0), (0, s1), (0.006, s1), (0.006, s0)])
            for (q0, q1) in ((e0, e1), (o0, o1)):
                wall = [m.bm.verts.new((q.x, q.y, zz)) for q, zz in ((q0, -0.03), (q1, -0.03), (q1, 0.018), (q0, 0.018))]
                f = m.face(wall, "path_edge", [(s0, 0), (s1, 0), (s1, 0.05), (s0, 0.05)])
                f.normal_update()
    obj = m.finish("aussen", collection, bevel=False)
    for p in obj.data.polygons:
        p.use_smooth = False
    obj["leyonet_natur"] = "weg"
    return obj
