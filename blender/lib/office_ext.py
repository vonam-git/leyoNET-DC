"""Plan v14 C3 (User 2026-12-09, Grundriss Variante A): Ostfluegel - Gang Ost mit Haupteingang, Etagenverteiler,
Druck/Kopie, Buero Leitung, Grossraumbuero 2, Empfang. Eigenes GLB (office_ext.glb, laedt nach office_v1), gleiche
Koordinaten wie room_v3/office_v1 (Blender x, y, z). Zeichnung: docs/bilder/plan_v14/grundriss_A.png.

Der Gang Ost schliesst an die Stirnwand des Gangs an (Tuer «Ostfluegel» gehoert zum Raum-GLB, room_v3.CORR_DOORS).
Zwischen Gang Ost und den Raeumen: Durchgaenge mit Zarge (ohne Blatt). Der Haupteingang (Glastuer) bleibt zu.
Die Waende an der Wiese bekommen auch die Aussenflaeche (Fenster schauen auf andere Fluegel des Gebaeudes).
Seitennamen wie office_v1: N = Wand bei y0 (kleines y), S = bei y1, W = bei x0, E = bei x1.

Vorbereitet fuer spaetere Etappen (nur Slots, kein Geraet): Telefon je Platz (C4), Wandschrank im Etagenverteiler
(C4), Drucker (Druck/Kopie), moegliche Montagepunkte fuer Access-Points an der Decke in ALLEN Bueroraeumen (C3b/C6).
"""
import math

import bpy

from . import buero_moebel, details, furniture, props, room, uvtools, wohnlich
from .devices import MeshBuilder
from .office_v1 import (HC, SILL_UP, T, build_switches, ZARGE_W, TRUNK_D, TRUNK_Z, WIN_Z, KEEP, ROOMS as V1_ROOMS, _box_on_wall, _empty, _wall_plane, _yaw_to,
                        desk_decor, smoke_detectors, wall_mat, window_unit)
from .room_v3 import CORR, CORR_DOOR_W, _sign_text

DH = 2.10
GX0, GX1 = CORR["x1"] + T, 16.6                       # Gang Ost (Innenmass), Stirnwand des Gangs dazwischen
ROOMS = {
    "G": dict(name="Gang Ost", x0=GX0, x1=GX1, y0=CORR["y0"], y1=CORR["y1"], floor="corridor_floor"),
    "V": dict(name="Etagenverteiler", x0=GX0, x1=10.4, y0=CORR["y1"] + T, y1=2.6, floor="corridor_floor"),
    "D": dict(name="Druck/Kopie", x0=10.6, x1=13.0, y0=CORR["y1"] + T, y1=2.6, floor="corridor_floor"),
    "L": dict(name="Büro Leitung", x0=13.2, x1=GX1, y0=CORR["y1"] + T, y1=4.0, floor="office_parquet", walls={"W": "wall_sage"}),
    "C": dict(name="Grossraumbüro 2", x0=GX0, x1=13.4, y0=-8.4, y1=CORR["y0"] - T, floor="office_parquet_worn",
              walls={"E": "wall_terracotta"}),
    "E": dict(name="Empfang", x0=13.6, x1=GX1, y0=-6.0, y1=CORR["y0"] - T, floor="office_parquet", walls={"W": "wall_ochre"}),
}
# Plan v17 W: wohnliches Buero wie office_v1.DECOR (Pflanzen, Bilder aus dem Cover-Atlas, Theke mit Pflanze)
DECOR = {
    "floor": [("plant_floor_C1", 9.75, -2.66, 7), ("plant_floor_C2", 11.85, -2.66, 8), ("plant_floor_E1", 16.34, -2.66, 9),
              ("plant_floor_E2", 13.86, -5.74, 10), ("plant_floor_L1", 13.46, 3.74, 11), ("plant_floor_L2", 16.34, 0.26, 12)],
    "pictures": [("bild_C1", GX0, -3.6, 1.62, "+x", 5, 0.5, 0.5), ("bild_C2", GX0, -5.4, 1.62, "+x", 10, 0.5, 0.5),
                 ("bild_C3", GX0, -7.2, 1.62, "+x", 14, 0.5, 0.5), ("bild_C4", 13.4, -7.2, 1.62, "-x", 8, 0.5, 0.5),
                 ("bild_C5", 13.4, -5.4, 1.62, "-x", 11, 0.5, 0.5), ("bild_C6", 13.4, -3.6, 1.62, "-x", 0, 0.5, 0.5),
                 ("bild_E1", 13.6, -5.35, 1.60, "+x", 12, 0.45, 0.45), ("bild_L1", 13.2, 2.0, 1.55, "+x", 6, 0.7, 0.7),
                 ("bild_L2", 13.85, 0.0, 1.55, "+y", 3, 0.5, 0.5)],
    "tops": [("plant_desk_E1", 14.25, -4.25, 1.05, "plant_pot", 21)],
}
ENTRY_DOOR = "corridor_door_ost"                       # Tuer in der Gang-Stirnwand (room_v3)
# Durchgaenge Gang Ost <-> Raum: Raum, Lage auf der Gangwand (x), Seite im Raum
PASSAGES = [("V", 9.3), ("D", 11.8), ("L", 14.9), ("C", 10.8), ("E", 15.1)]
PASS_W = 0.95
# Plan v17 Q4: Schalter innen neben jedem Durchgang (V/D/L: Wand y 0, Blick +y; C/E: Wand y -2.4, Blick -y),
# Gang Ost an der Stirnwand neben der Tuer «Ostfluegel» (room_v3.CORR_DOORS, y -1.2), Blick +x
SWITCHES = {**{k: ((x + PASS_W / 2 + 0.22, 0.0 if k in "VDL" else -2.40), "+y" if k in "VDL" else "-y") for k, x in PASSAGES},
            "G": ((GX0, -1.20 - CORR_DOOR_W / 2 - 0.22), "+x")}
