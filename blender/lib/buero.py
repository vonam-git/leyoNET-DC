"""Formteile fuer die Buero-Endgeraete. Masse in mm, lokale Z-Achse nach aussen."""
from math import sin, cos, pi, atan
from pathlib import Path
import subprocess

import bpy
from mathutils import Vector, Matrix

from . import buero_atlas as art, retrofit, textures

HD = False
FRONT = Matrix.Rotation(pi/2, 3, "X")
BACK = Matrix.Rotation(pi, 3, "Z") @ FRONT
RIGHT = Matrix.Rotation(pi/2, 3, "Z") @ FRONT
DOWN = Matrix.Rotation(pi, 3, "X")


def material():
    spec = textures.PANEL_ATLASES["endgeraete"]
    name = spec["material"]
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    s = 2 if HD else 1
    script = Path(art.__file__)
    paths = {k: art.DEST/str(s)/f"endgeraete_{k}.png" for k in spec["maps"]}
    if any(not p.exists() or p.stat().st_mtime < script.stat().st_mtime for p in paths.values()):
        subprocess.run(["python3",str(script),str(s)],check=True)
    mat = retrofit.panel_material(name, paths, tuple(x*s for x in spec["size"]))
    mat.name = name
    mat["texset"]["source"] = "procedural G08"
    nt = mat.node_tree
    group = bpy.data.node_groups.get("glTF Material Output")
    if not group:
        group = bpy.data.node_groups.new("glTF Material Output","ShaderNodeTree")
        group.interface.new_socket(name="Occlusion",in_out="INPUT",socket_type="NodeSocketFloat")
    node = nt.nodes.new("ShaderNodeGroup")
    node.node_tree = group
    sep = nt.nodes["Principled BSDF"].inputs["Roughness"].links[0].from_node
    nt.links.new(sep.outputs["Red"],node.inputs["Occlusion"])
    return mat


def outline(w,h,r,n):
    r = min(r,w*.4999,h*.4999)
    if not r:
        return [(sx*w/2,sy*h/2) for sx,sy in [(1,1),(-1,1),(-1,-1),(1,-1)]]
    if w == h and r >= w*.4998:
        return [(r*cos(i*pi/(2*n)),r*sin(i*pi/(2*n))) for i in range(4*n)]
    return [(sx*(w/2-r)+r*cos((i+j/n)*pi/2),sy*(h/2-r)+r*sin((i+j/n)*pi/2))
            for i,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]) for j in range(n+1)]


