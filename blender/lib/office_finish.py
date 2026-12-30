"""G04. Tageslicht und Materialeinstellungen nur fuer die beiden Buerobauten."""
import bpy
from mathutils import Vector

from . import rz_finish, textures


def setup(rooms, windows, plane, hd):
    # Wie im Serverraum, aber nur das Stuhlnetz laden.
    if not hd:
        root = textures.OUT / "office_net"
        root.mkdir(exist_ok=True, parents=True)
        paths = {key: root / f"chair_mesh_{suffix}.png"
                 for key, suffix in (("BaseColor", "color"), ("NormalGL", "normal"), ("ORM", "orm"))}
        rz_finish._net(paths)
        textures.SETS["chair_mesh"].update(procedural=paths, size=512, opacity=True, packed_alpha=True)
    for key, entries in windows.items():
        for idx, (side, lo, hi, bottom, top, kind) in enumerate(entries):
            if kind != "win":
                continue
            axis, c, norm, _ = plane(rooms[key], side)
            sign = 1 if norm[0] == "+" else -1
            mid, z = (lo+hi)/2, (bottom+top)/2
            point = c + sign*0.012
            normal = Vector((sign,0,0) if axis == "x" else (0,sign,0))
            data = bpy.data.lights.new(f"fenster_{key}_{idx}", "AREA")
            data.shape = "RECTANGLE"
            data.size, data.size_y = hi-lo-0.12, top-bottom-0.12
            data.energy = 24 * data.size * data.size_y
            data.color = (1.0, 0.96, 0.91)  # Tageslicht ca. 6000 K
            light = bpy.data.objects.new(data.name, data)
            bpy.context.scene.collection.objects.link(light)
            light.location = (point,mid,z) if axis == "x" else (mid,point,z)
            light.rotation_euler = normal.to_track_quat("-Z","Y").to_euler()


def lightmaps(groups):
    """Raumlicht an der Wand neben dem Rahmen messen, vor dem sRGB-Encoding.
    Bei einem schwarzen Bake die diffuse Beleuchtung des Drucks und Kartons
    aus dem selben Wandabschnitt rekonstruieren. Das Cover bleibt unangetastet.
    """
    import numpy as np
    objects = [o for batch in groups.values() for o in batch]
    pictures = {o.name: o for o in objects if o.name.startswith("bild_")}
    readings = {}
    feet = []
    for obj in objects:
        if obj.name.endswith("_base") and obj.get("leyonet_chair"):
            for k in range(5):
                a = np.pi/2 + k*2*np.pi/5
                p = obj.matrix_world @ Vector((0.295*np.cos(a), 0.295*np.sin(a), 0))
                feet.append((p.x, p.y, 0.022, 0.022))
        elif "_bin_" in obj.name or obj.name in ("print_table", "office_sideboard"):
            x,y = np.array([obj.matrix_world @ Vector(v) for v in obj.bound_box])[:, :2].mean(0)
            feet.append((x,y,obj.dimensions.x*0.45,obj.dimensions.y*0.45))
        elif obj.name.startswith("desk_") and obj.name.endswith("_frame"):
            for s in (-1,1):
                p = obj.matrix_world @ Vector((0, s*0.71, 0))
                feet.append((p.x,p.y,0.365,0.03))

    def shell(rgb, objs):
        n = len(rgb)
        for o in objs:
            if not o.name.endswith("_shell"):
                continue
            me = o.data
            uv = me.uv_layers["Lightmap"].data
            for tri in me.loop_triangles:
                f = me.polygons[tri.polygon_index]
                if f.area < 0.15:
                    continue
                p = np.array([me.vertices[i].co for i in tri.vertices])
                q = np.array([uv[i].uv for i in tri.loops])*n
                if abs(f.normal.z) < 0.01:
                    for name, pic in pictures.items():
                        direction = pic.matrix_world.to_3x3() @ Vector((0,-1,0))
                        if direction.dot(f.normal) < 0.99:
                            continue
                        for side in (-1,1):
                            sample = np.array(pic.matrix_world @ Vector((side*0.36,0,0)))
                            a,b = np.linalg.lstsq((p[1:]-p[0]).T, sample-p[0], rcond=None)[0]
                            if min(a,b,1-a-b) < -1e-6 or abs((sample-p[0]) @ np.array(f.normal)) > 0.02:
                                continue
                            x,y = (q[0]+a*(q[1]-q[0])+b*(q[2]-q[0])).astype(int)
                            readings.setdefault(name, []).append(np.median(rgb[y-2:y+3,x-2:x+3,:3],axis=(0,1)))
                elif f.normal.z > 0.99 and abs(f.center.z) < 0.001:
                    # Baryzentrische Koordinaten, auch fuer angeschnittene Bodeninseln.
                    lo = np.maximum(0,np.ceil(q.min(0)-0.5).astype(int))
                    hi = np.minimum(n,np.floor(q.max(0)+0.5).astype(int))
                    if np.any(hi<=lo) or abs(np.linalg.det(q[1:]-q[0])) < 1e-6:
                        continue
                    inv = np.linalg.inv(q[1:]-q[0])
                    dx = np.arange(lo[0],hi[0])[None,:]+0.5-q[0,0]
                    dy = np.arange(lo[1],hi[1])[:,None]+0.5-q[0,1]
                    a,b = [dx*inv[0,k]+dy*inv[1,k] for k in range(2)]
                    mask = (a>=0) & (b>=0) & (a+b<=1)
                    x,y = [p[0,k]+a*(p[1,k]-p[0,k])+b*(p[2,k]-p[0,k]) for k in range(2)]
                    shade = np.ones_like(x)
                    for cx,cy,w,d in feet:
                        if not (x.min()-w-0.15 < cx < x.max()+w+0.15 and y.min()-d-0.15 < cy < y.max()+d+0.15):
                            continue
                        dist2 = np.maximum(abs(x-cx)-w,0)**2 + np.maximum(abs(y-cy)-d,0)**2
                        shade = np.minimum(shade,1-0.62*np.exp(-dist2/0.041**2))
                    rgb[lo[1]:hi[1],lo[0]:hi[0],:3] *= np.where(mask,shade,1)[:,:,None]

    def furniture(rgb, objs):
        n = len(rgb)
        for name,pic in pictures.items():
            if not readings.get(name):
                raise RuntimeError(f"Keine Wandprobe bei {name}")
            ref = np.median(readings[name],axis=0)
            me = pic.data
            uv = me.uv_layers["Lightmap"].data
            for f in me.polygons:
                mat = me.materials[f.material_index].name
                if mat not in ("art_print","passepartout") or f.normal.y > -0.99 or f.area < 0.002:
                    continue
                q = np.array([uv[i].uv for i in f.loop_indices])*n
                lo = np.ceil(q.min(0)-0.5).astype(int)
                hi = np.floor(q.max(0)+0.5).astype(int)
                patch = rgb[lo[1]:hi[1],lo[0]:hi[0],:3]
                if patch.size and patch.mean() < 0.18*ref.mean():
                    patch[:] = ref*0.89
                if mat == "art_print":
                    print(f"[G04] {name} Druck {patch.mean():.3f} Wand {ref.mean():.3f}", flush=True)
    return {key: furniture if key.endswith("_furn") else shell for key in groups}