# Fenster: Raum -> [(Seite, a0, a1, z0, z1, Art)]; Art win | entrance (Glastuer bis zum Boden, bleibt zu)
WINDOWS = {
    "G": [("E", -1.9, -0.5, 0.0, 2.30, "entrance")],
    "D": [("S", 11.3, 12.3) + WIN_Z + ("win",)],
    "L": [("S", 13.8, 16.0) + WIN_Z + ("win",), ("E", 0.8, 3.2) + WIN_Z + ("win",)],
    "C": [("N", 8.7, 10.4) + WIN_Z + ("win",), ("N", 11.2, 12.9) + WIN_Z + ("win",)],
    "E": [("E", -5.4, -3.0) + WIN_Z + ("win",), ("N", 14.1, 16.1) + WIN_Z + ("win",)],
}
# Seiten an der Wiese (Aussenflaeche mitbauen)
EXTERIOR = {"G": "E", "V": "S", "D": "S", "L": "SEW", "C": "N", "E": "EN"}
# Doppeldosen im Bruestungskanal: (Raum, Seite, Lage) -> IDs je Raum (C-01, C-02 ...)
OUTLETS = [
    ("C", "W", -3.2), ("C", "W", -5.0), ("C", "W", -6.8), ("C", "E", -6.8), ("C", "E", -5.0), ("C", "E", -3.2),
    ("L", "E", 2.0), ("L", "W", 1.0), ("E", "E", -4.8), ("D", "W", 1.3),
]
TRUNK_SIDES = {"C": "WE", "L": "EW", "E": "E", "D": "W"}
# Arbeitsplaetze: (Raum, Platz, Tisch-Mitte x, y, Blick zur Wand, Geraet)
DESKS = [
    ("C", "B7", GX0 + 0.49, -3.6, "-x", "desktop"), ("C", "B8", GX0 + 0.49, -5.4, "-x", "notebook_dock"),
    ("C", "B9", GX0 + 0.49, -7.2, "-x", "notebook"), ("C", "B10", 13.4 - 0.49, -7.2, "+x", "desktop"),
    ("C", "B11", 13.4 - 0.49, -5.4, "+x", "notebook_dock"), ("C", "B12", 13.4 - 0.49, -3.6, "+x", "desktop"),
    ("L", "L1", GX1 - 0.49, 2.0, "+x", "desktop"),
]
# Moegliche AP-Montagepunkte (Decke, Mitte der Raeume; auch im Bestand von office_v1 und im Gang)
AP_SITES = {"B": (2.6, -6.0), "S": (6.4, -6.0), "K": (-2.3, -2.4), "GW": (4.0, -1.2), "G": (9.6, -1.2), "G2": (13.6, -1.2),
            "V": (9.3, 1.3), "D": (11.8, 1.3), "L": (14.2, 1.6), "C": (10.8, -6.0), "E": (15.1, -5.3)}
