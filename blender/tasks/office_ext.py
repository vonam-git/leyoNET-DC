"""Plan v14 C3 (2026-12-09): Ostfluegel - Gang Ost, Etagenverteiler, Druck/Kopie, Buero Leitung, Grossraumbuero 2, Empfang. Eigenes GLB
(nachgeladen), gleiche Koordinaten wie room_v3. Polycount, Material-Audit, Ansichten, Lightmap-Bake + Export
(bake.py) -> assets/out/office_ext.raw.glb, Dosen + Plaetze ins Manifest (office_ext.manifest.json).
Danach OPTIMIZE_CMD aus office_ext.bake.json.

blender -b -P blender/tasks/office_ext.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
import check_overlap  # noqa: E402
from lib import bake, office_finish, office_ext, render, textures  # noqa: E402

NAME = "office_ext"
textures.NORMAL_SIZE.update({"PaintedMetal004": 512, "Plastic012A": 512, "Metal009": 512, "Metal027": 512,
                             "PaintedPlaster017": 512, "Carpet016": 512})
LM_RES = {"officex": 2048, "officex_furn": 2048}   # Plan v17 Q3: Kontaktschatten der Moebel (war 1024)

render.reset_scene()
bpy.context.scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0
r = office_ext.build_office_ext()
bpy.context.view_layer.update()

ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
if not ok:
    sys.exit("ABORT: polycount over limit")

# Plan v17 Q2: keine Durchdringungen, kein Z-Fighting, nichts schwebt (blender/check_overlap.py)
ok_ov, _ = check_overlap.report(render.RENDER_DIR / f"{NAME}_overlap.json")
if not ok_ov:
    sys.exit("ABORT: overlap (siehe render/<name>_overlap.json)")

audit = {}
for o in [o for g in r["groups"].values() for o in g] + [o for o in r["unbaked"] if o.type == "MESH"]:
    for m in o.data.materials:
        audit[m.name] = dict(m["texset"]) if "texset" in m else "FLAT"
print("FLAT materials:", sorted(k for k, v in audit.items() if v == "FLAT"))

sc = bpy.context.scene
sc.cycles.max_bounces = 6
sc.cycles.adaptive_threshold = 0.045
sc.cycles.adaptive_min_samples = 4
for view, (loc, tgt, lens) in office_ext.VIEWS.items():
    render.render_view(NAME, f"pbr_{view}", loc, tgt, lens=lens, res=(1600, 900), samples=48)

sc.cycles.adaptive_threshold = 0.0
sc.cycles.adaptive_min_samples = 0
path, manifest = bake.bake_and_export(NAME, r["groups"], contact=office_finish.lightmaps(r["groups"]), unbaked=r["unbaked"], res=LM_RES, samples=64)

mf = Path(manifest["room_manifest"])
mf = mf if mf.is_absolute() else bake.ROOT / mf
data = json.loads(mf.read_text())
data["office"] = r["manifest"]
gl = lambda o: [round(o.location.x, 4), round(o.location.z, 4), round(-o.location.y, 4)]
data["slots"] = [{"node": s.name, "kind": s["leyonet_slot"], "index": int(s["leyonet_slot_index"]), "room": s["leyonet_room"],
                  "pos": gl(s), "yaw": round(s.rotation_euler.z, 6), **({"ws": s["leyonet_ws"]} if "leyonet_ws" in s else {})}
                 for s in r["slots"]]
data["office"]["outlets"] = [{"id": e["leyonet_outlet"], "room": e["leyonet_room"], "node": e.name, "pos": gl(e),
                              "yaw": round(e.rotation_euler.z, 6)} for e in sorted(r["outlets"], key=lambda e: e.name)]
mf.write_text(json.dumps(data, indent=1))
print(f"[office_ext] {len(data['slots'])} Plaetze, {len(data['office']['outlets'])} Dosen -> {mf.name}")

objs = [o for o in sc.objects if o.type == "MESH"]
render.render_turntable(NAME, objs, frames=8, res=(960, 720), samples=12, hide=[], elevation=0.9)
(render.RENDER_DIR / f"{NAME}_materials.json").write_text(json.dumps(audit, indent=1, default=list))
print(f"DONE {path} {path.stat().st_size / 1e6:.1f} MB")
