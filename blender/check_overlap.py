"""Plan v17 Q2: strenge Ueberlappungspruefung (Mesh gegen Mesh), Z-Fighting und Schwebe-Test.

In einem Task:  import check_overlap; ok, data = check_overlap.report(out_path, objs)

1. Durchdringung: Ecken eines Objekts, die tiefer als TOL in einem geschlossenen anderen Objekt stecken
   (naechster Punkt auf B, Ecke liegt auf der Rueckseite der Flaeche). Tiefe = Abstand zur Oberflaeche.
2. Z-Fighting: Flaechen zweier Objekte (oder zweier Materialien eines Objekts) liegen deckungsgleich
   (Abstand < ZTOL, gleiche Richtung), das flackert im Spiel.
3. Schweben: Objekt beruehrt nichts (kleinster Abstand seiner Ecken zu einem anderen Objekt > TOL).

Ausnahmen nur mit Begruendung in ALLOW (Namensmuster-Paare). Ausgewertet wird das ausgewertete Mesh (mit Modifiern).
"""
import json
import math
import re

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

TOL = 0.0015      # 1.5 mm Durchdringung (Bevel 0.5 mm, Rundungen)
ZTOL = 0.0005     # 0.5 mm: darunter flimmert es auf 10 m Distanz (Tiefenpuffer des Spiels)
FLOAT_TOL = 0.002  # 2 mm Abstand = schwebt

# (Muster A, Muster B, Begruendung): erlaubte Durchdringungen
ALLOW = [
    (r"^stifte", r"^(pen_cup|stifte)", "Stifte stecken im Becher"),
    (r"^glass_front_frame$", r"^glass_front$", "Scheibe sitzt 5 mm in der Falz des Rahmens"),
]


def _mesh_world(obj, depsgraph):
    ev = obj.evaluated_get(depsgraph)
    me = ev.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.transform(obj.matrix_world)
    bm.normal_update()
    ev.to_mesh_clear()
    return bm


def _closed(bm):
    return all(e.is_manifold for e in bm.edges) if bm.edges else False


_DIRS = (Vector((0.0, 0.0, 1.0)), Vector((1.0, 0.0, 0.0)), Vector((0.267, 0.535, 0.802)))


def _inside(bvh, c):
    """Strahl-Test: ungerade Zahl von Schnitten = innen (Mehrheit aus drei Richtungen). Der Normalen-Test allein
    irrt an Kanten zusammengefuegter Meshes (naechster Punkt auf einer Kante, Normale der falschen Flaeche)."""
    votes = 0
    for d in _DIRS:
        o, n = c.copy(), 0
        for _ in range(200):
            loc, _, _, dist = bvh.ray_cast(o, d)
            if loc is None:
                break
            n += 1
            o = loc + d * 1e-5
        votes += n % 2
    return votes >= 2


def _over(c, n, loc, nrm, d):
    """Z-Fighting nur, wenn die fremde Flaeche wirklich unter/ueber dem Mittelpunkt liegt (seitlicher Versatz ~0) und
    gleich ausgerichtet ist. Eine Nachbarflaeche, die nur an einer Kante anstoesst, liefert den Kantenpunkt (seitlich)."""
    if loc is None or d >= ZTOL or nrm.dot(n) <= 0.999:
        return False
    v = c - loc
    return (v - n * v.dot(n)).length < 1e-5


def _allowed(a, b):
    for pa, pb, why in ALLOW:
        if (re.search(pa, a) and re.search(pb, b)) or (re.search(pa, b) and re.search(pb, a)):
            return why
    return None


# Schwebe-Test ueberspringen (Muster, Begruendung)
FLOAT_SKIP = [
    (r"^outside_(sky|meadow)$", "Umgebung (Himmelskuppel, Gelaende)"),
    (r"^floor_tile_loose$", "Vorlage, liegt versteckt unter dem Rohboden; das Spiel zeigt sie erst angehoben"),
]


