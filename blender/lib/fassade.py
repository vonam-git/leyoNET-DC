"""G03: gemeinsame hinterlueftete Aussenhaut im Tageslicht-Mesh outside_paving.
Achsen, Ausschnitte und Schwellen folgen den Innenraeumen (auch bei spaetem Laden).
"""
import math
import random
from pathlib import Path

import numpy as np

from . import rz_finish, textures, uvtools

# Ein Atlas, eine weitere Primitive. Streifen entlang U wiederholbar.
SLATE, CLAY, BASE, DARK, ZINC, LIGHT, GRASS, GRIT = range(8)
PALETTE = [(91, 99, 103), (157, 87, 65), (150, 147, 140), (48, 54, 58),
           (126, 135, 139), (232, 229, 211), (83, 104, 48), (119, 113, 102)]


def surfaces(hd):
    n = 2048 if hd else 1024
    root = textures.OUT / f"bau_{n}"
    root.mkdir(parents=True, exist_ok=True)
    for name in ("facade", "outside_paving"):
        paths = {key: root / f"{name}_{suffix}.png"
                 for key, suffix in (("BaseColor", "color"), ("NormalGL", "normal"), ("ORM", "orm"))}
        textures.SETS[name].update(procedural=paths, size=n, tile=2.4)
        if all(p.exists() and p.stat().st_mtime >= Path(__file__).stat().st_mtime for p in paths.values()):
            continue
        t = (np.arange(n, dtype=np.float32)+0.5)/n
        x, y = t[None, :], t[:, None]
        grain = rz_finish._noise(n, n, 703)
        cloud = rz_finish._noise(n, 17, 83)
        pores = rz_finish._noise(n, 144, 15)
        h = 0.0001*grain + 0.00014*pores
        rough = 0.79 + 0.036*cloud + 0.036*grain
        if name == "outside_paving":
            # Halbverband, gesandete Fugen und beidseitig gebrochene Kanten.
            row = np.floor(y*8)
            u = x*4 + row*0.5
            d = np.minimum(abs((u+0.5)%1-0.5)*0.6, abs((y*8+0.5)%1-0.5)*0.3)
            joint = np.clip((0.005-d)/0.003, 0, 1)
            lot = np.sin((np.floor(u)%4)*13.6+row*11.5)
            tone = 165 + 6*lot + 6*grain + 4*cloud + 3*pores - joint*(87+9*pores)
            rgb = tone[:, :, None]*np.array([1.025, 1, 0.954], np.float32)
            h -= joint*0.003
            rough += joint*0.075
        else:
            band = (y*8).astype(int)
            v = (y*8)%1
            rgb = np.array(PALETTE, np.float32)[band]
            # Kontakt unter der Abdeckung und Spritzwasser am Betonfuss.
            value = 1 + 0.038*grain + 0.022*cloud + 0.021*pores
            value -= (band < 2)*0.50*np.exp(-(1-v)*18)
            value -= (band == BASE)*np.clip(0.38-v+0.095*pores+0.06*cloud, 0, 0.5)
            value += (band == GRIT)*0.18*pores
            rgb = rgb*value[:, :, None]
            rough -= (band == ZINC)*0.39 + (band == DARK)*0.32
            h *= np.where(band == GRIT, 9, 0.45)
        rz_finish._write(paths, np.clip(rgb, 20, 240)/255, h, np.clip(rough, 0.1, 1), 2.4)


