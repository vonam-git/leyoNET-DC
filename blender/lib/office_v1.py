"""Plan v13 B1 (User 2026-12-08): Buerokomplex hinter dem Gang - Grossraumbuero, Servicedesk, Besprechung.

Eigenes GLB (office_v1.glb), gleiche Koordinaten wie room_v3 (Blender: x, y, z; Gang y -2.2..-0.2, Gangwand bis
y -2.4). Die Tueren mit Zarge und Blatt gehoeren zum Raum-GLB (room_v3.build_corridor); hier entstehen die
Buero-Seite der Waende (mit Oeffnungen), Fenster, Boden/Decke, Leuchten, Moebel, der Bruestungskanal mit
beschrifteten Doppeldosen (je Port ein Slot `outlet_<ID>`, z. B. outlet_B-01) und die Arbeitsplatz-Slots
(`slot_ws_<raum><n>`, Art: desktop | notebook | notebook_dock). Die Dosen sind im Spiel fest mit einem Patchpanel
«Gebaeude» im Serverraum verbunden (Plan v13 B3).
Nur Innenflaechen (Fenster zeigen nach Norden/Westen in die Wiese, nie auf eine Gebaeude-Aussenwand).
"""
import math

import bpy
from mathutils import Vector

from . import furniture, props, room, uvtools
from .devices import MeshBuilder
from .room_v3 import CORR, CORR_DOOR_W, CORR_DOORS, DOOR, _sign_text

T = 0.20                                   # Wanddicke
HC = 2.70                                  # Raumhoehe (wie der Gang)
DH = DOOR[2]                               # Tuerhoehe
ROOMS = {                                  # x0, x1, y0, y1 (Innenmass)
    "B": dict(name="Büros", x0=0.0, x1=5.2, y0=-8.4, y1=CORR["y0"] - T, floor="office_carpet"),
    "S": dict(name="Servicedesk", x0=5.4, x1=8.0, y0=-8.4, y1=CORR["y0"] - T, floor="corridor_floor"),
    "K": dict(name="Besprechung", x0=-4.4, x1=CORR["x0"] - T, y0=-5.4, y1=CORR["y1"], floor="office_carpet"),
}
DOOR_OF = {"B": "corridor_door_bueros", "S": "corridor_door_servicedesk", "K": "corridor_door_besprechung"}
WIN_Z = (0.95, 2.35)                       # Bruestung / Sturz
TRUNK_Z = (0.78, 0.95)                     # Bruestungskanal 170 x 65 mm
TRUNK_D = 0.065
KEEP = lambda f: tuple(k for k in ("+x", "-x", "+y", "-y", "+z", "-z") if k != f)

# Doppeldosen: (Raum, Wand, Position entlang der Wand) -> IDs fortlaufend je Raum (B-01, B-02, ...)
OUTLETS = [
    ("B", "W", -3.2), ("B", "W", -5.0), ("B", "W", -6.8), ("B", "N", 2.6), ("B", "E", -6.8), ("B", "E", -5.0), ("B", "E", -3.2),
    ("S", "W", -3.6), ("S", "E", -4.8), ("S", "E", -6.6), ("S", "N", 6.2),
    ("K", "N", -3.4), ("K", "N", -1.4), ("K", "S", -3.0),
]
# Arbeitsplaetze: (Raum, Nr, Tisch-Mitte x, y, Blick des Nutzers zur Wand: -x | +x, Geraet)
DESKS = [
    ("B", 1, 0.49, -3.6, "-x", "desktop"), ("B", 2, 0.49, -5.4, "-x", "notebook_dock"), ("B", 3, 0.49, -7.2, "-x", "notebook"),
    ("B", 4, 4.71, -7.2, "+x", "desktop"), ("B", 5, 4.71, -5.4, "+x", "notebook_dock"), ("B", 6, 4.71, -3.6, "+x", "desktop"),
    ("S", 1, 7.51, -5.2, "+x", "desktop"), ("S", 2, 7.51, -7.0, "+x", "notebook_dock"),
]
WINDOWS = {"B": ("N", [(0.5, 2.2), (3.0, 4.7)]), "S": ("N", [(5.9, 7.5)]), "K": ("W", [(-4.9, -3.1), (-2.5, -0.7)])}


