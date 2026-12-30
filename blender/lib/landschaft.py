"""Plan v17 A (User 2026-12-22): Landschaft um das Gebaeude, fotorealistisch - Laubbaeume, Buesche, Fernbaeume (Waldrand
am Horizont) und ein Kiesweg mit Stahlkante zur Statue. Alles PBR (ambientCG CC0: Bark007, Leaf001, Gravel022, Metal027).
Export als Vorlagen ohne Lightmap (bake.export_kit -> aussen_natur.glb); das Spiel setzt sie als Instanzen (aussen_natur.js)
und beleuchtet sie mit Sonne und Himmel des Tageslaufs.

Geknickte Blattflaechen mit vier Dreiecken und Opazitaetsmaske aus Leaf001.
Ursprung: Stammfuss, z nach oben.
"""
import math
import random

from mathutils import Vector

from .props import catmull_rom
from .wohnlich import LEAF_RIB, LEAF_V0, LEAF_V1, _Mesh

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
    """Geknickte Blattspreite. Die Kontur bleibt auch ohne Alpha-Test im Spiel erhalten."""
    d = Vector(direction).normalized()
    side = d.cross(Vector(up))
    side = side.normalized() if side.length > 1e-6 else d.orthogonal().normalized()
    normal = side.cross(d).normalized()
    # Basis, zwei Schultern, Mittelrippe und Spitze innerhalb des ersten Leaf001-Motivs.
    width, shoulder = getattr(m, "shape", (0.29, 0.44))
    p = Vector(base)
    mid = p + length*(shoulder*d - curl*shoulder**2*normal)
    pts = [p, mid-side*width*length, mid+normal*0.066*length,
           mid+side*width*length, p+length*(d-curl*normal)]
    uv = [(LEAF_RIB,LEAF_V0), (0.026,0.57), (LEAF_RIB,0.56), (0.479,0.57), (LEAF_RIB,LEAF_V1)]
    verts = [m.bm.verts.new(v) for v in pts]
    for face in ((0,2,1),(0,3,2),(1,2,4),(2,3,4)):
        m.face([verts[k] for k in face],mat,[uv[k] for k in face])


def _thin_leaves(bm):
    """Bei fast deckungsgleichen Blattflaechen das jeweils spaetere ganze Blatt entfernen."""
    import bmesh
    from mathutils.bvhtree import BVHTree

    bm.normal_update()
    bm.faces.index_update()
    tree = BVHTree.FromBMesh(bm)
    remove = set()
    for face in bm.faces:
        # _leaf_lo erzeugt vier aufeinanderfolgende Dreiecke je Blatt.
        leaf = face.index // 4
        for _, normal, idx, _ in tree.find_nearest_range(face.calc_center_median(), 0.00065):
            other = idx // 4
            if other != leaf and abs(normal.dot(face.normal)) > 0.998:
                remove.add(max(leaf, other))
    verts = {v for f in bm.faces if f.index // 4 in remove for v in f.verts}
    if verts:
        bmesh.ops.delete(bm, geom=list(verts), context="VERTS")


def _crown_leaves(lf, rnd, twigs, n, size, mats, step):
    """Blaetter an den Zweigenden verteilen (aussen dichter), Blattflaeche nach aussen/oben."""
    for i in range(n):
        p, out = twigs[rnd.randrange(len(twigs))]
        jitter = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.7))) * size * 0.9
        pos = p + jitter
        dirv = (out + Vector((rnd.uniform(-0.8, 0.8), rnd.uniform(-0.8, 0.8), rnd.uniform(-0.3, 0.6)))).normalized()
        mat = mats[0] if rnd.random() < 0.55 else mats[1]
        _leaf_lo(lf, pos, dirv, (0, 0, 1), size * rnd.uniform(0.8, 1.2), mat, step=step, curl=rnd.uniform(0.1, 0.3))


