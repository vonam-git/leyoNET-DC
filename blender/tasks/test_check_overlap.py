"""Plan v17 Q2: Test fuer check_overlap.py mit bekannten Fehlern.
Boden + Wuerfel darauf (ok), Wuerfel 5 mm in einem anderen (Durchdringung), schwebender Wuerfel (3 cm),
deckungsgleiche Platte auf dem Boden (Z-Fighting). Erwartet: genau diese drei Fehler.

blender -b -P blender/tasks/test_check_overlap.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_overlap  # noqa: E402
from lib import render  # noqa: E402

render.reset_scene()


def box(name, loc, size):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return o


floor = box("t_floor", (0, 0, -0.05), (2, 2, 0.1))
ok_box = box("t_ok", (-0.5, 0, 0.1), (0.2, 0.2, 0.2))             # steht auf dem Boden
a = box("t_durch_a", (0.3, 0, 0.1), (0.2, 0.2, 0.2))
b = box("t_durch_b", (0.495, 0, 0.1), (0.2, 0.2, 0.2))             # 5 mm in a
fl = box("t_schwebt", (0, 0.6, 0.13), (0.2, 0.2, 0.2))             # 3 cm ueber dem Boden
bpy.ops.mesh.primitive_plane_add(size=0.3, location=(0, -0.6, 0.0))  # deckungsgleich mit der Bodenoberseite
zf = bpy.context.active_object
zf.name = "t_zfight"
# zwei Platten in derselben Ebene, nur an einer Kante aneinander: kein Z-Fighting
nb1 = box("t_nachbar_a", (0.8, 0.6, 0.05), (0.2, 0.2, 0.1))
nb2 = box("t_nachbar_b", (0.8, 0.8, 0.05), (0.2, 0.2, 0.1))
bpy.context.view_layer.update()

ok, data = check_overlap.report(render.RENDER_DIR / "test_check_overlap.json")
durch = {(r["a"], r["b"]) for r in data["durchdringung"]}
zfn = {(r["a"], r["b"]) for r in data["z_fighting"]}
sch = {r["a"] for r in data["schwebt"]}
exp_ok = (any({"t_durch_a", "t_durch_b"} == set(p) for p in durch) and all("t_ok" not in p for p in durch)
          and any("t_zfight" in p and "t_floor" in p for p in zfn) and sch == {"t_schwebt"}
          and all("t_nachbar_a" not in p for p in zfn))
print("TEST", "PASS" if exp_ok and not ok else "FAIL", durch, zfn, sch)

objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.render_view("test_check_overlap", "front", (0, -2.4, 1.2), (0, 0, 0.1), lens=35, res=(960, 540), samples=12)
render.render_turntable("test_check_overlap", objs, frames=4, res=(640, 480), samples=8, hide=[])
if not exp_ok:
    sys.exit(1)
