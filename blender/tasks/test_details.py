"""Plan v17 Q5: Lib-Test details.py (Heizkoerper, Raffstore, Whiteboard, Garderobe, Schirmstaender, Wasserloeschposten)
einzeln an einer Testwand: Polycount, strenge Ueberlappung (Wand + Boden als Bezug), Front + Turntable.
blender -b -P blender/tasks/test_details.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
import check_overlap  # noqa: E402
from lib import details, render, room  # noqa: E402
from lib.devices import MeshBuilder  # noqa: E402

NAME = "test_details"
render.reset_scene()

# Testwand bei y 0 (Raum bei +y, 0.2 m stark, aussen bei y -0.2) mit Fensteroeffnung x 2.6 .. 4.2, z 0.95 .. 2.35, Boden
wb = MeshBuilder("t_wand")
wb.box(-1.6, 2.6, -0.2, 0.0, 0.0, 2.7, "wall_warm")
wb.box(4.2, 6.6, -0.2, 0.0, 0.0, 2.7, "wall_warm")
wb.box(2.6, 4.2, -0.2, 0.0, 0.0, 0.95, "wall_warm")
wb.box(2.6, 4.2, -0.2, 0.0, 2.35, 2.7, "wall_warm")
wb.box(-1.6, 6.6, -0.2, 1.6, -0.02, 0.0, "office_parquet")
wall = wb.finish("room")

parts = []
r = details.mount(details.build_radiator("t_radiator", 1.40), (3.4, 0.0, 0.0), "+y")
b = details.mount(details.build_blind("t_blind", 1.60, 2.35, 0.50, 0.20), (3.4, 0.0, 0.0), "+y")
w = details.mount(details.build_whiteboard("t_whiteboard"), (0.6, 0.0, 0.0), "+y")
c = details.mount(details.build_coat_rack("t_coat"), (-0.9, 0.0, 0.0), "+y")
u = details.build_umbrella_stand("t_umbrella")
u.location = (-0.3, 0.25, 0.0)
h = details.mount(details.build_hydrant_cabinet("t_hydrant"), (5.4, 0.0, 0.0), "+y")
parts = [r, b, w, c, u, h]
bpy.context.view_layer.update()
for o in parts:
    room.bevel(o, width=0.0005, segments=2)
room.bevel(wall)
bpy.context.view_layer.update()

ok, _ = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
for o in parts:
    print(f"[tris] {o.name}: {sum(len(p.vertices) - 2 for p in o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons)}")
ok_ov, _ = check_overlap.report(render.RENDER_DIR / f"{NAME}_overlap.json")
render.setup_lights([wall, *parts])
render.render_view(NAME, "front", (2.4, 4.6, 1.5), (2.4, 0.0, 1.2), lens=24, res=(1600, 900), samples=32)
render.render_view(NAME, "nah_board", (0.6, 1.3, 1.5), (0.6, 0.0, 1.45), lens=35, res=(1200, 900), samples=32)
render.render_view(NAME, "aussen", (3.4, -2.6, 1.7), (3.4, 0.0, 1.8), lens=35, res=(1200, 900), samples=32)
render.render_turntable(NAME, parts, frames=4, res=(640, 480), samples=12, hide=[], elevation=0.5)
print("polycount ok:", ok, "overlap ok:", ok_ov)
