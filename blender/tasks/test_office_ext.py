"""lib test (Plan v14 C3, 2026-12-09): Ostfluegel (office_ext) mit dem Gang (Tuer «Ostfluegel» in der Stirnwand) -
Schale mit Aussenflaechen, Durchgaenge, Fenster, Glas-Eingang, Leuchten, Bruestungskanal, Moebel. Polycount, Ansichten
(ohne Bake).

blender -b -P blender/tasks/test_office_ext.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import office_ext, render, room_v3  # noqa: E402

render.reset_scene()
bpy.context.scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0
corr = room_v3.build_corridor()
o = office_ext.build_office_ext()
for n in ("corridor_door_ost", "corridor_door_ost_glass"):           # Tuer zum Ansehen offen
    bpy.data.objects[n].rotation_euler.z += -1.4
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / "test_office_ext_polycount.json")
sc = bpy.context.scene
sc.cycles.max_bounces = 6
for view, (loc, tgt, lens) in office_ext.VIEWS.items():
    render.render_view("test_office_ext", view, loc, tgt, lens=lens, res=(1280, 720), samples=24)
render.render_view("test_office_ext", "gang_zur_tuer", (1.0, -1.2, 1.6), (8.2, -1.2, 1.2), lens=18, res=(1280, 720), samples=24)
render.render_turntable("test_office_ext", [o["groups"]["officex"][0]], frames=4, res=(480, 360), samples=4, elevation=0.9)
print("[office_ext] polycount ok:", ok, poly.get("room_tris") if isinstance(poly, dict) else "",
      "Slots", len(o["slots"]), "Dosen", len(o["outlets"]))
