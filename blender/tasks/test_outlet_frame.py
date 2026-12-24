"""2026-12-24: Lib-Test Doppeldose (freie Dosen-Platzierung) - einzeln bauen, Polycount, ein Render.
/snap/bin/blender -b -P blender/tasks/test_outlet_frame.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import render, workplace  # noqa: E402

NAME = "test_outlet_frame"
render.reset_scene()
s = workplace.build_outlet_frame("kit_outlet_frame")
bpy.context.view_layer.update()
names = sorted(o.name for o in bpy.context.scene.objects)
print("nodes:", names)
assert "kit_outlet_frame_tag_a" in names and "kit_outlet_frame_tag_b" in names, names
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1200, samples=32, front=(0.3, -1, 0.25))
render.render_turntable(NAME, objs, frames=4, res=(960, 720), samples=12, elevation=0.3)
print("polycount ok:", ok)
if not ok:
    sys.exit("ABORT: polycount over limit")
