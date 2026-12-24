"""Plan v13 B1 (User 2026-12-08): Geraete fuer die Arbeitsplaetze im Buerokomplex - Desktop-PC (Mini-Tower),
Monitor 24 Zoll, USB-C-Dockingstation fuer Notebooks. Gleiche Konventionen wie das Notebook (furniture.py):

  lokal: Nutzer bei -Y (Front zeigt -Y), z = 0 Unterseite, Mitte in x
  <name>_port_01   RJ45 (Ethernet)           leyonet_overlay "port", leyonet_port "01", kind "rj45"
  <name>_led_p01   Link-LED neben der Buchse leyonet_overlay "led"
  <name>_led_pwr   Betriebs-LED              leyonet_overlay "led"
  <name>_screen    Bildschirm (nur Monitor)  leyonet_overlay "screen" (Spiel zeichnet darauf)

Polycount: Ziel < 2k je Geraet (Details als Geometrie nur wo sichtbar). Bevel 0.5 mm / 2 Segmente.
"""
import bmesh
import bpy

from . import materials
from .devices import MeshBuilder
from .furniture import _bevel, _circle, _prism, _rr, _top_quad


def _back_quad(name, parent, x0, x1, y, z0, z1, mat, props, facing=1):
    """Quad in der XZ-Ebene bei y, Normale facing*Y (lokal)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in ((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))]
    f = bm.faces.new(vs)
    f.normal_update()
    if (f.normal.y > 0) != (facing > 0):
        f.normal_flip()
    uvl = bm.loops.layers.uv.new("UVMap")
    for loop, v in zip(f.loops, f.verts):
        loop[uvl].uv = ((v.co.x - x0) / (x1 - x0), (v.co.z - z0) / (z1 - z0))
    bm.to_mesh(me)
    bm.free()
    me.materials.append(materials.get(mat))
    o = bpy.data.objects.new(name, me)
    parent.users_collection[0].objects.link(o)
    o.parent = parent
    for k, v in props.items():
        o[k] = v
    return o


def _rj45_back(mb, cx, z0, y, s=1):
    """RJ45-Buchse in einer Rueckwand bei y (Oeffnung nach s*Y): Rahmen, Oeffnung, Kontakte."""
    mb.box(cx - 0.0080, cx + 0.0080, y, y + s * 0.0006, z0, z0 + 0.0135, "port_black")
    mb.box(cx - 0.0065, cx + 0.0065, y + s * 0.0006, y + s * 0.0007, z0 + 0.0015, z0 + 0.0095, "hole_black")
    mb.box(cx - 0.0055, cx + 0.0055, y + s * 0.0007, y + s * 0.0008, z0 + 0.0080, z0 + 0.0090, "contact_gold")


PC_W, PC_D, PC_H = 0.175, 0.360, 0.370


def build_desktop_pc(name="desktop_1", collection=None):
    """Mini-Tower: Gehaeuse mit Frontblende (Luftschlitze, Power-Taste mit LED, 2x USB, Klinke), Rueckseite mit
    I/O-Blende (RJ45 + Link-LED, USB, DisplayPort), Netzteil mit Kaltgeraetebuchse und Luefter, Gummifuesse."""
    mb = MeshBuilder(name)
    x0, x1, y0, y1 = -PC_W / 2, PC_W / 2, -PC_D / 2, PC_D / 2
    f = 0.010
    mb.box(x0, x1, y0 + 0.012, y1, f, PC_H, "device_dark")                                     # Gehaeuse
    mb.box(x0 + 0.002, x1 - 0.002, y0, y0 + 0.012, f + 0.002, PC_H - 0.002, "plastic_black")   # Frontblende
    for k in range(9):                                                                     # Luftschlitze vorne
        z = f + 0.030 + k * 0.022
        mb.box(x0 + 0.020, x1 - 0.020, y0 - 0.0005, y0, z, z + 0.008, "hole_black")
    mb.cyl_y(0.0, PC_H - 0.040, 0.009, y0 - 0.002, 0.002, "device_silver", seg=16)          # Power-Taste
    for sx in (-0.030, -0.012):                                                            # USB-A vorne
        mb.box(sx - 0.0065, sx + 0.0065, y0 - 0.0006, y0, PC_H - 0.075, PC_H - 0.069, "port_black")
        mb.box(sx - 0.0055, sx + 0.0055, y0 - 0.0007, y0 - 0.0006, PC_H - 0.073, PC_H - 0.071, "port_vga")
    mb.cyl_y(0.030, PC_H - 0.072, 0.0030, y0 - 0.0006, 0.0006, "port_black", seg=10)        # Klinke
    for sx in (-1, 1):                                                                     # Gummifuesse
        for sy in (-1, 1):
            mb.box(sx * 0.070 - 0.012, sx * 0.070 + 0.012, sy * 0.150 - 0.012, sy * 0.150 + 0.012, 0.0, f, "rubber")
    # Rueckseite: I/O-Blende oben, Slotblenden mitte, Netzteil unten
    yb = y1
    mb.box(x0 + 0.015, x1 - 0.060, yb, yb + 0.0008, PC_H - 0.170, PC_H - 0.020, "device_silver")   # I/O-Blende
    _rj45_back(mb, -0.020, PC_H - 0.150, yb + 0.0008)
    for z in (PC_H - 0.120, PC_H - 0.100, PC_H - 0.080):                                     # USB hinten
        mb.box(-0.032, -0.018, yb + 0.0008, yb + 0.0014, z, z + 0.006, "port_black")
    mb.box(0.000, 0.019, yb + 0.0008, yb + 0.0014, PC_H - 0.060, PC_H - 0.052, "port_black")  # DisplayPort
    for k in range(4):                                                                     # Slotblenden
        z = 0.110 + k * 0.022
        mb.box(x0 + 0.015, x1 - 0.015, yb, yb + 0.0008, z, z + 0.016, "device_silver")
    mb.box(x0 + 0.010, x1 - 0.010, yb, yb + 0.0010, f + 0.010, f + 0.090, "device_dark")     # Netzteil
    mb.cyl_y(-0.030, f + 0.050, 0.034, yb + 0.0010, 0.0005, "hole_black", seg=20, cap="back")  # Luefter
    mb.box(0.035, 0.065, yb + 0.0010, yb + 0.0030, f + 0.035, f + 0.060, "port_black")      # C14-Buchse
    pc = mb.finish("device", collection=collection)
    pc["leyonet_type"] = "desktop_pc"
    _bevel(pc, 0.0005, 2)
    _back_quad(f"{name}_led_pwr", pc, -0.0035, 0.0035, y0 - 0.0021, PC_H - 0.0435, PC_H - 0.0365, "led_green",
               {"leyonet_overlay": "led", "leyonet_led_state": "off"}, facing=-1)
    _back_quad(f"{name}_led_p01", pc, -0.0105, -0.0075, yb + 0.0015, PC_H - 0.134, PC_H - 0.131, "led_green",
               {"leyonet_overlay": "led", "leyonet_led_state": "off"})
    _back_quad(f"{name}_port_01", pc, -0.0280, -0.0120, yb + 0.0016, PC_H - 0.150, PC_H - 0.1365, "port_black",
               {"leyonet_overlay": "port", "leyonet_port": "01", "leyonet_port_kind": "rj45"})
    return pc


MON_W, MON_H = 0.540, 0.318                    # 24 Zoll 16:9 inkl. Rahmen


def build_monitor(name="monitor_1", collection=None):
    """Monitor 24 Zoll auf Standfuss: duenner Rahmen, Ruecken mit Woelbung, Saeule mit Kabeldurchfuehrung, Fuss.
    Bildschirm-Quad <name>_screen (Spiel), Power-LED unten rechts."""
    mb = MeshBuilder(name)
    zb = 0.100                                                                             # Unterkante Panel
    hw = MON_W / 2
    _prism(mb, _rr(-0.110, 0.110, -0.090, 0.090, 0.020, 4), 0.0, 0.012, "device_dark")       # Fuss
    mb.box(-0.030, 0.030, 0.030, 0.052, 0.012, zb + 0.160, "device_dark")                    # Saeule
    mb.box(-0.018, 0.018, 0.051, 0.053, 0.040, 0.080, "hole_black")                          # Kabeldurchfuehrung
    mb.box(-hw, hw, -0.006, 0.012, zb, zb + MON_H, "plastic_black")                          # Panel
    mb.box(-hw + 0.060, hw - 0.060, 0.012, 0.032, zb + 0.040, zb + MON_H - 0.050, "plastic_black")   # Ruecken
    mb.box(-0.050, 0.050, 0.030, 0.034, zb + 0.120, zb + 0.220, "device_dark")              # VESA-Platte
    mb.box(-hw, hw, -0.0065, -0.006, zb, zb + 0.016, "device_dark")                          # Kinn
    mon = mb.finish("device", collection=collection)
    mon["leyonet_type"] = "monitor"
    _bevel(mon, 0.0005, 2)
    b = 0.007
    sw, sh = MON_W - 2 * b, MON_H - 0.016 - b
    scr = _back_quad(f"{name}_screen", mon, -sw / 2, sw / 2, -0.0068, zb + 0.016, zb + 0.016 + sh, "screen_dark",
                     {"leyonet_overlay": "screen"}, facing=-1)
    _back_quad(f"{name}_led_pwr", mon, hw - 0.030, hw - 0.026, -0.0070, zb + 0.006, zb + 0.009, "led_green",
               {"leyonet_overlay": "led", "leyonet_led_state": "off"}, facing=-1)
    return mon


DOCK_W, DOCK_D, DOCK_H = 0.090, 0.210, 0.028


def build_dock(name="dock_1", collection=None):
    """USB-C-Dockingstation, liegend: Front mit USB-A/USB-C und Status-LED, Rueckseite mit RJ45 (+ Link-LED),
    2x DisplayPort, USB-C zum Notebook (Kabel), Netzteilbuchse. Das Notebook haengt per USB-C am Dock, das Dock
    per Netzkabel an der Dose (Plan v13)."""
    mb = MeshBuilder(name)
    x0, x1, y0, y1 = -DOCK_W / 2, DOCK_W / 2, -DOCK_D / 2, DOCK_D / 2
    _prism(mb, _rr(x0, x1, y0, y1, 0.008, 4), 0.002, DOCK_H, "device_dark")
    for sx in (-1, 1):
        _prism(mb, _rr(sx * 0.030 - 0.008, sx * 0.030 + 0.008, -0.090, 0.090, 0.003, 2), 0.0, 0.002, "rubber")
    for cx in (-0.022, -0.004):                                                             # Front: USB-A
        mb.box(cx - 0.0065, cx + 0.0065, y0 - 0.0006, y0, 0.010, 0.016, "port_black")
    _prism(mb, _rr(0.010, 0.019, 0.012, 0.015, 0.0013, 2), y0 - 0.0006, y0, "port_black", axis="y")   # USB-C vorne
    _rj45_back(mb, -0.022, 0.007, y1)
    for cx in (0.002, 0.020):                                                               # 2x DisplayPort
        mb.box(cx - 0.0075, cx + 0.0075, y1, y1 + 0.0006, 0.011, 0.018, "port_black")
    _prism(mb, _rr(0.031, 0.040, 0.012, 0.015, 0.0013, 2), y1, y1 + 0.0006, "port_black", axis="y")  # USB-C Host
    dock = mb.finish("device", collection=collection)
    dock["leyonet_type"] = "dock"
    _bevel(dock, 0.0005, 2)
    _top_quad(f"{name}_led_pwr", dock, 0.028, 0.036, y0 + 0.006, y0 + 0.009, DOCK_H + 0.0002, "led_green",
              {"leyonet_overlay": "led", "leyonet_led_state": "off"})
    _back_quad(f"{name}_led_p01", dock, -0.0125, -0.0105, y1 + 0.0009, 0.0225, 0.0245, "led_green",
               {"leyonet_overlay": "led", "leyonet_led_state": "off"})
    _back_quad(f"{name}_port_01", dock, -0.0300, -0.0140, y1 + 0.0010, 0.0070, 0.0205, "port_black",
               {"leyonet_overlay": "port", "leyonet_port": "01", "leyonet_port_kind": "rj45"})
    return dock


def build_wall_jack(name="wall_jack_1", collection=None):
    """Plan v13 B3: RJ45-Keystone einer Datendose im Bruestungskanal (office_v1.glb hat Rahmen, Buchsenfeld und
    Etikett). Der Bausatz liefert nur den Einsatz mit dem Port-Hotspot <name>_port_01 - das Spiel setzt ihn je Dose
    auf den Slot outlet_<ID> (1 mm vor der Buchse, Front lokal -y zeigt in den Raum). Ursprung: Mitte der Buchse."""
    mb = MeshBuilder(name)
    mb.box(-0.0075, 0.0075, 0.0000, 0.0012, -0.0065, 0.0065, "plastic_black")          # Keystone-Front
    mb.box(-0.0058, 0.0058, -0.0002, 0.0000, -0.0040, 0.0035, "port_black")             # Oeffnung
    mb.box(-0.0022, 0.0022, -0.0002, 0.0000, 0.0035, 0.0052, "port_black")              # Rastnase
    jack = mb.finish("device", collection=collection)
    jack["leyonet_type"] = "wall_outlet"
    _bevel(jack, 0.0003, 2)
    _back_quad(f"{name}_port_01", jack, -0.0058, 0.0058, -0.0004, -0.0040, 0.0035, "port_black",
               {"leyonet_overlay": "port", "leyonet_port": "01", "leyonet_port_kind": "keystone"}, facing=-1)
    return jack


def build_outlet_frame(name="outlet_frame_1", collection=None):
    """Freie Dosen-Platzierung (2026-12-24): Doppeldose fuer den Bruestungskanal wie in office_v1.build_trunking
    (Rahmen 86 x 86 mm, zwei Buchsenfelder, zwei Etiketten) - fuer Dosen, die der Elektriker neu setzt. Die Keystones
    (kit_wall_outlet) setzt das Spiel wie bei den festen Dosen 20 mm links/rechts der Mitte. Etiketten
    <name>_tag_a / <name>_tag_b: das Spiel schreibt die Dosen-ID darauf. Kein Kern-Geraet.
    Ursprung: Mitte zwischen den Buchsen auf der Hoehe der Buchsenmitte, 1 mm vor der Buchse; Front -y, Wand bei +y."""
    mb = MeshBuilder(name)
    mb.box(-0.043, 0.043, 0.001, 0.012, -0.028, 0.058, "switch_white")                       # Rahmen (11 mm Aufbau)
    for aa in (-0.020, 0.020):
        mb.box(aa - 0.008, aa + 0.008, 0.0, 0.002, -0.007, 0.007, "port_black")               # Buchsenfeld
        mb.box(aa - 0.017, aa + 0.017, 0.0002, 0.001, 0.023, 0.041, "label_white")           # Etikett
    mb.box(-0.0015, 0.0015, 0.0006, 0.001, -0.022, 0.016, "plastic_grey")                     # Steg zwischen den Feldern
    f = mb.finish("prop", collection=collection)
    _bevel(f, 0.0005, 2)
    for k, aa in (("a", -0.020), ("b", 0.020)):
        _back_quad(f"{name}_tag_{k}", f, aa - 0.016, aa + 0.016, 0.0001, 0.024, 0.040, "label_white", {}, facing=-1)
    return f


def build_workstation_pc(name="pc_1", collection=None):
    """Plan v13 B3: Arbeitsplatz mit Desktop-PC - Mini-Tower (Kern-Geraet, Port 01 hinten) und Monitor links daneben
    als ein Bausatz-Teil. Ursprung = Tower (Slot slot_ws_*), Nutzer bei -y. Der Monitor ist reine Geometrie
    (kein eigenes Kern-Geraet); sein Bildschirm-Quad heisst <name>_screen wie beim Notebook."""
    pc = build_desktop_pc(name, collection=collection)
    mon = build_monitor(f"{name}_mon", collection=collection)
    del mon["leyonet_type"]                                   # Teil des PCs, kein eigenes Geraet
    mon.parent = pc
    mon.location = (-0.37, -0.02, 0.0)                        # Spiel: Slot um +0.27 m verschoben (Monitor vor dem Stuhl)
    for c in list(mon.children):
        if c.name.endswith("_led_pwr"):                       # Monitor-LED: feste Geometrie (Kern schaltet sie nicht)
            del c["leyonet_overlay"]
            del c["leyonet_led_state"]
        elif c.name.endswith("_screen"):                      # Bildschirm gehoert zum PC (Spiel: <pc>_screen)
            c.name = f"{name}_screen"
    return pc


# ---------- Plan v14 C4: Telefonie ----------
PHONE_W, PHONE_D = 0.200, 0.190


def _quad_pts(name, parent, pts, mat, props, normal):
    """Quad aus 4 beliebigen Punkten (lokal), Normale moeglichst in Richtung `normal`; UV 0..1 ueber die Ecken."""
    from mathutils import Vector
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new(p) for p in pts])
    f.normal_update()
    if f.normal.dot(Vector(normal)) < 0:
        f.normal_flip()
    uvl = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uvl].uv = uv
    bm.to_mesh(me)
    bm.free()
    me.materials.append(materials.get(mat))
    o = bpy.data.objects.new(name, me)
    parent.users_collection[0].objects.link(o)
    o.parent = parent
    for k, v in props.items():
        o[k] = v
    return o


def build_ip_phone(name="ipphone_1", collection=None):
    """IP-Tischtelefon (SIP, PoE Klasse 2): Koerper mit schraeger Oberseite, Display <name>_screen (Spiel zeichnet
    Nummer/Status), Waehltasten 4x3, Funktionstasten, Hoerer links in der Gabel, Nachrichten-LED. Hinten RJ45
    <name>_port_01 (Strom kommt per PoE ueber dieses Kabel, kein Netzteil) mit Link-LED. Nutzer bei -y."""
    mb = MeshBuilder(name)
    x0, x1, y0, y1 = -PHONE_W / 2, PHONE_W / 2, -PHONE_D / 2, PHONE_D / 2
    zf, zb = 0.030, 0.085                                                                   # Oberseite vorne/hinten
    slope = (zb - zf) / (y1 - y0)
    top = lambda y: zf + (y - y0) * slope                                                  # noqa: E731
    _prism(mb, [(y0, 0.004), (y1, 0.004), (y1, zb), (y0 + 0.010, zf), (y0, zf - 0.008)], x0, x1, "device_dark", axis="x")
    for sx in (-1, 1):                                                                       # Gummifuesse
        for sy in (-1, 1):
            mb.box(sx * 0.080 - 0.008, sx * 0.080 + 0.008, sy * 0.070 - 0.008, sy * 0.070 + 0.008, 0.0, 0.004, "rubber")
    # Gabel links: Mulde + Hoerer (liegt quer in y)
    hx0, hx1 = x0 + 0.008, x0 + 0.058
    mb.box(hx0, hx1, y0 + 0.012, y1 - 0.012, top(y1 - 0.012) - 0.002, top(y1 - 0.012) + 0.002, "plastic_black")
    # Hoerer: liegt auf der Gabel, folgt der Schraege (Profil in y/z, unten auf der Oberseite + 2 mm)
    hp = [(y0 + 0.006, 0.0), (y1 - 0.006, 0.0), (y1 - 0.006, 0.022), (y1 - 0.040, 0.030), (y0 + 0.040, 0.030), (y0 + 0.006, 0.022)]
    _prism(mb, [(y, z + top(y) + 0.002) for y, z in hp], hx0 + 0.004, hx1 - 0.004, "device_dark", axis="x")
    # Waehltasten 4x3 + Funktionstasten (rechts vom Hoerer)
    for r in range(4):
        for c in range(3):
            kx = 0.000 + c * 0.024
            ky = y0 + 0.030 + r * 0.019
            kz = top(ky)
            mb.box(kx - 0.009, kx + 0.009, ky - 0.006, ky + 0.006, kz - 0.001, kz + 0.0035, "plastic_grey")
    for r in range(4):                                                                       # Funktionstasten rechts
        ky = y0 + 0.030 + r * 0.019
        mb.box(0.070, 0.088, ky - 0.006, ky + 0.006, top(ky) - 0.001, top(ky) + 0.0030, "plastic_black")
    # Displayrahmen hinten
    dy0, dy1 = y0 + 0.112, y1 - 0.012
    mb.box(-0.012, 0.092, dy0 - 0.003, dy1 + 0.003, top(dy0) - 0.002, top(dy1) + 0.003, "plastic_black")
    # Rueckseite: RJ45 (Buchse senkrecht in der Rueckwand)
    _rj45_back(mb, 0.040, 0.020, y1)
    ph = mb.finish("device", collection=collection)
    ph["leyonet_type"] = "ipphone"
    _bevel(ph, 0.0005, 2)
    e = 0.0035
    _quad_pts(f"{name}_screen", ph, [(-0.008, dy0, top(dy0) + e), (0.088, dy0, top(dy0) + e), (0.088, dy1, top(dy1) + e), (-0.008, dy1, top(dy1) + e)],
              "screen_dark", {"leyonet_overlay": "screen"}, (0, -slope, 1))
    ly = y0 + 0.018
    _top_quad(f"{name}_led_pwr", ph, 0.078, 0.086, ly - 0.003, ly + 0.003, top(ly) + 0.0005, "led_red",
              {"leyonet_overlay": "led", "leyonet_led_state": "off"})
    _back_quad(f"{name}_led_p01", ph, 0.0505, 0.0525, y1 + 0.0009, 0.0355, 0.0375, "led_green",
               {"leyonet_overlay": "led", "leyonet_led_state": "off"})
    _back_quad(f"{name}_port_01", ph, 0.0320, 0.0480, y1 + 0.0010, 0.0200, 0.0335, "port_black",
               {"leyonet_overlay": "port", "leyonet_port": "01", "leyonet_port_kind": "rj45"})
    return ph


CONF_R = 0.140


def build_conference_phone(name="confphone_1", collection=None):
    """Konferenztelefon (Spinne) fuer den Besprechungstisch: dreiarmiger Koerper, Lautsprechergitter in der Mitte,
    drei Mikrofone mit LED an den Armen, Display <name>_screen, Tasten. Kabel hinten am Arm +y: RJ45 <name>_port_01
    (PoE). Im Kern ein IP-Telefon wie das Tischtelefon."""
    import math
    mb = MeshBuilder(name)
    h = 0.032
    pts = []
    for k in range(3):                                                                       # abgerundetes Dreieck
        a = math.radians(90 + k * 120)
        for d in (-22, 0, 22):
            r = CONF_R if d == 0 else CONF_R * 0.82
            pts.append((r * math.cos(a + math.radians(d)), r * math.sin(a + math.radians(d))))
        a2 = math.radians(90 + k * 120 + 60)
        pts.append((CONF_R * 0.45 * math.cos(a2), CONF_R * 0.45 * math.sin(a2)))
    _prism(mb, pts, 0.004, h, "device_dark")
    _prism(mb, _circle(0, 0, 0.050, 16), h, h + 0.004, "plastic_black")                    # Lautsprecher-Kuppel
    for k in range(6):                                                                       # Gitter
        a = k * math.pi / 3
        mb.box(0.030 * math.cos(a) - 0.004, 0.030 * math.cos(a) + 0.004, 0.030 * math.sin(a) - 0.004,
               0.030 * math.sin(a) + 0.004, h + 0.004, h + 0.0045, "hole_black")
    for k in range(3):                                                                       # Mikrofone
        a = math.radians(90 + k * 120)
        mx, my = 0.105 * math.cos(a), 0.105 * math.sin(a)
        _prism(mb, _circle(mx, my, 0.008, 10), h, h + 0.002, "hole_black")
    for k in range(3):                                                                       # Fuesse
        a = math.radians(90 + k * 120)
        _prism(mb, _circle(0.090 * math.cos(a), 0.090 * math.sin(a), 0.010, 8), 0.0, 0.004, "rubber")
    # Tasten am vorderen Arm (-y)
    for c in range(3):
        mb.box(-0.022 + c * 0.016 - 0.006, -0.022 + c * 0.016 + 0.006, -0.088, -0.080, h, h + 0.003, "plastic_grey")
    _rj45_back(mb, 0.0, 0.006, CONF_R * 0.82 * math.sin(math.radians(68)))
    cp = mb.finish("device", collection=collection)
    cp["leyonet_type"] = "ipphone"
    _bevel(cp, 0.0005, 2)
    _top_quad(f"{name}_screen", cp, -0.026, 0.026, -0.072, -0.056, h + 0.0005, "screen_dark", {"leyonet_overlay": "screen"})
    for k in range(3):
        a = math.radians(90 + k * 120)
        mx, my = 0.122 * math.cos(a), 0.122 * math.sin(a)
        _top_quad(f"{name}_led_{'pwr' if k == 0 else f'mic{k}'}", cp, mx - 0.004, mx + 0.004, my - 0.002, my + 0.002, h + 0.0005,
                  "led_green", {"leyonet_overlay": "led", "leyonet_led_state": "off"})
    yb = CONF_R * 0.82 * math.sin(math.radians(68))
    _back_quad(f"{name}_port_01", cp, -0.0080, 0.0080, yb + 0.0010, 0.0060, 0.0195, "port_black",
               {"leyonet_overlay": "port", "leyonet_port": "01", "leyonet_port_kind": "rj45"})
    return cp


AP_R, AP_H = 0.105, 0.036


def _ring(name, parent, r0, r1, z, mat, props, seg=32):
    """Kreisring in der XY-Ebene bei z, Normale -Z (von unten sichtbar), UV radial abgewickelt."""
    import math
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    inner = [bm.verts.new((r0 * math.cos(2 * math.pi * k / seg), r0 * math.sin(2 * math.pi * k / seg), z)) for k in range(seg)]
    outer = [bm.verts.new((r1 * math.cos(2 * math.pi * k / seg), r1 * math.sin(2 * math.pi * k / seg), z)) for k in range(seg)]
    for k in range(seg):
        n = (k + 1) % seg
        f = bm.faces.new((inner[k], outer[k], outer[n], inner[n]))
        f.normal_update()
        if f.normal.z > 0:
            f.normal_flip()
        for loop in f.loops:
            loop[uvl].uv = (k / seg, 1.0 if loop.vert in outer else 0.0)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(materials.get(mat))
    o = bpy.data.objects.new(name, me)
    parent.users_collection[0].objects.link(o)
    o.parent = parent
    for k, v in props.items():
        o[k] = v
    return o


def build_access_point(name="ap_1", collection=None):
    """Plan v14 C6: WLAN-Access-Point fuer die Decke (leyoNET 'accesspoint', vom WLAN-Controller verwaltet,
    Strom per PoE Klasse 4). Ursprung = Deckenflaeche (z = 0), Geraet haengt nach unten: Montageplatte, flacher
    runder Koerper mit Fase, Status-LED-Ring <name>_led_pwr unten (blau = beim Controller angemeldet), seitlich
    RJ45 <name>_port_01 (+x, Kabel kommt aus der Decke), Kensington-Oese, Lueftungsschlitze."""
    import math
    mb = MeshBuilder(name)
    _prism(mb, _circle(0, 0, 0.060, 24), -0.006, 0.0, "painted_steel")                        # Montageplatte
    _prism(mb, _circle(0, 0, AP_R, 48), -AP_H + 0.006, -0.006, "switch_white")                 # Koerper
    _prism(mb, _circle(0, 0, AP_R - 0.008, 48), -AP_H, -AP_H + 0.006, "switch_white")          # Unterseite (Fase)
    _prism(mb, _circle(0, 0, 0.014, 20), -AP_H - 0.0008, -AP_H, "plastic_grey")                # Logo-Mitte
    for k in range(8):                                                                         # Lueftungsschlitze seitlich
        a = math.pi * (0.25 + 0.0625 * k) + math.pi
        cx, cy = (AP_R - 0.0004) * math.cos(a), (AP_R - 0.0004) * math.sin(a)
        mb.box(cx - 0.003, cx + 0.003, cy - 0.003, cy + 0.003, -0.024, -0.012, "hole_black")
    # RJ45 seitlich (+x), Buchse in einer Aussparung, Oeffnung nach +x
    px = AP_R - 0.004
    mb.box(px, px + 0.0045, -0.009, 0.009, -0.026, -0.010, "plastic_black")
    mb.box(px + 0.0045, px + 0.0050, -0.0065, 0.0065, -0.024, -0.012, "port_black")
    mb.box(-AP_R - 0.003, -AP_R + 0.004, -0.006, 0.006, -0.020, -0.014, "device_silver")        # Kensington
    ap = mb.finish("device", collection=collection)
    ap["leyonet_type"] = "accesspoint"
    _bevel(ap, 0.0005, 2)
    _ring(f"{name}_led_pwr", ap, 0.040, 0.046, -AP_H - 0.0006, "led_blue", {"leyonet_overlay": "led", "leyonet_led_state": "off"})
    x = px + 0.0052
    _quad_pts(f"{name}_port_01", ap, [(x, -0.0065, -0.024), (x, 0.0065, -0.024), (x, 0.0065, -0.012), (x, -0.0065, -0.012)],
              "port_black", {"leyonet_overlay": "port", "leyonet_port": "01", "leyonet_port_kind": "rj45"}, (1, 0, 0))
    _quad_pts(f"{name}_led_p01", ap, [(x, 0.0075, -0.0105), (x, 0.0090, -0.0105), (x, 0.0090, -0.0090), (x, 0.0075, -0.0090)],
              "led_green", {"leyonet_overlay": "led", "leyonet_led_state": "off"}, (1, 0, 0))
    return ap



# --- Easteregg (User 2026-12-09): Papierkorb + Papierkugel ---------------------
BIN_R0, BIN_R1, BIN_H = 0.120, 0.150, 0.320    # Papierkorb: Radius unten/oben, Hoehe (Buero-Standard ~18 l)
BALL_R = 0.034                                   # zerknuellte A4-Kugel


def build_wastebasket(name="papierkorb_1", collection=None):
    """Easteregg: runder Buero-Papierkorb aus schwarzem Kunststoff, nach oben weiter, oben offen, mit Rollrand.
    Ursprung = Boden (Mitte), z nach oben. Wand 3 mm, Boden 4 mm, Rand 6 mm breit."""
    import math
    mb = MeshBuilder(name)
    seg, t = 40, 0.003
    mi = mb._mi("plastic_black")
    bm = mb.bm

    def ring(r, z):
        return [bm.verts.new((r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z)) for k in range(seg)]

    def band(a, b, out):
        for k in range(seg):
            j = (k + 1) % seg
            f = bm.faces.new((a[k], a[j], b[j], b[k]))
            f.material_index = mi
            f.normal_update()
            mid = (a[k].co + b[j].co) / 2
            n = mid.copy()
            n.z = 0
            if (f.normal.dot(n) < 0) == out:
                f.normal_flip()

    # Aussen- und Innenwand (konisch), Rollrand oben, Boden innen/aussen
    o0, o1 = ring(BIN_R0, 0.0), ring(BIN_R1, BIN_H)
    i0, i1 = ring(BIN_R0 - t, 0.004), ring(BIN_R1 - t, BIN_H)
    lip_o, lip_t = ring(BIN_R1 + 0.006, BIN_H - 0.010), ring(BIN_R1 + 0.006, BIN_H + 0.002)
    lip_i = ring(BIN_R1 - t, BIN_H + 0.002)
    band(o0, o1, True)
    band(i0, i1, False)
    band(o1, lip_o, True)
    band(lip_o, lip_t, True)
    for k in range(seg):   # Randoberseite (flach, nach oben)
        j = (k + 1) % seg
        f = bm.faces.new((lip_t[k], lip_t[j], lip_i[j], lip_i[k]))
        f.material_index = mi
        f.normal_update()
        if f.normal.z < 0:
            f.normal_flip()
    band(i1, lip_i, False)
    for rr, up in ((o0, False), (i0, True)):
        f = bm.faces.new(rr)
        f.material_index = mi
        f.normal_update()
        if (f.normal.z > 0) != up:
            f.normal_flip()
    obj = mb.finish("prop", collection=collection)
    for poly in obj.data.polygons:   # runde Wand weich, Kanten bleiben ueber den Bevel scharf genug
        poly.use_smooth = True
    _bevel(obj, 0.0005, 2)
    return obj


def build_paper_ball(name="papierkugel_1", collection=None, seed=7):
    """Easteregg: zerknuelltes A4-Blatt als Kugel (r ~3.4 cm). Ikosaeder mit deterministischer Verformung, flach
    schattiert -> Knitterfalten. Ursprung = Mitte der Kugel."""
    import random
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=BALL_R)
    for v in bm.verts:
        v.co *= 1.0 + rnd.uniform(-0.22, 0.12)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(materials.get("paper_white"))
    for poly in me.polygons:
        poly.use_smooth = False
    obj = bpy.data.objects.new(name, me)
    (collection or bpy.context.scene.collection).objects.link(obj)
    from . import uvtools
    uvtools.box_project_aligned(obj, 1.0)
    obj["leyonet_kind"] = "prop"
    _bevel(obj, 0.0005, 2)
    return obj


# --- Hausplan-Baustelle: Elektriker bei der Arbeit ------------------------------
LADDER_H = 1.75          # Stehleiter, Plattform-Hoehe ~1.7 m
CEIL_H = 2.70            # Buero: abgehaengte Decke (office_v1 h)


def _obox(mb, cx, cy, cz, sx, sy, sz, rot_x, mat):
    """Quader (Mitte, Masse) um die x-Achse gedreht (rot_x rad) in den MeshBuilder - fuer schraege Leiterholme."""
    import math
    from mathutils import Matrix, Vector
    m = Matrix.Translation(Vector((cx, cy, cz))) @ Matrix.Rotation(rot_x, 4, "X")
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    pts = [m @ Vector((x, y, z)) for x in (-hx, hx) for y in (-hy, hy) for z in (-hz, hz)]
    v = [mb.bm.verts.new(p) for p in pts]
    mi = mb._mi(mat)
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        face = mb.bm.faces.new([v[i] for i in f])
        face.material_index = mi
    _ = math


def build_site_ladder(name="baustelle_1", collection=None):
    """Hausplan: Baustelle des Elektrikers - Alu-Stehleiter (5 Stufen + Plattform, Stuetzbeine hinten) und darueber die
    geoeffnete Deckenplatte (Loch 0.6 x 0.6 m in der abgehaengten Decke, Unterkante CEIL_H). Ursprung = Boden unter der
    Leiter, Leiter steigt nach -y (Stufen vorne)."""
    import math
    import bmesh as _bm
    mb = MeshBuilder(name)
    spread = 0.34                      # Abstand der Fuesse vorne/hinten je von der Mitte (y)
    h = LADDER_H
    ang = math.atan2(spread, h)
    rail = math.hypot(spread, h)
    for s in (-1, 1):                  # Holme vorne (mit Stufen) und Stuetzbeine hinten, je links/rechts
        x = s * 0.21
        _obox(mb, x, -spread / 2, h / 2, 0.025, 0.065, rail, -ang, "window_alu")
        _obox(mb, x, spread / 2, h / 2, 0.022, 0.040, rail, ang, "window_alu")
        _obox(mb, x, -spread, 0.015, 0.035, 0.075, 0.03, 0.0, "rubber")       # Gummifuesse
        _obox(mb, x, spread, 0.015, 0.032, 0.050, 0.03, 0.0, "rubber")
    for k in range(1, 6):              # Stufen (geriffelt: 8 cm tief), schraeg mitlaufend
        z = h * k / 6.0
        y = -spread + spread * z / h
        _obox(mb, 0.0, y, z, 0.40, 0.08, 0.018, 0.0, "window_alu")
    _obox(mb, 0.0, 0.0, h + 0.01, 0.44, 0.26, 0.03, 0.0, "plastic_grey")       # Plattform / Ablage
    for s in (-1, 1):                  # Spreizsicherung
        _obox(mb, s * 0.20, 0.0, 0.55, 0.012, 2 * spread * 0.66, 0.012, 0.0, "window_alu")
    # geoeffnete Deckenplatte: Loch (Schwarz, nur sichtbar von unten) + Tragprofil-Rand
    hole = 0.30
    zc = CEIL_H - 0.004
    mi = mb._mi("hole_black")
    v = [mb.bm.verts.new((x, y, zc)) for x, y in ((-hole, -hole), (hole, -hole), (hole, hole), (-hole, hole))]
    f = mb.bm.faces.new(v)
    f.material_index = mi
    f.normal_update()
    if f.normal.z > 0:
        f.normal_flip()
    for s in (-1, 1):
        _obox(mb, s * (hole + 0.008), 0.0, zc - 0.006, 0.016, 2 * hole + 0.032, 0.012, 0.0, "painted_steel")
        _obox(mb, 0.0, s * (hole + 0.008), zc - 0.006, 2 * hole, 0.016, 0.012, 0.0, "painted_steel")
    _bm.ops.recalc_face_normals(mb.bm, faces=[x for x in mb.bm.faces if x.material_index != mi])
    obj = mb.finish("prop", collection=collection)
    _bevel(obj, 0.0005, 2)
    return obj


# --- Plan v17 K5: weitere Endgeraete im Buero (Drucker, Tablet, Raum-Display) --------------------------------
PRN_W, PRN_D, PRN_H = 0.420, 0.440, 0.500        # Multifunktionsdrucker A4 (Farblaser mit Scanner und Einzug)
TAB_W, TAB_H, TAB_T = 0.247, 0.172, 0.0075       # Tablet 11 Zoll im Ladestaender
PANEL_W, PANEL_H, PANEL_T = 0.262, 0.178, 0.026  # Raum-Display 10 Zoll (Raumbuchung) an der Wand


def build_printer(name="printer_1", collection=None):
    """Multifunktionsdrucker (leyoNET 'printer'): Druckwerk mit Papierkassette, Ausgabefach (Innenablage, ein Blatt
    liegt drin), Scanner mit Vorlageneinzug, schraeges Bedienfeld mit Touch-Display <name>_screen (Spiel zeigt
    Adresse und Auftraege), Betriebs-LED <name>_led_pwr. Hinten RJ45 <name>_port_01 mit Link-LED, Netzbuchse.
    Strom aus der Steckdose. Ursprung: Unterseite Mitte, Nutzer bei -y."""
    mb = MeshBuilder(name)
    x0, x1, y0, y1 = -PRN_W / 2, PRN_W / 2, -PRN_D / 2, PRN_D / 2
    for sx in (-1, 1):                                                                       # Fuesse
        for sy in (-1, 1):
            mb.box(sx * 0.17 - 0.015, sx * 0.17 + 0.015, sy * 0.18 - 0.015, sy * 0.18 + 0.015, 0.0, 0.006, "rubber")
    # Druckwerk unten: Kassette (Front mit Griffmulde), Fuge darueber, Gehaeuse
    mb.box(x0, x1, y0 + 0.004, y1, 0.006, 0.300, "printer_white")
    mb.box(x0 + 0.012, x1 - 0.012, y0, y0 + 0.004, 0.018, 0.128, "printer_white")           # Kassettenfront
    mb.box(x0 + 0.012, x1 - 0.012, y0 + 0.0005, y0 + 0.0045, 0.128, 0.131, "hole_black")    # Fuge
    mb.box(-0.070, 0.070, y0 - 0.0015, y0 + 0.001, 0.100, 0.118, "printer_dark")            # Griffmulde
    mb.box(x0 + 0.030, x0 + 0.080, y0 - 0.0008, y0 + 0.001, 0.040, 0.046, "printer_dark")   # Papierstandsanzeige
    mb.box(x0 + 0.012, x1 - 0.012, y0 + 0.0005, y0 + 0.0045, 0.015, 0.018, "hole_black")    # Fuge unten
    mb.box(x1 - 0.0005, x1 + 0.001, -0.15, 0.12, 0.150, 0.280, "printer_white")              # Seitenklappe (Papierstau)
    mb.box(x1 + 0.001, x1 + 0.0015, -0.14, 0.11, 0.150, 0.152, "hole_black")
    # Innenablage (Ausgabe): Ruecksprung zwischen Druckwerk und Scanner, nach vorne offen
    mb.box(x0, x1, y0 + 0.200, y1, 0.300, 0.372, "printer_white")                            # Ruecken der Ablage
    mb.box(x0, x0 + 0.025, y0 + 0.004, y0 + 0.200, 0.300, 0.372, "printer_white")            # Saeule links
    mb.box(x0 + 0.025, x1, y0 + 0.030, y0 + 0.200, 0.300, 0.306, "printer_dark")             # Ablageboden
    mb.box(x0 + 0.090, x1 - 0.060, y0 + 0.045, y0 + 0.195, 0.306, 0.3075, "paper_white")      # ausgedrucktes Blatt
    # Scanner + Vorlageneinzug
    mb.box(x0, x1, y0 + 0.004, y1, 0.372, 0.432, "printer_white")
    mb.box(x0, x1, y0 + 0.010, y1, 0.432, 0.448, "printer_white_worn")                       # Deckel (Fingerspuren)
    mb.box(x0 + 0.040, x1 - 0.040, y0 + 0.004, y0 + 0.012, 0.430, 0.442, "printer_dark")    # Griffleiste
    # Vorlageneinzug (ADF): Haube hinten mit Einzugsschlitz, Ablage faellt schraeg nach vorn ab, Vorlage liegt drauf
    hy = y1 - 0.150
    mb.box(x0 + 0.020, x1 - 0.020, hy, y1 - 0.004, 0.448, 0.506, "printer_white")
    mb.box(x0 + 0.075, x1 - 0.075, hy - 0.0008, hy, 0.468, 0.476, "hole_black")              # Einzugsschlitz
    mb.box(x0 + 0.020, x1 - 0.020, hy + 0.010, y1 - 0.014, 0.506, 0.508, "printer_dark")     # Klappe der Haube
    _prism(mb, [(hy, 0.476), (hy, 0.480), (y0 + 0.120, 0.4595), (y0 + 0.120, 0.4560)],
           x0 + 0.070, x1 - 0.070, "printer_dark", axis="x")                                 # Vorlagenablage
    _prism(mb, [(hy - 0.004, 0.4802), (hy - 0.004, 0.4812), (y0 + 0.150, 0.4612), (y0 + 0.150, 0.4602)],
           x0 + 0.105, x1 - 0.105, "paper_white", axis="x")                                  # Vorlage
    # Bedienfeld vorne rechts: 7-Zoll-Touch, ~28 Grad geneigt
    px0, px1 = 0.000, x1 - 0.015
    sa, sb = (y0 - 0.083, 0.398), (y0 + 0.004, 0.440)                                       # Oberkante der Schraege (vorn, hinten)
    _prism(mb, [(y0 - 0.085, 0.385), (y0 + 0.004, 0.385), sb, sa], px0, px1, "printer_dark", axis="x")   # vor der Scannerfront
    # Rueckseite: Netzbuchse, RJ45, USB
    mb.box(x0 + 0.040, x0 + 0.070, y1, y1 + 0.002, 0.040, 0.062, "port_black")
    _rj45_back(mb, 0.120, 0.060, y1)
    mb.box(0.150, 0.162, y1, y1 + 0.001, 0.064, 0.069, "port_black")
    pr = mb.finish("device", collection=collection)
    pr["leyonet_type"] = "printer"
    _bevel(pr, 0.0005, 2)
    # Display: Flaeche auf dem schraegen Bedienfeld (Normale nach vorn oben)
    import math
    a = math.atan2(sb[1] - sa[1], sb[0] - sa[0])
    ny, nz = -math.sin(a), math.cos(a)
    e = 0.0004
    zs = lambda y: sa[1] + (y - sa[0]) * math.tan(a)                                         # noqa: E731
    pa, pb = (y0 - 0.076, zs(y0 - 0.076)), (y0 - 0.010, zs(y0 - 0.010))
    _quad_pts(f"{name}_screen", pr, [(px0 + 0.012, pa[0] + ny * e, pa[1] + nz * e), (px1 - 0.040, pa[0] + ny * e, pa[1] + nz * e),
                                     (px1 - 0.040, pb[0] + ny * e, pb[1] + nz * e), (px0 + 0.012, pb[0] + ny * e, pb[1] + nz * e)],
              "screen_dark", {"leyonet_overlay": "screen"}, (0, ny, nz))
    ly = y0 - 0.040
    lz = zs(ly)
    _quad_pts(f"{name}_led_pwr", pr, [(px1 - 0.026, ly - 0.003 + ny * e, lz - 0.001 + nz * e), (px1 - 0.016, ly - 0.003 + ny * e, lz - 0.001 + nz * e),
                                      (px1 - 0.016, ly + 0.003 + ny * e, lz + 0.001 + nz * e), (px1 - 0.026, ly + 0.003 + ny * e, lz + 0.001 + nz * e)],
              "led_green", {"leyonet_overlay": "led", "leyonet_led_state": "off"}, (0, ny, nz))
    _back_quad(f"{name}_led_p01", pr, 0.1305, 0.1325, y1 + 0.0009, 0.0755, 0.0775, "led_green",
               {"leyonet_overlay": "led", "leyonet_led_state": "off"})
    _back_quad(f"{name}_port_01", pr, 0.1120, 0.1280, y1 + 0.0010, 0.0600, 0.0735, "port_black",
               {"leyonet_overlay": "port", "leyonet_port": "01", "leyonet_port_kind": "rj45"})
    return pr


def build_tablet(name="tablet_1", collection=None):
    """Tablet im Ladestaender (leyoNET 'smartphone': WLAN-Client, kein Kabel). Staender: Fussplatte (Alu), Stuetze,
    Auflagelippe mit Lade-LED <name>_led_pwr; Tablet 70 Grad geneigt, Alu-Ruecken, Glasfront mit Fingerspuren,
    Display <name>_screen. Ursprung: Unterseite Mitte, Nutzer bei -y."""
    import math
    mb = MeshBuilder(name)
    mb.box(-0.060, 0.060, -0.055, 0.045, 0.0, 0.006, "laptop_alu")                         # Fussplatte
    mb.box(-0.055, 0.055, -0.050, 0.040, -0.0008, 0.0, "rubber")
    ang = math.radians(70)                                                                   # Neigung gegen die Tischplatte
    ux, uz = math.cos(ang), math.sin(ang)                                                    # entlang der Tablet-Hoehe (y, z)
    nx, nz = -uz, ux                                                                         # Normale (nach vorn oben) in (y, z)
    by, bz = -0.030, 0.014                                                                   # Unterkante Tablet-Ruecken
    # Lippe vorne + Stuetze hinten
    mb.box(-0.050, 0.050, by - 0.012, by + 0.003, 0.006, 0.020, "laptop_alu")
    _prism(mb, [(0.010, 0.006), (0.040, 0.006), (by + 0.10 * ux + 0.004, bz + 0.10 * uz), (by + 0.10 * ux - 0.006, bz + 0.10 * uz)],
           -0.020, 0.020, "laptop_alu", axis="x")
    # Tablet: Quader entlang der geneigten Achse (Profil in y/z, Breite in x)
    p = lambda s, t: (by + s * ux + t * nx, bz + s * uz + t * nz)                         # noqa: E731
    _prism(mb, [p(0, 0), p(TAB_H, 0), p(TAB_H, TAB_T * 0.6), p(TAB_H - 0.002, TAB_T), p(0.002, TAB_T), p(0, TAB_T * 0.6)],
           -TAB_W / 2, TAB_W / 2, "laptop_alu", axis="x")
    _prism(mb, [p(0.004, TAB_T), p(TAB_H - 0.004, TAB_T), p(TAB_H - 0.004, TAB_T + 0.0004), p(0.004, TAB_T + 0.0004)],
           -TAB_W / 2 + 0.004, TAB_W / 2 - 0.004, "touch_glass", axis="x")                 # Glasfront
    ys, zs = p(TAB_H - 0.006, TAB_T + 0.0005)
    mb.box(-0.002, 0.002, ys - 0.0015, ys + 0.0015, zs - 0.0015, zs + 0.0015, "hole_black")  # Kamera
    tb = mb.finish("device", collection=collection)
    tb["leyonet_type"] = "tablet"
    _bevel(tb, 0.0005, 2)
    e = TAB_T + 0.0007
    m = 0.010
    q = [(-TAB_W / 2 + m, *p(m, e)), (TAB_W / 2 - m, *p(m, e)), (TAB_W / 2 - m, *p(TAB_H - m, e)), (-TAB_W / 2 + m, *p(TAB_H - m, e))]
    _quad_pts(f"{name}_screen", tb, q, "screen_dark", {"leyonet_overlay": "screen"}, (0, nx, nz))
    _quad_pts(f"{name}_led_pwr", tb, [(0.030, by - 0.0125, 0.012), (0.036, by - 0.0125, 0.012), (0.036, by - 0.0125, 0.015), (0.030, by - 0.0125, 0.015)],
              "led_green", {"leyonet_overlay": "led", "leyonet_led_state": "off"}, (0, -1, 0))
    return tb


def build_room_panel(name="roompanel_1", collection=None):
    """Raum-Display 10 Zoll fuer die Raumbuchung (leyoNET 'display') an der Wand: Wandplatte (Stahl), Gehaeuse mit
    Glasfront, Display <name>_screen, seitliche Lichtleisten <name>_led_pwr (gruen = frei/verbunden). RJ45
    <name>_port_01 unten (Kabel kommt aus der Wand), Strom per Netzteil. Ursprung: Wandflaeche (y = 0), Front -y."""
    mb = MeshBuilder(name)
    w, h, t = PANEL_W / 2, PANEL_H / 2, PANEL_T
    mb.box(-0.060, 0.060, -0.004, 0.0, -0.060, 0.060, "painted_steel")                       # Wandplatte
    _prism(mb, _rr(-w, w, -h, h, 0.008, 3), -0.004 - t + 0.002, -0.004, "plastic_black", axis="y")
    _prism(mb, _rr(-w + 0.002, w - 0.002, -h + 0.002, h - 0.002, 0.006, 3), -0.004 - t, -0.004 - t + 0.002, "touch_glass", axis="y")
    mb.box(-0.035, 0.035, -0.004 - t + 0.004, -0.010, -h - 0.0008, -h + 0.001, "port_black")     # Lueftung/Kabelauslass unten
    for sx in (-1, 1):                                                                       # Lichtleisten (Gehaeuse)
        mb.box(sx * (w + 0.0005) - 0.0025, sx * (w + 0.0005) + 0.0025, -0.004 - t + 0.004, -0.008, -h + 0.020, h - 0.020, "plastic_grey")
    dp = mb.finish("device", collection=collection)
    dp["leyonet_type"] = "room_panel"
    _bevel(dp, 0.0005, 2)
    yf = -0.004 - t - 0.0004
    _back_quad(f"{name}_screen", dp, -w + 0.016, w - 0.016, yf, -h + 0.014, h - 0.014, "screen_dark", {"leyonet_overlay": "screen"}, facing=-1)
    for sx, k in ((-1, "pwr"), (1, "p01")):                                                  # links Status, rechts Link
        x = sx * (w + 0.0005)
        _quad_pts(f"{name}_led_{k}", dp, [(x + sx * 0.0026, -0.004 - t + 0.005, -h + 0.022), (x + sx * 0.0026, -0.009, -h + 0.022),
                                          (x + sx * 0.0026, -0.009, h - 0.022), (x + sx * 0.0026, -0.004 - t + 0.005, h - 0.022)],
                  "led_green", {"leyonet_overlay": "led", "leyonet_led_state": "off"}, (sx, 0, 0))
    z = -h - 0.0010
    _quad_pts(f"{name}_port_01", dp, [(-0.008, -0.004 - t + 0.006, z), (0.008, -0.004 - t + 0.006, z), (0.008, -0.010, z), (-0.008, -0.010, z)],
              "port_black", {"leyonet_overlay": "port", "leyonet_port": "01", "leyonet_port_kind": "rj45"}, (0, 0, -1))   # nach unten
    return dp


# --- Plan v17 K6: Hand-Oszilloskop (Werkzeug, liegt auf dem Pult) --------------------------------------------
SCOPE_W, SCOPE_D, SCOPE_H = 0.170, 0.270, 0.062    # liegt flach: Breite x, Laenge y (Display oben, BNC hinten), Hoehe z


def build_oscilloscope(name="oszi_1", collection=None):
    """Hand-Oszilloskop 2 Kanaele (Werkzeug, keine Netzwerk-Ports): liegt flach mit dem Display nach oben auf dem Tisch.
    Gelbes Gummiholster, dunkles Gehaeuse, Display <name>_screen (das Spiel zeichnet eine Kurve), Funktionstasten,
    Ziffernblock, Drehknopf, oben zwei BNC-Eingaenge (Kanal A rot, B blau), ein Tastkopf an durchhaengender Leitung
    (Catmull-Rom) mit Massekrokodil. Ursprung: Unterseite Mitte, Nutzer bei -y."""
    import math
    from .props import catmull_rom, tube
    mb = MeshBuilder(name)
    w, d, h = SCOPE_W / 2, SCOPE_D / 2, SCOPE_H
    _prism(mb, _rr(-w, w, -d, d, 0.018, 4), 0.0, h, "scope_holster")                          # Holster
    _prism(mb, _rr(-w + 0.010, w - 0.010, -d + 0.012, d - 0.012, 0.010, 3), h, h + 0.004, "plastic_black")   # Frontplatte
    _prism(mb, _rr(-w + 0.016, w - 0.016, d - 0.122, d - 0.020, 0.004, 2), h + 0.004, h + 0.0055, "display_glass")  # Displayglas
    for k in range(5):                                                                          # Funktionstasten unter dem Display
        x = -w + 0.028 + k * 0.0285
        mb.box(x - 0.010, x + 0.010, d - 0.137, d - 0.129, h + 0.004, h + 0.0075, "plastic_grey")
    for r in range(4):                                                                          # Tastenblock 3x4
        for c in range(3):
            x, y = -w + 0.030 + c * 0.024, -d + 0.030 + r * 0.019
            mb.box(x - 0.009, x + 0.009, y - 0.006, y + 0.006, h + 0.004, h + 0.0075, "keycap")
    _prism(mb, _circle(0.040, -d + 0.060, 0.019, 24), h + 0.004, h + 0.016, "rubber")          # Drehknopf
    _prism(mb, _circle(0.040, -d + 0.060, 0.012, 20), h + 0.016, h + 0.018, "plastic_grey")
    mb.box(0.010, 0.070, -d + 0.098, -d + 0.110, h + 0.004, h + 0.0075, "plastic_grey")         # Wipptaste Zeitbasis
    for x, ring in ((-0.040, "extinguisher_red"), (0.040, "cable_blue")):                       # BNC hinten (+y)
        mb.cyl_y(x, h * 0.55, 0.0085, d - 0.002, 0.014, ring, seg=16, cap="back")
        mb.cyl_y(x, h * 0.55, 0.0060, d + 0.012, 0.012, "device_silver", seg=16, cap="back")
    mb.box(-w - 0.003, w + 0.003, d - 0.030, d - 0.006, h * 0.30, h * 0.75, "rubber")          # Schutzleiste hinten
    # Tastkopf an Kanal A: Leitung haengt vom BNC nach unten auf den Tisch und liegt im Bogen neben dem Geraet
    lead = catmull_rom([(-0.040, d + 0.024, h * 0.55), (-0.045, d + 0.070, h * 0.35), (-0.060, d + 0.105, 0.004),
                        (-0.140, d + 0.090, 0.004), (-0.170, d - 0.020, 0.004), (-0.150, -0.040, 0.004)])
    tube(mb.bm, lead, 0.0022, mb._mi("cable_grey"), sides=8)
    px, py = -0.150, -0.040
    mb.box(px - 0.006, px + 0.006, py - 0.060, py, 0.000, 0.012, "plastic_black")                # Tastkopf-Griff
    mb.box(px - 0.0045, px + 0.0045, py - 0.075, py - 0.060, 0.0015, 0.0105, "extinguisher_red")  # Fingerschutz
    mb.box(px - 0.0008, px + 0.0008, py - 0.095, py - 0.075, 0.0055, 0.0070, "device_silver")    # Spitze
    clip = catmull_rom([(px + 0.006, py - 0.030, 0.006), (px + 0.030, py - 0.040, 0.003), (px + 0.045, py - 0.075, 0.003)])
    tube(mb.bm, clip, 0.0012, mb._mi("plastic_black"), sides=6)                                # Masseleitung
    mb.box(px + 0.040, px + 0.050, py - 0.100, py - 0.075, 0.000, 0.007, "plastic_black")        # Krokodilklemme
    sc = mb.finish("device", collection=collection)
    _bevel(sc, 0.0005, 2)
    _top_quad(f"{name}_screen", sc, -w + 0.020, w - 0.020, d - 0.118, d - 0.024, h + 0.0060, "screen_dark",
              {"leyonet_overlay": "screen"})
    return sc


# --- 2026-12-24: BLE-Sensor (leyoNET 'sensor', Bluetooth Low Energy, kein Kabel) --------------------------------
SENS_W, SENS_H, SENS_D = 0.046, 0.046, 0.016   # Gehaeuse: Breite x, Hoehe z, Tiefe y


def build_ble_sensor(name="sensor_1", collection=None):
    """Temperatur-/Feuchtesensor mit Bluetooth Low Energy (Beacon): weisses Gehaeuse mit gerundeten Ecken, steht
    aufrecht auf einem Fuss (Alu), LCD <name>_screen (das Spiel zeigt die Temperatur), blaue BLE-LED
    <name>_led_pwr, Batteriefach hinten, Lueftungsschlitze unten. Keine Ports. Ursprung: Unterseite Mitte, Front -y."""
    mb = MeshBuilder(name)
    w, h, d = SENS_W / 2, SENS_H, SENS_D
    mb.box(-0.020, 0.020, -0.012, 0.014, 0.0, 0.003, "laptop_alu")                           # Fuss
    mb.box(-0.018, 0.018, -0.010, 0.012, -0.0006, 0.0, "rubber")
    z0 = 0.003
    _prism(mb, _rr(-w, w, z0, z0 + h, 0.008, 4), -d / 2, d / 2, "trunking_white", axis="y")  # Gehaeuse
    _prism(mb, _rr(-w + 0.006, w - 0.006, z0 + 0.016, z0 + h - 0.006, 0.002, 2), -d / 2 - 0.0008, -d / 2, "plastic_black", axis="y")  # LCD-Rahmen
    for k in range(4):                                                                        # Lueftungsschlitze unten vorn (Feuchte)
        zz = z0 + 0.0035 + k * 0.0018
        mb.box(-0.010, 0.010, -d / 2 - 0.0003, -d / 2, zz, zz + 0.0007, "hole_black")
    mb.box(-0.014, 0.014, d / 2, d / 2 + 0.0006, z0 + 0.008, z0 + h - 0.010, "plastic_grey")   # Batteriefach hinten
    mb.box(-w + 0.006, -w + 0.012, -d / 2 - 0.0005, -d / 2, z0 + 0.0100, z0 + 0.0125, "plastic_grey")  # Taste (Koppeln)
    s = mb.finish("device", collection=collection)
    s["leyonet_type"] = "ble_sensor"
    _bevel(s, 0.0005, 2)
    yf = -d / 2 - 0.0009
    _back_quad(f"{name}_screen", s, -w + 0.0075, w - 0.0075, yf, z0 + 0.0175, z0 + h - 0.0075, "screen_dark", {"leyonet_overlay": "screen"}, facing=-1)
    _quad_pts(f"{name}_led_pwr", s, [(w - 0.0070, yf, z0 + 0.0100), (w - 0.0040, yf, z0 + 0.0100), (w - 0.0040, yf, z0 + 0.0130), (w - 0.0070, yf, z0 + 0.0130)],
              "led_blue", {"leyonet_overlay": "led", "leyonet_led_state": "off"}, (0, -1, 0))
    return s
