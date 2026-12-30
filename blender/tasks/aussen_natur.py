"""G05: Buche, Ahorn, Linde und Fichte in je zwei Formen, Pappel, Buschwerk, Waldrand und Kiesweg.
Vorlagen ohne Lightmap (bake.export_kit -> assets/out/aussen_natur.raw.glb + .kit.json), danach OPTIMIZE_CMD aus
assets/out/aussen_natur.bake.json. Das Spiel setzt die Vorlagen als Instanzen (game/src/aussen_natur.js).
blender -b -P blender/tasks/aussen_natur.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import bake, landschaft as ls, render  # noqa: E402

NAME = "aussen_natur"
render.reset_scene()
trees, bushes, far, weg, extra = ls.build_kit(hd=False)
templates = [*trees, *bushes, far, weg, *extra]
for i, t in enumerate(templates):                 # fuers Render nebeneinander
    t.location = (i * 9.5 - 52.25, 0.0, 0.0) if t is not weg else (-5.2, -20.0, 0.0)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
if not ok:
    sys.exit("ABORT: polycount over limit")
show = [o for o in objs if o is not weg]
render.render_front(NAME, show, res_long=3500, samples=48, front=(0.0, -1, 0.2))
render.render_turntable(NAME, [trees[0], *trees[0].children], frames=4, res=(720, 960), samples=16, elevation=0.25)
for t in templates:
    t.location = (0.0, 0.0, 0.0)
bpy.context.view_layer.update()
meta = {t.name: {"natur": t["leyonet_natur"]} for t in templates}
meta["aussen_weg"]["weg"] = [[x, -y] for x, y in ls.WEG]            # Spiel: x, z
meta["aussen_weg"]["breite"] = ls.WEG_BREITE
path, kit = bake.export_kit(NAME, templates, meta)
print(f"DONE {path} {path.stat().st_size / 1e6:.1f} MB")