AP_ROOM = {"GW": "gang", "G2": "G"}


def _openings(key, side):
    """[(a0, a1, z0, z1, art)] einer Innenwand: Durchgaenge (pass), Tuer vom Gang (door), Fenster/Eingang."""
    out = []
    r = ROOMS[key]
    if key == "G":
        if side == "W":
            out.append((-1.2 - CORR_DOOR_W / 2, -1.2 + CORR_DOOR_W / 2, 0.0, DH, "door"))
        for k, x in PASSAGES:
            if (side == "S" and k in "VDL") or (side == "N" and k in "CE"):
                out.append((x - PASS_W / 2, x + PASS_W / 2, 0.0, DH, "pass"))
    else:
        for k, x in PASSAGES:
            if k == key and side == ("N" if key in "VDL" else "S"):
                out.append((x - PASS_W / 2, x + PASS_W / 2, 0.0, DH, "pass"))
    for s, a0, a1, z0, z1, kind in WINDOWS.get(key, []):
        if s == side:
            out.append((a0, a1, z0, z1, kind))
    return sorted(out)


def _opp(face):
    return ("-" if face[0] == "+" else "+") + face[1]


def build_shell():
    """Boden, Decke, Waende (Innen- und an der Wiese Aussenflaechen), Laibungen, Fenster, Glas-Eingang, Sockelleisten.
    Returns (shell, frames, glass)."""
    mb = MeshBuilder("officex_shell")
    wf = MeshBuilder("officex_windows")
    gl = MeshBuilder("officex_glass")
    for key, r in ROOMS.items():
        x0, x1, y0, y1 = r["x0"], r["x1"], r["y0"], r["y1"]
        mb.box(x0, x1, y0, y1, -0.05, 0.0, r["floor"], skip=KEEP("+z"))
        mb.box(x0, x1, y0, y1, HC, HC + 0.05, "ceiling_paint", skip=KEEP("-z"))
        for side in "NSWE":
            ax, c, n, (lo, hi) = _wall_plane(r, side)
            ops = _openings(key, side)
            ext = side in EXTERIOR.get(key, "")
            keep = KEEP(n) if not ext else tuple(k for k in KEEP(n) if k != _opp(n))
            a_lo, a_hi = (lo - T, hi + T) if ext else (lo, hi)       # aussen: Ecken schliessen
            segs, a = [], a_lo
            for o0, o1, z0, z1, kind in ops:
                segs.append((a, o0, 0.0, HC))
                segs.append((o0, o1, z1, HC))
                if z0 > 0.0:
                    segs.append((o0, o1, 0.0, z0))
                a = o1
            segs.append((a, a_hi, 0.0, HC))
            wm = wall_mat(key, side, ROOMS)
            for a0, a1, z0, z1 in segs:
                if a1 - a0 > 1e-4 and z1 - z0 > 1e-4:
                    if ext and wm != "corridor_paint":               # Plan v17 W: innen Raumfarbe, aussen Fassade
                        i0, i1 = max(a0, lo), min(a1, hi)            # innen nicht in die Ecken verlaengern (Plan v17 Q2)
                        if i1 - i0 > 1e-4:
                            _box_on_wall(mb, r, side, i0, i1, z0, z1, -T, 0.0, wm, skip=KEEP(n))
                        _box_on_wall(mb, r, side, a0, a1, z0, z1, -T, 0.0, "corridor_paint", skip=KEEP(_opp(n)))
                    else:
                        _box_on_wall(mb, r, side, a0, a1, z0, z1, -T, 0.0, wm, skip=keep)
            ein = 0.010 if side in "WE" else 0.0                       # W/E enden an der N/S-Leiste (Plan v17 Q2: Ecken)
            a = lo + ein                                               # Sockelleiste ausser in Oeffnungen am Boden
            for o0, o1, z0, z1, kind in ops + [(hi - ein, hi - ein, 0, 0, "end")]:
                if kind == "win":
                    continue
                fw = ZARGE_W if kind in ("door", "pass") else 0.0       # Leiste endet an der Zarge (nicht darunter: Z-Fighting)
                if o0 - fw - a > 0.02:
                    _box_on_wall(mb, r, side, a, o0 - fw, 0.0, 0.08, 0.0, 0.010, "tile_edge_pvc", skip=("-z",))
                a = o1 + fw
            for o0, o1, z0, z1, kind in ops:
                if kind in ("door", "pass", "entrance"):              # Schwelle in der Wanddicke
                    _box_on_wall(mb, r, side, o0, o1, -0.05, 0.0, -T, 0.0, "corridor_floor", skip=KEEP("+z"))
                if kind not in ("win", "entrance", "pass"):
                    continue
                for a in (o0, o1):                                     # Laibungen
                    if ax == "y":
                        mb.box(a - 0.001, a + 0.001, min(c, c - (T if n == "+y" else -T)), max(c, c - (T if n == "+y" else -T)),
                               z0, z1, wm, skip=KEEP("+x" if a == o0 else "-x"))
                    else:
                        mb.box(min(c, c - (T if n == "+x" else -T)), max(c, c - (T if n == "+x" else -T)), a - 0.001, a + 0.001,
                               z0, z1, wm, skip=KEEP("+y" if a == o0 else "-y"))
                _box_on_wall(mb, r, side, o0, o1, z1 - 0.001, z1, -T, 0.0, wm, skip=KEEP("-z"))     # Sturz
                if kind == "pass":
                    continue
                if kind == "win":
                    _box_on_wall(mb, r, side, o0 - 0.03, o1 + 0.03, z0, z0 + SILL_UP, -T / 2 + 0.035, 0.06, "stone_sill")   # Fensterbank Stein
                window_unit(wf, gl, r, side, o0, o1, z0, z1, kind)
    shell = mb.finish("room")
    uvtools.box_project(shell, 1.0)
    frames = wf.finish("room")
    uvtools.box_project_aligned(frames, 1.0)
    glass = gl.finish("room_glass")
    uvtools.box_project(glass, 1.0)
    return shell, frames, glass


