"""lib test (2026-12-08): Rack-Tueren (build_rack_doors) an einem Rack 42 HE - eine Tuer offen, eine zu.
Polycount, Front + Rueckseite + Turntable.

blender -b -P blender/tasks/test_rack_doors.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import devices, render  # noqa: E402

render.reset_scene()
rack = devices.build_rack_42he(name="t_rack")
sw = devices.build_switch_24("t_rack_sw", seed=41)
devices.mount(rack, sw, 30)
front, rear = devices.build_rack_doors(rack)
reader = devices.build_badge_reader("t_badge")
reader.location = (-0.45, -0.05, 1.2)
front.rotation_euler[2] = math.radians(-100)      # vorne offen (nach aussen aufgeschwenkt)
bpy.context.view_layer.update()
print("[doors]", [(d.name, tuple(round(v, 3) for v in d.location)) for d in (front, rear)])
ok, poly = check_mesh.report(render.RENDER_DIR / "test_rack_doors_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front("test_rack_doors", objs, res_long=1400, samples=32, front=(0, -1, 0))
render.render_front("test_rack_doors", objs, res_long=1400, samples=32, front=(0, 1, 0), suffix="rear")
render.render_turntable("test_rack_doors", objs, frames=8, res=(960, 720), samples=12, elevation=0.3)
print("[doors] polycount ok:", ok)
