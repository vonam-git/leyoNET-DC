"""lib test (Plan v9): USV 2 HE (build_ups_2u) und Server mit Port psu2 einzeln. Polycount, Front + Rueckseite + Turntable.

blender -b -P blender/tasks/test_ups.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import devices, render  # noqa: E402

render.reset_scene()
ups = devices.build_ups_2u("t_ups")
srv = devices.build_server_1u("t_server", seed=101)
srv.location = (0.0, 0.0, 0.12)
bpy.context.view_layer.update()
names = sorted(o.name for o in bpy.data.objects if "_port_" in o.name)
print("[ups] ports:", names)
ok, poly = check_mesh.report(render.RENDER_DIR / "test_ups_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front("test_ups", objs, res_long=1400, samples=32, front=(0, -1, 0))
render.render_front("test_ups", objs, res_long=1400, samples=32, front=(0, 1, 0), suffix="rear")
render.render_turntable("test_ups", objs, frames=8, res=(960, 720), samples=12, elevation=0.4)
print("[ups] polycount ok:", ok)
