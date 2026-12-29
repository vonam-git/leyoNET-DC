"""G03 Aussenprobe. Masse nach G03 und den bestehenden Buerogrundrissen.
Blender -b -P blender/tasks/test_g03.py [-- --hd]. Keine Aenderung an den Exporten.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "blender"))
import bpy
from lib import office_ext, office_v1, render, room_v3, textures

hd = "--hd" in sys.argv
name = "hd" if hd else "web"
out = render.RENDER_DIR / "G03"
out.mkdir(parents=True, exist_ok=True)
render.reset_scene()
if hd:
    textures.ORM_SIZE = 2048
    textures.OUT = ROOT / "assets/build/hd/textures"
    textures.NORMAL_SIZE.clear()
    for d in textures.SETS.values():
        d.pop("nsize", None)
        d["size"] = 2048

scene = bpy.context.scene
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.82
r = room_v3.build_room_v3(hd)
office_v1.build_shell()
office_ext.build_shell()
# Der Laufzeit-Himmel ersetzt die Tageslichtwand, das Spiel setzt die Statue 62 m entfernt.
r["sky"].hide_render = True
for obj in scene.objects:
    if obj.name.startswith("statue_vonam"):
        obj.hide_render = True
paving = bpy.data.objects["outside_paving"]
assert [m.name for m in paving.data.materials] == ["outside_paving", "facade"]
assert all(f.area > 0 for f in paving.data.polygons)
# Freie Glasfront und schwellenloser Zugang, ohne den Eingang zu oeffnen.
# 1 mm Toleranz fuer die einfachen Gleitkommazahlen an den Laibungen.
for face in paving.data.polygons:
    x, y, z = face.center
    assert not (0.03 < x < 7.97 and 6.12 < y < 6.30 and 0.08 < z < 2.94)
    assert not (16.801 < x < 18.2 and -1.899 < y < -0.501 and 0.025 < z < 2.299), tuple(face.center)

sun = bpy.data.lights.new("Tageslicht_6000K", "SUN")
sun.energy, sun.angle, sun.color = 3.5, 0.06, (1.0, 0.96, 0.91)
light = bpy.data.objects.new(sun.name, sun)
scene.collection.objects.link(light)
light.rotation_euler = (-0.75, 0.45, 0)
scene.cycles.max_bounces = 4
scene.cycles.adaptive_threshold = 0.06
scene.cycles.adaptive_min_samples = 3
for view, loc, target, lens in [
    ("haus", (5,24,1.7), (5,6,1.5), 28.9),
    ("eingang", (21,2,1.6), (16.9,-1.2,1.45), 24),
    ("west", (-5,9,1.8), (2,3,1.45), 20),
    ("ost", (21,11,2.0), (10,2,1.35), 28),
    ("rand", (2.6,13,0.48), (2,10,0.05), 35),
    ("dach", (26,22,16), (6,0,1), 37),
]:
    render.render_view(name, view, loc, target, lens=lens, res=(1280,720), samples=8, out_dir=out)
