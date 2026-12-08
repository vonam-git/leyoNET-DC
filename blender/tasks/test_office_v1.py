"""lib test (Plan v13 B1, 2026-12-08): Buerokomplex (office_v1) zusammen mit dem Gang (Tueren mit Oeffnung) -
Schale, Fenster, Leuchten, Bruestungskanal mit Dosen, Moebel. Polycount, Ansichten (ohne Bake).

blender -b -P blender/tasks/test_office_v1.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import office_v1, render, room_v3  # noqa: E402

render.reset_scene()
bpy.context.scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0
corr = room_v3.build_corridor()
o = office_v1.build_office_v1()
# Tueren zum Ansehen offen (schwenken ins Buero)
for name, *_ in room_v3.CORR_DOORS:
    for n in (name, f"{name}_glass"):
        ob = bpy.data.objects[n]
        ob.rotation_euler.z += -1.4
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / "test_office_v1_polycount.json")
sc = bpy.context.scene
sc.cycles.max_bounces = 6
for view, (loc, tgt, lens) in office_v1.VIEWS.items():
    render.render_view("test_office_v1", view, loc, tgt, lens=lens, res=(1280, 720), samples=24)
render.render_view("test_office_v1", "corridor", (0.5, -0.75, 1.6), (7.6, -1.9, 1.2), lens=18, res=(1280, 720), samples=24)
render.render_turntable("test_office_v1", [corr[0]], frames=2, res=(480, 360), samples=4, elevation=0.3)
print("[office_v1] polycount ok:", ok, poly.get("room_tris") if isinstance(poly, dict) else "")
