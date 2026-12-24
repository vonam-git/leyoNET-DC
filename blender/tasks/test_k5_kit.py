"""Plan v17 K5: Lib-Test der neuen Buero-Endgeraete (Multifunktionsdrucker, Tablet im Ladestaender, Raum-Display) + K6 Oszilloskop -
einzeln bauen, Polycount, ein Render. blender -b -P blender/tasks/test_k5_kit.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import render, workplace  # noqa: E402

NAME = "test_k5_kit"
render.reset_scene()
pr = workplace.build_printer("kit_printer")
tb = workplace.build_tablet("kit_tablet")
dp = workplace.build_room_panel("kit_roompanel")
sc = workplace.build_oscilloscope("kit_oszi")
sc.location = (1.05, -0.10, 0.0)
tb.location = (0.40, -0.10, 0.0)
dp.location = (0.75, 0.0, 0.30)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1600, samples=32, front=(0.35, -1, 0.45))
render.render_turntable(NAME, objs, frames=4, res=(960, 720), samples=12, elevation=0.4)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT: polycount over limit")
