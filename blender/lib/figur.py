"""Plan v16 T1 (User 2026-12-23): Gliederpuppe fuer Mitspieler im Team - ohne Skelett (CLAUDE.md: nie selbst riggen).
Einzelteile mit dem Drehpunkt im Gelenk, als Baum verschachtelt:

  figur (Becken, Drehpunkt Huefte)
    figur_rumpf -> figur_kopf -> figur_muetze
                -> figur_oberarm_l/r -> figur_unterarm_l/r -> figur_hand_l/r
    figur_oberschenkel_l/r -> figur_unterschenkel_l/r -> figur_schuh_l/r

Das Spiel (game/src/avatars.js) dreht die Gelenke selbst (Gehen, Rennen, Ducken, Greifen). Jacke und Muetze bekommen dort
die Teamfarbe (Material figur_jacke: helles Grau, das Spiel setzt die Farbe). Massstab 1.75 m, Augenhoehe 1.62 m
wie die eigene Kamera. Blick nach Blender +y (= Spiel -z). Materialien ambientCG (Fabric030, Plastic012A), Bevel 0.5 mm.
"""
import math

from mathutils import Vector

from .wohnlich import _Mesh

SIDES = 14


def _loft(m, rings, mat, cx=0.0, cy=0.0, sides=SIDES, cap0=True, cap1=True):
    """Koerper aus Ellipsen-Ringen entlang z: rings = [(z, rx, ry, dy)], dy verschiebt den Ring nach vorn (+y).
    UV: u um den Koerper, v entlang z, beides in Metern (Stoff-Kachel)."""
    before = set(m.bm.faces)
    vs, s = [], 0.0
    for i, (z, rx, ry, dy) in enumerate(rings):
        if i:
            s += abs(z - rings[i - 1][0])
        circ = math.pi * (rx + ry)
        vs.append([(m.bm.verts.new((cx + rx * math.sin(a), cy + dy + ry * math.cos(a), z)), (k / sides * circ, s))
                   for k, a in enumerate(2 * math.pi * k / sides for k in range(sides + 1))])
    for i in range(len(vs) - 1):
        lo, hi = vs[i], vs[i + 1]
        if rings[i][0] > rings[i + 1][0]:
            lo, hi = hi, lo
        for k in range(sides):
            a, b, c, d = lo[k], lo[k + 1], hi[k + 1], hi[k]
            m.face([a[0], b[0], c[0], d[0]], mat, [a[1], b[1], c[1], d[1]])
    for ring, flip, on in ((vs[0], rings[0][0] < rings[-1][0], cap0), (vs[-1], rings[-1][0] > rings[0][0], cap1)):
        if not on:
            continue
        ring = ring[:-1]
        if ring[0][0].co.z != ring[0][0].co.z:
            continue
        ctr = sum((v.co for v, _ in ring), Vector()) / len(ring)
        c = m.bm.verts.new(ctr)
        for k in range(len(ring)):
            a, b = ring[k], ring[(k + 1) % len(ring)]
            tri = [c, b[0], a[0]] if flip else [c, a[0], b[0]]
            m.face(tri, mat, [(0.5, 0.5), (0.0, 0.0), (1.0, 0.0)])
    # Normalen nach aussen: vom Schwerpunkt des Teils weg (Ringe laufen im Uhrzeigersinn, die Deckel je nach Richtung)
    new = [f for f in m.bm.faces if f not in before]
    mid = sum((v.co for f in new for v in f.verts), Vector()) / sum(len(f.verts) for f in new)
    for f in new:
        f.normal_update()
        if f.normal.dot(f.calc_center_median() - mid) < 0:
            f.normal_flip()


def _part(name, parent, pivot, build, kind="figur_teil"):
    """Teil mit Drehpunkt `pivot` (Weltkoordinaten der Ruhehaltung); build(m, pivot) baut in Weltkoordinaten."""
    m = _Mesh(name)
    build(m)
    for v in m.bm.verts:
        v.co -= Vector(pivot)
    obj = m.finish(kind=kind)
    if parent is not None:
        obj.parent = parent
        obj.location = Vector(pivot) - parent.matrix_world.translation
    else:
        obj.location = pivot
    obj.matrix_world.translation = Vector(pivot)
    import bpy
    bpy.context.view_layer.update()
    return obj


SHOULDER_X, SHOULDER_Z = 0.205, 1.43
ELBOW_Z, WRIST_Z = 1.14, 0.88
HIP_X, HIP_Z, KNEE_Z, ANKLE_Z = 0.095, 0.93, 0.51, 0.085
WAIST_Z, NECK_Z = 1.0, 1.50

JACKE, HOSE, HAUT, SCHUH, SOHLE = "figur_jacke", "figur_hose", "figur_haut", "figur_schuh", "figur_sohle"