def build_tree(name="baum_1", seed=1, height=7.5, leaves=1800, leaf=0.17, step=8, collection=None, crown=(0.35, 0.28, 0.64), species="buche"):
    """Laubbaum (Ahorn/Linde-Art): Stamm, 5-7 Hauptaeste, je 3-4 Zweige, Blaetter an den Zweigen.
    Krone ~ Ellipsoid: crown = (Radius, Halbhoehe, Mitte) als Anteil der Hoehe; Plan v17 Q6: schmal und hoch = Pappel."""
    rnd = random.Random(seed)
    m = _Mesh(name)
    h = height
    trunk_top = Vector((rnd.uniform(-0.15, 0.15), rnd.uniform(-0.15, 0.15), h * 0.355))
    trunk = catmull_rom([Vector((0, 0, -0.1)), Vector((0.02, 0.0, h * 0.15)), trunk_top * 0.8, trunk_top], samples_per_m=2.5)
    _taper(m, trunk, min(0.027*h,0.22), min(0.016*h,0.135), "tree_bark", sides=9)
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
        start = trunk[rnd.randrange(max(0, len(trunk)-4),len(trunk))]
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
    lf.shape = {"buche": (0.30,0.49), "ahorn": (0.46,0.54), "linde": (0.38,0.35),
                "pappel": (0.26,0.42)}[species]
    # Keine geschlossene Ellipsoidschale. Jede Astgruppe traegt eine eigene
    # Blattwolke, zwischen den Gruppen bleiben Blickfenster zum Himmel.
    mats = ("tree_leaf", "tree_leaf_dark")
    if species == "linde":
        mats = ("bush_leaf", "tree_leaf")
    if name.endswith("_2b"):
        mats = (mats[0], mats[0])
    count = leaves//5
    _crown_leaves(lf, rnd, twigs, count, leaf, mats, step)
    clusters = []
    for k in range(27):
        a = k*2.39996 + rnd.uniform(-0.32,0.32)
        z = (k+0.5)/27*1.58-0.60
        r = math.sqrt(1-z*z)*rnd.uniform(0.48,0.90)
        if species == "linde":
            r *= 1.0-0.34*z
        elif species == "ahorn":
            r *= 0.87+0.22*math.cos(3*a+seed)
        centre = crown_c + Vector((rx*r*math.cos(a),rx*r*math.sin(a),rz*z))
        spread = rnd.uniform(0.22,0.40)
        clusters.append((centre,spread))
        near = min(twigs, key=lambda t:(t[0]-centre).length_squared)[0]
        if (centre-near).length > 0.45:
            _taper(m,[near,near.lerp(centre,0.48)+Vector((0,0,0.12)),centre],0.017,0.004,"tree_bark",4)
    for i in range(leaves-count):
        centre,spread = rnd.choice(clusters)
        v = Vector((rnd.gauss(0,1),rnd.gauss(0,1),rnd.gauss(0,1))).normalized()
        pos = centre+Vector((rx*v.x,rx*v.y,rz*v.z))*spread*rnd.random()**0.36
        out = (v+Vector((rnd.uniform(-0.55,0.55),rnd.uniform(-0.55,0.55),rnd.uniform(-0.5,0.6)))).normalized()
        bright = 0.51 + 0.29*(pos.z-crown_c.z)/rz + 0.14*v.z
        mat = mats[0] if rnd.random() < bright else mats[1]
        _leaf_lo(lf,pos,out,(0,0,1),leaf*rnd.uniform(0.74,1.24),mat,curl=rnd.uniform(0.10,0.40))
    obj = m.finish("aussen", collection, bevel=False)
    _thin_leaves(lf.bm)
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
    _taper(m, trunk, 0.016 * h, 0.002 * h, "tree_bark", sides=8)
    twigs = []
    z = h * 0.18
    while z < h * 0.97:
        u = (z - h * 0.18) / (h * 0.80)                         # 0 unten .. 1 Spitze
        reach = ((1.0 - u) * h * 0.26 + 0.23)*rnd.uniform(0.82,1.10)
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
    lf.shape = (0.33,0.36)
    for i in range(leaves):
        p, out = twigs[rnd.randrange(len(twigs))]
        pos = p + Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.45))) * leaf * 0.72
        o = (out + Vector((rnd.uniform(-0.8, 0.8), rnd.uniform(-0.8, 0.8), rnd.uniform(-0.6, 0.3)))).normalized()
        mat = "conifer_needle" if name.endswith("_2b") or rnd.random() < 0.53 else "conifer_needle_dark"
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
    """Busch (Hainbuche-/Liguster-Art): mehrere verzweigte Stockausschlaege."""
    rnd = random.Random(seed)
    m = _Mesh(name)
    twigs = []
    for k in range(9):
        a = rnd.uniform(0, 2 * math.pi)
        r = rnd.uniform(0.4, 1.0) * size * 0.64
        tip = Vector((math.cos(a) * r, math.sin(a) * r, size * rnd.uniform(0.28, 0.97)))
        path = [Vector((0, 0, -0.05)), Vector((tip.x * 0.3, tip.y * 0.3, tip.z * 0.4)), tip]
        _taper(m, path, 0.018, 0.006, "tree_bark", sides=5)
        for sign in (-1,1):
            start = path[1].lerp(tip, rnd.uniform(0.22,0.72))
            out = Vector((math.cos(a+sign),math.sin(a+sign),rnd.uniform(0.35,1.25))).normalized()
            end = start + out*size*rnd.uniform(0.16,0.35)
            _taper(m,[start,end],0.006,0.0015,"tree_bark",4)
            twigs.append((end,out))
        twigs.append((tip,tip.normalized()))
        base = path[1]
        low = Vector((tip.x*0.93,tip.y*0.93,size*rnd.uniform(0.15,0.35)))
        _taper(m,[base,low],0.006,0.001,"tree_bark",4)
        twigs.append((low,low.normalized()))
    lf = _Mesh(f"{name}_laub")
    lf.shape = (0.32,0.45)
    # Gegenstaendige Blattpaare wachsen direkt aus verholzten Seitentrieben.
    # Die Anzahl der Blaetter bleibt unabhaengig vom Zweigraster konfigurierbar.
    for i in range(0,leaves,8):
        start,axis = twigs[(i//8)%len(twigs)]
        a = i*0.299995 + seed
        direction = (axis*0.55+Vector((math.cos(a),math.sin(a),rnd.uniform(-0.55,1.15)))).normalized()
        end = start + direction*size*rnd.uniform(0.115,0.255)
        _taper(m,[start,end],0.0028,0.0009,"tree_bark",3)
        lateral = direction.orthogonal().normalized()
        across = direction.cross(lateral).normalized()
        for j in range(min(8,leaves-i)):
            t = (j//2+1)/4
            origin = start.lerp(end,t)
            side = lateral if j//2%2 else across
            out = (direction*0.52 + side*(-1 if j%2 else 1) + Vector((0,0,0.24))).normalized()
            mat = "bush_leaf" if rnd.random() < 0.38+0.36*t else "tree_leaf_dark"
            _leaf_lo(lf,origin,out,(0,0,1),size*rnd.uniform(0.084,0.135),mat,curl=rnd.uniform(0.15,0.44))
    obj = m.finish("aussen", collection, bevel=False)
    _thin_leaves(lf.bm)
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
    _verge(m, rows, hw)
    obj = m.finish("aussen", collection, bevel=False)
    for p in obj.data.polygons:
        p.use_smooth = False
    obj["leyonet_natur"] = "weg"
    return obj


def _ground_maps(hd):
    """Farbbaender fuer die Randhalme und feine, kuehlere Fernkronen."""
    import numpy as np
    from . import textures, rz_finish
    n = 1024 if hd else 512
    root = textures.OUT / "wiese"
    root.mkdir(exist_ok=True,parents=True)
    noise = rz_finish._noise(n,n,53)
    clump = rz_finish._noise(n,32,54)
    y = np.arange(n,dtype=np.float32)[:,None]/n
    tones = np.array([(86,117,46),(107,129,53),(75,100,39),(174,153,88)],np.float32)
    for name in ("verge_grass","forest_leaf"):
        paths = {key:root/f"{name}_{suffix}.png" for key,suffix in
                 (("BaseColor","color"),("NormalGL","normal"),("ORM","orm"))}
        if name == "verge_grass":
            value = (0.6+0.50*((y*4)%1)+0.045*noise+0.04*clump)
            rgb = tones[(y*4).astype(int)]*value[:,:,None]
        else:
            value = 0.99+0.085*noise+0.10*clump+0.08*rz_finish._noise(n,9,92)
            rgb = np.array([66,88,55],np.float32)*value[:,:,None]
        rz_finish._write(paths,np.clip(rgb,20,240)/255,noise*0.00022,0.83+0.035*noise,1)
        textures.SETS[name].update(procedural=paths,size=n)


def _verge(m, rows, hw):
    """Kurze geneigte Halme ausserhalb der Stahlkante, direkt im Weg-Mesh."""
    rng = random.Random(505)
    def tuft(p,n,dist):
        for _ in range(5):
            a = rng.uniform(0,math.tau)
            w = Vector((math.cos(a),math.sin(a),0))*rng.uniform(0.004,0.009)
            root = p+Vector((rng.uniform(-0.025,0.025),rng.uniform(-0.025,0.025),-0.022))
            tip = root+Vector((w.y*3,-w.x*3,rng.uniform(0.043,0.088)+0.19*dist))-n*0.031
            tone = rng.randrange(10)
            v = (3 if tone == 9 else tone%3)*0.25
            u = rng.random()*0.95
            m.face([m.bm.verts.new(q) for q in (root-w,root+w,tip)],"verge_grass",
                   [(u,v+0.026),(u+0.018,v+0.026),(u+0.009,v+0.222)],smooth=False)
    for (p,n,s),(q,_,t) in zip(rows,rows[1:]):
        for sign in (-1,1):
            for _ in range(round((t-s)*19)):
                if rng.random() < 0.84*(s/45)**1.35:
                    continue
                d = rng.uniform(0.038,0.26)
                tuft(p.lerp(q,rng.random())+n*sign*(hw+d),n*sign,d)
    for a,b in ((-6.0,4.40),(6.0,14.0)):
        for _ in range(round((b-a)*16)):
            d = rng.uniform(0.04,0.23)
            tuft(Vector((rng.uniform(a,b),12+d,0)),Vector((0,1,0)),d)


def build_forest():
    """Niedrige gemeinsame Silhouette und versetzte Laub- und Nadelkronen im Dunst."""
    rng = random.Random(118)
    m = _Mesh("baum_fern")
    leaves = _Mesh("baum_fern_laub")
    # Gemeinsamer Unterwuchs laesst die Stammreihe im Schatten verschwinden.
    crowns = [(0,0,3.6,5.7),(-3.8,0,6.1,2.0),(-1.9,0.8,8.3,2.3),
              (0.8,0,6.6,2.2),(3.3,0,7.1,2.1),(-0.4,-2,5.1,1.9),(2,2,4.3,1.8)]
    for x,y,h,r in crowns:
        prev = None
        for j,(z,width) in enumerate(((-0.14,0.72),(0.48*h,0.95),(0.73*h,1),(0.94*h,0.62),(h,0.18))):
            ring = []
            for k in range(10):
                a = k*math.tau/10
                radius = r*width*rng.uniform(0.76,1.16)
                point = Vector((x+radius*math.cos(a),y+radius*math.sin(a),
                                z+(rng.uniform(-0.39,0.39) if j else 0)))
                ring.append(m.bm.verts.new(point))
                # Geteilte Randbueschel brechen die glatten Kanten der Ferngeometrie.
                if j in (2,3,4):
                    for _ in range(2):
                        direction = Vector((math.cos(a),math.sin(a),rng.uniform(0.18,1.25))).normalized()
                        side = Vector((-math.sin(a),math.cos(a),rng.uniform(-0.45,0.45)))
                        size = rng.uniform(0.37,0.89)
                        pts = [point-side*size,point+side*size,point+direction*size*1.27]
                        leaves.face([leaves.bm.verts.new(p) for p in pts],"forest_leaf",[(0,0),(1,0),(0.5,1)])
            if prev:
                for k in range(10):
                    u,v = k/10,j/4
                    m.face([prev[k-1],prev[k],ring[k],ring[k-1]],"forest_leaf",
                           [(u,v-0.25),(u+0.1,v-0.25),(u+0.1,v),(u,v)])
            prev = ring
        m.face(ring,"forest_leaf",[(v.co.x/6,v.co.y/6) for v in ring])
    for x,y,h in ((-3,1,9.5),(0.12,0,10.7),(2.2,-1,8.9)):
        for j in range(5):
            peak = h-j*1.18
            for k in range(11):
                a = k*math.tau/11+j
                def edge(angle):
                    radius = (0.68+j*0.26)*rng.uniform(0.79,1.24)
                    return (x+radius*math.cos(angle),y+radius*math.sin(angle),peak-rng.uniform(2.1,2.9))
                leaves.face([leaves.bm.verts.new(p) for p in (edge(a),edge(a+0.68),(x,y,peak))],
                            "forest_leaf",[(0,0),(1,0),(0.5,1)])
    obj = m.finish("aussen",bevel=False)
    leaves.finish("aussen",bevel=False).parent = obj
    obj["leyonet_natur"] = "baum"
    return obj


def build_kit(hd=False):
    """Alte Vorlagen zuerst in unveraenderter Reihenfolge, dann je eine zweite Wuchsform."""
    _ground_maps(hd)
    trees, extra = [], []
    for name, species, seed, h, crown, length in [
        ("baum_1","buche",3,7.5,(0.40,0.30,0.65),0.263),
        ("baum_2","ahorn",11,8.8,(0.37,0.33,0.64),0.245),
        ("baum_3","linde",21,6.8,(0.32,0.37,0.63),0.224),
        ("baum_pappel","pappel",31,13.0,(0.13,0.38,0.59),0.235)]:
        for alt in (False,True):
            if alt and species == "pappel":
                continue
            target = extra if alt else trees
            target.append(build_tree(name if not alt else "baum_"+species+"_2b",
                                     seed=seed+97*alt,height=h*(0.92 if alt else 1.0),
                                     leaves=10500 if hd else 5500,leaf=length*(0.78 if hd else 1),
                                     crown=crown,species=species))
    for target,name,seed,h in ((trees,"baum_fichte",41,11),(extra,"baum_fichte_2b",87,9.8)):
        target.append(build_conifer(name,seed=seed,height=h,leaves=14000 if hd else 7300,leaf=0.27 if hd else 0.345))
    bushes = [build_bush("busch_1",seed=5,size=1.1,leaves=2400 if hd else 1450),
              build_bush("busch_2",seed=8,size=0.83,leaves=1800 if hd else 1050)]
    return trees,bushes,build_forest(),build_path(),extra
