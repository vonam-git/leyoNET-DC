"""Plan v14 C6: Lib-Test der neuen Bausatz-Teile (Decken-Access-Point, WLAN-Controller 1U) - einzeln bauen,
Polycount, ein Render. blender -b -P blender/tasks/test_c6_kit.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import devices, render, workplace  # noqa: E402

NAME = "test_c6_kit"
render.reset_scene()
ap = workplace.build_access_point("kit_ap")
wc = devices.build_wlc_1u("kit_wlc")
ap.location = (0.0, 0.0, 0.08)
ap.rotation_euler = (-2.4, 0.0, 0.0)   # nur fuers Render: Unterseite mit LED-Ring zur Kamera
wc.location = (0.40, 0.0, 0.02)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1600, samples=32, front=(0.35, -1, 0.45))
render.render_turntable(NAME, objs, frames=4, res=(960, 720), samples=12, elevation=0.4)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT: polycount over limit")
