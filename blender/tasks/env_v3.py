"""F1 (Plan v15, Fotorealismus): Umgebung fuer Spiegelungen und das Licht der Geraete aus dem echten Raum statt three.js
RoomEnvironment. Baut den Raum wie room_v3.py (gleiche Bibliothek, gleiche Lampen) und rendert von der Raummitte aus ein
360-Grad-Panorama (equirectangular) mit Cycles in Gleitkomma (Radiance-HDR, linear, ohne Tonemapping), 1024 x 512.
Web: verkleinert auf 512 x 256 -> assets/out/room_v3_env.hdr (0.4 statt 1.6 MB; PMREM macht daraus ohnehin Wuerfelflaechen,
fast alle Flaechen sind rau). HD: volle Groesse -> assets/hd/room_v3_env.hdr, falls der private Satz da ist.
Das Spiel macht daraus mit PMREM die Umgebung (main.js).

blender -b -P blender/tasks/env_v3.py
Vorschau (mit AgX wie die Ansichten) + Front/Turntable nach blender/render/.
"""
import shutil
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

from lib import bake, render, room_v3  # noqa: E402

NAME = "room_v3_env"
# Raummitte zwischen Rack-Reihen und Tisch, Augenhoehe (Blender-Koordinaten; Spiel: x, z, -y)
CENTER = (4.5, 3.2, 1.5)
RES = (1024, 512)
SAMPLES = 256
T0 = time.time()

render.reset_scene()
bpy.context.scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0   # wie room_v3.py
r = room_v3.build_room_v3()
bpy.context.view_layer.update()

sc = bpy.context.scene
sc.cycles.max_bounces = 6
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = RES
sc.render.resolution_percentage = 100

cam_data = bpy.data.cameras.new(f"{NAME}_cam")
cam_data.type = "PANO"
cam_data.panorama_type = "EQUIRECTANGULAR"
cam = bpy.data.objects.new(f"{NAME}_cam", cam_data)
sc.collection.objects.link(cam)
cam.location = CENTER
# Blender-Panorama: Bildmitte schaut entlang +X der Kamera; Kamera aufrecht (Blick waagrecht nach +X der Welt)
cam.rotation_euler = (1.5707963, 0.0, -1.5707963)
sc.camera = cam

# 1. HDR (linear, kein Tonemapping: Gleitkomma-Formate speichern die Szenenwerte)
full = bake.ROOT / "assets" / "build" / f"{NAME}_1024.hdr"
full.parent.mkdir(parents=True, exist_ok=True)
sc.render.image_settings.file_format = "HDR"
sc.render.filepath = str(full)
bpy.ops.render.render(write_still=True)
print(f"[env] {full} {full.stat().st_size / 1e6:.2f} MB, {time.time() - T0:.0f} s")
hd = bake.ROOT / "assets" / "hd"
if hd.exists():
    shutil.copyfile(full, hd / f"{NAME}.hdr")
    print(f"[env] HD -> {hd / f'{NAME}.hdr'}")
out = bake.ROOT / "assets" / "out" / f"{NAME}.hdr"
web = bpy.data.images.load(str(full))
web.scale(RES[0] // 2, RES[1] // 2)
web.save_render(str(out), scene=sc)
print(f"[env] Web {out} {out.stat().st_size / 1e6:.2f} MB")

# 2. Vorschau wie die Ansichten (AgX), zum Vergleichen
img = bpy.data.images.load(str(full))
prev = render.RENDER_DIR / f"{NAME}_preview.png"
sc.render.image_settings.file_format = "PNG"
img.save_render(str(prev), scene=sc)
print(f"[env] Vorschau {prev}")

# 3. Pflicht-Renders (CLAUDE.md): Front + Turntable, klein
desk_objs = list(r["groups"]["desk_1"])
render.render_front(NAME, desk_objs, res_long=800, samples=16, front=(0, -1, 0), isolate=True, studio=True)
objs = [o for o in sc.objects if o.type == "MESH" and o.name != "outside_sky"]
render.render_turntable(NAME, objs, frames=4, res=(480, 360), samples=8, hide=[bpy.data.objects["ceiling"], r["sky"]],
                        elevation=0.55)
print(f"DONE {NAME} {time.time() - T0:.0f} s")
