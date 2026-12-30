"""Cycles-Vergleich der tatsaechlichen Kit-Exporte. -- out vorher bzw. -- hd nachher."""
import sys
from pathlib import Path
import bpy

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / "blender"))
from lib import render

tier, stage = sys.argv[-2:]
dest = render.RENDER_DIR / "G06" / stage / tier
dest.mkdir(exist_ok=True, parents=True)
scene = render.reset_scene()
bpy.ops.import_scene.gltf(filepath=str(root / "assets" / tier / "kit.raw.glb"))
for o in list(scene.objects):
    if not (o.get("leyonet_kind") == "device" or (o.parent and o.parent.get("leyonet_kind") == "device")):
        bpy.data.objects.remove(o, do_unlink=True)
parts = list(scene.objects)
render.setup_lights([bpy.data.objects["kit_switch"]], floor=False)
scene.cycles.max_bounces = 3
scene.render.use_persistent_data = True
views = dict(coreswitch=0.024, server=-0.082, firewall=-0.047, switch=-0.104,
                   poeswitch=-0.163, router=-0.047, wlc=-0.047, patchpanel=-0.087,
                   lwlpanel=0.072, ups=0.012, isp=0.012, kvm=0, pdu_1u=-0.087)
# Zusammenhaengende HE-Reihe wie im Rack. Halterung und Overlays sind keine Gehaeuse.
import check_overlap
units = [bpy.data.objects["kit_"+key] for key in views]
z = 0
for unit in units:
    unit.location.z = z
    z += unit["he"]*0.04445
bpy.context.view_layer.update()
check_overlap.report(dest/"overlap.json", units, float_skip=r"^kit_")
for unit in units:
    unit.location.z = 0
bpy.context.view_layer.update()
for key, x in views.items():
    obj = bpy.data.objects["kit_" + key]
    for o in parts:
        o.hide_render = not (o == obj or o.parent == obj and o.get("leyonet_overlay") != "port")
    z = 0.022225 * obj["he"]
    render.render_view(key, "front", (0,-0.78,z), (0,0,z), lens=52, res=(1728,324), samples=6, out_dir=dest)
    render.render_view(key, "makro", (x+0.045,-0.37,z+0.039), (x,-0.025 if key=="server" else -0.003,z),
                       lens=92, res=(1104,480), samples=8, out_dir=dest)