class Form:
    def __init__(self):
        self.points, self.faces, self.uv, self.smooth = [], [], [], []
        self.frame()

    def frame(self, origin=(0,0,0), rot=None):
        self.origin = Vector(origin)
        self.rot = rot if rot is not None else Matrix.Identity(3)

    def ring(self, pts):
        start = len(self.points)
        self.points.extend((self.origin+self.rot@Vector(p))*.001 for p in pts)
        return list(range(start,len(self.points)))

    def face(self, ids, key, coords=None, smooth=False):
        x,y,w,h = art.RECT[key]
        self.faces.append(ids)
        self.smooth.append(smooth)
        if key in art.PALETTE:
            # Lokale Ebene in mm. Beide Richtungen gemeinsam begrenzen, damit
            # schmale Fasen keine quer gestreckte Koernung bekommen.
            pts = [self.points[i]*1000 for i in ids]
            u = max((p-pts[i-1] for i,p in enumerate(pts)),key=lambda e:e.length_squared)
            u.normalize()
            diffs = [p-pts[0] for p in pts]
            v = max((d-u*d.dot(u) for d in diffs),key=lambda e:e.length_squared).normalized()
            us,vs = zip(*[(d.dot(u),d.dot(v)) for d in diffs])
            cu,cv = (max(us)+min(us))/2,(max(vs)+min(vs))/2
            extent = max(max(us)-min(us),max(vs)-min(vs))
            scale = 0 if extent < 1 else min(1,88/extent)
            self.uv.extend(((x+w/2+(a-cu)*scale)/1024,1-(y+h/2-(b-cv)*scale)/1024)
                           for a,b in zip(us,vs))
        else:
            # Aufdrucke und Lochmuster behalten die definierte Ausrichtung.
            pad = 16 if key=="vent" else 6
            self.uv.extend(((x+pad+(w-2*pad)*u)/1024,1-(y+pad+(h-2*pad)*(1-v))/1024) for u,v in coords)

    def join(self,a,b,key,smooth=True):
        assert len(a)==len(b)
        for i in range(len(a)):
            self.face((a[i-1],a[i],b[i],b[i-1]),key,smooth=smooth)

    def loft(self, rings, key, cap=None, smooth=True):
        for i,pts in enumerate(rings):
            ids = self.ring(pts)
            xs,ys,_ = zip(*pts)
            uv = [((x-min(xs))/(max(xs)-min(xs)),(y-min(ys))/(max(ys)-min(ys))) for x,y,z in pts]
            if not i:
                self.face(ids[::-1],key,uv[::-1])
            else:
                self.join(prev,ids,key,smooth)
            prev = ids
        self.face(ids,cap or key,uv)

    def box(self,x,y,z,w,h,d,key="case",r=0,b=0,cap=None,n=2):
        levels = [(0,z)]
        if b:
            b = min(b,d*.92,min(w,h)*.25)
            levels.append((0,z+d-b))
            steps = 4 if HD and min(w,h)>10 else 2
            for i in range(1,steps+1):
                a = pi*.5*i/steps
                levels.append((b*(1-cos(a)),z+d-b+b*sin(a)))
        else:
            levels.append((0,z+d))
        rings = [[(x+u,y+v,t) for u,v in outline(w-2*f,h-2*f,max(.05,r-f) if r else 0,n*(2 if HD and min(w,h)>10 else 1))]
                 for f,t in levels]
        self.loft(rings,key,cap,bool(r))

    def disk(self,x,y,z,diam,d,key,n=5,b=0):
        self.box(x,y,z,diam,diam,d,key,diam/2,b,n=n)

    def grille(self,x,y,z,nx,ny,pitch,round_field=False):
        w,h = nx*pitch,ny*pitch
        if not HD:
            self.box(x,y,z,w,h,.8,"dark",w/2 if round_field else 0,cap="vent",n=10)
            return
        # Umlaufende Lippe statt Tausenden von subpixelgrossen Dreiecken.
        for inset,height in [(0,0),(0,.85),(.65,.85),(1,.42)]:
            a,b = w-2*inset,h-2*inset
            pts = outline(a,b,a/2 if round_field else 0,14)
            ids = self.ring((x+u,y+v,z+height) for u,v in pts)
            if height:
                self.join(prev,ids,"dark",False)
            prev = ids
        density = min(4,470/max(a,b))
        self.face(ids,"vent",[(.5+u*density/480,.5+v*density/480) for u,v in pts])

    def socket(self,x,y,kind,z=0):
        w,h = {"A":(14,6),"USB":(10,4),"HDMI":(15,5),"DP":(17,6),"LAN":(17,14),"AC":(29,20)}[kind]
        radius = 2 if kind=="USB" else .7
        self.box(x,y,z,w+1.4,h+1.4,.65,"alloy",radius,n=1)
        self.box(x,y,z+.65,w,h,.2,"ink",radius,n=1)
        if kind=="LAN":
            for i in range(8):
                self.box(x+i-3.5,y+3,z+.85,.45,3,.1,"gold")
        elif kind=="AC":
            for u,v in [(-7,-3),(7,-3),(0,4)]:
                self.box(x+u,y+v,z+.85,4,1.5,1.5,"alloy")
        else:
            self.box(x,y+(1 if kind=="A" else 0),z+.85,w-3,1.4 if kind=="A" else .8,.25,
                     "cyan" if kind=="A" else "rim")

    def finish(self,name,collection):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points,[],self.faces)
        mesh.materials.append(material())
        mesh.polygons.foreach_set("use_smooth",self.smooth)
        uv = mesh.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv",[v for p in self.uv for v in p])
        mesh.update()
        obj = bpy.data.objects.new(name,mesh)
        (collection or bpy.context.scene.collection).objects.link(obj)
        obj["leyonet_kind"],obj["he"],obj["depth"] = "device",0,0.
        return obj


