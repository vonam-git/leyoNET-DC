"""lib test (Plan v12, 2026-12-08): Gang hinter der Tuer (Schale, Leuchten, Buero-Tueren mit Schild), geteilte
Serverraum-Tuer (Blatt mit Scharnier-Ursprung, offen gestellt), Unterverteilung und Saugheber neu platziert,
Statue in Courier Prime. Ganzer Raum ohne Bake, Polycount, Ansichten.

blender -b -P blender/tasks/test_corridor_v12.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import render, room_v3  # noqa: E402

render.reset_scene()
bpy.context.scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0
r = room_v3.build_room_v3()
door = bpy.data.objects["door"]
door.rotation_euler = (0.0, 0.0, 1.10)           # zum Ansehen halb offen (Blender: +z dreht -y-Seite auf)
bpy.data.objects["door_glass"].rotation_euler = door.rotation_euler
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / "test_corridor_v12_polycount.json")
sc = bpy.context.scene
sc.cycles.max_bounces = 6
N = "test_corridor_v12"
for view in ("view_corridor", "view_corridor_door", "view_door"):
    loc, tgt, lens = room_v3.VIEWS[view]
    render.render_view(N, view, loc, tgt, lens=lens, res=(1280, 720), samples=24)
render.render_view(N, "left_wall", (3.2, 1.4, 1.5), (0.0, 1.6, 1.2), lens=20, res=(1280, 720), samples=24)
render.render_view(N, "right_wall", (5.6, 1.6, 1.5), (8.0, 1.4, 1.1), lens=20, res=(1280, 720), samples=24)
bpy.context.scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
render.render_view(N, "statue", (5.2, 9.0, 1.7), (5.2, 17.0, 1.0), lens=35, res=(1280, 720), samples=24)
render.render_turntable(N, [r["shell"]["wall_front"]], frames=2, res=(480, 360), samples=4, elevation=0.3)
print("[corridor_v12] polycount ok:", ok)
