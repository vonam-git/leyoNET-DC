"""Plan v17 W: Lib-Test wohnliches Buero - Bodenpflanze, Tischpflanze, zwei gerahmte Bilder, Stiftebecher - einzeln bauen,
Polycount, ein Render. blender -b -P blender/tasks/test_wohnlich.py"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import render, wohnlich  # noqa: E402

NAME = "test_wohnlich"
render.reset_scene()
fp = wohnlich.build_plant("plant_floor_1", "floor", seed=2)
dp = wohnlich.build_plant("plant_desk_1", "desk", pot="plant_pot_cream", seed=5)
dp.location = (0.55, -0.15, 0.0)
cup = wohnlich.build_pen_cup("stifte_1")
cup.location = (0.75, -0.15, 0.0)
for i, (cell, x) in enumerate(((6, -0.75), (1, -0.15))):
    pic, glass = wohnlich.build_picture(f"bild_{i + 1}", cell=cell)
    pic.location = (x, 0.45, 1.0)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1600, samples=48, front=(0.25, -1, 0.35))
render.render_turntable(NAME, objs, frames=4, res=(960, 720), samples=16, elevation=0.4)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT: polycount over limit")