def report(out_path=None, objs=None, float_skip=r"^$"):
    """Returns (ok, data). objs: zu pruefende Mesh-Objekte (Default: alle sichtbaren Meshes der Szene)."""
    dg = bpy.context.evaluated_depsgraph_get()
    objs = [o for o in (objs or bpy.context.scene.objects) if o.type == "MESH" and not o.hide_render]
    info = {}
    for o in objs:
        bm = _mesh_world(o, dg)
        if not bm.verts:
            bm.free()
            continue
        co = [v.co.copy() for v in bm.verts]
        # Pruefpunkte: Ecken, Kantenmitten, Flaechenmitten (Ecken allein liegen oft genau auf der fremden Oberflaeche)
        pts = co + [(e.verts[0].co + e.verts[1].co) / 2 for e in bm.edges] + [f.calc_center_median() for f in bm.faces]
        lo = Vector((min(c.x for c in co), min(c.y for c in co), min(c.z for c in co)))
        hi = Vector((max(c.x for c in co), max(c.y for c in co), max(c.z for c in co)))
        faces = [(f.calc_center_median(), f.normal.copy(), f.material_index, f.calc_area()) for f in bm.faces]
        info[o.name] = dict(bvh=BVHTree.FromBMesh(bm), co=co, pts=pts, lo=lo, hi=hi, closed=_closed(bm), faces=faces,
                            mats=[s.material.name if s.material else "" for s in o.material_slots])
        bm.free()

    names = list(info)
    hit = lambda a, b, t: all(a["lo"][i] - t <= b["hi"][i] and b["lo"][i] - t <= a["hi"][i] for i in range(3))
    durch, zfight, allowed = [], [], []
    for i, na in enumerate(names):
        A = info[na]
        for nb in names[i + 1:]:
            B = info[nb]
            if not hit(A, B, TOL):
                continue
            # 1. Durchdringung in beide Richtungen
            for (n1, X), (n2, Y) in (((na, A), (nb, B)), ((nb, B), (na, A))):
                if not Y["closed"]:
                    continue
                deep, cnt, wo = 0.0, 0, None
                for c in X["pts"]:
                    if not all(Y["lo"][k] - TOL <= c[k] <= Y["hi"][k] + TOL for k in range(3)):
                        continue
                    loc, nrm, _, d = Y["bvh"].find_nearest(c)
                    if loc is not None and d > TOL and (c - loc).dot(nrm) < 0 and _inside(Y["bvh"], c):
                        cnt += 1
                        if d > deep:
                            deep, wo = d, c
                if cnt:
                    rec = dict(a=n1, b=n2, tiefe_mm=round(deep * 1000, 1), punkte=cnt, wo=[round(v, 3) for v in wo])
                    why = _allowed(n1, n2)
                    (allowed if why else durch).append({**rec, **({"warum": why} if why else {})})
            # 2. Z-Fighting zwischen zwei Objekten (beide Richtungen)
            zf = 0
            for X, Y in ((A, B), (B, A)):
                for c, n, _, area in X["faces"]:
                    if area < 1e-6 or not all(Y["lo"][k] - ZTOL <= c[k] <= Y["hi"][k] + ZTOL for k in range(3)):
                        continue
                    loc, nrm, _, d = Y["bvh"].find_nearest(c)
                    if _over(c, n, loc, nrm, d):
                        zf += 1
            if zf:
                zfight.append(dict(a=na, b=nb, flaechen=zf))
    # 2b. Z-Fighting innerhalb eines Objekts (zwei Materialien deckungsgleich)
    for na, A in info.items():
        zf, paare, wo = 0, set(), []
        mat = lambda i: A["mats"][i] if i < len(A["mats"]) else str(i)
        for c, n, mi, area in A["faces"]:
            if area < 1e-6:
                continue
            for loc, nrm, idx, d in A["bvh"].find_nearest_range(c, ZTOL):
                if idx is not None and A["faces"][idx][2] != mi and _over(c, n, loc, nrm, d):
                    zf += 1
                    paar = tuple(sorted((mat(mi), mat(A["faces"][idx][2]))))
                    paare.add(paar)
                    if len(wo) < 8:
                        wo.append([*paar, [round(v, 3) for v in c], [round(v, 2) for v in n]])
                    break
        if zf:
            zfight.append(dict(a=na, b=na, flaechen=zf, innen=True, materialien=sorted(paare), wo=wo))
    # 3. Schweben: beruehrt kein anderes Objekt
    schweb = []
    for na, A in info.items():
        if re.search(float_skip, na) or any(re.search(p, na) for p, _ in FLOAT_SKIP):
            continue
        best = math.inf
        for nb, B in info.items():
            if nb == na or not hit(A, B, 0.05):
                continue
            if hit(A, B, 0.0) and A["bvh"].overlap(B["bvh"]):   # Dreiecke schneiden sich: beruehrt (Stamm durch Erde)
                best = 0.0
                break
            for X, Y in ((A, B), (B, A)):     # beide Richtungen: grosse Flaechen beruehren kleine Objekte mitten drin
                for c in X["pts"]:
                    if not all(Y["lo"][k] - 0.05 <= c[k] <= Y["hi"][k] + 0.05 for k in range(3)):
                        continue
                    loc, _, _, d = Y["bvh"].find_nearest(c, 0.05)
                    if loc is not None:
                        best = min(best, d)
                        if best <= FLOAT_TOL:
                            break
                if best <= FLOAT_TOL:
                    break
            if best <= FLOAT_TOL:
                break
        if best > FLOAT_TOL:
            schweb.append(dict(a=na, abstand_mm=None if best == math.inf else round(best * 1000, 1)))

    durch.sort(key=lambda r: -r["tiefe_mm"])
    data = dict(objekte=len(info), durchdringung=durch, z_fighting=zfight, schwebt=schweb, erlaubt=allowed,
                toleranz_mm=dict(durchdringung=TOL * 1000, z=ZTOL * 1000, schweben=FLOAT_TOL * 1000))
    ok = not durch and not zfight and not schweb
    print(f"[overlap] {len(info)} Objekte: {len(durch)} Durchdringungen, {len(zfight)} Z-Fighting, {len(schweb)} schwebend,"
          f" {len(allowed)} erlaubt -> {'OK' if ok else 'FEHLER'}")
    for r in durch[:40]:
        print(f"  DURCH {r['a']} in {r['b']}: {r['tiefe_mm']} mm ({r['punkte']} Punkte, tiefster bei {r['wo']})")
    for r in zfight[:40]:
        print(f"  ZFIGHT {r['a']} / {r['b']}: {r['flaechen']} Flaechen {r.get('materialien', '')} {r.get('wo', '')}")
    for r in schweb[:40]:
        print(f"  SCHWEBT {r['a']}: {r['abstand_mm']} mm")
    if out_path:
        with open(out_path, "w") as f:
            json.dump(data, f, indent=1)
    return ok, data