def finish(mb):
    # Die temporaeren Materialnummern markieren Atlasstreifen, auch nach remove_doubles.
    tags = mb.mats.copy()
    mb.mats[:] = ["outside_paving" if m == "outside_paving" else "facade" for m in tags]
    obj = mb.finish("room")
    me = obj.data
    uv = uvtools.box_project(obj).data
    for f in me.polygons:
        band = tags[f.material_index]
        if band == "outside_paving":
            for i in f.loop_indices:
                uv[i].uv.y -= 6.12
            continue
        f.material_index = 1
        lo, hi = [op(uv[i].uv.y for i in f.loop_indices) for op in (min, max)]
        for i in f.loop_indices:
            p = uv[i].uv
            v = (p.y-lo)/max(hi-lo, 1e-6)
            if band == GRIT and hi-lo < 0.5:
                v = (p.y-lo)/0.55
            if band in (SLATE, CLAY):
                v = min(1, max(0, (p.y-0.3)/2.77))
            p.y = (band+0.035+0.93*v)*0.3
    while len(me.materials) > 2:
        me.materials.pop(index=len(me.materials)-1)
    return obj


def elevation(mb, side, c, lo, hi, windows=(), accent=False, high=False, pipes=()):
    """c ist die fertige Fassadenflucht. Positive Tiefe zeigt nach draussen."""
    s = 1 if side in "SE" else -1
    along_x = side in "NS"
    out = (0, s, 0) if along_x else (s, 0, 0)
    def pt(a, d, z):
        return (a, c+s*d, z) if along_x else (c+s*d, a, z)
    def box(a, b, d, e, z, t, mat):
        x, y, _ = pt(a, d, z)
        X, Y, _ = pt(b, e, t)
        mb.box(x, X, y, Y, z, t, mat)
    def face(a, b, z, t, d, mat):
        if b-a > 0.0001 and t-z > 0.0001:
            mb._face([pt(a,d,z), pt(b,d,z), pt(b,d,t), pt(a,d,t)], out, mb._mi(mat))
    top = 3.38 if high else 3.10
    # Grossformatige Tafeln auf dunkler Fugenebene, schlanke vertikale Schattenfugen.
    def panels(a, b, z, t):
        if b-a < 0.001 or t <= z:
            return
        face(a, b, z, t, -0.012, DARK)
        if z < 0.30:
            face(a, b, z, 0.298, -0.006, BASE)
        z = max(z, 0.31)
        count = max(1, round((b-a)/0.72))
        for k in range(count):
            l = a + (b-a)*k/count
            r = a + (b-a)*(k+1)/count
            face(l+0.005, r-0.005, z, t, 0, CLAY if accent else SLATE)
            if r-l > 0.36:
                for u in (l+0.035, r-0.035):
                    for h in (z+0.055, t-0.055):
                        face(u-0.004, u+0.004, h-0.004, h+0.004, 0.002, ZINC)
    prev = lo
    for a, b, z, t, kind in sorted(windows):
        panels(prev, a, 0, top-0.056)
        panels(a, b, t, top-0.056)
        if z:
            panels(a, b, 0, z)
            # Gefalztes Alu, 8 mm Gefaelle nach aussen.
            mb._face([pt(a,-0.157,z+0.014), pt(b,-0.157,z+0.014),
                      pt(b,0.033,z+0.006), pt(a,0.033,z+0.006)], (0,0,1), mb._mi(ZINC))
            box(a, b, 0.030, 0.034, z-0.024, z+0.006, ZINC)
        for u, v in ((a-0.018,a), (b,b+0.018)):
            box(u, v, -0.098, 0.014, z, t, DARK)
        box(a, b, -0.098, 0.014, t, t+0.018, DARK)
        prev = b
    panels(prev, hi, 0, top-0.056)
    box(lo, hi, -0.17, 0.042, top-0.056, top, DARK)
    box(lo, hi, -0.18, 0.050, top, top+0.012, ZINC)
    box(lo, hi, 0.044, 0.050, top-0.023, top, ZINC)
    # Kiesbett mit einzelnen freiliegenden Steinen.
    rng = random.Random(round(100*c))
    def gravel(a, b):
        if b <= a:
            return
        face(a,b,0,0.018,0.30,BASE)
        mb._face([pt(a,0,0.017),pt(b,0,0.017),pt(b,0.30,0.017),pt(a,0.30,0.017)], (0,0,1), mb._mi(GRIT))
        for _ in range(int((b-a)*18)):
            u, v = rng.uniform(a+0.03,b-0.03), rng.uniform(0.04,0.26)
            r = rng.uniform(0.012,0.027)
            corners = [pt(u+r*math.cos(k*math.pi/2), v+r*0.72*math.sin(k*math.pi/2), 0.017) for k in range(4)]
            mat = rng.choice((BASE,GRIT,DARK))
            for k in range(4):
                mb._face([corners[k-1],corners[k],pt(u+0.003,v,0.017+r*0.6)], (0,0,1), mb._mi(mat))
    start = lo
    for a,b,_,_,kind in windows:
        if kind == "entrance":
            gravel(start,a-0.38)
            start = b+0.38
    gravel(start,hi)
    for a in pipes:
        for z,t,r in [(0.02,top-0.056,0.048), (0.08,0.34,0.057), (1.25,1.28,0.053), (2.63,2.66,0.053)]:
            for k in range(12):
                def xy(j):
                    angle = j*math.pi/6
                    return a+r*math.cos(angle), 0.073+r*math.sin(angle)
                u,v = xy(k)
                w,q = xy(k+1)
                normal = (u-a,s*(v-0.073),0) if along_x else (s*(v-0.073),u-a,0)
                mb._face([pt(u,v,z),pt(w,q,z),pt(w,q,t),pt(u,v,t)], normal, mb._mi(ZINC if r < 0.05 else DARK))


