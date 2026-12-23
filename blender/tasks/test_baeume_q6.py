"""Plan v17 Q6: Lib-Test landschaft.build_conifer (Fichte) und build_tree(crown=...) (Pappel) neben baum_1.
Polycount, Front + Turntable. blender -b -P blender/tasks/test_baeume_q6.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import landschaft as ls, render  # noqa: E402

NAME = "test_baeume_q6"
render.reset_scene()
trees = [ls.build_tree("t_baum_1", seed=3, height=7.5, leaves=7000, leaf=0.2),
         ls.build_tree("t_pappel", seed=31, height=13.0, leaves=6500, leaf=0.17, crown=(0.13, 0.36, 0.58)),
         ls.build_conifer("t_fichte", seed=41, height=11.0, leaves=8500, leaf=0.20)]
for i, t in enumerate(trees):
    t.location = (i * 7.0 - 7.0, 0.0, 0.0)
bpy.context.view_layer.update()
ok, _ = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1600, samples=32, front=(0.0, -1, 0.15))
render.render_turntable(NAME, [trees[2], *trees[2].children], frames=4, res=(600, 900), samples=12, elevation=0.2)
print("polycount ok:", ok)
