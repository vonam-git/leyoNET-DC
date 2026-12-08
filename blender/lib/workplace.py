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