def _wall_plane(r, side):
    """Innenflaeche einer Wand: (Achse, Koordinate, Normale-Richtung, Bereich entlang der Wand)."""
    if side == "N":
        return "y", r["y0"], "+y", (r["x0"], r["x1"])
    if side == "S":
        return "y", r["y1"], "-y", (r["x0"], r["x1"])
    if side == "W":
        return "x", r["x0"], "+x", (r["y0"], r["y1"])
    return "x", r["x1"], "-x", (r["y0"], r["y1"])


def _box_on_wall(mb, r, side, a0, a1, z0, z1, d0, d1, mat, skip=()):
    """Quader an einer Wand: a entlang der Wand, d in den Raum hinein (0 = Wandflaeche)."""
    ax, c, n, _ = _wall_plane(r, side)
    s = 1 if n[0] == "+" else -1
    p, q = c + s * d0, c + s * d1
    lo, hi = min(p, q), max(p, q)
    if ax == "y":
        mb.box(a0, a1, lo, hi, z0, z1, mat, skip=skip)
    else:
        mb.box(lo, hi, a0, a1, z0, z1, mat, skip=skip)


def _openings(key, side):
    """Oeffnungen einer Wand: [(a0, a1, z0, z1, art)]"""
    out = []
    r = ROOMS[key]
    if side == {"B": "S", "S": "S", "K": "E"}[key]:                   # Tuer vom Gang
        _, _, wall, pos = next(d for d in CORR_DOORS if d[0] == DOOR_OF[key])
        out.append((pos - CORR_DOOR_W / 2, pos + CORR_DOOR_W / 2, 0.0, DH, "door"))
    wside, spans = WINDOWS[key]
    if side == wside:
        out += [(a, b, WIN_Z[0], WIN_Z[1], "win") for a, b in spans]
    return sorted(out)


