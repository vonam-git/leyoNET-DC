"""lib test (Plan v13 B1, 2026-12-08): Desktop-PC, Monitor, Dockingstation (+ vorhandenes Notebook) auf einem Tisch.
Polycount, Front, Rueckseite (Ports/LEDs), Turntable.

blender -b -P blender/tasks/test_workplace_v13.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import furniture, render, workplace  # noqa: E402

render.reset_scene()
desk = furniture.build_desk("t_desk", length=1.6, depth=0.8)
desk.rotation_euler = (0.0, 0.0, math.pi / 2)            # Laenge entlang x, Nutzer bei -y
top = desk["leyonet_desk_top"]
pc = workplace.build_desktop_pc("t_pc")
pc.location = (-0.62, 0.12, top)
mon = workplace.build_monitor("t_mon")
mon.location = (-0.25, 0.15, top)
dock = workplace.build_dock("t_dock")
dock.location = (0.35, 0.18, top)
nb = furniture.build_notebook("t_nb")
nb.location = (0.45, -0.05, top)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / "test_workplace_v13_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
N = "test_workplace_v13"
render.render_view(N, "front", (0.0, -1.5, 1.35), (-0.05, 0.1, 0.95), lens=35, res=(1600, 900), samples=32)
render.render_view(N, "rear", (-0.1, 1.2, 1.15), (-0.3, 0.1, 0.9), lens=40, res=(1600, 900), samples=32)
render.render_view(N, "pc_rear", (-0.55, 0.75, 1.0), (-0.62, 0.3, 0.95), lens=50, res=(1280, 900), samples=32)
render.render_turntable(N, [pc, mon, dock], frames=4, res=(960, 720), samples=12, elevation=0.3)
print("[workplace_v13] polycount ok:", ok, {o.name: len(o.data.polygons) for o in (pc, mon, dock)})
