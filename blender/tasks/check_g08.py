"""python3 blender/tasks/check_g08.py vorher.glb nachher.glb [hd]. Keine Draco-Dekompression noetig."""
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from glb_report import read_glb

LIMITS = dict(desktop_pc=(9000,40000),ipphone=(6000,25000),confphone=(5000,20000),
              printer=(8000,35000),ap=(3000,10000),dock=(3000,10000))


def groups(path):
    doc = read_glb(path)[0]
    nodes = doc["nodes"]
    found = {}
    for name in LIMITS:
        root = "kit_"+name
        tree = {}
        def visit(n,parent,offset):
            # Kit-Vorlagen und ihre Kinder sind nur verschoben. Bei neuer Transformation abbrechen.
            assert not {"matrix","rotation","scale"}.intersection(n),n["name"]
            origin = [x+y for x,y in zip(offset,n.get("translation",[0]*3))]
            prim = doc["meshes"][n["mesh"]]["primitives"]
            pos = [doc["accessors"][p["attributes"]["POSITION"]] for p in prim]
            bounds = [1000*(origin[i]+op(a[k][i] for a in pos))
                      for k,op in [("min",min),("max",max)] for i in range(3)]
            tris = sum(doc["accessors"][p["indices"]]["count"]//3 for p in prim)
            tree[n["name"]] = (parent,origin,bounds,tris)
            for child in n.get("children",[]):
                visit(nodes[child],n["name"],origin)
        for idx in doc["scenes"][doc.get("scene",0)]["nodes"]:
            n = nodes[idx]
            if n.get("name")==root or n.get("name","").startswith(root+"_"):
                visit(n,None,[0]*3)
        found[root] = tree
    return found


def compare(old,new,hd):
    for root,tree in new.items():
        before = old[root]
        assert tree.keys()==before.keys(),root
        errors = {}
        for name,(parent,origin,bounds,tris) in tree.items():
            assert (parent,origin)==before[name][:2],name
            errors[name] = max(abs(a-b) for a,b in zip(bounds,before[name][2]))
        outer = errors.pop(root)
        def sizes(box):
            return [b-a for a,b in zip(box,box[3:])]
        outer = max(outer,*(abs(a-b) for a,b in zip(sizes(tree[root][2]),sizes(before[root][2]))))
        inner = max(errors.values())
        tris = sum(t[3] for t in tree.values())
        print(f"{root:18} {tris:5} tris | {len(errors)} Knoten max {inner:.4f} mm | Gehaeuse max {outer:.4f} mm")
        assert outer<=5 and inner<=.3 and tris<=LIMITS[root[4:]][hd],errors


if __name__=="__main__":
    compare(groups(sys.argv[1]),groups(sys.argv[2]),"hd" in sys.argv[3:])
