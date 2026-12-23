"""Plan v17 M: Lib-Test moderne Bueromoebel (Tisch C-Fuss, Besprechungstisch T-Fuss, Buerostuhl Netz, Freischwinger,
Regal, Sideboard, Empfangstheke) - einzeln bauen, Polycount, ein Render. blender -b -P blender/tasks/test_buero_moebel.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import buero_moebel as bm, render  # noqa: E402

NAME = "test_buero_moebel"
render.reset_scene()
d = bm.build_office_desk("desk_T1", wall=-1)
c = bm.build_office_chair("chair_T1")
c.location, c.rotation_euler = (0.78, 0.0, 0.0), (0, 0, 1.5708)
m = bm.build_office_desk("meeting_table", length=2.8, depth=1.2, wall=0)
m.location = (2.6, 0.0, 0.0)
mc = bm.build_cantilever_chair("meeting_chair_1")
mc.location, mc.rotation_euler = (3.6, -0.6, 0.0), (0, 0, 1.5708)
sh = bm.build_shelf("service_shelf", -1.6, -1.2, -0.75, 0.75)
sb = bm.build_sideboard("office_sideboard", 1.0, 2.1, 1.2, 1.65, front="-y")
rc = bm.build_reception("reception_counter")
rc.location = (-15.0, 3.0, 0.0)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1800, samples=48, front=(0.3, -1, 0.45))
render.render_turntable(NAME, objs, frames=4, res=(960, 720), samples=16, elevation=0.4)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT: polycount over limit")