def build_door_frames():
    """Zargen der Durchgaenge (Gang Ost <-> Raum), ohne Blatt. Gangseite der Gangwand = lokal y 0."""
    out = []
    for k, x in PASSAGES:
        frame, leaf, glass = room.build_door(x0=-PASS_W / 2, x1=PASS_W / 2, height=DH, wall_t=T, split=True, name=f"officex_pass_{k}",
                                           style="office")
        for o in (leaf, glass):
            bpy.data.objects.remove(o, do_unlink=True)
        if k in "VDL":     # Wand y -0.2..0, Gangseite y -0.2, Wand Richtung +y
            frame.location, frame.rotation_euler = (x, CORR["y1"], 0.0), (0.0, 0.0, math.pi)
        else:              # Wand y -2.4..-2.2, Gangseite y -2.2, Wand Richtung -y
            frame.location, frame.rotation_euler = (x, CORR["y0"], 0.0), (0.0, 0.0, 0.0)
        uvtools.box_project(frame, 1.0)
        out.append(frame)
    return out


def build_lights():
    lb = MeshBuilder("officex_lights")
    grid = {"C": ([9.5, 12.1], [-3.4, -4.9, -6.4, -7.9]), "E": ([14.4, 15.8], [-3.3, -5.1]), "L": ([14.2, 15.6], [1.0, 3.0]),
            "D": ([11.8], [1.3]), "V": ([9.3], [1.3])}
    for key, (xs, ys) in grid.items():
        for x in xs:
            for y in ys:
                lb.box(x - 0.30, x + 0.30, y - 0.30, y + 0.30, HC - 0.012, HC, "brushed_steel", skip=("+z",))
                lb.box(x - 0.285, x + 0.285, y - 0.285, y + 0.285, HC - 0.014, HC - 0.012,
                       "led_diffuser_3500" if "walls" in ROOMS[key] else "led_diffuser", skip=("+z",))     # Plan v17 W: Bueros 3500 K
    ym = (CORR["y0"] + CORR["y1"]) / 2
    for xc in (9.4, 11.8, 14.2, 15.9):                                 # Gang Ost: Laengspanels wie im Gang
        lb.box(xc - 0.60, xc + 0.60, ym - 0.15, ym + 0.15, HC - 0.030, HC, "brushed_steel", skip=("+z",))
        lb.box(xc - 0.585, xc + 0.585, ym - 0.135, ym + 0.135, HC - 0.034, HC - 0.030, "led_diffuser", skip=("+z",))
    smoke_detectors(lb, [(10.8, -4.15), (15.1, -3.3), (14.9, 2.0)])           # C, E, L (frei von Leuchten und AP-Punkten)
    obj = lb.finish("room")
    uvtools.box_project_aligned(obj, 1.0)
    return obj


