"""lib test (Plan v11 R2/R2b, 2026-12-08): Unterbau des Doppelbodens (Stuetzen, Stromrinnen), Unterverteilung,
Saugheber + Wandhalterung, lose Bodenplatte, Buchstaben-Statue «vonam.ch» mit Lichterkette, Gartenschalter.
Polycount, Ansichten, Turntable.

blender -b -P blender/tasks/test_floor_v11.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import props, render, room, room_v3  # noqa: E402

render.reset_scene()
under = room_v3.build_underfloor()
under.location = (0.0, 0.0, 0.30)                       # zum Ansehen auf den Boden gehoben
uv_box = props.build_subdistribution((0.0, 2.70, 0.30))
holder = props.build_lifter_holder((3.0, 0.0, 1.30))
lifter = props.build_tile_lifter("t_lifter")
lifter.location = (3.0, 0.070, 1.30 + 0.052 - 0.130)
lifter2 = props.build_tile_lifter("t_lifter_flat")
lifter2.location = (3.0, 1.0, 0.03)
loose = room_v3.build_loose_tile()
loose.location = (3.0, 1.0, 0.0)
letters, base, lights = props.build_letter_statue("vonam.ch", loc=(3.0, 8.0, 0.0))
sw = props.build_light_switch(loc=(0.0, 5.55, 1.10), name="t_switch")
sw.rotation_euler = (0.0, 0.0, -math.pi / 2)
for o in (under, uv_box, holder, lifter, lifter2, sw):
    room.bevel(o, width=0.0005, segments=2)
for o in (loose, base):
    room.bevel(o)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / "test_floor_v11_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_view("test_floor_v11", "under", loc=(2.6, -0.8, 1.6), target=(1.8, 1.4, 0.15), lens=24, res=(1600, 900), samples=32)
render.render_view("test_floor_v11", "lifter", loc=(3.6, 1.8, 1.6), target=(3.0, 0.5, 0.8), lens=30, res=(1280, 900), samples=32)
render.render_view("test_floor_v11", "statue", loc=(3.0, 1.0, 1.7), target=(3.0, 8.0, 1.0), lens=35, res=(1600, 900), samples=32)
render.render_turntable("test_floor_v11", [letters, base, lights], frames=4, res=(960, 720), samples=12, elevation=0.2)
print("[floor_v11] polycount ok:", ok, {o.name: len(o.data.polygons) for o in (under, letters, lights)})
