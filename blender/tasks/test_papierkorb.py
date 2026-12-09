"""Easteregg (User 2026-12-09): Lib-Test Papierkorb + Papierkugel - einzeln bauen, Polycount, ein Render.
blender -b -P blender/tasks/test_papierkorb.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import render, workplace  # noqa: E402

NAME = "test_papierkorb"
render.reset_scene()
b = workplace.build_wastebasket("kit_papierkorb")
balls = [workplace.build_paper_ball(f"kit_papierkugel_{i}", seed=7 + i) for i in range(3)]
for i, k in enumerate(balls):
    k.location = (0.25 + 0.08 * i, -0.05 * i, workplace.BALL_R)
balls[2].location = (0.0, 0.0, 0.06)   # eine liegt im Korb
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1400, samples=32, front=(0.35, -1, 0.7))
render.render_turntable(NAME, objs, frames=4, res=(960, 720), samples=12, elevation=0.5)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT: polycount over limit")