def _outlet_ids():
    n, out = {}, []
    for key, side, pos in OUTLETS:
        n[key] = n.get(key, 0) + 2
        out.append((key, side, pos, f"{key}-{n[key] - 1:02d}", f"{key}-{n[key]:02d}"))
    return out


def build_trunking():
    """Bruestungskanal + Doppeldosen wie office_v1.build_trunking. Returns (trunk, labels, outlet_slots)."""
    tb = MeshBuilder("officex_trunking")
    for key, ss in TRUNK_SIDES.items():
        r = ROOMS[key]
        for side in ss:
            _, _, _, (lo, hi) = _wall_plane(r, side)
            a = lo
            for o0, o1, z0, z1, kind in _openings(key, side) + [(hi, hi, 0, 0, "end")]:
                if kind == "win":
                    continue
                if o0 - a > 0.1:
                    _box_on_wall(tb, r, side, a, o0, TRUNK_Z[0], TRUNK_Z[1], 0.0, TRUNK_D, "trunking_white")
                    _box_on_wall(tb, r, side, a + 0.003, o0 - 0.003, TRUNK_Z[0] + 0.080, TRUNK_Z[0] + 0.090, TRUNK_D, TRUNK_D + 0.002, "plastic_grey")
                a = o1
    labels, slots = [], []
    for key, side, pos, id_a, id_b in _outlet_ids():
        r = ROOMS[key]
        ax, c, n, _ = _wall_plane(r, side)
        zc = (TRUNK_Z[0] + TRUNK_Z[1]) / 2
        d = TRUNK_D
        _box_on_wall(tb, r, side, pos - 0.043, pos + 0.043, zc - 0.043, zc + 0.043, d - 0.001, d + 0.010, "switch_white")
        for aa, ident in ((pos - 0.020, id_a), (pos + 0.020, id_b)):
            _box_on_wall(tb, r, side, aa - 0.008, aa + 0.008, zc - 0.022, zc - 0.008, d + 0.009, d + 0.011, "port_black")
            _box_on_wall(tb, r, side, aa - 0.017, aa + 0.017, zc + 0.008, zc + 0.026, d + 0.010, d + 0.0108, "label_white")
            s = 1 if n[0] == "+" else -1
            dd = c + s * (d + 0.0120)   # Plan v17 Q2: 1.2 mm vor dem Schild (0.4 mm flimmerte auf Distanz)
            if ax == "y":
                loc, rz = (aa, dd, zc + 0.017), (math.pi if n == "+y" else 0.0)
            else:
                loc, rz = (dd, aa, zc + 0.017), (math.pi / 2 if n == "+x" else -math.pi / 2)
            labels.append(_sign_text(f"outlet_label_{ident}", ident, 0.0105, loc, rz))
            e = bpy.data.objects.new(f"outlet_{ident}", None)
            bpy.context.scene.collection.objects.link(e)
            dp = c + s * (d + 0.011)
            e.location = (aa, dp, zc - 0.015) if ax == "y" else (dp, aa, zc - 0.015)
            e.rotation_euler = (0.0, 0.0, {"+y": math.pi, "-y": 0.0, "+x": math.pi / 2, "-x": -math.pi / 2}[n])
            e.empty_display_size = 0.05
            e["leyonet_outlet"] = ident
            e["leyonet_room"] = key
            slots.append(e)
    trunk = tb.finish("room")
    uvtools.box_project(trunk, 1.0)
    return trunk, labels, slots


