"""Plan v17 Q2: strenge Ueberlappungspruefung der Raeume (ohne Bake).
Baut einen Raum wie sein Task, prueft mit check_overlap.py, schreibt blender/render/overlap_<raum>.json und
rendert Uebersicht + Turntable mit den betroffenen Objekten in Rot.

blender -b -P blender/tasks/check_overlap_raeume.py -- room_v3|office_v1|office_ext
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_overlap  # noqa: E402
from lib import office_ext, office_v1, render, room_v3  # noqa: E402

RAUM = sys.argv[sys.argv.index("--") + 1]
mod, build = {"room_v3": (room_v3, room_v3.build_room_v3), "office_v1": (office_v1, office_v1.build_office_v1),
              "office_ext": (office_ext, office_ext.build_office_ext)}[RAUM]
render.reset_scene()
t0 = time.time()
build()
bpy.context.view_layer.update()
print(f"[overlap] {RAUM} gebaut nach {time.time() - t0:.0f} s")
t0 = time.time()
ok, data = check_overlap.report(render.RENDER_DIR / f"overlap_{RAUM}.json")
print(f"[overlap] {RAUM} geprueft nach {time.time() - t0:.0f} s")

# betroffene Objekte rot
rot = bpy.data.materials.new("overlap_rot")
rot.use_nodes = True
rot.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 0, 0, 1)
rot.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1, 0, 0, 1)
rot.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 2.0
bad = {r["a"] for r in data["durchdringung"] + data["schwebt"]} | {r["b"] for r in data["durchdringung"]}
bad |= {r["a"] for r in data["z_fighting"]} | {r["b"] for r in data["z_fighting"]}
gross = {n for n in bad if (o := bpy.data.objects.get(n)) and max(o.dimensions) > 4}   # Huellen nicht einfaerben
for n in bad - gross:
    o = bpy.data.objects[n]
    for s in o.material_slots:
        s.material = rot
loc, tgt, lens = next(iter(mod.VIEWS.values()))
bpy.context.scene.cycles.max_bounces = 3
render.render_view(f"overlap_{RAUM}", "front", loc, tgt, lens=lens, res=(1280, 720), samples=16)
objs = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.name in bad - gross] or \
       [o for o in bpy.context.scene.objects if o.type == "MESH"][:1]
render.render_turntable(f"overlap_{RAUM}", objs, frames=4, res=(640, 480), samples=8, hide=[])
