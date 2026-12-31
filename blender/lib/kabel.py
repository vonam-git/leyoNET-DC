"""G07, Masse in mm im glTF-System. Blender (x,-z,y), Export (x,y,z)."""
import math
import struct
import subprocess
import zlib
from pathlib import Path

import bmesh
import bpy
import numpy as np

from . import retrofit

ROOT = Path(__file__).resolve().parents[2]
TAU = math.tau
LIMITS = {"stecker_rj45": (298, 1500), "stecker_lc": (400, 2000),
          "stecker_c13": (300, 1500), "stecker_c14": (300, 1500),
          "sfp_modul": (200, 1000), "kabelbinder_kabel": (80, 300),
          "kabelbinder_buendel": (80, 300), "kabel_muster": (24, 48), "buendel_muster": (48, 96)}
TILES = "klar adern kontakte gold feder aqua keramik schwarz stempel zink etikett klett stirn gummi buchsen rand".split()


def _png(path, values):
    """Lineare Daten ohne Farbmanagement oder Gamma-Konversion schreiben."""
    img = np.clip(values, 0, 255).astype(np.uint8)
    h,w,_ = img.shape
    def chunk(tag, buf):
        return struct.pack(">I",len(buf))+tag+buf+struct.pack(">I",zlib.crc32(tag+buf))
    data = b"".join(b"\0"+row.tobytes() for row in img)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">2I5B",w,h,8,2,0,0,0))
                     +chunk(b"IDAT",zlib.compress(data))+chunk(b"IEND",b""))


def _text(folder, name, w, h, text, height):
    # Pillow ist im System-Python installiert. Schrift wie auf den Fronten aus G06.
    path = folder/(name+".mask")
    subprocess.run(["python3","-c", """
from PIL import Image, ImageDraw, ImageFont
import sys
path,font,w,h,label,height=sys.argv[1:]
im=Image.new("L",(int(w),int(h)))
f=ImageFont.truetype(font,100)
box=f.getbbox(label)
f=ImageFont.truetype(font,min(int(100*int(height)/(box[3]-box[1])),int(90*int(w)/(box[2]-box[0]))))
ImageDraw.Draw(im).text((im.width//2,im.height//2),label,font=f,fill=255,anchor="mm")
open(path,"wb").write(im.tobytes())
""",str(path),str(ROOT/"assets/src/fonts/CourierPrime-Bold.ttf"),str(w),str(h),text,str(height)],check=True)
    return np.fromfile(path,np.uint8).reshape(h,w)/255


def _maps(folder, name, color, height, ao, rough, metal, strength=1):
    dx = np.roll(height,1,1)-np.roll(height,-1,1)
    dy = np.roll(height,-1,0)-np.roll(height,1,0)
    normal = np.stack((strength*dx,strength*dy,np.ones_like(dx)),axis=2)
    normal /= np.linalg.norm(normal,axis=2,keepdims=True)
    orm = np.stack(np.broadcast_arrays(ao,rough,metal,height)[:3],axis=2)
    for tag,pixels in (("color",color),("normal",127.5+127.5*normal),("orm",255*orm)):
        _png(folder/f"{name}_{tag}.png",pixels)


