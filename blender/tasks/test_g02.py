"""G02: Materialmuster und Lichtrichtung vor dem Raumbau pruefen."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import bpy
from lib import render, rz_finish, uvtools
from lib.devices import MeshBuilder

hd = "--hd" in sys.argv
render.reset_scene()
rz_finish.install(hd)
m = MeshBuilder("muster")
m.box(0, 2.4, 1.2, 1.3, 0, 2.4, "wall_concrete")
for i, name in enumerate(("floor_tile_hpl", "floor_tile_hpl_worn", "floor_tile_perforated", "outside_paving")):
    if name == "floor_tile_perforated":
        m.box(1.201, 1.799, 0.001, 1.199, -0.03, -0.023, "port_black")
        if hd:
            for y in (0, 0.6):
                rz_finish.vent_plate(m, 1.201, 1.799, y+0.001, y+0.599, 0)
            continue
        m.box(1.201, 1.799, 0.001, 1.199, -0.001, 0, name)
        continue
    m.box(i*0.6, (i+1)*0.6, 0, 1.2, -0.03, 0, name)
o = m.finish("room")
uvtools.box_project(o, 1.0)
o.modifiers.new("Fase", "BEVEL").width = 0.001
render.setup_lights([o])
rz_finish.aisle_light("muster_licht", 0.1, 2.3, 0.6, 2.6)
render.render_front("g02_muster", [o], res_long=640, samples=5, front=(0, -1, 0.5))
render.render_turntable("g02_muster", [o], frames=3, res=(480, 360), samples=4)
