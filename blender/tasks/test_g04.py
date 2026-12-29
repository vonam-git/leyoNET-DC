"""G04. Kontrollierte Schwarzprobe aller Drucke und Frontansichten am Arbeitsplatz.
Blender -b -P blender/tasks/test_g04.py [-- --hd].
"""
import sys
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "blender"))
from lib import bake, office_v1, office_ext, office_finish, render, textures

hd = "--hd" in sys.argv
if hd:
    textures.OUT = ROOT / "assets/build/hd/textures"
    textures.ORM_SIZE = 2048
    textures.NORMAL_SIZE.clear()
    for d in textures.SETS.values():
        d.pop("nsize", None)
        d["size"] = 2048

for module, desk, count in ((office_ext, "L1", 9), (office_v1, "B1", 10)):
    render.reset_scene()
    name = module.__name__.split(".")[-1]
    r = getattr(module, "build_"+name)(hd=hd)
    bpy.context.view_layer.update()
    funcs = office_finish.lightmaps(r["groups"])
    for key, objs in r["groups"].items():
        checking = [o for o in objs if o.name.endswith("_shell") or o.name.startswith("bild_")]
        bake.apply_modifiers(checking)
        bake.unwrap_lightmap(checking, 1024)
        pixels = np.ones((1024, 1024, 4), dtype=np.float32)
        furniture = key.endswith("_furn")
        if furniture:
            pixels[:] = 0
        funcs[key](pixels, objs)
        if furniture:
            assert len(checking) == count
            for pic in checking:
                me = pic.data
                face, = [f for f in me.polygons if me.materials[f.material_index].name == "art_print"]
                uvs = [me.uv_layers["Lightmap"].data[i].uv for i in face.loop_indices]
                x, y = (np.mean(uvs, axis=0)*1024).astype(int)
                assert pixels[y, x, 0] > 0.7, pic.name
        else:
            assert 0 < pixels.min() < 0.5 and pixels.max() == 1
    parts = [o for o in bpy.context.scene.objects if o.name.startswith(
        ("desk_"+desk+"_", "chair_"+desk+"_", "stifte_"+desk, "plant_desk_"+desk))]
    render.render_front(name+("_hd" if hd else ""), parts, res_long=1100, samples=12,
                        front=(1 if desk == "B1" else -1, -0.6, 0.32), isolate=True, studio=True)
