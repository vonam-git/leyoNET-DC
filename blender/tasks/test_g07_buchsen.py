"""Steckprobe mit den tatsaechlichen Port-Quads des G06-Exports. -- hd oder -- out."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

root = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/"blender"))
import check_overlap
from lib import render

tier = sys.argv[-1]
dest = render.RENDER_DIR/"G07"/("hd" if tier=="hd" else "web")
dest.mkdir(exist_ok=True,parents=True)
scene = render.reset_scene()
scene.cycles.max_bounces=3
scene.render.use_persistent_data=True
for file in ("kit","kabel"):
    bpy.ops.import_scene.gltf(filepath=str(root/"assets"/tier/(file+".raw.glb")))
objects = bpy.data.objects
paint = bpy.data.materials["kabel_tuelle"].node_tree.nodes["Principled BSDF"].inputs["Base Color"]
# Nur im Render: Mantel wie im Spiel mit der Kabelfarbe multiplizieren.
wire = objects["kabel_muster"]
nt = wire.data.materials[0].node_tree
color = nt.nodes.get("Principled BSDF").inputs["Base Color"]
mul = nt.nodes.new("ShaderNodeMixRGB")
mul.blend_type = "MULTIPLY"
mul.inputs[0].default_value = 1
nt.links.new(color.links[0].from_socket,mul.inputs[1])
nt.links.new(mul.outputs[0],color)
cases = [
    ("switch","01","rj45",10),("patchpanel","01","rj45",10),("switch","02","rj45",10),
    ("lwlpanel","01","lc",3),("switch","25","sfp",0),("server","psu","c13",10),
    ("pdu_1u","01","c14",10)]
for unit,pid,kind,insert in cases:
    suffix = f"{unit}_{pid}_{kind}"
    dev = objects["kit_"+unit]
    port = objects[dev.name+"_port_"+pid]
    pos = port.matrix_world @ (sum((Vector(v) for v in port.bound_box),Vector())/8)
    rear = unit=="server"
    rot = Matrix.Rotation(math.pi if rear else 0,4,"Z")
    if pid=="02":
        rot @= Matrix.Rotation(math.pi,4,"Y")
    if kind=="c14":
        rot @= Matrix.Rotation(math.pi/2,4,"Y")
    base = Matrix.Translation(pos) @ rot
    tip = objects["sfp_modul" if kind=="sfp" else "stecker_"+kind]
    tip.matrix_world = base @ Matrix.Translation((0,insert/1000,0))
    parts = [dev,*tip.children]
    if kind=="sfp":
        lc = objects["stecker_lc"]
        lc.matrix_world = base @ Matrix.Translation((0,-0.00995,0))
        parts += list(lc.children)
    paint.default_value = ((0.02,0.025,0.03,1) if kind.startswith("c") else
                           (0.87,0.47,0.014,1) if kind in ("lc","sfp") else (0.012,0.16,0.64,1))
    for o in scene.objects:
        o.hide_render = o not in parts and not (o.parent==dev and o.get("leyonet_overlay")=="led")
    bpy.context.view_layer.update()
    ok,_ = check_overlap.report(dest/(suffix+".json"),parts)
    print("[G07]",suffix,ok,flush=True)
    if "check" in sys.argv:
        continue
    end = {"lc":39,"sfp":39,"rj45":38,"c13":44,"c14":44}[kind]
    pose = lc.matrix_world if kind=="sfp" else tip.matrix_world
    wire.matrix_world = pose @ Matrix.Translation((0,-end/1000,0))
    mul.inputs[2].default_value = paint.default_value
    wire.hide_render = False
    light_before = set(scene.objects)
    render.setup_lights(parts[1:],floor=False)
    aim = base @ Vector((0,-0.012,0))
    eye = aim + rot.to_3x3() @ Vector((0.091,-0.107,0.051))
    render.render_view("gesteckt",suffix,eye,aim,lens=80,res=(930,550),samples=8,out_dir=dest)
    for o in set(scene.objects)-light_before:
        bpy.data.objects.remove(o,do_unlink=True)
