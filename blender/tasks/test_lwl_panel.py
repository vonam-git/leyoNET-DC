"""Hausplan: Lib-Test LWL-Panel 12 LC-Duplex (Glasfaser-Steigleitung) - einzeln bauen, Polycount, ein Render.
blender -b -P blender/tasks/test_lwl_panel.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import devices, render  # noqa: E402

NAME = "test_lwl_panel"
render.reset_scene()
p = devices.build_lwl_panel_12("kit_lwlpanel")
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1600, samples=32, front=(0.2, -1, 0.25))
render.render_turntable(NAME, objs, frames=4, res=(960, 720), samples=12, elevation=0.3)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT: polycount over limit")
