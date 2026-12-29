"""G02. Oberflaechen im Serverraum. Masse nach docs/grafik/auftraege/G02.
Die HD-Stufe nutzt dasselbe Raster und separate, hoeher aufgeloeste Dateien.
"""
from pathlib import Path

import bpy
import numpy as np

from . import textures


def _source(asset, channel, n):
    img = bpy.data.images.load(str(textures._map(asset, channel)), check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    if img.size[0] != n:
        img.scale(n, n)
    a = np.empty((n, n, 4), dtype=np.float32)
    img.pixels.foreach_get(a.ravel())
    bpy.data.images.remove(img)
    return a[:, :, :3]


def _save(path, rgb, alpha=None):
    n = len(rgb)
    image = bpy.data.images.new(path.stem, n, n, alpha=alpha is not None)
    image.colorspace_settings.name = "Non-Color"
    image.alpha_mode = "CHANNEL_PACKED"
    data = np.ones((n, n, 4), np.float32)
    data[:, :, :3] = np.clip(rgb, 0, 1)
    if alpha is not None:
        data[:, :, 3] = alpha
    image.pixels.foreach_set(data.ravel())
    image.file_format = "PNG"
    image.save(filepath=str(path))
    bpy.data.images.remove(image)


def _noise(n, k, seed):
    """Periodisch, Korrelationslaenge 1/k der Texturbreite."""
    a = np.random.default_rng(seed).standard_normal((k, k), dtype=np.float32)
    x = np.arange(n, dtype=np.float32) * (k / n)
    i = x.astype(int)
    t = x - i.astype(np.float32)
    t = t * t * (3 - 2*t)
    for _ in range(2):
        a = (a[:, i] * (1-t) + a[:, (i+1) % k] * t).T
    return a


def _write(paths, rgb, relief, rough, metres, alpha=None):
    # Zentrale Differenz der Hoehe in Metern, Blender-Bildzeilen von unten nach oben.
    n = len(relief)
    x, y = [(np.roll(relief, 1, axis) - np.roll(relief, -1, axis)) * (n / (2*metres))
            for axis in (1, 0)]
    f = 0.5 / np.sqrt(1 + x*x + y*y)
    _save(paths["BaseColor"], rgb, alpha)
    _save(paths["NormalGL"], np.stack((0.5 + x*f, 0.5 + y*f, 0.5 + f), 2))
    _save(paths["ORM"], np.stack((np.ones_like(rough), rough, np.zeros_like(rough)), 2))


def _wall(paths, n):
    # 2 x 2 Schaltafeln, 1.2 m Kantenlaenge. Anker mit grauem Verschluss und Schattenring.
    t = (np.arange(n, dtype=np.float32) + 0.5) * (2.4/n)
    x, y = t[None, :], t[:, None]
    seam = np.exp(-(np.minimum(abs((x+0.6) % 1.2-0.6), abs((y+0.6) % 1.2-0.6))/0.003)**2)
    r = np.hypot(x % 0.6 - 0.3, y % 0.6 - 0.3)
    ring = np.exp(-((r-0.013)/0.0025)**2)
    plug = np.clip((0.014-r)*500, 0, 1)
    base = _source("Concrete030", "Color", n).mean(2)
    grain = (base - base.mean()) / max(base.std(), 0.01)
    tone = 146 + 8*grain + 4*_noise(n, 5, 872) - 41*seam - 48*ring - 19*plug
    color = tone[:, :, None] * np.array([0.99, 1, 1.01], np.float32) / 255
    height = 0.00024*grain - 0.0018*seam - 0.003*ring - 0.002*plug
    _write(paths, color, height, np.clip(0.83 + 0.04*grain + 0.06*plug, 0.7, 0.96), 2.4)


def _floor(paths, n, worn, vent, geometry):
    # Vier HPL-Chargen in einer Kachel. Der UV-Ursprung bestimmt die Charge.
    t = (np.arange(n, dtype=np.float32)+0.5) * (1.2/n)
    x, y = t[None, :], t[:, None]
    rim = np.maximum(abs(x % 0.6 - 0.3), abs(y % 0.6 - 0.3))
    edge = np.clip((rim-0.294)/0.003, 0, 1)
    shadow = np.exp((rim-0.3)/0.006)
    grain = _noise(n, n, 91)
    fine = _noise(n, n//2, 42)
    lot = np.where(x < 0.6, -0.018, 0.018) + np.where(y < 0.6, -0.009, 0.009)
    tone = (187 if not vent else 176) * (1+lot) + 3*grain + 5*fine + 2*_noise(n, 11, 19)
    tone -= 52*edge + 61*shadow
    relief = 0.000024*grain + 0.00005*fine - 0.0012*edge
    rough = 0.49 + 0.025*fine + 0.025*_noise(n, 9, 90) + 0.13*edge
    alpha = None
    if worn:
        scuff = textures._gray_sized(textures._map("SurfaceImperfections015", "Opacity"), n)
        rough -= 0.14*scuff
        tone -= 4*scuff
    if vent:
        # Jede Oeffnung 32 x 14 mm, Teilung 50 mm. HD bildet die Fase im Mesh.
        dx, dy = abs(x % 0.05 - 0.025), abs(y % 0.05 - 0.025)
        dist = np.maximum(dx-0.016, dy-0.007)
        tone -= 58*np.exp(-(dist/0.0028)**2) + 82*np.clip(-dist/0.002, 0, 1)
        if not geometry:
            alpha = np.clip(0.5 + dist*(n/1.2), 0, 1)
            relief -= 0.0018*np.clip(1-dist/0.0025, 0, 1)
    color = tone[:, :, None] * np.array([0.975, 0.992, 1.0], np.float32) / 255
    _write(paths, color, relief, np.clip(rough, 0.32, 0.75), 1.2, alpha)


def _paving(paths, n):
    # Vier Wiederholungen der CC0-Vorlage mit einer durchgehenden Verwitterungsebene.
    def field(kind):
        return np.tile(_source("PavingStones070", kind, n//2), (2, 2, 1))
    color = field("Color")
    height = field("Displacement")[:, :, 0]
    rough = field("Roughness")[:, :, 0]
    low = np.percentile(height, 19)
    grout = np.clip((low + 0.05-height)*7, 0, 1)
    t = (np.arange(n, dtype=np.float32) + 0.5) / n
    # Terrasse 5.88 m tief. Bewuchs vor allem an den beiden Aussenkanten.
    edge = np.exp(-np.minimum(t, 1-t)[:, None]*14)
    cloud = _noise(n, 7, 42)
    sand = grout * (0.35 + 0.1*_noise(n, 150, 82))
    moss = grout * np.clip(0.1 + 0.25*cloud + edge + 0.11*_noise(n, 90, 2), 0, 1)
    color *= (0.93 + 0.10*cloud + 0.04*_noise(n, 15, 210))[:, :, None]
    for mask, tint in ((sand, (0.62, 0.54, 0.40)), (moss, (0.23, 0.29, 0.14))):
        color += mask[:, :, None] * (np.array(tint, np.float32)-color)
    relief = height*0.018 + sand*0.002 + moss*0.004
    _write(paths, color, relief, np.clip(rough*0.75 + 0.16 + sand*0.17 + moss*0.12, 0.45, 0.98), 5.88)


def install(hd=False, paving=True):
    base_size = 2048 if hd else 1024
    root = textures.OUT / f"rz_{base_size}"
    root.mkdir(exist_ok=True, parents=True)
    for name, size in (("chair_mesh", 0.08), ("wall_concrete", 2.4), ("outside_paving", 5.88),
                       ("floor_tile_hpl", 1.2), ("floor_tile_hpl_worn", 1.2),
                       ("floor_tile_perforated", 1.2)):
        if name == "outside_paving" and not paving:
            continue
        n = 512 if name == "chair_mesh" else base_size
        paths = {key: root / f"{name}_{suffix}.png"
                 for key, suffix in (("BaseColor", "color"), ("NormalGL", "normal"), ("ORM", "orm"))}
        if not all(p.exists() and p.stat().st_mtime >= Path(__file__).stat().st_mtime for p in paths.values()):
            if name == "chair_mesh":
                _net(paths)
            elif name == "wall_concrete":
                _wall(paths, n)
            elif name == "outside_paving":
                _paving(paths, n)
            else:
                _floor(paths, n, name.endswith("worn"), name.endswith("perforated"), hd)
        textures.SETS[name].update(procedural=paths, size=n, tile=size)
    textures.SETS["floor_tile_perforated"].update(opacity=not hd, packed_alpha=not hd)
    textures.SETS["chair_mesh"].update(opacity=True, packed_alpha=True)
    textures.SETS["tile_edge_pvc"].update(color=(0.105, 0.112, 0.12), rough=0.63)


def vent_plate(mb, xa, xb, ya, yb, z):
    """HD: 12 x 12 durchbrochene Zellen mit einer 1.8 mm breiten gepressten Lippe."""
    mi = mb._mi("floor_tile_perforated")
    for i in range(12):
        for j in range(12):
            x, y = xa + 0.024 + i*0.05, ya + 0.024 + j*0.05
            def ring(w, h, level):
                return [(min(xb, max(xa, x+sx*w)), min(yb, max(ya, y+sy*h)), level)
                        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            outer = ring(0.025, 0.025, z)
            edge = ring(0.0178, 0.0088, z)
            hole = ring(0.016, 0.007, z-0.0015)
            for a, b in ((outer, edge), (edge, hole)):
                for k in range(4):
                    mb._face((a[k-1], a[k], b[k], b[k-1]), (0, 0, 1), mi)


def aisle_light(name, x0, x1, y, ceiling):
    """G02: 4000 K, angenommener Weissabgleich 4500 K. Richtwirkung durch Opaloptik."""
    from .devices import MeshBuilder
    mb = MeshBuilder(name)
    mb.box(x0, x1, y-0.053, y+0.053, ceiling-0.045, ceiling, "brushed_steel")
    mb.box(x0+0.012, x1-0.012, y-0.041, y+0.041, ceiling-0.052, ceiling-0.045,
           "led_diffuser_4000", skip=("+z",))
    for x in (x0, x1-0.012):
        mb.box(x, x+0.012, y-0.052, y+0.052, ceiling-0.052, ceiling-0.045, "tile_edge_pvc")
    # Die Lichtquelle sitzt direkt unter dem Diffusor. Nur der Bake nimmt sie auf.
    data = bpy.data.lights.new(name+"_optik", "AREA")
    data.shape = "RECTANGLE"
    data.size, data.size_y = x1-x0-0.024, 0.082
    data.color = (1.0, 0.921, 0.803)
    data.energy = (x1-x0) * 2.6
    data.spread = 1.05
    light = bpy.data.objects.new(data.name, data)
    bpy.context.scene.collection.objects.link(light)
    light.location = ((x0+x1)/2, y, ceiling-0.053)
    return mb.finish("room")


def _net(paths):
    """Dunkles Gewebe mit offener Masche statt opaker Rueckenplatte."""
    n = 512
    t = (np.arange(n, dtype=np.float32)+0.5) / n
    u, v = t[None, :], t[:, None]
    a = np.cos(2*np.pi*(u*16 + v*4))
    b = np.cos(2*np.pi*v*28)
    strands = np.maximum(a, b)
    mask = np.clip((strands-0.44)*6 + 0.5, 0, 1)
    tone = 51 + 10*strands + 4*_noise(n, n, 9)
    _write(paths, tone[:, :, None]*np.array([0.95, 1, 1.07], np.float32)/255,
           0.00027*strands, 0.76+0.04*b+0.025*a, 0.08, mask)


def contact_lightmap(rgb, objs, desk, w, d):
    """Weiche Nahverschattung an festen Bauteilen in linearem Licht.

    UV1 liegt im Raum-Atlas. Nur die grossen, ebenen Rechtecke belegen,
    keine benachbarten Inseln. Bewegliche Schraenke bleiben bei kontakt.js.
    """
    n = len(rgb)
    for o in objs:
        floor = o.name == "floor_tiles"
        if not floor and not o.name.startswith("wall_"):
            continue
        me = o.data
        uv = me.uv_layers["Lightmap"].data
        for face in me.polygons:
            if face.loop_total != 4 or face.area < 0.025:
                continue
            if floor and face.normal.z < 0.99:
                continue
            if not floor and abs(face.normal.z) > 0.01:
                continue
            loops = list(face.loop_indices)
            p = np.array([o.matrix_world @ me.vertices[me.loops[i].vertex_index].co for i in loops])
            q = np.array([uv[i].uv for i in loops])*n
            if np.linalg.norm(q[0]+q[2]-q[1]-q[3]) > 0.05:
                continue
            lo = np.maximum(0, np.ceil(q.min(0)-0.5).astype(int))
            hi = np.minimum(n, np.floor(q.max(0)+0.5).astype(int))
            if np.any(hi <= lo):
                continue
            # pack_islands kann die Achsen drehen oder spiegeln.
            basis = np.linalg.solve(q[[1, 3]]-q[0], p[[1, 3]]-p[0])
            dx = np.arange(lo[0], hi[0], dtype=np.float32)[None, :]+0.5-q[0, 0]
            dy = np.arange(lo[1], hi[1], dtype=np.float32)[:, None]+0.5-q[0, 1]
            def point(k):
                return p[0, k] + dx*basis[0, k] + dy*basis[1, k]
            if floor:
                x, y = point(0), point(1)
                dist = np.minimum(np.minimum(x, w-x), np.minimum(y, d-y))
                # Kufen entsprechend buero_moebel.build_office_desk, um 90 Grad gedreht.
                for s in (-1, 1):
                    cx = desk["x"] + s*(desk["length"]/2-0.09)
                    edge = np.hypot(np.maximum(abs(x-cx)-0.03, 0),
                                    np.maximum(abs(y-desk["y"])-desk["depth"]/2+0.035, 0))
                    dist = np.minimum(dist, edge)
            else:
                dist = abs(point(2))
            shade = 1 - 0.56*np.exp(-(dist/0.044)**2)
            rgb[lo[1]:hi[1], lo[0]:hi[0], :3] *= shade[:, :, None]