def build_shell():
    """Boden, Decke, Waende (Innenflaechen mit Oeffnungen, Laibungen der Fenster), Sockelleisten.
    Returns (shell_obj, window_frames_obj, glass_obj)."""
    mb = MeshBuilder("office_shell")
    wf = MeshBuilder("office_windows")
    gl = MeshBuilder("office_glass")
    for key, r in ROOMS.items():
        x0, x1, y0, y1 = r["x0"], r["x1"], r["y0"], r["y1"]
        mb.box(x0, x1, y0, y1, -0.05, 0.0, r["floor"], skip=KEEP("+z"))
        mb.box(x0, x1, y0, y1, HC, HC + 0.05, "ceiling_paint", skip=KEEP("-z"))
        for side in "NSWE":
            ax, c, n, (lo, hi) = _wall_plane(r, side)
            face = n                                  # Innenflaeche zeigt in den Raum
            ops = _openings(key, side)
            segs, a = [], lo
            for o0, o1, z0, z1, kind in ops:
                segs.append((a, o0, 0.0, HC))
                segs.append((o0, o1, z1, HC))
                if z0 > 0.0:
                    segs.append((o0, o1, 0.0, z0))
                a = o1
            segs.append((a, hi, 0.0, HC))
            for a0, a1, z0, z1 in segs:
                if a1 - a0 > 1e-4 and z1 - z0 > 1e-4:
                    _box_on_wall(mb, r, side, a0, a1, z0, z1, -T, 0.0, "corridor_paint", skip=KEEP(face))
            # Sockelleiste ausser in Tueroeffnungen
            a = lo
            for o0, o1, z0, z1, kind in ops + [(hi, hi, 0, 0, "end")]:
                b = o0 if kind != "win" else None
                if kind == "win":
                    continue
                if b - a > 0.02:
                    _box_on_wall(mb, r, side, a, b, 0.0, 0.08, 0.0, 0.010, "tile_edge_pvc", skip=("-z",))
                a = o1
            # Plan v13 B2: Schwelle in der Tueroeffnung (Boden in der Wanddicke, sonst sieht man darunter die Wiese)
            for o0, o1, z0, z1, kind in ops:
                if kind == "door":
                    _box_on_wall(mb, r, side, o0, o1, -0.05, 0.0, -T, 0.0, "corridor_floor", skip=KEEP("+z"))
            # Fenster: Laibungen, Fensterbank, Rahmen, Scheibe (Rahmen in Wandmitte)
            for o0, o1, z0, z1, kind in ops:
                if kind != "win":
                    continue
                for a in (o0, o1):                                           # seitliche Laibung
                    if ax == "y":
                        mb.box(a - 0.001, a + 0.001, min(c, c - (T if n == "+y" else -T)), max(c, c - (T if n == "+y" else -T)),
                               z0, z1, "corridor_paint", skip=KEEP("+x" if a == o0 else "-x"))
                    else:
                        mb.box(min(c, c - (T if n == "+x" else -T)), max(c, c - (T if n == "+x" else -T)), a - 0.001, a + 0.001,
                               z0, z1, "corridor_paint", skip=KEEP("+y" if a == o0 else "-y"))
                _box_on_wall(mb, r, side, o0, o1, z1 - 0.001, z1, -T, 0.0, "corridor_paint", skip=KEEP("-z"))        # Sturz
                _box_on_wall(mb, r, side, o0 - 0.03, o1 + 0.03, z0 - 0.025, z0, -T / 2, 0.06, "desk_hpl")           # Fensterbank
                p = 0.05
                mid = (o0 + o1) / 2
                for b0, b1, c0, c1 in ((o0, o0 + p, z0, z1), (o1 - p, o1, z0, z1), (o0, o1, z0, z0 + p), (o0, o1, z1 - p, z1),
                                       (mid - p / 2, mid + p / 2, z0, z1)):
                    _box_on_wall(wf, r, side, b0, b1, c0, c1, -T / 2 - 0.035, -T / 2 + 0.035, "window_alu")
                for b0, b1 in ((o0 + p, mid - p / 2), (mid + p / 2, o1 - p)):
                    _box_on_wall(gl, r, side, b0, b1, z0 + p, z1 - p, -T / 2 - 0.004, -T / 2 + 0.004, "glass_front")
    shell = mb.finish("room")
    uvtools.box_project(shell, 1.0)
    frames = wf.finish("room")
    uvtools.box_project_aligned(frames, 1.0)
    glass = gl.finish("room_glass")
    uvtools.box_project(glass, 1.0)
    return shell, frames, glass


def build_lights():
    """Rasterleuchten 0.6 x 0.6 m (Einbau, opal) - einzige Lichtquelle beim Bake."""
    lb = MeshBuilder("office_lights")
    grid = {"B": ([1.3, 3.9], [-3.4, -4.9, -6.4, -7.9]), "S": ([6.7], [-3.4, -5.1, -6.8]), "K": ([-3.3, -1.3], [-1.4, -2.9, -4.4])}
    for key, (xs, ys) in grid.items():
        for x in xs:
            for y in ys:
                lb.box(x - 0.30, x + 0.30, y - 0.30, y + 0.30, HC - 0.012, HC, "brushed_steel", skip=("+z",))
                lb.box(x - 0.285, x + 0.285, y - 0.285, y + 0.285, HC - 0.014, HC - 0.012, "led_diffuser", skip=("+z",))
    obj = lb.finish("room")
    uvtools.box_project_aligned(obj, 1.0)
    return obj


def _outlet_ids():
    n = {}
    out = []
    for key, side, pos in OUTLETS:
        n[key] = n.get(key, 0) + 2
        out.append((key, side, pos, f"{key}-{n[key] - 1:02d}", f"{key}-{n[key]:02d}"))
    return out


