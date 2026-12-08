"""lib test (Plan v11 R1, 2026-12-08): Rack 1.2 m mit senkrechter Kabelfuehrung, Dachschlitz, Bodendurchfuehrung,
0U-PDUs hinten (Zuleitung unten). Bestueckt mit Switch, Patchpanel, Servern. Polycount, Front, Rueckseite, Blick von
hinten oben schraeg, Turntable.

blender -b -P blender/tasks/test_rack_v11.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import devices, render  # noqa: E402

render.reset_scene()
rack = devices.build_rack_42he(name="t_rack")
for side in (-1, 1):
    devices.mount_pdu_0u(rack, devices.build_pdu(f"t_rack_pdu_0u_{'L' if side < 0 else 'R'}", style="0u", amps="0.0"), side=side)
devices.mount(rack, devices.build_patchpanel_24("t_pp"), 40)
devices.mount(rack, devices.build_switch_24("t_sw", seed=41), 38)
for k, u in enumerate((30, 28, 26)):
    devices.mount(rack, devices.build_server_1u(f"t_srv{k}", seed=101 + k), u)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / "test_rack_v11_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front("test_rack_v11", objs, res_long=1400, samples=32, front=(0, 1, 0), suffix="rear")
render.render_view("test_rack_v11", "rear34", loc=(0.9, 2.4, 2.6), target=(0.0, 0.95, 1.3), lens=28, res=(1280, 1280), samples=48)
render.render_view("test_rack_v11", "top", loc=(0.25, 1.6, 2.9), target=(0.0, 0.95, 1.9), lens=35, res=(1280, 960), samples=48)
render.render_turntable("test_rack_v11", objs, frames=8, res=(960, 720), samples=12, elevation=0.3)
print("[rack_v11] polycount ok:", ok)