def _room_signs():
    """Schilder neben den Durchgaengen (Gangseite), 30 x 12 cm, Schrift wie room_v3 (lesbar von -y vor der Drehung)."""
    out = []
    for k, x in PASSAGES:
        north = k in "VDL"                                            # Gangwand bei y -0.2 (Gang darunter) bzw. -2.2
        y = CORR["y1"] if north else CORR["y0"]
        xa, xb = x + PASS_W / 2 + 0.12, x + PASS_W / 2 + 0.42
        sb = MeshBuilder(f"officex_sign_{k}")
        if north:
            sb.box(xa, xb, y - 0.006, y, 1.50, 1.62, "label_white", skip=("+y",))
        else:
            sb.box(xa, xb, y, y + 0.006, 1.50, 1.62, "label_white", skip=("-y",))
        plate = sb.finish("room")
        uvtools.box_project(plate, 1.0)
        out.append(plate)
        out.append(_sign_text(f"officex_sign_{k}_text", ROOMS[k]["name"], 0.040, ((xa + xb) / 2, y - 0.0065 if north else y + 0.0065, 1.56),
                              0.0 if north else math.pi))
    return out


def build_furniture(hd=False):
    """Tische/Stuehle (B7-B12, L1), Empfangstheke (E1), Drucktisch, Regale, LWL-Durchfuehrung, Wandschrank-Platz.
    Returns (roots, slots, screens)."""
    roots, slots, screens = [], [], []
    for key, ws, x, y, face, kind in DESKS:
        desk = buero_moebel.build_office_desk(f"desk_{ws}", length=1.6, depth=0.8, cable=True, wall=-1 if face == "-x" else 1)
        desk.location = (x, y, 0.0)
        chair = buero_moebel.build_office_chair(f"chair_{ws}", mesh_sheet=True, woven=hd)
        chair.location = (x + (0.78 if face == "-x" else -0.78), y, 0.0)
        chair.rotation_euler = (0.0, 0.0, _yaw_to(face))
        roots += [desk, chair]
        top = desk["leyonet_desk_top"]
        sx = x + (-0.12 if face == "-x" else 0.12)
        slots.append(_empty(f"slot_ws_{ws}", (sx, y, top), _yaw_to(face), leyonet_slot="workstation",
                            leyonet_slot_index=int(ws[1:]), leyonet_room=key, leyonet_ws=kind))
        slots.append(_empty(f"slot_phone_{ws}", (sx, y + 0.55, top), _yaw_to(face), leyonet_slot="phone",
                            leyonet_slot_index=int(ws[1:]), leyonet_room=key, leyonet_ws=f"slot_ws_{ws}"))
    # Empfang: Theke quer im Raum (Besucher von Norden/Gang, Platz E1 dahinter)
    counter = buero_moebel.build_reception("reception_counter")                         # Plan v17 M
    roots.append(counter)
    slots.append(_empty("slot_ws_E1", (15.0, -4.66, 0.73), _yaw_to("+y"), leyonet_slot="workstation", leyonet_slot_index=1,
                        leyonet_room="E", leyonet_ws="notebook"))
    slots.append(_empty("slot_phone_E1", (15.6, -4.66, 0.73), _yaw_to("+y"), leyonet_slot="phone", leyonet_slot_index=1,
                        leyonet_room="E", leyonet_ws="slot_ws_E1"))
    ch = buero_moebel.build_office_chair("chair_E1", mesh_sheet=True, woven=hd)
    ch.location, ch.rotation_euler = (15.0, -5.35, 0.0), (0.0, 0.0, _yaw_to("+y"))
    roots.append(ch)
    # Druck/Kopie: Unterschrank mit Platz fuer den Multifunktionsdrucker, Papierregal
    pt = buero_moebel.build_sideboard("print_table", 11.2, 12.4, 2.05, 2.55, height=0.745, front="-y")
    roots.append(pt)
    slots.append(_empty("slot_printer_D", (11.8, 2.30, 0.745), math.pi, leyonet_slot="printer", leyonet_slot_index=2, leyonet_room="D"))
    for name, (xa, xb, ya, yb) in (("print_shelf", (12.55, 12.95, 0.3, 1.8)), ("network_shelf", (10.0, 10.38, 0.2, 1.1))):
        roots.append(buero_moebel.build_shelf(name, xa, xb, ya, yb))
    # Etagenverteiler: Platz fuer den Wandschrank (12 HE, Bausatz C4) an der Wand zum Serverraum, LWL-Durchfuehrung
    slots.append(_empty("slot_wallrack_V", (GX0 + 0.02, 1.3, 0.90), _yaw_to("+x"), leyonet_slot="wallrack", leyonet_slot_index=1,
                        leyonet_room="V"))
    fb = MeshBuilder("fiber_entry_V")
    fb.box(GX0, GX0 + 0.06, 1.95, 2.25, 2.25, 2.45, "painted_steel")                     # Durchfuehrungskasten
    fb.box(GX0 + 0.06, GX0 + 0.065, 2.0, 2.2, 2.30, 2.40, "label_white")
    fe = fb.finish("furniture")
    uvtools.box_project(fe, 1.0)
    roots.append(fe)
    roots.append(_sign_text("fiber_entry_V_text", "LWL", 0.035, (GX0 + 0.066, 2.1, 2.35), math.pi / 2))
    # Empfang: Wandbildschirm (Willkommen / Besucher)
    disp, scr = props.build_wall_display(loc=(13.6, -4.3, 1.60), size=(0.98, 0.55), name="reception_display")
    for o in (disp, scr):
        o.rotation_euler = (0.0, 0.0, math.pi)                                             # Westwand x 13.6, Blick +x
    roots.append(disp)
    screens.append(scr)
    # AP-Montagepunkte (nur Slots, Decke)
    for k, (x, y) in AP_SITES.items():
        slots.append(_empty(f"slot_ap_{k}", (x, y, HC - 0.02), 0.0, leyonet_slot="ap", leyonet_slot_index=1,
                            leyonet_room=AP_ROOM.get(k, k)))
    return roots, slots, screens


