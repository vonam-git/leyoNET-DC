"""G05 – Standortkontrolle und Cycles-Proben. Keine Aenderung am Spiel.
Blender -b -P blender/tasks/test_g05.py [-- --hd].
"""
import ast
import math
import re
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "blender"))
from lib import landschaft as ls, office_ext, office_v1, render, room_v3, textures

hd = "--hd" in sys.argv
out = render.RENDER_DIR / "G05"
out.mkdir(parents=True, exist_ok=True)
tag = "hd" if hd else "web"
if hd:
    textures.OUT = ROOT / "assets/build/hd/textures"
    textures.ORM_SIZE = 2048
    textures.NORMAL_SIZE.clear()
    for d in textures.SETS.values():
        d.pop("nsize", None)
        d["size"] = 2048
render.reset_scene()
trees, bushes, far, path, extra = ls.build_kit(hd)
src = (ROOT/"game/src/aussen_natur.js").read_text()
templates = {o.name:o for o in trees+bushes+[far]+extra}


def values(key):
    return ast.literal_eval(re.search(r"const "+key+r" = (\[.*?\]);",src,re.S)[1])


def place(obj,x,z,yaw,scale):
    clone = obj.copy()
    bpy.context.scene.collection.objects.link(clone)
    clone.hide_render = False
    clone.location = (x,-z,-0.02)
    clone.rotation_euler.z = yaw
    clone.scale = (scale,)*3
    for child in obj.children:
        sub = child.copy()
        bpy.context.scene.collection.objects.link(sub)
        sub.hide_render = False
        sub.parent = clone


def distance(x,z,a,b):
    d = Vector(b)-Vector(a)
    p = Vector((x,z))-Vector(a)
    t = max(0,min(1,p.dot(d)/d.length_squared))
    return (p-t*d).length


for tree in templates.values():
    for obj in [tree,*tree.children]:
        obj.hide_render = True
route = values("WEG")
assert route == [[x,-y] for x,y in ls.WEG]
free = []
for name,x,z,yaw,scale in values("BAEUME")+values("BUESCHE"):
    dist = min(distance(x,z,a,b) for a,b in zip(route, route[1:]))
    safe = dist-ls.WEG_BREITE/2-(0.85 if name.startswith("busch") else 0.45)*scale
    assert safe > 0, (name,x,z,safe)
    free.append(safe)
    place(templates[name],x,z,yaw,scale)
print(f"[G05] {len(free)} Standorte, kleinste Reserve neben Weg {min(free):.2f} m",flush=True)

# Gleicher Zufallsstrom wie fernStandorte im Spiel, Blender y = -z im Spiel.
seed = 1222
def rng():
    global seed
    seed = (seed*1664525+1013904223) % 2**32
    return seed/2**32


placed = 0
for _ in range(23):
    a,d = rng()*math.tau,100+70*rng()**0.8
    count,span = 3+int(rng()*7),5+rng()*9
    for _ in range(count):
        if placed == 140:
            break
        place(far,6+math.cos(a)*d+(rng()-0.5)*2*span,-2+math.sin(a)*d+(rng()-0.5)*2*span,
              rng()*6.3,1.1+rng()*0.8)
        placed += 1

r = room_v3.build_room_v3(hd)
office_v1.build_shell()
office_ext.build_shell()
for o in bpy.context.scene.objects:
    if o.name.startswith("statue_vonam"):
        o.hide_render = True
r["sky"].hide_render = True
scene = bpy.context.scene
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.85
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.66,0.78,1,1)
sun = bpy.data.lights.new("Sonne", "SUN")
sun.energy, sun.angle, sun.color = 3.5, 0.07, (1.0,0.94,0.84)
lamp = bpy.data.objects.new("Sonne",sun)
scene.collection.objects.link(lamp)
lamp.rotation_euler = (-0.58,0.52,0)
scene.cycles.max_bounces = 3
scene.cycles.adaptive_threshold = 0.08
scene.cycles.adaptive_min_samples = 3
for view,loc,target,fov in [
        ("aussen_weg",(5,8.2,1.3),(5.2,40,1),60),
        ("rz_pult",(6.1,2.7,1.6),(6.1,6,0.95),60),
        ("aussen_haus",(5,24,1.7),(5,6,1.5),58),
        ("busch",(14.1,7.25,0.82),(15.6,9,0.58),53)]:
    lens = (18*9/16)/math.tan(math.radians(fov/2))
    render.render_view(tag,view,loc,target,lens=lens,res=(1024,576),samples=8,out_dir=out,clip_end=240)
