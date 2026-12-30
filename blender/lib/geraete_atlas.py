"""Gemeinsame Fronten in mm. Erzeugung mit System-Python und Pillow, keine fremden Texturen."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "assets/build/devices/G06"
ROWS = "switch coreswitch poeswitch server router firewall wlc patchpanel lwl isp kvm pdu ups".split()
SW = ROWS[:3]
COLOURS = dict(case="#25282b", edge="#545c65", black="#1a1c20", shade="#141516", zinc="#afb7bc",
               brushed="#79838b", gold="#d69a45", blue="#2671b1", green="#357c55", amber="#9a6823",
               orange="#e98131", aqua="#32aeb7", lens="#18313a", light="#d1d9dc", red="#a3342b")
S = 5
SIZE = 4096


# Ausschnitte in mm. Eine Quelle fuer Farbatlas und die separaten MASK-Quads.
VENTS = {
    **{k: ((-174,14,17,18), (172,22,84,34)) for k in SW},
    **{k: ((135,21,150,28),) for k in ("router","firewall","wlc")},
    "isp": ((154,21,113,28),),
    "server": ((193,22,42,36),),
    "ups": ((-151,44,121,77), (157,44,107,77)),
}


def bottom(key):
    return ROWS.index(key)*54 + (99 if key == "ups" else 50)


def tile(name):
    return 530 + 54*(list(COLOURS).index(name)%5), 40 + 60*(list(COLOURS).index(name)//5)


def create():
    import random
    from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
    DEST.mkdir(parents=True, exist_ok=True)
    base = Image.new("RGBA", (SIZE, SIZE), COLOURS["case"])
    draw = ImageDraw.Draw(base)
    orm = Image.new("RGB", base.size, (255,137,0))
    masks = ImageDraw.Draw(orm)
    relief = Image.new("L", base.size, 128)
    bump = ImageDraw.Draw(relief)
    ink = "#e4eaee"

    def rect(x,z,w,h,c,ao=255,rough=135,metal=0,height=128):
        bounds = (round((250+x-w/2)*S),round((b-z-h/2)*S),round((250+x+w/2)*S),round((b-z+h/2)*S))
        draw.rectangle(bounds,fill=c)
        masks.rectangle(bounds,fill=(ao,rough,metal))
        bump.rectangle(bounds,fill=height)

    def label(x,z,text,size=4.5,c=ink):
        font = ImageFont.truetype(str(ROOT/"assets/src/fonts/CourierPrime-Bold.ttf"), round(size*S))
        pos = ((250+x)*S,(b-z)*S)
        draw.text(pos,text,fill=c,font=font,anchor="mm",stroke_width=int(size>=4))
        masks.text(pos,text,fill=(252,152,0),font=font,anchor="mm")

    def vent(x,z,w,h,honey=False):
        rect(x,z,w,h,"#303338",214,149,27,115)
        for j in range(int((h-2)/3.6)):
            for i in range(int((w-3)/4.2)):
                u = S*(250+x-w/2+3.1+4.2*i+2.1*(j%2))
                v = S*(b-z-h/2+3.2+3.6*j)
                for d,r,col in [(draw,1.73,"#55585a"),(draw,1.49,(0,0,0,0)),
                                (masks,1.77,(110,169,30)),(bump,1.58,59)]:
                    if honey:
                        d.regular_polygon((u,v,S*r),6,fill=col)
                    else:
                        d.ellipse((u-r*S,v-r*S,u+r*S,v+r*S),fill=col)

    for key in ROWS:
        b = bottom(key)
        if key in SW:
            accent = dict(switch="#56b5c9",coreswitch="#6595e7",poeswitch="#efb235")[key]
            label(-183,38,"leyoNET",6.3)
            label(-181,31,dict(switch="SW-24",coreswitch="CORE 2X",poeswitch="PoE+ 24")[key],4.5,accent)
            for j,t in enumerate(("PWR","SYS","FAN","PoE" if key=="poeswitch" else "AUX")):
                label(-210,28.9-j*6.2,t,3.6)
            label(-196,20,"CONSOLE",3.8)
            for i in range(12):
                x = -152.75+14.5*i+8*(i//6)
                for j,z in enumerate((37.7,2.5)):
                    label(x,z,str(2*i+j+1),4.6 if not j else 3.9)
            for x in (-116.5,-21.5):
                rect(x,41.4,86,0.65,accent)
            for i in range(4):
                label(33.5+40.5*(i//2),29-18*(i%2),str(25+i),4)
            label(54,40,"SFP+ 25-28",4.5)
            label(100,32,"MGMT",4.6)
            label(117,10,"MODE",3.5)
            if key=="coreswitch":
                label(98,6,"PSU 1 + 2",4,accent)
                rect(87,39,26,1.5,accent)
        elif key in ("router","firewall","wlc","isp"):
            a,model,names = dict(router=("#3086d8","RT 400","eth0 eth1 eth2 eth3"),
                firewall=("#d63e39","FW 400","WAN LAN DMZ OPT1"), wlc=("#40b879","WLC 400","MGMT P2 P3 P4"),
                isp=("#3abfbc","ONT 4","LAN1 LAN2"))[key]
            rect(0,40,431,1.6,a)
            isp = key=="isp"
            x = -68 if isp else -133
            label(x,28,"leyoNET",8)
            label(x,17,model,5.6,a)
            if isp:
                for i,t in enumerate(("PWR","PON","LOS","INET")):
                    label(-168+i*12,24,t,4)
                label(-195,6,"SC/APC",3.8)
            else:
                label(-203,36,"CONSOLE",4.2)
                for i,t in enumerate(("PWR","SYS")):
                    label(-185,31-i*7,t,4)
            for i,t in enumerate(names.split()):
                x = (10 if isp else -70)+20*i
                label(x,29,t,5)
                rect(x,6,14,0.65,a)
        elif key in ("patchpanel","lwl"):
            fiber = key=="lwl"
            for i in range(12 if fiber else 24):
                x = -141.5+23*i+30*(i//6) if fiber else -201.75+16.5*i+8*(i//6)
                rect(x,35,22 if fiber else 16,10.5,"#c8d0d0",250,65)
                rect(x,39,21 if fiber else 15,0.5,"#e9eff0")
                label(x,35,str(i+1).zfill(2),6.5,"#182028")
            if fiber:
                label(-184,22,"LC / 12",6)
                label(184,22,"OS2",6)
        elif key=="server":
            label(156,36,"SV 210",5)
            label(-198,36,"leyoNET",5)
            label(-190,12,"ID",4)
            label(156,6,"SERVICE",4)
        elif key=="ups":
            label(-35,26,"leyoNET",9)
            label(54,25,"UPS 2200",6)
            for i,t in enumerate(("LINE","BATT","FAULT")):
                label(52+15*i,73,t,4)
        elif key=="kvm":
            label(-143,29,"leyoNET",8)
            label(-143,17,"KVM / 16",5)
            label(160,23,"POWER",4)
            label(0,28,"PULL",5.5)
        elif key=="pdu":
            label(-159,37,"CURRENT / A",4)
            for i in range(8):
                label(-100+i*42,38,str(i+1).zfill(2),5)
            rect(45,4,327,1,"#df913c")
        for field in VENTS.get(key, ()):
            vent(*field, honey=key in ("server", "ups"))
        # Eine schwach polierte Griffspur pro Blende. Nur die Rauheit variiert.
        x,z = {"server":(-201,22),"kvm":(0,17),"pdu":(-198,22),"ups":(53,48),
               "patchpanel":(-199,19),"lwl":(111,17),"isp":(29,14)}.get(key,(-154,19) if key in SW else (-66,23))
        for j in range(9):
            u,v = (250+x+j*0.31)*S,(b-z+j*0.14)*S
            masks.arc((u-58,v-36,u+58,v+36),172,280,fill=(243,106+j,0),width=2)
    for name,c in COLOURS.items():
        x,b = tile(name)
        metal = name in ("zinc","brushed","gold")
        rect(x-250,0,48,48,c,130 if name=="shade" else 255,93 if metal else 137,255 if metal else 0)
    b = 251
    rect(310,0,48,38,"#151719",98)
    for i in range(8):
        rect(296+4*i,0,1.8,22,"#c18e42",178,90,190,188)
    b = 316
    vent(390,0,170,44,True)
    b = 390
    for i in range(8):
        label(300+22*i,0,str(i+1).zfill(2),7)
    # Analytische AO an Vertiefungen, fein variierende Rauheit und Lackstruktur.
    rnd = random.Random(6)
    noise = Image.frombytes("L",(2048,2048),rnd.randbytes(2048**2))
    half = noise.size
    r,g,m = orm.resize(half).split()
    g = ImageChops.add(g,noise.point(lambda v:v//14),offset=-9)
    h = relief.resize(half).filter(ImageFilter.GaussianBlur(0.55))
    def slope(dx,dy):
        grad = ImageChops.subtract(ImageChops.offset(h,dx,dy),ImageChops.offset(h,-dx,-dy),offset=128)
        return ImageChops.add(grad,ImageChops.offset(noise,dx,dy).point(lambda v:v//32),offset=-4)
    Image.merge("RGB",(slope(1,0),slope(0,-1),Image.new("L",half,253))).save(DEST/"front_normal.png")
    Image.merge("RGB",(r,g,m)).save(DEST/"front_orm.png")
    base.save(DEST/"front_color.png")


if __name__ == "__main__":
    create()
