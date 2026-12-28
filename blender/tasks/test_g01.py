"""G01: Rack mit geschlossener Front, zwei Switches und Gegenlicht."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import bpy
import check_overlap
from lib import devices, render

render.reset_scene()
rack = devices.build_rack_42he()
doors = devices.build_rack_doors(rack)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
n = sum(len(o.evaluated_get(dg).data.loop_triangles) for o in [rack, *doors])
print("Rack-Tris", n)
assert n <= 8000, "G01: Web-Budget inklusive beider Tueren"
out = render.RENDER_DIR / "G01"
out.mkdir(parents=True, exist_ok=True)
ok, _ = check_overlap.report(out / "overlap.json", [rack, *doors])
assert ok
for side, d in zip(("front", "rear"), doors):
    assert d.name == f"{rack.name}_door_{side}" and d.parent == rack
    assert d["hinge"] == side and d["leyonet_overlay"] == "door"
    assert all(abs((d.matrix_world @ v.co).x) <= 0.300001 for v in d.data.vertices)
for u in (24, 26):
    devices.mount(rack, devices.build_switch_24(f"switch_{u}"), u)
bpy.context.view_layer.update()
render.setup_lights(list(bpy.context.scene.objects))
render.render_view("rack", "detail", (0.21, -0.67, 1.28), (0, 0, 1.18), lens=36,
                   res=(1080, 700), samples=12, out_dir=out)
render.render_front("rack_g01", [rack, *doors], res_long=960, samples=8, front=(0, -1, 0))
render.render_turntable("rack_g01", [rack, *doors], frames=8, res=(480, 640), samples=6)