def desktop_pc():
    m = Form()
    for x in (-65,65):
        for y in (-140,140):
            m.disk(x,y,0,26,9,"rubber")
    m.box(0,4,9,175,352,361,"case",6,2)
    m.frame((0,-172,0),FRONT)
    m.box(0,189,0,173,358,5,"ink",6,1)
    m.box(0,189,5,175,360,3,"dark",7,2)
    m.box(0,136,8,147,218,1,"ink",5,.5)
    m.grille(0,136,9,20,30,7)
    m.box(0,298,8,150,27,1.1,"ink",2)
    m.box(0,298,9.1,146,24,.6,"case",1)
    m.box(55,292,9.7,19,3,.45,"rim",1)
    m.disk(0,330,8,20,.7,"alloy")
    m.disk(0,330,8.7,17,.7,"case",b=.5)
    for x in (-45,-23):
        m.socket(x,267,"A",8)
    m.socket(3,267,"USB",8)
    m.disk(27,267,8,8,.6,"alloy")
    m.disk(27,267,8.6,6,.4,"ink")
    m.box(49,330,8,42,10,.3,"dark",cap="logo")
    m.frame((0,180,0),BACK)
    m.box(0,186,0,161,339,.6,"rim",3)
    m.box(0,304,.6,154,93,.6,"alloy",2)
    m.disk(-28,304,1.2,90,.7,"ink",10)
    m.grille(-28,304,1.9,13,13,6,True)
    m.socket(41,304,"AC",1.2)
    m.box(46,328,1.2,20,12,1,"ink",1)
    m.box(29,195,.6,88,108,.28,"alloy",3)
    m.socket(20,226.75,"LAN",.88)
    for x in (18,45):
        for y in (171,189):
            m.socket(x,y,"A",.88)
        m.socket(x,153,"DP",.88)
    m.box(-41,195,.6,52,96,.55,"ink")
    m.grille(-41,195,1.15,7,13,7)
    for i in range(5):
        m.box(3,35+i*20,.6,137,17,1,"alloy",2,.5)
        m.box(0,35+i*20,1.6,104,4,.45,"rim",1)
        m.disk(63,35+i*20,1.6,6,1,"case",3)
    return m


def monitor():
    m = Form()
    m.loft([[(x*w/2,y*90,z) for x,y in outline(2,2,1,18 if HD else 10)]
            for w,z in [(240,0),(240,5),(237,7),(205,11),(190,12)]],"dark")
    m.frame((0,42,0),BACK)
    # Zweiteilige Saeule mit offenem Kabeldurchlass.
    for x in (-25,25):
        m.box(x,111,0,16,200,19,"rim",6,1)
    for z,h in [(24,24),(145,148)]:
        m.box(0,z,0,35,h,19,"rim",3,1)
    m.box(0,218,-12,82,52,37,"dark",9,2)
    m.frame((0,-6,0),FRONT)
    m.box(0,259,-13,540,318,13,"dark",6,.5)
    m.box(0,108,0,49,10,.25,"dark",cap="logo")
    m.frame((0,7,0),BACK)
    m.loft([[(x,y+259,z) for x,y in outline(w,h,12,6 if HD else 3)]
            for w,h,z in [(538,316,0),(520,298,4),(391,251,14),(254,195,21),(154,144,24)]],"case")
    m.box(0,259,24,130,120,6,"dark",5,1)
    for x in (-50,50):
        for y in (209,309):
            m.disk(x,y,30,8,1,"ink",3)
    return m