def office_ext_manifest():
    """Fuer das Spiel (glTF: x, z = -y): Raeume, Durchgaenge (Wandoeffnungen), Dosen werden im Task ergaenzt."""
    rooms = {k: {"name": r["name"], "x0": r["x0"], "x1": r["x1"], "z0": -r["y1"], "z1": -r["y0"],
                 "door": ENTRY_DOOR if k == "G" else None, "via": None if k == "G" else "G"} for k, r in ROOMS.items()}
    openings = []
    for k, x in PASSAGES:
        y_lo, y_hi = (CORR["y1"], CORR["y1"] + T) if k in "VDL" else (CORR["y0"] - T, CORR["y0"])
        openings.append([round(x - PASS_W / 2, 4), round(x + PASS_W / 2, 4), round(-y_hi, 4), round(-y_lo, 4)])
    return {"version": 1, "h": HC, "wall": T, "rooms": rooms, "openings": openings}


VIEWS = {
    "view_gang_ost": ((8.6, -1.2, 1.65), (16.6, -1.2, 1.1), 16),
    "view_buero2": ((10.8, -2.7, 1.65), (10.8, -8.4, 1.0), 16),
    "view_empfang": ((15.1, -2.7, 1.65), (15.0, -6.0, 0.9), 16),
    "view_leitung": ((14.9, 0.3, 1.65), (16.4, 3.6, 1.0), 16),
    "view_verteiler_druck": ((9.3, 0.25, 1.65), (8.4, 2.4, 1.2), 16),
}


