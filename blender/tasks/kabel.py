"""G07 Kabelteile. blender -b -P blender/tasks/kabel.py, danach optimize aus kabel.bake.json."""
import sys
from pathlib import Path
import bpy

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import check_mesh
from lib import bake, kabel, render

hd = globals().get("HD",False)
tag = "kabel_hd" if hd else "kabel"
render.reset_scene()
kabel.materials(hd)
roots = [kabel.build(name,hd) for name in kabel.LIMITS]
for i,o in enumerate(roots):
    o.location.x = (i-4)*0.029
bpy.context.view_layer.update()
ok,data = check_mesh.report(render.RENDER_DIR/f"{tag}_polycount.json")
for asset in data["assets"]:
    if asset["tris"] > kabel.LIMITS[asset["name"]][int(hd)]:
        raise ValueError(asset)
if not ok or len(data["assets"])!=len(roots):
    raise RuntimeError("Polycount oder Bauteilliste fehlerhaft")
# Die geraden Musterroehren separat in test_g07.py zeigen, damit die kleinen Teile sichtbar bleiben.
objs = [o for root in roots[:-2] for o in bake._descendants_all(root) if o.type=="MESH"]
for o in roots[-2:]:
    o.hide_render = True
render.setup_lights(objs,floor=False)
render.render_front(tag,objs,res_long=1500,samples=8,front=(0,0.3,1))
render.render_turntable(tag,objs,frames=4,res=(640,384),samples=6,elevation=0.65)
for o in roots:
    o.location = (0,0,0)
    o.hide_render = False
bpy.context.view_layer.update()
path = bake.export_teile("kabel",roots)
print("DONE",path)