def dock():
    m = Form()
    for x in (-30,30):
        m.box(x,0,0,15,179,2,"rubber",3)
    m.box(0,0,2,90,210,22,"dark",8,1)
    m.box(0,0,24,89,209,1,"ink",8)
    m.box(0,0,25,90,210,2.55,"rim",8,1)
    m.box(0,-76,27.55,39,10,.3,"dark",cap="logo")
    for s in (-1,1):
        m.frame((45*s,0,0),Matrix.Rotation(s*pi/2,3,"Z")@FRONT)
        for i in range(16):
            m.box(i*7-52,13,0,3,12,.45,"ink",1,n=1)
    m.frame((0,-105,0),FRONT)
    for x in (-23,-4):
        m.socket(x,14,"A")
    m.socket(16,14,"USB")
    m.frame((0,105,0),BACK)
    for x,k in [(22,"LAN"),(1,"DP"),(-18,"HDMI"),(-34,"USB")]:
        m.socket(x,13.75,k)
        if k!="LAN":
            m.box(x,20,0,12,4,.2,"dark",cap="DC" if k=="USB" else k)
    return m


def access_point():
    m = Form()
    m.frame((0,0,0),DOWN)
    m.disk(0,0,0,120,6,"alloy",9)
    m.disk(0,0,6,203,8,"pearl",14,1)
    m.disk(0,0,14,201,1,"rim",14)
    m.loft([[(x,y,z) for x,y in outline(d,d,d/2,26 if HD else 14)]
            for d,z in [(207,15),(210,17),(210,22),(208,25),(202,28),(184,31),(154,33),(101,35)]],"white")
    m.disk(0,0,35,96,.65,"gray",12)
    m.disk(0,0,35.65,78,.5,"white",12)
    m.box(0,0,36.15,52,12,.15,"white",cap="stamp")
    for i in range(18):
        a = pi*(.67+i*.038)
        m.frame((101*cos(a),101*sin(a),-10),Matrix.Rotation(a+pi/2,3,"Z")@FRONT)
        m.box(0,0,0,7,2.6,.9,"rim",1,n=1)
    m.frame((0,0,0),RIGHT)
    m.box(0,-17,99,23,19,6,"pearl",3,.5)
    m.socket(0,-18,"LAN",105)
    return m


def spline(points,steps):
    p = [Vector(v) for v in points]
    for a,b,c,d in zip(p,p[1:],p[2:],p[3:]):
        for i in range(steps):
            t = i/steps
            yield b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(-a+3*b-3*c+d)))
    yield p[-2]


