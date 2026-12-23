"""Plan v17 A: Lib-Test Landschaft (Laubbaum, Busch, Fernbaum, Kiesweg) - einzeln bauen, Polycount, Front + Turntable.
blender -b -P blender/tasks/test_landschaft.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import landschaft as ls, render  # noqa: E402

NAME = "test_landschaft"
render.reset_scene()
t = ls.build_tree("baum_1", seed=3, leaves=5000, leaf=0.2)
b = ls.build_bush("busch_1", seed=5, leaves=1500)
b.location = (4.0, -1.0, 0.0)
f = ls.build_tree("baum_fern", seed=9, height=9.0, leaves=900, leaf=0.5, step=8)
f.location = (-7.0, 2.0, 0.0)
w = ls.build_path()
w.location = (-5.2, -14.0, 0.0)
bpy.context.view_layer.update()
ok, _ = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, [t, b, f, *t.children, *b.children, *f.children], res_long=1600, samples=48, front=(0.2, -1, 0.25))
render.render_turntable(NAME, [t, *t.children], frames=4, res=(720, 960), samples=16, elevation=0.25)
print("polycount ok:", ok)
