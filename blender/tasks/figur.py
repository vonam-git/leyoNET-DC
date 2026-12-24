"""Plan v16 T1 (User 2026-12-23): Gliederpuppe der Mitspieler (lib.figur) ohne Skelett, ohne Lightmap
(bake.export_kit -> assets/out/figur.raw.glb + .kit.json), danach OPTIMIZE_CMD aus assets/out/figur.bake.json.
Das Spiel klont die Figur je Mitspieler und bewegt die Gelenke selbst (game/src/avatars.js).
blender -b -P blender/tasks/figur.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import bake, figur, render  # noqa: E402

NAME = "figur"
render.reset_scene()
root = figur.build_puppet(NAME)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1400, samples=32, front=(0.35, 1, 0.15))
render.render_turntable(NAME, objs, frames=4, res=(720, 960), samples=12, elevation=0.15)
if not ok:
    sys.exit("ABORT: polycount over limit")
gelenke = {o.name: [round(c, 4) for c in o.matrix_world.translation] for o in bake._descendants_all(root)}
path, kit = bake.export_kit(NAME, [root], {NAME: {"gelenke": gelenke}})
print(f"DONE {path} {path.stat().st_size / 1e6:.2f} MB")