def entrance(mb):
    # Ostseite, Tuerachse y=-1.2. Keine Stuetzen im Laufbereich.
    mb.box(16.90,18.10,-2.58,0.18,2.52,2.62,DARK)
    mb.box(16.89,18.11,-2.59,0.19,2.62,2.643,ZINC)
    mb.box(16.98,18.02,-2.51,0.11,2.50,2.519,CLAY)
    mb.box(17.29,17.38,-2.03,-0.37,2.489,2.50,LIGHT)
    mb.box(16.805,18.25,-2.27,-0.13,-0.019,0.001,"outside_paving")
    mb.box(16.91,17.79,-2.04,-0.36,0.002,0.013,DARK)
    for i in range(24):
        x = 16.925+i*0.036
        mb.box(x,x+0.009,-2.015,-0.385,0.013,0.015,GRIT)
    for y in (-2.31,-0.09):
        mb.box(16.9,16.97,y-0.06,y+0.06,1.62,1.92,DARK)
        mb.box(16.97,16.974,y-0.049,y+0.049,1.66,1.88,LIGHT)
    # Emaillierte Hausnummer 12 am Eingang.
    mb.box(16.90,16.92,0.17,0.61,1.48,1.85,DARK)
    for a,b,z,h in [(0.26,0.29,1.55,1.78),(0.23,0.26,1.75,1.78),
                    (0.35,0.53,1.75,1.78),(0.50,0.53,1.66,1.75),
                    (0.35,0.53,1.64,1.67),(0.35,0.38,1.55,1.64),(0.35,0.53,1.55,1.58)]:
        mb.box(16.92,16.925,a,b,z,h,LIGHT)