def build_trunking():
    """Bruestungskanal entlang der Waende (unterbrochen an Tueren/Fenstern) mit Doppeldosen (RJ45, Etikett).
    Returns (trunk_obj, labels[list], outlet_slots[list])."""
    tb = MeshBuilder("office_trunking")
    sides = {"B": "NWE", "S": "NWE", "K": "NS"}
    for key, ss in sides.items():
        r = ROOMS[key]
        for side in ss:
            _, _, _, (lo, hi) = _wall_plane(r, side)
            a = lo
            for o0, o1, z0, z1, kind in _openings(key, side) + [(hi, hi, 0, 0, "end")]:
                if kind == "win":                         # Kanal laeuft unter dem Fenster durch
                    continue
                if o0 - a > 0.1:
                    _box_on_wall(tb, r, side, a, o0, TRUNK_Z[0], TRUNK_Z[1], 0.0, TRUNK_D, "trunking_white")
                    _box_on_wall(tb, r, side, a, o0, TRUNK_Z[0] + 0.080, TRUNK_Z[0] + 0.090, TRUNK_D, TRUNK_D + 0.002,
                                 "plastic_grey")                                                          # Deckelfuge
                a = o1
    labels, slots = [], []
    for key, side, pos, id_a, id_b in _outlet_ids():
        r = ROOMS[key]
        ax, c, n, _ = _wall_plane(r, side)
        zc = (TRUNK_Z[0] + TRUNK_Z[1]) / 2
        d = TRUNK_D
        _box_on_wall(tb, r, side, pos - 0.043, pos + 0.043, zc - 0.043, zc + 0.043, d, d + 0.010, "switch_white")      # Dosenrahmen
        for k, (aa, ident) in enumerate(((pos - 0.020, id_a), (pos + 0.020, id_b))):
            _box_on_wall(tb, r, side, aa - 0.008, aa + 0.008, zc - 0.022, zc - 0.008, d + 0.009, d + 0.0105, "port_black")
            _box_on_wall(tb, r, side, aa - 0.017, aa + 0.017, zc + 0.008, zc + 0.026, d + 0.010, d + 0.0108, "label_white")
            # Etikett: Schrift parallel zur Wand, lesbar aus dem Raum
            s = 1 if n[0] == "+" else -1
            dd = c + s * (d + 0.0112)
            if ax == "y":
                loc, rz = (aa, dd, zc + 0.017), (math.pi if n == "+y" else 0.0)
            else:
                loc, rz = (dd, aa, zc + 0.017), (math.pi / 2 if n == "+x" else -math.pi / 2)
            labels.append(_sign_text(f"outlet_label_{ident}", ident, 0.0105, loc, rz))
            # Slot: vor der Buchse; Drehung wie bei den Geraeten (Front lokal -y zeigt in den Raum, Bausatz kit_wall_outlet)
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


def build_meeting_chair(name):
    """Freischwinger (Besprechung), leicht (Polycount): Kufengestell aus Rohr, Sitz und Lehne gepolstert. Blick +y."""
    mb = MeshBuilder(name)
    r = 0.011
    for sx in (-1, 1):
        x = sx * 0.22
        mb.box(x - r, x + r, -0.24, 0.26, 0.0, 2 * r, "brushed_steel")                 # Kufe
        mb.box(x - r, x + r, 0.24, 0.26, 0.0, 0.43, "brushed_steel")                   # vorne hoch
        mb.box(x - r, x + r, -0.22, 0.26, 0.43, 0.43 + 2 * r, "brushed_steel")         # unter dem Sitz
        mb.box(x - r, x + r, -0.24, -0.22, 0.43, 0.86, "brushed_steel")                # Lehnenholm
    mb.box(-0.235, 0.235, -0.22, 0.24, 0.452, 0.50, "chair_fabric")                    # Sitz
    mb.box(-0.235, 0.235, -0.255, -0.215, 0.56, 0.86, "chair_fabric")                  # Lehne
    obj = mb.finish("furniture")
    uvtools.box_project(obj, 1.0)
    return obj


def _yaw_to(face):
    """Rotation fuer Objekte, die lokal nach +y blicken."""
    return {"+y": 0.0, "-y": math.pi, "-x": math.pi / 2, "+x": -math.pi / 2}[face]


