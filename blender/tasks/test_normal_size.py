"""lib test: textures.NORMAL_SIZE - Normal-Map-Groesse je ambientCG-Set fuer einen Build (room_v3: kleine
Teile 512). Zwei Materialien desselben Sets (extinguisher_red / PaintedMetal004 und plastic_black +
floor_marking / Plastic012A) muessen EIN 512er-Normal-Bild teilen; ein Set ohne Eintrag (wall_concrete)
bleibt 1024. Frontview + kurzer Turntable.

blender -b -P blender/tasks/test_normal_size.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

from lib import render, room, textures, uvtools  # noqa: E402
from lib.devices import MeshBuilder  # noqa: E402

textures.NORMAL_SIZE.update({"PaintedMetal004": 512, "Plastic012A": 512})
NAMES = ["extinguisher_red", "plastic_black", "floor_marking", "wall_concrete"]
WANT = {"extinguisher_red": 512, "plastic_black": 512, "floor_marking": 512, "wall_concrete": 1024}

render.reset_scene()
objs, bad, normals = [], [], {}
for i, name in enumerate(NAMES):
    mat = textures.get(name)
    img = next(n.image for n in mat.node_tree.nodes
               if n.type == "TEX_IMAGE" and n.image and "NormalGL" in n.image.name)
    normals.setdefault(textures.SETS[name]["asset"], set()).add(img.name)
    print(f"[nsize] {name:20s} {img.name:36s} {tuple(img.size)}")
    if img.size[0] != WANT[name]:
        bad.append(f"{name}: {img.size[0]} statt {WANT[name]}")
    mb = MeshBuilder(f"swatch_{name}")
    x0 = i * 0.6
    mb.box(x0, x0 + 0.5, 0.0, 0.1, 0.0, 0.5, name)
    o = mb.finish("test")
    uvtools.box_project(o, 1.0)
    room.bevel(o)
    objs.append(o)

for asset, imgs in normals.items():
    if len(imgs) != 1:
        bad.append(f"{asset}: {len(imgs)} Normal-Bilder {sorted(imgs)}")
print("[nsize]", "OK" if not bad else "FEHLER: " + "; ".join(bad))

render.render_front("test_normal_size", objs, res_long=1200, samples=32)
render.render_turntable("test_normal_size", objs, frames=8, samples=16)
if bad:
    sys.exit(1)