def _atlas(folder, hd, rng):
    n = 512 if hd else 256
    size = 4*n
    col = np.zeros((size,size,3),np.float32)
    bump,ao,rough,metal = np.zeros((4,size,size),np.float32)
    v,u = (np.indices((n,n),dtype=np.float32)+0.5)/n
    edge = np.minimum.reduce([u,v,1-u,1-v])
    for i,key in enumerate(TILES):
        ys,xs = slice(i//4*n,i//4*n+n),slice(i%4*n,i%4*n+n)
        c = col[ys,xs]
        noise = rng.standard_normal((n,n)).astype(np.float32)
        a,r,m,b = 1,0.45,0,noise*0.009
        if key in ("klar","feder","rand"):
            c[:] = (141,172,194) if key=="klar" else (195,217,230)
            c += (42*np.exp(-edge*25)+10*np.cos(21*u+5*v))[:,:,None]
            if key=="klar":
                # Lichtkanten, Innensteg und durchscheinende Zugentlastung.
                g = np.minimum(abs(v-0.16),abs(v-0.84))
                c += (29*np.exp(-g*100)-49*np.exp(-abs(g-0.027)*110))[:,:,None]
                c[(u>0.27)&(u<0.75)&(v>0.24)&(v<0.76)] *= 0.83
                b += 0.23*np.exp(-g*90)
            r = 0.19
        elif key in ("adern","kontakte"):
            f = (u*8)%1
            rib = np.sin(math.pi*f)
            if key=="adern":
                # T568B, vom Kontaktende gesehen.
                colors = np.array([[228,224,204],[232,97,22],[217,235,219],[23,84,176],
                                   [215,225,241],[26,144,66],[230,219,200],[111,63,37]])
                idx = (u*8).astype(int)
                c[:] = colors[idx]
                for j,t in ((0,1),(2,5),(4,3),(6,7)):
                    c[(idx==j)&((v*6+f*0.34)%1<0.24)] = colors[t]
                c[:] = c*0.76+np.array([50,58,65])
                r = 0.21
            else:
                c[:] = (196,145,52)
                c[(f<0.16)|(f>0.84)] = (61,79,84)
                m,r = 0.74,0.26
            c *= (0.68+0.34*rib)[:,:,None]
            a,b = 0.69+0.31*rib,1.9*rib
            if key=="adern":
                shell = np.minimum(edge*11,1)
                c[:] = c*shell[:,:,None] + (1-shell[:,:,None])*np.array([196,217,226])
                c += (30*np.exp(-((v-0.28-u*0.14)/0.054)**2))[:,:,None]
                b *= 0.42
        elif key=="gold":
            c[:],m,r = (235,178,73),0.93,0.24
        elif key=="aqua":  # LC-Koerper: Aqua wie OM3 (TIA-598), Blau waere Singlemode
            c[:],r = (38,170,178),0.43
        elif key=="keramik":
            c[:],r = (230,232,226),0.22
        elif key in ("schwarz","stempel"):
            c[:],r = (36,38,40),0.60
            if key=="stempel":
                b += _text(folder,key,n,n,"10A 250V",n//4)*0.72
            else:
                b += 0.35*np.cos(14*TAU*v)
        elif key=="zink":
            c[:],m,r = (170,175,177),0.94,0.39
            c += (rng.standard_normal((n,1,1))*4)
        elif key=="etikett":
            c[:] = (225,226,218)
            c[v<0.23] = (45,96,116)
            c[(v>0.67)&(v<0.87)&(np.sin(180*u)+np.sin(97*u)>0)] = (36,38,39)
            c -= 165*_text(folder,key,n,n,"LC  /  10G",n//6)[:,:,None]
        elif key=="klett":
            c[:],r = (37,39,42),0.85
            wav = np.sin(54*TAU*u)*np.cos(14*TAU*v)
            b = 0.15*noise+0.18*wav
            c += (3*noise+2*wav)[:,:,None]
        elif key=="stirn":
            c[:],a,r = (152,180,195),0.9,0.2
            for j in range(8):
                lane = abs(u-(0.166+j*0.095))
                c[(lane<0.037)&(v>0.56)] = (58,77,88)
                c[(lane<0.027)&(v>0.63)] = (217,163,67)
                b[(lane<0.027)&(v>0.63)]=0.78
                c[(lane/0.04)**2+((v-0.4)/0.066)**2<1] = (80,111,132)
        elif key=="buchsen":
            c[:] = (40,41,43)
            for x,y in ((0.26,0.62),(0.74,0.62),(0.5,0.29)):
                inside = (abs(u-x)<0.058)&(abs(v-y)<0.16)
                c[inside]=(20,20,20)
                b[inside]=-1
            a,r = np.where(b<-.5,0.24,1),0.6
        else:
            c[:],a,r = (23,25,28),0.57,0.64
        bump[ys,xs],ao[ys,xs],rough[ys,xs],metal[ys,xs] = b,a,r+noise*0.014,m
    _maps(folder,"kabel_teile",col,bump,ao,rough,metal)


def _jacket(folder,hd,bundle,rng):
    w,h = ((1024,512) if hd else (512,256)) if bundle else ((4096,256) if hd else (1024,64))
    v,u = (np.indices((h,w),dtype=np.float32)+0.5)/np.array([h,w])[:,None,None]
    noise = rng.standard_normal((h,w))
    if bundle:
        # 24 Bahnen, eine Teilung Versatz pro halbem Meter, periodische Vierergruppen.
        phase = v*24+4*u+0.16*np.sin(TAU*u*2)+0.08*np.sin(TAU*(v*4+u))
        t = phase%1
        arc = np.sqrt(np.maximum(0,1-(2*t-1)**2))
        ao = 0.44+0.56*arc
        line = np.array([242,224,251,232])[np.floor(phase).astype(int)%4]*(0.72+0.28*arc)
        b = arc*h/100 + noise*0.008
        name = "buendel_mantel"
    else:
        line = np.full((h,w),255.)
        if hd:
            line -= 180*_text(folder,"mantel",w,h,"CAT6A U/FTP 4×2×AWG26 leyoNET",round(h*2/(TAU*2.9)))
        else:
            line[31:33,438:586]=168
        ao = 1
        b = 0.029*np.sin(TAU*(v*22+0.09*np.cos(TAU*6*u)))+0.058*np.sin(TAU*(v*3+4*u))+noise*0.012
        name = "kabel_mantel"
    _maps(folder,name,np.repeat(line[:,:,None],3,axis=2),b,ao,np.clip(0.625+0.032*noise,0.55,0.7),0)


def materials(hd):
    folder = ROOT/"assets/build"/("hd" if hd else "out")/"kabel"
    folder.mkdir(exist_ok=True,parents=True)
    rng = np.random.default_rng(707)
    _atlas(folder,hd,rng)
    for bundle in (False,True):
        _jacket(folder,hd,bundle,rng)
    group = bpy.data.node_groups.new("glTF Material Output","ShaderNodeTree")
    group.interface.new_socket(name="Occlusion",in_out="INPUT",socket_type="NodeSocketFloat")
    for key in ("kabel_teile","kabel_mantel","buendel_mantel"):
        files = {t:folder/f"{key}_{t}.png" for t in ("color","normal","orm")}
        mat = retrofit.panel_material(key,files,(2048,2048) if hd else (1024,1024))
        mat.name = key
        mat["texset"] = {"source":"procedural G07","maps":"color+normal+orm"}
        nt = mat.node_tree
        node = nt.nodes.new("ShaderNodeGroup")
        node.node_tree = group
        sep = nt.nodes["Principled BSDF"].inputs["Roughness"].links[0].from_node
        nt.links.new(sep.outputs["Red"],node.inputs["Occlusion"])
    mat = bpy.data.materials.new("kabel_tuelle")
    mat.use_nodes = True
    bs = mat.node_tree.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value=(1,1,1,1)
    bs.inputs["Roughness"].default_value=0.43


class Part:
    """Profile in der xy-Ebene. z laeuft von der Kontaktseite zum Kabel."""
    def __init__(self,hd):
        self.hd = hd
        self.points,self.faces,self.uv = [],[],[]

    def face(self,pts,tile=None,uv=None):
        if uv is None:
            uv = [(0,1),(1,1),(1,0),(0,0)]
        if tile:
            i = TILES.index(tile)
            uv = [((i%4+0.018+0.964*u)/4,(i//4+0.018+0.964*v)/4) for u,v in uv]
        start = len(self.points)
        self.points.extend((x/1000,-z/1000,y/1000) for x,y,z in pts)
        self.faces.append(list(range(start,len(self.points))))
        self.uv.extend((u,1-v) for u,v in uv)

    def sweep(self,rings,tile=None,front=None,sides=None,caps=True,roll=False):
        n = len(rings[0])
        if caps:
            for ring,rev,col in ((rings[0],True,front or tile),(rings[-1],False,tile)):
                pts = ring[::-1] if rev else ring
                xx,yy,_ = zip(*pts)
                uv = [((x-min(xx))/(max(xx)-min(xx)),(max(yy)-y)/(max(yy)-min(yy))) for x,y,z in pts]
                self.face(pts,col,uv)
        for k,(a,b) in enumerate(zip(rings,rings[1:])):
            for i in range(n):
                j = (i+1)%n
                patch = sides.get((k,i),tile) if sides else tile
                uv = [(k/(len(rings)-1),i/n),(k/(len(rings)-1),(i+1)/n),
                      ((k+1)/(len(rings)-1),(i+1)/n),((k+1)/(len(rings)-1),i/n)] if roll else None
                self.face([a[i],a[j],b[j],b[i]],patch,uv)

    @staticmethod
    def rect(x,y,z,w,h,r=0):
        a,b=w/2,h/2
        corners = [(-a,-b),(a,-b),(a,b),(-a,b)]
        if r:
            corners = [(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)]
        return [(x+i,y+j,z) for i,j in corners]

    def box(self,x,y,z,end,w,h,tile=None,r=0,shift=0,front=None,sides=None):
        self.sweep([self.rect(x,y,z,w,h,r),self.rect(x,y+shift,end,w,h,r)],tile,front,sides)

    def body(self,x,y,z,end,w,h,tile,front=None,sides=None):
        # 0.5 mm breite Fasen am Steckerkopf und an den Laengskanten.
        rings = [self.rect(x,y,t,w-2*d,h-2*d,0.5-d*0.6)
                 for t,d in ((z,0.5),(z+0.5,0),(end-0.5,0),(end,0.5))]
        self.sweep(rings,tile,front,sides)

    @staticmethod
    def ring(x,y,z,r,n):
        return [(x+r*math.cos(i*TAU/n),y+r*math.sin(i*TAU/n),z) for i in range(n)]

    def boot(self,start,end,w,h):
        n = 16 if self.hd else 8
        # Die rechteckige Schulter geht ueber vier umlaufende Rillen in die Kabeltrompete ueber.
        rings = []
        for t in (0,0.15):
            ring = self.rect(0,0,start+t*(end-start),w,h,1.25)
            if n==16:
                ring = [p for i,a in enumerate(ring) for p in (a,tuple((u+v)/2 for u,v in zip(a,ring[(i+1)%8])))]
            rings.append(ring)
        profile = [(0.29,4.86)] if self.hd else []
        for j in range(4):
            if not self.hd and j==3:
                break
            t,r = 0.33+(0.146 if self.hd else 0.22)*j,4.76-(0.34 if self.hd else 0.5)*j
            profile.extend([(t,r-0.54),(t+0.046,r)])
            if self.hd:
                profile.extend([(t+0.061,r+0.04),(t+0.107,r-0.06)])
        profile.append((1,2.9))
        for t,r in profile:
            ring = self.ring(0,0,start+t*(end-start),r,n)
            rings.append(ring[5*n//8:]+ring[:5*n//8])
        self.sweep(rings,caps=False)
        self.face(rings[0][::-1],None,[(0,0)]*n)
        self.soft = len(self.faces)-1

    def finish(self,name,mat,parent=None):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points,[],self.faces)
        mesh.materials.append(bpy.data.materials[mat])
        uv = mesh.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv",np.asarray(self.uv,dtype=np.float32).ravel())
        mesh.update()
        if hasattr(self,"soft") or name.endswith("_muster"):
            # Nur die Umfangskanten glaetten. Die Querprofile der Rillen bleiben erkennbar.
            bm = bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-7)
            bm.normal_update()
            for f in bm.faces:
                f.smooth = f.index < getattr(self,"soft",len(bm.faces))
            for e in bm.edges:
                e.smooth = abs(e.verts[0].co.y-e.verts[1].co.y)>1e-7
            bm.to_mesh(mesh)
            bm.free()
            mesh.update()
        obj = bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        return obj


def _rj45(body,boot):
    # Breite 11.7, Hoehe 8.2. T568B-Faecher auf Ober- und Unterseite, Kanten als Lichtleiter.
    # Die Kontaktleiste liegt innerhalb der 8.2-mm-Huelle.
    d = 0.32 if body.hd else 0
    rings = [body.rect(0,d/2,0.2 if body.hd else 0,10.7,7.2-d,0.25),
             body.rect(0,d/2,0.7,11.7,8.2-d,0.5),
             body.rect(0,d/2,5.95,11.7,8.2-d,0.5),
             body.rect(0,0,19.7,11.7,8.2,0.5),
             body.rect(0,0,20.2,10.7,7.2,0.25)]
    body.sweep(rings,"klar","klar" if body.hd else "stirn",
               {(1,0):"gummi" if body.hd else "kontakte",(2,0):"adern",(2,4):"adern",
                (2,1):"rand",(2,3):"rand",(2,5):"rand",(2,7):"rand"})
    # Durchgehende Rastfeder ohne innere Stirnflaechen auf Hoehe der Buchsenrueckwand.
    body.sweep([body.rect(0,y,z,3.2,h) for z,y,h in
                ((2.6,4.52,0.84),(5.25,4.52,0.84),(19,6.84,0.78))],"feder")
    if body.hd:
        for i in range(8):
            x=(i-3.5)*1.02
            body.box(x,-3.9,0.42,5.7,0.55,0.40,"gold",0.09)
            body.box(x,-3.28,0,0.42,0.55,1.65,"gold")
        for sign in (-1,1):
            body.box(sign*5.86,0,10.6,19.8,0.2,6.2,"rand",0.08)
        body.box(0,5.53,7,8.3,4,0.75,"feder",0.22)
        for x in (-5.14,5.14):
            body.box(x,4.19,10.9,19.8,0.57,0.28,"rand")
    boot.boot(20.2,38,12.7,9.6)
    # Schutzhaube ueber dem freien Ende der Rastfeder.
    boot.sweep([boot.rect(0,y,z,w,h,0.44) for y,z,w,h in
                ((7.55,16.6,4.9,1.2),(7.0,20.2,6.3,4.8),(4.15,26,5,1.6))])


def _lc(body,boot):
    for x in (-3.125,3.125):
        n=20 if body.hd else 8
        body.sweep([body.ring(x,0,t,0.625,n) for t in (0,3)],"keramik")
        body.body(x,0,3,15,4.5,5.4,"aqua")
        body.box(x,2.98,5,15,2.3,0.56,"aqua",shift=1.4)
        if body.hd:
            body.box(x,0,13,17.7,5.65,6.2,"aqua",0.45)
            body.box(x,0,14.1,14.9,5.8,6.4,"feder",0.3)
    body.box(0,0,15 if not body.hd else 17.7,21,12.4,7.1,"aqua",0.5)
    body.box(0,4.69,14.7,20,9,0.9,"aqua",shift=-0.8)
    boot.boot(21,39,12.3,7.2)


def _power(body,boot,male):
    if male:
        for x,y in ((-3.6,-1.2),(3.6,-1.2),(0,2.0)):
            body.box(x,y,0 if not x else 1,8,1.3,3.1,"gold",0.25 if body.hd else 0)
    body.body(0,0,8 if male else 0,13,14.4,10.2,"gummi","gummi" if male else "buchsen")
    body.body(0,0,13,27,18,13.5,"schwarz",sides={(1,4):"stempel",(1,0):"stempel"})
    if body.hd:
        for i in range(4):
            for s in (-1,1):
                body.box(s*9,0,16+2*i,16.85+2*i,0.55,9,"gummi",0.2)
    boot.boot(27,44,11.5,10.5)


def _sfp(body,bail):
    body.body(0,0,0,11.5,12.2,7.3,"zink",sides={(1,4):"etikett"})
    for x in (-3.125,3.125):
        body.box(x,0,11.5,12,5.6,6.7,"gummi")
        body.box(x,0,12,12.2,4.6,5.6,"gummi")
        if body.hd:
            for y in (-2.94,2.94):
                body.box(x,y,12,12.5,5.2,0.35,"zink",0.1)
    for s in (-1,1):
        bail.box(6.39*s,0,4,13.5,0.52,1.25,None,0.16 if body.hd else 0,shift=-3.36)
    bail.box(0,-3.36,12.6,13.75,12.35,1.14,None,0.23 if body.hd else 0)


def _strap(p,r):
    # Offene Bandenden an verschiedenen Radien. Achse glTF +Y.
    n = 36 if p.hd else 9
    for i in range(n):
        def section(j):
            t = j/n
            a = t*TAU*1.12
            radius = r/math.cos(1.12*math.pi/n)+max(0,(t-0.78)*5.7)
            return [((radius+d)*math.cos(a),y,(radius+d)*math.sin(a))
                    for d,y in ((0,-5.5),(0,5.5),(0.46,5.5),(0.46,-5.5))]
        a,b = section(i),section(i+1)
        for j in range(4):
            p.face([a[j-1],b[j-1],b[j],a[j]],"klett")
        if i==0:
            p.face(a,"klett")
        if i==n-1:
            p.face(b[::-1],"klett")


def build(name,hd):
    base = Part(hd)
    if name.startswith("kabelbinder"):
        _strap(base,2.9 if name.endswith("_kabel") else 10)
        root = base.finish(name,"kabel_teile")
    elif name.endswith("_muster"):
        bundle = name.startswith("buendel")
        n = (24 if hd else 12) if bundle else (12 if hd else 6)
        base.sweep([base.ring(0,0,z,10 if bundle else 2.9,n) for z in (0,500)],caps=False,roll=True)
        root = base.finish(name,"buendel_mantel" if bundle else "kabel_mantel")

    else:
        boot = Part(hd)
        if name=="stecker_rj45":
            _rj45(base,boot)
        elif name=="stecker_lc":
            _lc(base,boot)
        elif name=="sfp_modul":
            _sfp(base,boot)
        else:
            _power(base,boot,name=="stecker_c14")
        root = bpy.data.objects.new(name,None)
        bpy.context.collection.objects.link(root)
        base.finish(name+"_koerper","kabel_teile",root)
        boot.finish(name+("_buegel" if name=="sfp_modul" else "_tuelle"),"kabel_tuelle",root)
    root["leyonet_kind"]="kabel"
    return root