def _empty(name, loc, yaw, **props_):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location, e.rotation_euler = loc, (0.0, 0.0, yaw)
    e.empty_display_size = 0.2
    for k, v in props_.items():
        e[k] = v
    return e


def build_furniture():
    """Tische, Stuehle, Theke, Regal, Sideboard (Drucker), Besprechungstisch, Bildschirme.
    Returns (objs_roots[list], slots[list], screens[list])."""
    roots, slots, screens = [], [], []
    for key, n, x, y, face, kind in DESKS:
        desk = furniture.build_desk(f"desk_{key}{n}", length=1.6, depth=0.8)
        desk.location = (x, y, 0.0)
        chair = furniture.build_chair(f"chair_{key}{n}")
        cx = x + (0.78 if face == "-x" else -0.78)
        chair.location = (cx, y, 0.0)
        chair.rotation_euler = (0.0, 0.0, _yaw_to(face))
        roots += [desk, chair]
        top = desk["leyonet_desk_top"]
        # Geraet steht auf der Wandseite der Platte, Bildschirm/Notebook zum Nutzer. Geraete blicken lokal nach -y
        # (Nutzer bei -y, workplace.py): dieselbe Drehung wie der Stuhl (blickt lokal +y zum Tisch) -> Front zum Nutzer
        sx = x + (-0.12 if face == "-x" else 0.12)
        slots.append(_empty(f"slot_ws_{key}{n}", (sx, y, top), _yaw_to(face),
                            leyonet_slot="workstation", leyonet_slot_index=n, leyonet_room=key, leyonet_ws=kind))
    # Servicedesk: Theke beim Eingang (Kunden-Seite zum Gang), Regal, Ticket-Bildschirm
    mb = MeshBuilder("service_counter")
    mb.box(5.50, 6.10, -4.90, -3.10, 0.0, 1.02, "painted_steel")
    mb.box(5.46, 6.16, -4.94, -3.06, 1.02, 1.05, "desk_hpl")
    mb.box(6.10, 6.50, -4.90, -3.10, 0.70, 0.73, "desk_hpl")                              # Arbeitsflaeche innen (niedriger)
    counter = mb.finish("furniture")
    uvtools.box_project(counter, 1.0)
    counter["leyonet_desk_top"] = 0.73
    roots.append(counter)
    slots.append(_empty("slot_ws_S3", (6.30, -4.0, 0.73), _yaw_to("-x"), leyonet_slot="workstation", leyonet_slot_index=3,
                        leyonet_room="S", leyonet_ws="notebook"))
    rb = MeshBuilder("service_shelf")
    for z in (0.02, 0.45, 0.90, 1.35, 1.80):
        rb.box(5.47, 5.87, -7.95, -6.45, z, z + 0.022, "painted_steel")
    for y in (-7.95, -6.47):
        rb.box(5.47, 5.87, y, y + 0.025, 0.0, 1.82, "painted_steel")
    shelf = rb.finish("furniture")
    uvtools.box_project(shelf, 1.0)
    roots.append(shelf)
    boxes = []
    for i, (x, y, z) in enumerate(((5.67, -7.5, 0.45), (5.67, -6.9, 0.90), (5.67, -7.4, 1.35))):
        b = props.build_cardboard_box(loc=(x, y, z + 0.022), name=f"service_box_{i + 1}") if hasattr(props, "build_cardboard_box") else None
        if b is not None:
            boxes.append(b)
    roots += boxes
    disp, scr = props.build_wall_display(loc=(5.4, -6.0, 1.55), size=(1.20, 0.675), name="ticket_display")
    for o in (disp, scr):
        o.rotation_euler = (0.0, 0.0, math.pi)                                             # Wand x 5.4, Blick +x
    roots.append(disp)
    screens.append(scr)
    # Grossraumbuero: Sideboard mit Platz fuer den Drucker vor dem Fenster
    sb = MeshBuilder("office_sideboard")
    sb.box(2.05, 3.15, -8.335, -7.885, 0.0, 0.72, "painted_steel")
    sb.box(2.03, 3.17, -8.335, -7.865, 0.72, 0.745, "desk_hpl")
    side = sb.finish("furniture")
    uvtools.box_project(side, 1.0)
    roots.append(side)
    slots.append(_empty("slot_printer_B", (2.6, -8.10, 0.745), math.pi, leyonet_slot="printer", leyonet_slot_index=1, leyonet_room="B"))
    # Besprechung: Tisch 2.8 x 1.2 fuer 8, Bildschirm an der Suedwand
    table = furniture.build_desk("meeting_table", length=2.8, depth=1.2)
    table.location = (-2.3, -2.9, 0.0)
    roots.append(table)
    for i, (x, y, face) in enumerate([(-3.25, -2.0, "+x"), (-3.25, -2.9, "+x"), (-3.25, -3.8, "+x"),
                                      (-1.35, -2.0, "-x"), (-1.35, -2.9, "-x"), (-1.35, -3.8, "-x"),
                                      (-2.3, -1.15, "-y"), (-2.3, -4.65, "+y")]):
        ch = build_meeting_chair(f"meeting_chair_{i + 1}")
        ch.location = (x, y, 0.0)
        ch.rotation_euler = (0.0, 0.0, _yaw_to(face))
        roots.append(ch)
    slots.append(_empty("slot_ws_K1", (-2.3, -4.0, table["leyonet_desk_top"]), 0.0, leyonet_slot="workstation",
                        leyonet_slot_index=1, leyonet_room="K", leyonet_ws="notebook"))
    md, ms = props.build_wall_display(loc=(-2.3, -5.4, 1.45), size=(1.65, 0.93), name="meeting_display")
    for o in (md, ms):
        o.rotation_euler = (0.0, 0.0, -math.pi / 2)                                        # Wand y -5.4, Blick +y
    roots.append(md)
    screens.append(ms)
    return roots, slots, screens