def cord(m):
    # Die unterste Windung haengt seitlich unter die Gehaeusekante.
    path = [(-61,-85,46),(-61,-90,46),(-68,-96,43),(-88,-93,32),(-98,-82,23)]
    for i in range(49):
        a = i*pi/3
        t = i/48
        path.append((-98+4.5*cos(a),-75+58*t,19+4.5*sin(a)-9*sin(pi*t)))
    path.extend([(-96,-10,21),(-93,-5,24),(-88,-5,26)])
    pts = list(spline(path,3 if HD else 2))
    axis = Vector((1,0,0))
    sides = 8 if HD else 6
    for i,p in enumerate(pts):
        tan = (pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        other = tan.cross(axis).normalized()
        axis = other.cross(tan)
        ring = m.ring(p+2*(axis*cos(a)+other*sin(a)) for a in (2*pi*k/sides for k in range(sides)))
        if i:
            m.join(prev,ring,"rubber")
        else:
            m.face(ring[::-1],"rubber",[(.5,.5)]*sides)
        prev = ring
    m.face(prev,"rubber",[(.5,.5)]*sides)


def keypad(m,x,y,z,dx,dy):
    for i,key in enumerate("123456789*0#"):
        m.box(x+(i%3-1)*dx,y-i//3*dy,z,dx*.84,dy*.8,dy*.19,"key",dy*.29,.5,key,1 if not HD else 2)


def ip_phone():
    m = Form()
    a = atan(55/190)
    for x in (-64,76):
        for y in (-70,75):
            m.box(x,y,0,22,16,4,"rubber",3,n=1)
    def wedge(low,high,key):
        m.loft([[(5+x,y,fn(y)) for x,y in outline(w,d,5,4 if HD else 2)]
                for w,d,fn in [(184,184,low),(190,190,lambda y: high(y)-3),
                               (189,189,lambda y: high(y)-1),(186,186,high)]],key)
    wedge(lambda y:4,lambda y:42+y*55/190,"dark")
    wedge(lambda y:42+y*55/190,lambda y:56+y*55/190,"case")
    m.frame((0,0,56),Matrix.Rotation(a,3,"X"))
    m.box(40,52,0,108,78,3.5,"glass",5,.5)
    m.box(40,52,3.5,101,73,.65,"rim",2)
    keypad(m,24,-22,0,23,18)
    for i,k in enumerate(("LINE","HOLD","VOL+","VOL-")):
        m.box(24+i*22,2,0,19,9,2,"dark",3,.5,k,1)
    m.box(75,-57,0,25,13,2.6,"red",4,.5,"mute")
    m.disk(75,-28,0,32,1,"ink")
    for i in (-1,1):
        m.box(75+i*10,-28,1,6,10,2,"rim",2,n=1)
        m.box(75,-28+i*10,1,10,6,2,"rim",2,n=1)
    m.box(75,-28,1,12,8,3,"dark",2,cap="OK",n=1)
    m.box(-15,-46,0,14,64,.4,"ink",3)
    m.grille(-15,-46,.4,4,20,3)
    for y in (-67,67):
        m.box(-61,y,0,53,48,3,"ink",12,1)
        for x in (-85,-37):
            m.box(x,y,3,5,31,6,"dark",2,.5,n=1)
    # Griff und beide Muscheln als durchgehender Querschnitt.
    m.frame((-61,0,56),Matrix.Rotation(a-pi/2,3,"X"))
    profile = [(0,29,19,36),(34,30,18,35),(46,34,11,34),(55,40,3,33),
               (73,42,3,30),(83,40,4,28),(89,34,7,25),(92,22,11,21)]
    m.loft([[(x,y-(hi+lo)/2,s*t) for x,y in outline(w,hi-lo,7,5 if HD else 2)]
            for s,rows in [(-1,profile[:0:-1]),(1,profile)] for t,w,lo,hi in rows],"dark")
    m.frame()
    cord(m)
    m.frame((0,95,0),BACK)
    m.box(-40,27,-4,30,25,3.3,"rim",2)
    m.socket(-40,26.75,"LAN",-.7)
    m.box(35,30,-1.5,54,27,1.9,"rim",1,cap="label")
    for i in range(13):
        m.box(i*7-46,59,-1,4,9,1.2,"ink",1,n=1)
    return m


def conference_phone():
    m = Form()
    # Symmetrische Kontur. Die rueckseitige Aussparung haelt den RJ45 frei.
    half = [(12,108),(13,134),(20,137),(28,119),(39,71),(55,28),(77,1),
            (117,-43),(120,-61),(111,-73),(92,-76),(62,-68),(40,-74),(29,-92)]
    path = [*half,*[(-x,y) for x,y in half[::-1]]][::-1]
    pts = list(spline(path[-1:]+path+path[:2],6 if HD else 3))[:-1]
    m.loft([[(x*s,y*s,z) for x,y in pts] for s,z in [(.92,4),(.99,10),(1,21),(.99,26),(.978,30),(.97,31.8)]],"case")
    m.box(0,117,21,35,39,10.75,"case",7,1)
    m.box(0,102,5,25,8,17,"dark",2)
    m.frame((0,106,0),BACK)
    m.socket(0,12.75,"LAN")
    m.frame()
    for i in range(3):
        a = 2*pi*i/3
        x,y = -sin(a),cos(a)
        m.disk(90*x,90*y,0,24,4,"rubber",3)
        m.disk(101*x,101*y,31.8,22,1.2,"ink",4)
        m.grille(101*x,101*y,33,6,6,3,True)
    m.disk(0,2,31.8,106,2.2,"rim",10,1)
    m.disk(0,2,34,101,2,"ink",10,.5)
    m.grille(0,2,36,18,18,5.2,True)
    keypad(m,0,-74.7,31.8,10,4.85)
    return m


def printer():
    m = Form()
    for x in (-165,165):
        for y in (-163,163):
            m.box(x,y,0,44,37,9,"rubber",6)
    # Druckwerk, zurueckversetzte Front fuer die Griffmulde.
    m.box(0,0,9,408,429,15,"rim",8,1)
    m.box(0,8,24,420,424,220,"pearl",10,3)
    m.frame((0,-204,0),FRONT)
    m.box(0,133,0,410,209,2,"rim",6)
    m.box(0,63,2,407,68,14,"white",5,1)
    m.box(0,109,2,134,25,1,"dark",5)
    for x in (-134,134):
        m.box(x,109,2,138,24,14,"white",4,1)
    m.box(0,175,2,407,104,14,"white",6,1.5)
    m.box(0,135,16,146,20,4,"pearl",6,1)
    m.box(0,184,16,63,15,.7,"dark",cap="logo")
    m.box(174,72,16,9,57,.8,"glass",4)
    m.box(174,61,16.8,5,29,.3,"cyan",2)
    m.box(-169,65,16,25,12,.8,"rim",cap="A4")
    m.frame()
    m.box(0,0,244,414,436,9,"rim",8,1)
    m.box(-20,0,253,317,385,4,"dark",9,1)
    m.box(-14,-20,257,210,297,1,"paper",1)
    m.box(0,153,253,418,130,125,"gray",9,2)
    m.box(174,-65,253,68,308,125,"pearl",9,2)
    m.frame((0,88,0),FRONT)
    m.box(-20,284,0,301,31,4,"ink",4)
    for x in (-105,-35,35,105):
        m.box(x,284,4,30,19,3,"rubber",4,1)
    m.frame()
    m.box(0,0,378,420,440,43,"white",9,3)
    m.box(0,0,421,406,426,6,"rim",8)
    m.box(0,0,427,418,438,23,"pearl",9,3)
    m.box(0,144,450,402,136,58,"white",10,6)
    m.box(0,77,469,301,9,14,"ink",3)
    m.box(0,144,508,178,2,.25,"gray")
    m.frame((0,76,472),Matrix.Rotation(.095,3,"X"))
    m.box(0,-118,-6,297,239,6,"gray",8,1)
    m.box(0,-105,0,210,205,1,"paper",1)
    for x in (-116,116):
        m.box(x,-48,0,18,88,14,"white",4,1)
    m.frame((0,-220,0),FRONT)
    m.box(98,402,0,163,32,36,"rim",5,1)
    m.frame((0,-303,398),Matrix.Rotation(atan(42/87),3,"X"))
    m.box(97,46,-19,195,97,18.6,"dark",7,2)
    for i,k in enumerate(("MENU","OK")):
        m.box(174,21+53*i,-.4,25,13,2,"rim",4,.5,k)
    m.frame((0,220,0),BACK)
    m.socket(-120,66.75,"LAN")
    m.socket(-160,66,"AC")
    m.box(38,137,0,243,176,1,"gray",8)
    for i in range(15):
        m.box(40,71+9*i,1,186,4,1,"rim",1)
    return m
