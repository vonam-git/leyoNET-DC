"""lib test (Plan v5 H): USB-Stick (BadUSB) und CO2-Feuerloescher 2 kg einzeln. Polycount, Front + Turntable.

blender -b -P blender/tasks/test_incident_props.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import incidents, render  # noqa: E402

render.reset_scene()
stick = incidents.build_usb_stick("t_usb_stick")
co2 = incidents.build_co2_extinguisher("t_co2_extinguisher")
stick.location = (0.0, -0.12, 0.0)
stick.scale = (4, 4, 4)              # nur fuer den Render gross (Export im Kit ohne Skalierung)
co2.location = (0.12, 0.05, 0.0)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / "test_incident_props_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front("test_incident_props", objs, res_long=1200, samples=32, front=(1, -1, 0))
render.render_turntable("test_incident_props", objs, frames=8, res=(960, 720), samples=12, elevation=0.4)
print("[incident] polycount ok:", ok)
