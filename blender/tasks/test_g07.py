"""Einzelansichten der neun Vorlagen. -- hd fuer die HD-Stufe, -- probe nur fuer Makros."""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

from lib import kabel, render

hd = "hd" in sys.argv
probe = "probe" in sys.argv
folder = render.RENDER_DIR/"G07"/("hd" if hd else "web")
folder.mkdir(exist_ok=True,parents=True)
scene = render.reset_scene()
scene.cycles.max_bounces = 3
scene.render.use_persistent_data = True
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value=(0.12,0.16,0.20,1)
kabel.materials(hd)
# Farbgebung wie nach der Instanzierung im Spiel, nur fuer die Vorschau.
bpy.data.materials["kabel_tuelle"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=(0.018,0.19,0.56,1)
for name in kabel.LIMITS:
    if set(sys.argv).intersection(kabel.LIMITS) and name not in sys.argv:
        continue
    root = kabel.build(name,hd)
    bpy.context.view_layer.update()
    objs = list(root.children) or [root]
    tris = sum(len(o.data.loop_triangles) for o in objs)
    print("[G07]",name,tris,flush=True)
    render.setup_lights(objs,floor=False)
    lo,hi = render.world_bbox(objs)
    c = (hi+lo)/2
    tube = name.endswith("_muster")
    if tube:
        c.y=-0.25
    distance = 0.15 if not tube else 0.35
    width = 0.115 if tube else max(0.025,(hi-lo).length*1.12)
    axis = Vector((-1,0.0,0.04) if tube else (0.74,0.39,0.64)).normalized()
    render.render_view(name,"makro",c+axis*distance,c,lens=36*distance/width,
                       res=(600,360) if probe else (1056,680),samples=4 if probe else 10,out_dir=folder)
    if not probe:
        render.render_front(name,objs,res_long=760,samples=6,front=(-1,0,0) if tube else (0,1,0),out_dir=folder)
        for i,vec in enumerate(((1,0,0.42),(0.4,-1,0.42),(-1,0,0.42),(-0.4,1,0.42))):
            render.render_view(name,f"dreh_{i}",c+Vector(vec).normalized()*distance,c,
                               lens=36*distance/width,res=(512,384),samples=4,out_dir=folder)
    for o in list(scene.objects):
        bpy.data.objects.remove(o,do_unlink=True)
