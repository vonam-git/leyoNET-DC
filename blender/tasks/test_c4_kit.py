"""Plan v14 C4: Lib-Test der neuen Bausatz-Teile (IP-Telefon, Konferenztelefon, PoE-Switch, Wandschrank 12 HE) -
einzeln bauen, Polycount, ein Render. blender -b -P blender/tasks/test_c4_kit.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import devices, render, workplace  # noqa: E402

NAME = "test_c4_kit"
render.reset_scene()
ph = workplace.build_ip_phone("kit_ipphone")
cp = workplace.build_conference_phone("kit_confphone")
sw = devices.build_switch_24("kit_poeswitch", seed=53, poe=True)
wr = devices.build_wallrack_12he("kit_wallrack")
devices.mount(wr, sw, 10)
ph.location = (0.55, -0.25, 0.0)
cp.location = (0.95, -0.25, 0.0)
wr.location = (-0.1, 0.0, 0.0)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1600, samples=32, front=(0.35, -1, 0.45))
render.render_turntable(NAME, objs, frames=4, res=(960, 720), samples=12, elevation=0.4)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT: polycount over limit")
