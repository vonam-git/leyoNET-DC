"""Plan v17 M: Lib-Test Buerotuer room.build_door(style="office") - Zarge, Blatt Eiche, Glasstreifen, Druecker.
Polycount, Front + Turntable. blender -b -P blender/tasks/test_buero_tuer.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import render, room  # noqa: E402

NAME = "test_buero_tuer"
render.reset_scene()
frame, leaf, glass = room.build_door(x0=-0.5, x1=0.5, height=2.1, wall_t=0.2, split=True, name="t_door", style="office")
leaf.rotation_euler = (0, 0, -0.5)
bpy.context.view_layer.update()
ok, _ = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1400, samples=48, front=(0.4, -1, 0.15))
render.render_turntable(NAME, objs, frames=4, res=(720, 960), samples=16, elevation=0.2)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT")
