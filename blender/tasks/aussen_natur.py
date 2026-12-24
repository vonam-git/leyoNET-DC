"""Plan v17 A (User 2026-12-22): Landschaft - Laubbaeume (3 Varianten, ab Q6 + Pappel und Fichte), Buesche (2), Fernbaum (Waldrand) und Kiesweg zur Statue.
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
trees = [ls.build_tree("baum_1", seed=3, height=7.5, leaves=7000, leaf=0.2),
         ls.build_tree("baum_2", seed=11, height=9.0, leaves=7000, leaf=0.22),
         ls.build_tree("baum_3", seed=21, height=6.0, leaves=6000, leaf=0.19),
         ls.build_tree("baum_pappel", seed=31, height=13.0, leaves=6500, leaf=0.17, crown=(0.13, 0.36, 0.58)),   # Plan v17 Q6
         ls.build_conifer("baum_fichte", seed=41, height=11.0, leaves=8500, leaf=0.20)]
bushes = [ls.build_bush("busch_1", seed=5, size=1.1, leaves=1600), ls.build_bush("busch_2", seed=8, size=0.8, leaves=1100)]
far = ls.build_tree("baum_fern", seed=9, height=10.0, leaves=900, leaf=0.55, step=8)
weg = ls.build_path("aussen_weg")
templates = [*trees, *bushes, far, weg]
for i, t in enumerate(templates):                 # fuers Render nebeneinander
    t.location = (i * 7.0 - 14.0, 0.0, 0.0) if t is not weg else (-5.2, -20.0, 0.0)
bpy.context.view_layer.update()
ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
render.setup_lights(objs)
show = [o for o in objs if o is not weg]
render.render_front(NAME, show, res_long=1800, samples=48, front=(0.0, -1, 0.2))
render.render_turntable(NAME, [trees[0], *trees[0].children], frames=4, res=(720, 960), samples=16, elevation=0.25)
if not ok:
    sys.exit("ABORT: polycount over limit")
for t in templates:
    t.location = (0.0, 0.0, 0.0)
bpy.context.view_layer.update()
meta = {t.name: {"natur": t["leyonet_natur"]} for t in templates}
meta["aussen_weg"]["weg"] = [[x, -y] for x, y in ls.WEG]            # Spiel: x, z
meta["aussen_weg"]["breite"] = ls.WEG_BREITE
path, kit = bake.export_kit(NAME, templates, meta)
print(f"DONE {path} {path.stat().st_size / 1e6:.1f} MB")
