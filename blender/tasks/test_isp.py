"""lib test (Plan v10 N1): Provider-Uebergabepunkt (build_isp_ont_1u) einzeln. Polycount, Front + Rueckseite + Turntable.

blender -b -P blender/tasks/test_isp.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import devices, render  # noqa: E402

render.reset_scene()
ont = devices.build_isp_ont_1u("t_isp")
bpy.context.view_layer.update()
print("[isp] children:", sorted(o.name for o in bpy.data.objects if o.parent is not None))
ok, poly = check_mesh.report(render.RENDER_DIR / "test_isp_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front("test_isp", objs, res_long=1400, samples=32, front=(0, -1, 0))
render.render_front("test_isp", objs, res_long=1400, samples=32, front=(0, 1, 0), suffix="rear")
render.render_turntable("test_isp", objs, frames=8, res=(960, 720), samples=12, elevation=0.4)
print("[isp] polycount ok:", ok)