def build_puppet(name="figur"):
    """Ganze Figur; Rueckgabe: Wurzel (Becken)."""
    root = _part(name, None, (0, 0, HIP_Z), lambda m: _loft(m, [
        (0.835, 0.070, 0.070, 0.0), (0.87, 0.140, 0.100, 0.0), (0.93, 0.160, 0.110, 0.0), (1.00, 0.148, 0.100, 0.0)], HOSE), kind="figur")
    root["leyonet_type"] = "figur"
    torso = _part(f"{name}_rumpf", root, (0, 0, WAIST_Z), lambda m: (
        _loft(m, [(0.945, 0.170, 0.120, 0.0), (0.975, 0.168, 0.118, 0.0), (1.05, 0.156, 0.108, 0.004), (1.18, 0.158, 0.110, 0.008),
                  (1.32, 0.172, 0.116, 0.010), (1.41, 0.176, 0.108, 0.0), (1.47, 0.135, 0.088, -0.005),
                  (1.50, 0.060, 0.055, 0.0)], JACKE, cap0=False),                                   # Saum offen, Becken fuellt
        _loft(m, [(1.48, 0.046, 0.048, 0.0), (1.56, 0.043, 0.045, 0.004)], HAUT, cap0=False)))         # Hals
    head = _part(f"{name}_kopf", torso, (0, 0, NECK_Z + 0.04), lambda m: (
        _loft(m, [(1.535, 0.040, 0.045, 0.01), (1.56, 0.070, 0.080, 0.01), (1.60, 0.082, 0.098, 0.012),
                  (1.65, 0.086, 0.104, 0.008), (1.70, 0.080, 0.098, 0.0), (1.74, 0.060, 0.072, -0.004),
                  (1.765, 0.022, 0.026, -0.006)], HAUT, sides=16),
        _loft(m, [(1.62, 0.012, 0.010, 0.0), (1.645, 0.010, 0.016, 0.0), (1.665, 0.006, 0.008, 0.0)], HAUT,
              cy=0.105, sides=8)))                                                                     # Nase (Blickrichtung)
    _part(f"{name}_muetze", head, (0, 0, 1.70), lambda m: (
        _loft(m, [(1.685, 0.090, 0.108, 0.0), (1.72, 0.086, 0.102, -0.004), (1.755, 0.066, 0.078, -0.006),
                  (1.778, 0.030, 0.036, -0.006)], JACKE, sides=16, cap0=False),
        _loft(m, [(1.690, 0.072, 0.050, 0.0), (1.700, 0.072, 0.050, 0.0)], JACKE, cy=0.135, sides=12)))  # Schirm
    for side, sx in (("l", -1), ("r", 1)):
        x = sx * SHOULDER_X
        up = _part(f"{name}_oberarm_{side}", torso, (x, 0, SHOULDER_Z), lambda m, x=x: _loft(m, [
            (1.492, 0.022, 0.024, 0.0), (1.475, 0.046, 0.050, 0.0), (1.44, 0.057, 0.060, 0.0), (1.30, 0.052, 0.054, 0.0),
            (1.15, 0.046, 0.048, 0.0)],
            JACKE, cx=x))
        fore = _part(f"{name}_unterarm_{side}", up, (x, 0, ELBOW_Z), lambda m, x=x: (
            _loft(m, [(1.17, 0.045, 0.047, 0.0), (1.05, 0.042, 0.044, 0.003), (0.93, 0.036, 0.038, 0.0),
                      (0.905, 0.038, 0.040, 0.0)], JACKE, cx=x),
            _loft(m, [(0.91, 0.028, 0.032, 0.0), (0.88, 0.026, 0.030, 0.0)], HAUT, cx=x, cap0=False)))     # Handgelenk
        _part(f"{name}_hand_{side}", fore, (x, 0, WRIST_Z), lambda m, x=x: (
            _loft(m, [(0.885, 0.026, 0.030, 0.0), (0.85, 0.022, 0.044, 0.004), (0.80, 0.018, 0.046, 0.006),
                      (0.77, 0.014, 0.036, 0.004), (0.755, 0.008, 0.020, 0.002)], HAUT, cx=x, sides=10),
            _loft(m, [(0.86, 0.011, 0.012, 0.0), (0.82, 0.010, 0.011, 0.0), (0.80, 0.007, 0.008, 0.0)], HAUT,
                  cx=x - sx * 0.003, cy=0.045, sides=8)))                                               # Daumen
        x = sx * HIP_X
        th = _part(f"{name}_oberschenkel_{side}", root, (x, 0, HIP_Z), lambda m, x=x: _loft(m, [
            (0.98, 0.080, 0.085, 0.0), (0.90, 0.078, 0.083, 0.004), (0.70, 0.064, 0.070, 0.008), (0.50, 0.054, 0.058, 0.004)],
            HOSE, cx=x - 0.0 * sx))
        sh = _part(f"{name}_unterschenkel_{side}", th, (x, 0, KNEE_Z), lambda m, x=x: _loft(m, [
            (0.54, 0.055, 0.059, 0.004), (0.44, 0.052, 0.058, -0.004), (0.30, 0.046, 0.052, -0.008),
            (0.14, 0.042, 0.046, -0.004), (0.095, 0.044, 0.048, 0.0)], HOSE, cx=x))
        _part(f"{name}_schuh_{side}", sh, (x, 0, ANKLE_Z), lambda m, x=x: (
            _loft(m, [(0.105, 0.040, 0.044, 0.0), (0.075, 0.048, 0.090, 0.050), (0.040, 0.052, 0.140, 0.058),
                      (0.022, 0.054, 0.146, 0.058)], SCHUH, cx=x, cap1=False),
            _loft(m, [(0.024, 0.055, 0.148, 0.058), (0.0, 0.054, 0.146, 0.058)], SOHLE, cx=x)))
    return root