def build_office_ext(hd=False):
    from . import office_finish
    windows = WINDOWS
    office_finish.setup(ROOMS, windows, _wall_plane, hd)
    shell, frames, glass = build_shell()
    lights = build_lights()
    trunk, labels, outlet_slots = build_trunking()
    roots, slots, screens = build_furniture(hd)
    doorframes = build_door_frames()
    signs = _room_signs()
    switches = build_switches(SWITCHES)
    # Plan v17 Q5: Heizkoerper + Raffstoren je Fenster, Papierkorb (Leitung; Grossraumbuero 2 hat den Easteregg-Korb),
    # Garderobe mit Schirmstaender im Empfang (Westwand neben dem Durchgang), Wasserloeschposten im Gang Ost
    rads, blinds = details.window_details(ROOMS, [(k, w[0], w[1], w[2]) for k, ws in WINDOWS.items() for w in ws if w[5] == "win"],
                                          _wall_plane, T, "officex", no_radiator=("D",))   # D: Drucktisch unter dem Fenster
    bins = details.desk_bins([(ws, x, y, f) for k, ws, x, y, f, _ in DESKS if k != "C"], "officex")
    coat = details.mount(details.build_coat_rack("reception_coat_rack"), (ROOMS["E"]["x0"], -3.15, 0.0), "+x")
    umbrella = details.build_umbrella_stand("reception_umbrella")
    umbrella.location = (ROOMS["E"]["x0"] + 0.20, -2.75, 0.0)
    hydrant = details.mount(details.build_hydrant_cabinet("officex_hydrant"), (13.0, CORR["y0"], 0.0), "+y")
    extras = [*rads, *bins, coat, umbrella]
    bpy.context.view_layer.update()
    room.bevel(shell)
    for o in (frames, lights, trunk, *doorframes, *switches, *extras, *blinds, hydrant):
        room.bevel(o, width=0.0005, segments=2)
    meshes = [o for r in roots for o in room._descendants(r) if o.type == "MESH"] + switches + extras
    # Plan v17 W: Telefon-Slot liegt bei y + 0.55, PC/Dock am lokalen +x-Ende -> Deko immer am -y-Ende,
    # Tischpflanze nur dort, wo das -y-Ende ganz frei ist (Blick -x)
    desks = desk_decor([(ws, x, y, f) for _, ws, x, y, f, _ in DESKS], lambda f: -1, lambda i, f: f == "-x")
    deco, deco_glass = wohnlich.decorate({**DECOR, "desks": desks}, blockers=meshes, rooms=ROOMS)
    meshes += deco
    for o in meshes:
        if not any(m.type == "BEVEL" for m in o.modifiers) and not o.get("no_bevel"):
            room.bevel(o, width=0.0005, segments=2)
    groups = {
        "officex": [shell, frames, lights, *doorframes, *blinds, hydrant],
        "officex_furn": [trunk, *labels, *signs, *meshes],
    }
    unbaked = [glass, *deco_glass, *screens, *outlet_slots, *slots, *[o for r in roots for o in room._descendants(r) if o.type == "EMPTY"]]
    return {"groups": groups, "unbaked": unbaked, "slots": slots, "outlets": outlet_slots, "manifest": office_ext_manifest()}


assert not set(ROOMS) & set(V1_ROOMS), "Raum-Schluessel doppelt (office_v1)"
