"""Einzelpruefung der Frontbauteile, vor der Montage."""
import sys
from pathlib import Path
import bpy

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from lib import render, details

dest = render.RENDER_DIR/"G06"/"teile"
dest.mkdir(parents=True,exist_ok=True)
for key in ("jack","cage","bay","sheet","enclosure","controls"):
    render.reset_scene()
    plate = details.Faceplate("switch", True)
    obj = bpy.data.objects.new(key,bpy.data.meshes.new(key))
    bpy.context.scene.collection.objects.link(obj)
    if key == "jack":
        plate.jack(0,0,-3,1)
    elif key == "cage":
        plate.cage(0,0,-3,False)
    elif key == "bay":
        plate.bay(0,0,0)
    elif key=="enclosure":
        plate.enclosure(1,0.3)
    elif key=="controls":
        plate.controls([])
    else:
        plate.sheet(219.5,44.45,-2.5)
    plate.finish(obj)
    bpy.context.view_layer.update()
    render.setup_lights([obj],floor=False)
    render.render_front(key,[obj],res_long=840,samples=6,front=(0.12,-1,0.08),out_dir=dest)
