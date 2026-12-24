"""Plan v17 M: Lib-Test office_v1.smoke_detectors (Rauchmelder an der Decke). Polycount, Front + Turntable.
blender -b -P blender/tasks/test_rauchmelder.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import office_v1, render  # noqa: E402
from lib.devices import MeshBuilder  # noqa: E402

NAME = "test_rauchmelder"
render.reset_scene()
lb = MeshBuilder("t_rauchmelder")
office_v1.smoke_detectors(lb, [(0.0, 0.0)], hc=0.05)
obj = lb.finish("device")
obj.rotation_euler = (3.14159, 0.0, 0.0)          # von unten sehen
bpy.context.view_layer.update()
ok, _ = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
render.setup_lights([obj])
render.render_front(NAME, [obj], res_long=900, samples=32, front=(0.2, -1, 0.5))
render.render_turntable(NAME, [obj], frames=4, res=(640, 480), samples=12, elevation=0.5)
print("polycount ok:", ok)
