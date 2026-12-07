"""lib test (Plan v10 B1): In-Row-Kuehler (build_inrow_cooler) und Kaltgang-Einhausung (build_containment) einzeln,
neben einem Rack. Polycount, Front + Rueckseite + Turntable.

blender -b -P blender/tasks/test_cooling.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import devices, render  # noqa: E402

render.reset_scene()
cool = devices.build_inrow_cooler("t_cooler")
rack = devices.build_rack_42he(name="t_rack")
rack.location = (0.6, 0.0, 0.0)
cont = devices.build_containment("t_containment", length=1.2)
cont.location = (0.3, -0.6, 0.0)
bpy.context.view_layer.update()
print("[cooling] overlays:", sorted(o.name for o in bpy.data.objects if o.parent is not None))
ok, poly = check_mesh.report(render.RENDER_DIR / "test_cooling_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front("test_cooling", objs, res_long=1400, samples=32, front=(0, -1, 0))
render.render_front("test_cooling", [cool], res_long=1400, samples=32, front=(0, 1, 0), suffix="rear")
render.render_turntable("test_cooling", objs, frames=8, res=(960, 720), samples=12, elevation=0.4)
print("[cooling] polycount ok:", ok)