def office_manifest():
    """Fuer das Spiel (glTF: x, z = -y): begehbare Raeume, Dosen, Plaetze."""
    rooms = {k: {"name": r["name"], "x0": r["x0"], "x1": r["x1"], "z0": -r["y1"], "z1": -r["y0"], "door": DOOR_OF[k]}
             for k, r in ROOMS.items()}
    outlets = [{"id": a, "room": k} for k, _, _, a, _ in _outlet_ids()] + [{"id": b, "room": k} for k, _, _, _, b in _outlet_ids()]
    outlets.sort(key=lambda o: o["id"])
    return {"version": 1, "h": HC, "wall": T, "rooms": rooms, "outlets": outlets}


VIEWS = {
    "view_bueros": ((2.6, -2.7, 1.65), (2.6, -8.4, 1.0), 16),
    "view_bueros_back": ((2.6, -8.0, 1.65), (2.6, -2.4, 1.0), 16),
    "view_service": ((6.9, -2.8, 1.65), (6.2, -8.0, 1.0), 16),
    "view_meeting": ((-0.6, -1.0, 1.65), (-3.6, -4.6, 0.9), 16),
    "view_outlet": ((0.9, -3.0, 1.10), (0.0, -3.2, 0.86), 40),
}


def build_office_v1():
    shell, frames, glass = build_shell()
    lights = build_lights()
    trunk, labels, outlet_slots = build_trunking()
    roots, ws_slots, screens = build_furniture()
    bpy.context.view_layer.update()
    for o in (shell,):
        room.bevel(o)
    for o in (frames, lights, trunk):
        room.bevel(o, width=0.0005, segments=2)
    meshes = [o for r in roots for o in room._descendants(r) if o.type == "MESH"]
    for o in meshes:
        if not any(m.type == "BEVEL" for m in o.modifiers):
            room.bevel(o, width=0.0005, segments=2)
    groups = {
        "office": [shell, frames, lights],
        "office_furn": [trunk, *labels, *meshes],
    }
    unbaked = [glass, *screens, *outlet_slots, *ws_slots, *[o for r in roots for o in room._descendants(r) if o.type == "EMPTY"]]
    return {"groups": groups, "unbaked": unbaked, "slots": ws_slots, "outlets": outlet_slots, "manifest": office_manifest()}
