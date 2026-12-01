"""Plan v5 H: Teile fuer physische Vorfaelle - gefundener USB-Stick (BadUSB) und CO2-Feuerloescher 2 kg
(im Rechenzentrum CO2, nicht Pulver: Pulver zerstoert die Elektronik). Geraete-Bevel 0.5 mm / 2 Segmente
(Realismus-Regel 1), Materialien aus lib.textures (ambientCG), Teile unter 1 cm duerfen flach sein.

Lokal: Ursprung Mitte unten, Blender Z oben. Stick liegt flach (Laenge in x, Stecker bei +x),
Loescher steht (Horn haengt an der Seite -y)."""
import math

import bmesh
from mathutils import Matrix

from . import uvtools
from .furniture import _bevel
from .props import _cube, _cyl_z, _finish, _part, catmull_rom, tube


def build_usb_stick(name="usb_stick"):
    """USB-A-Stick 58 x 18 x 8 mm, schwarzes Gehaeuse mit weissem Etikett, Metallstecker, Oese fuer den Schluesselring."""
    bm = bmesh.new()
    bm.loops.layers.uv.new("UVMap")
    mats = ["plastic_black", "steel_zinc", "label_white", "port_black"]
    L, W, H = 0.046, 0.018, 0.008
    _part(bm, 0, lambda: _cube(bm, (0, 0, H / 2), (L, W, H)))                                   # Gehaeuse
    _part(bm, 0, lambda: _cube(bm, (-L / 2 - 0.003, 0, H / 2), (0.006, W * 0.62, H * 0.8)))      # Oese-Block
    _part(bm, 3, lambda: _cube(bm, (-L / 2 - 0.0035, 0, H / 2), (0.0032, W * 0.30, H * 0.82)))  # Loch der Oese
    _part(bm, 2, lambda: _cube(bm, (-0.004, 0, H + 0.0002), (0.022, W * 0.7, 0.0004)))          # Etikett
    px = L / 2 + 0.006
    _part(bm, 1, lambda: _cube(bm, (px, 0, H / 2), (0.012, 0.0122, 0.0045)))                    # Stecker (Blech)
    _part(bm, 3, lambda: _cube(bm, (px + 0.0005, 0, H / 2 + 0.0006), (0.0112, 0.010, 0.0018)))  # Zunge
    for dy in (-0.003, 0.003):                                                                   # Rastfenster
        _part(bm, 3, lambda dy=dy: _cube(bm, (px + 0.002, dy, H / 2 + 0.00226), (0.0025, 0.002, 0.0003)))
    obj = _finish(bm, name, mats, kind="device")
    uvtools.box_project_aligned(obj, 1.0)
    _bevel(obj, 0.0005, 2)
    return obj


def build_co2_extinguisher(name="co2_extinguisher"):
    """CO2-Loescher 2 kg (Brandklasse B, elektrische Anlagen): roter Stahlzylinder mit grauem Band
    (Kennzeichnung CO2), Ventil mit Hebel und Tragegriff, Schlauch mit schwarzem Schneerohr (Horn) seitlich."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    mats = ["extinguisher_red", "steel_zinc", "plastic_black", "label_white", "plastic_grey"]
    r, h = 0.054, 0.40
    _part(bm, 0, lambda: _cyl_z(bm, 0, 0, 0.004, h, r, 0, seg=28))                       # Zylinder
    _part(bm, 0, lambda: _cyl_z(bm, 0, 0, h, h + 0.045, r, 0, seg=28, r_top=0.022))      # Schulter
    _part(bm, 2, lambda: _cyl_z(bm, 0, 0, 0.0, 0.012, r + 0.002, 2, seg=28))             # Fussring
    _part(bm, 4, lambda: _cyl_z(bm, 0, 0, h - 0.035, h - 0.010, r + 0.0008, 4, seg=28))  # Band CO2
    _part(bm, 3, lambda: _cube(bm, (r - 0.004, 0, h * 0.5), (0.008, 0.07, 0.16)))        # Etikett (Front +x)
    zt = h + 0.045
    _part(bm, 1, lambda: _cyl_z(bm, 0, 0, zt, zt + 0.060, 0.016, 1, seg=16))              # Ventil
    _part(bm, 1, lambda: _cube(bm, (-0.035, 0, zt + 0.050), (0.090, 0.022, 0.006)))       # Tragegriff
    _part(bm, 2, lambda: _cube(bm, (-0.030, 0, zt + 0.074), (0.085, 0.020, 0.007),
                               Matrix.Rotation(math.radians(-8), 3, "Y").to_quaternion()))  # Hebel
    _part(bm, 1, lambda: _cyl_z(bm, 0.0, 0.0, zt + 0.060, zt + 0.068, 0.008, 1, seg=12))  # Sicherungsstift
    # Schlauch vom Ventil, durchhaengend nach unten zum Horn an der Seite (-y)
    hose = catmull_rom([(0.010, -0.012, zt + 0.035), (0.020, -0.045, zt + 0.010), (0.012, -0.070, h - 0.08),
                        (0.004, -0.070, h - 0.20)])
    tube(bm, hose, 0.007, 2, sides=8, uv_layer=uvl)
    hz = h - 0.20
    _part(bm, 2, lambda: bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.012, radius2=0.034, depth=0.20,
                                               matrix=Matrix.Translation((0.004, -0.070, hz - 0.10))))  # Schneerohr
    _part(bm, 1, lambda: _cube(bm, (0.0, -r - 0.004, hz + 0.01), (0.030, 0.010, 0.012)))   # Halteklammer
    obj = _finish(bm, name, mats, kind="device")
    uvtools.box_project_aligned(obj, 1.0)
    _bevel(obj, 0.0005, 2)
    return obj
