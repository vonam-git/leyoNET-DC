"""Einzelabnahme in Cycles. Argumente nach --: optional hd, kurz, Namen ohne kit_."""
import os
import sys
from math import sin, cos, pi
from pathlib import Path

sys.path.insert(0,str(Path(os.environ["LEYONET_DC"])/"blender"))
import bpy
import check_overlap
from lib import render, workplace, buero
from mathutils import Vector

args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
failed = []
buero.HD = "hd" in args
dest = render.RENDER_DIR/"G08"/("hd" if buero.HD else "web")
if "mip64" in args:
    dest = dest/"mip64"
dest.mkdir(parents=True,exist_ok=True)
units = dict(desktop_pc="workstation_pc",dock="dock",ap="access_point",printer="printer",
             ipphone="ip_phone",confphone="conference_phone")
for name,fn in units.items():
    if set(args)&units.keys() and name not in args:
        continue
    scene = render.reset_scene()
    scene.cycles.max_bounces = 3
    scene.render.use_persistent_data = True
    obj = getattr(workplace,"build_"+fn)("kit_"+name)
    bpy.context.view_layer.update()
    objs = [obj,*obj.children_recursive]
    for o in objs:
        o.hide_render = o.get("leyonet_overlay")=="port"
    ok,data = check_overlap.report(dest/(name+".json"),objs)
    print("TEST",name,sum(len(p.vertices)-2 for o in objs for p in o.data.polygons),ok,flush=True)
    if not ok:
        failed.append(name)
    if "check" in args:
        continue
    if "mip64" in args:
        for image in bpy.data.images:
            if image.name.startswith("endgeraete_"):
                image.scale(64,64)
    render.setup_lights(objs,floor=False)
    lo,hi = render.world_bbox(objs)
    center = (lo+hi)/2
    size = (hi-lo).length
    tilt = dict(ap=-1.6,desktop_pc=.33,printer=.59,dock=.43).get(name,1.13)
    if name=="ap":
        render._area("unten",(0,-.25,-.42),center,.3,5)
    def shot(tag,i,z,k,res,target=center):
        v = Vector((sin(i*pi/4),-cos(i*pi/4),z)).normalized()
        render.render_view(name,tag,target+v*k*size,target,52,res,6,out_dir=dest)
    shot("front",-.42 if name=="ipphone" else .45,tilt,1.75,(960,800))
    if "kurz" in args:
        continue
    shot("hinten",4.7,tilt*.45,1.75,(960,800))
    target = Vector((0,-.155,.248)) if name=="desktop_pc" else center
    shot("nah",-.32,tilt*1.6,.49 if name=="desktop_pc" else 1.08,(1100,900),target)
    for i in range(8):
        shot(f"dreh{i}",i,tilt,1.76,(512,448))

if failed:
    raise RuntimeError(f"Ueberlappungspruefung fehlgeschlagen: {failed}")
