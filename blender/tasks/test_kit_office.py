"""lib test (Plan v13 B3, 2026-12-08): Bausatz-Teile fuer den Buerokomplex - Wandbuchse (Keystone-Einsatz),
Arbeitsplatz-PC (Tower + Monitor), Dockingstation. Polycount, Front, Turntable.

blender -b -P blender/tasks/test_kit_office.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import render, workplace  # noqa: E402

N = "test_kit_office"
render.reset_scene()
pc = workplace.build_workstation_pc("t_ws_pc")
jack = workplace.build_wall_jack("t_jack")
jack.location = (0.25, -0.05, 0.25)
dock = workplace.build_dock("t_dock")
dock.location = (0.30, 0.0, 0.0)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{N}_polycount.json")
ports = sorted(o.name for o in bpy.context.scene.objects if o.get("leyonet_overlay") == "port")
leds = sorted(o.name for o in bpy.context.scene.objects if o.get("leyonet_overlay") == "led")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_view(N, "front", (0.0, -1.4, 0.65), (-0.1, 0.0, 0.25), lens=35, res=(1280, 800), samples=24)
render.render_view(N, "jack", (0.25, -0.12, 0.27), (0.25, 0.0, 0.25), lens=50, res=(800, 600), samples=24)
render.render_turntable(N, objs, frames=4, res=(960, 720), samples=8, elevation=0.3)
print("[test_kit_office] polycount ok:", ok, "ports", ports, "leds", leds)