def build(mb, hd):
    from . import office_ext as east, office_v1 as west
    surfaces(hd)
    def openings(side, keys):
        return [w[1:] for k in keys for w in east.WINDOWS.get(k, []) if w[0] == side] + [
            (a,b,*west.WIN_Z,"win") for k in keys if k in west.WINDOWS and west.WINDOWS[k][0] == side
            for a,b in west.WINDOWS[k][1]]
    # Umlaufende Kontur, 100 mm Unterkonstruktion vor den 200-mm-Waenden.
    elevation(mb,"S",0.1,-4.7,-0.30,pipes=(-4.42,))
    elevation(mb,"W",-4.7,-5.7,0.10,openings("W","K"))
    elevation(mb,"N",-5.7,-4.7,-0.30)
    elevation(mb,"W",-0.30,-8.7,-5.7)
    elevation(mb,"N",-8.7,-0.30,13.70,openings("N","BSC"),pipes=(0.02,8.12))
    elevation(mb,"E",13.70,-8.7,-6.3)
    elevation(mb,"N",-6.3,13.70,16.90,openings("N","E"),accent=True)
    elevation(mb,"E",16.90,-6.3,4.3,openings("E","EGL"),accent=True,pipes=(-5.95,3.97))
    elevation(mb,"S",4.3,12.9,16.90,openings("S","L"),pipes=(16.54,))
    elevation(mb,"W",12.9,2.9,4.3)
    elevation(mb,"S",2.9,8.30,12.90,openings("S","D"))
    elevation(mb,"E",8.30,2.9,6.24,high=True,pipes=(5.86,))
    elevation(mb,"W",-0.30,0.10,6.24,high=True,pipes=(5.86,))
    # Rahmen um die Glasfront. Die Scheiben und die Pfosten bleiben frei.
    for a,b in [(-0.30,0),(8,8.30)]:
        mb.box(a,b,6.205,6.24,0.019,3.32,SLATE)
        mb.box(a,b,6.241,6.25,0.02,0.30,BASE)
    for a,b in [(-0.30,-0.283),(8.283,8.30)]:
        mb.box(a,b,6.15,6.25,0.02,3.324,DARK)
    for a,b in [(-0.022,-0.004),(8.004,8.022)]:
        mb.box(a,b,6.002,6.245,0.02,3.02,DARK)
    mb.box(-0.30,8.30,6.14,6.24,3.01,3.32,SLATE)
    for i in range(1,8):
        mb.box(i-0.004,i+0.004,6.241,6.244,3.012,3.32,DARK)
    mb.box(0,8,6.123,6.24,2.955,3.01,DARK)
    mb.box(-0.30,8.30,6.242,6.29,3.32,3.38,DARK)
    mb.box(-0.30,8.30,6.07,6.30,3.38,3.392,ZINC)
    mb.box(0,8,6.125,6.225,0.004,0.075,DARK)
    for x in (-0.23,8.03):
        mb.box(x,x+0.2,6.25,6.30,2.02,2.13,DARK)
        mb.box(x+0.012,x+0.188,6.301,6.305,2.028,2.066,LIGHT)
    for x,X,y,Y,z in [(-4.7,-0.3,-5.7,0.1,3.02),(-0.3,13.7,-8.7,-0.2,3.02),
                       (13.7,16.9,-6.3,-0.2,3.02),(8.3,12.9,-0.2,2.9,3.02),
                       (12.9,16.9,-0.2,4.3,3.02),(-0.3,8.3,-0.2,6.205,3.30)]:
        mb.box(x,X,y,Y,z-0.016,z,DARK,skip=("-x","+x","-y","+y","-z"))
    mb.box(-0.30,8.30,-0.2,-0.19,3.02,3.38,DARK)
    entrance(mb)
    rng = random.Random(300)
    for a,b in ((-6.0,4.23),(6.17,14.0)):
        mb.box(a,b,11.91,12,-0.019,0.007,BASE)
        for _ in range(int((b-a)*10)):
            x = rng.uniform(a,b)
            for k in range(7):
                y = rng.uniform(12,12.055)
                u = x+rng.uniform(-0.045,0.045)
                tip = (u+rng.uniform(-0.06,0.06), y+rng.uniform(-0.095,0.045), rng.uniform(0.045,0.14))
                mb._face([(u-0.006,y,-0.018),(u+0.006,y,-0.018),tip], (0,1,0), mb._mi(GRASS))
    for x in (-6.0,13.91):
        mb.box(x,x+0.09,4.32 if x > 0 else -0.4,11.91,-0.019,0.007,BASE)
    return finish(mb)
