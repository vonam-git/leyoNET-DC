"""Hausplan: Lib-Test Baustelle (Stehleiter + offene Deckenplatte) - einzeln bauen, Polycount, ein Render.
blender -b -P blender/tasks/test_baustelle.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import render, workplace  # noqa: E402

NAME = "test_baustelle"
render.reset_scene()
workplace.build_site_ladder("kit_baustelle")
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1200, samples=32, front=(0.7, -1, 0.15))
render.render_turntable(NAME, objs, frames=4, res=(960, 720), samples=12, elevation=0.2)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT: polycount over limit")
