"""PBR texture-set materials (ambientCG, CC0) for room assets.

Every material: Base Color + NormalGL + Roughness map (Realismus-Regel 2).
- UV0 'UVMap' is in METRES on every object (uvtools.*); each material scales
  its maps with one Mapping node (scale = 1 / tile_m) -> KHR_texture_transform.
- glTF standard maps: Base Color (JPG) + Normal (JPG, tangent/GL) + ONE ORM map
  (JPG: R = ambient occlusion from the set's AO map or 1.0, G = roughness,
  B = metallic) -> metallicRoughnessTexture. Run C: the ORM is SHARED per
  ambientCG asset (assets/build/textures/<asset>_shared_orm.jpg, G normalised to
  the highest target roughness of the asset's materials, B = 1); each material
  scales it with Math-Multiply nodes -> glTF roughnessFactor / metallicFactor.
  Materials with `wear` keep their own ORM (factor 1). ORM is always 1K. The occlusion slot
  of the exported glTF stays reserved for the baked lightmap (bake.py), the
  R channel is carried in the ORM image for a later AO-slot switch.
- Texture size classes (`size`, decision 2026-11-19): 2048 ONLY for the floor (HPL +
  perforated tiles: largest visible surface in ego view, reflects via PMREM), walls
  and subfloor 1024, 512 for the glass smear sets, 1024 for everything else.
  Device panel atlases: 1024 long side (lib.retrofit). (devices, props, door ...); resized copies are cached
  in assets/build/textures/<asset>_<size>_<map>.jpg.
- The roughness channel is derived (assets/build/textures/<name>_orm.jpg):
  shifted to a physically plausible mean (`rough`), plus a seamless
  low-frequency noise for large surfaces (`noise`), plus optional wear
  (Realismus-Regel 4): fingerprints / polished paths as roughness variation.
- Emissive LEDs keep flat Principled colours (lib.materials), allowed by the rule.
"""
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
ACG = ROOT / "assets" / "textures"          # filled by blender/fetch_ambientcg.py
OUT = ROOT / "assets" / "build" / "textures"

# Eigene Geraeteatlanten mit direkter UV-Zuordnung. Der Schluessel ist der GLB-Bildpraefix.
PANEL_ATLASES = {
    "endgeraete": dict(material="G08_endgeraete", maps=("color", "normal", "orm"), size=(1024, 1024)),
    "front": dict(material="G06", maps=("color", "normal", "orm"), size=(4096, 4096)),
}

# name -> definition
#   asset: ambientCG id; tile: metres per texture repeat; rough: target mean (None = keep)
#   metal: metallic factor; noise: amplitude of low-freq roughness noise
#   alpha: constant alpha (BLEND); opacity: use the set's Opacity map (MASK)
#   color: target mean albedo (linear RGB); the set's Color map is multiplied by
#          color / mean(map) -> keeps the texture detail, exports as baseColorFactor
#   size: texture size class (base/normal/ORM), default 1024; 2048 = floor/wall
#   nsize: eigene Groesse nur fuer die Normal-Map (Ladegroesse; z.B. Boden: Albedo 2K, Relief 1K)
#   wear: (asset, map, strength, mask) roughness variation; mask None = everywhere,
#         or list of (u, v, radius) blobs in texture space (fraction of one repeat)
SETS = {
    "wall_concrete":       dict(asset="Concrete030", tile=2.0, size=1024, rough=0.85, noise=0.04),
    "subfloor_concrete":   dict(asset="Concrete030", tile=2.0, size=1024, rough=0.88, noise=0.0),  # shares wall images
    "ceiling_paint":       dict(asset="PaintedPlaster017", tile=1.5, rough=0.80, noise=0.04),
    "floor_tile_hpl":      dict(asset="Plastic018A", tile=0.6, size=2048, nsize=1024, rough=0.55, noise=0.03),
    "floor_tile_hpl_worn": dict(asset="Plastic018A", tile=0.6, size=2048, nsize=1024, rough=0.55, noise=0.03,
                                wear=("SurfaceImperfections015", "Opacity", -0.14, None)),
    "floor_tile_perforated": dict(asset="SheetMetal002", tile=0.3, size=1024, rough=0.45, metal=0.0,
                                  color=(0.50, 0.51, 0.52), opacity=True),   # Ref-Vergleich 2026-11-20: hell pulverbeschichtet
    "tile_edge_pvc":       dict(asset="Plastic012A", tile=0.5, rough=0.45),
    "brushed_steel":       dict(asset="Metal009", tile=0.5, rough=0.40, metal=1.0),
    "brushed_steel_fingerprints": dict(asset="Metal009", tile=0.5, rough=0.40, metal=1.0,
                                       wear=("Fingerprints002", "Roughness", 0.4, None)),
    "painted_steel":       dict(asset="Metal027", tile=1.0, rough=0.55),
    "desk_hpl":            dict(asset="Plastic012A", tile=0.5, rough=0.60, noise=0.03,
                                color=(0.42, 0.42, 0.40)),           # Arbeitstisch, HPL lichtgrau
    # door: one repeat covers the whole leaf (tile 2.1 m) so the fingerprint blob
    # around the handle (world x 3.77 / z 1.05 -> u 0.795, v 0.50) is unique
    "door_painted_worn":   dict(asset="Metal027", tile=2.1, rough=0.55, noise=0.02,
                                wear=("Fingerprints002", "Roughness", 0.6,
                                      [(0.80, 0.50, 0.07), (0.76, 0.62, 0.06)])),
    # --- rack + devices (lib.devices) -------------------------------------------
    # rack housing: brushed steel, grain along each part (uvtools.box_project_aligned)
    "rack_brushed":        dict(asset="Metal009", tile=0.5, rough=0.38, metal=1.0, noise=0.04),
    "rack_black":          dict(asset="Metal027", tile=0.5, rough=0.55, noise=0.03,
                                color=(0.012, 0.012, 0.013)),        # RAL 9005 powder coat
    "rack_powder":         dict(asset="Metal027", tile=0.5, rough=0.50, noise=0.03,
                                color=(0.040, 0.041, 0.045),
                                wear=("Fingerprints002", "Roughness", 0.10, [(0.37, 0.24, 0.065)])),
    # Rack-Tueren (2026-12-08): Lochblech schwarz pulverbeschichtet, Loecher per Opacity-Map (man sieht die Geraete dahinter)
    "rack_door_perf":      dict(asset="Metal027", tile=0.147, size=1024, rough=0.50, metal=0.0,
                                color=(0.040, 0.041, 0.045), opacity=True),
    "rack_seal": dict(asset="Plastic012A", tile=0.1, rough=0.80, color=(0.009, 0.009, 0.010)),
    "rack_plinth":         dict(asset="Metal027", tile=0.5, rough=0.70,
                                color=(0.008, 0.008, 0.009)),
    "steel_zinc":          dict(asset="Metal009", tile=0.3, rough=0.36, metal=1.0),
    "device_dark":         dict(asset="Metal027", tile=0.5, rough=0.45, noise=0.02,
                                color=(0.032, 0.033, 0.037)),
    "device_silver":       dict(asset="Metal009", tile=0.4, rough=0.32, metal=1.0),
    # Notebook (lib.furniture.build_notebook): eloxiertes Alu "space grey" + matte Tastenkappen
    "laptop_alu":          dict(asset="Metal009", tile=0.3, rough=0.38, metal=1.0, noise=0.03,
                                color=(0.16, 0.165, 0.175)),
    "keycap":              dict(asset="Plastic012A", tile=0.1, rough=0.62, noise=0.02,
                                color=(0.018, 0.018, 0.020)),
    "touch_glass":         dict(asset="Plastic012A", tile=0.2, rough=0.22,
                                color=(0.09, 0.092, 0.098),
                                wear=("Fingerprints002", "Roughness", 0.20, None)),   # Regel 4: Fingerspuren
    "rubber":              dict(asset="Plastic012A", tile=0.1, rough=0.90,
                                color=(0.008, 0.008, 0.009)),        # Gummifuesse / Displaydichtung
    "screw":               dict(asset="Metal009", tile=0.1, rough=0.30, metal=1.0),
    "plastic_grey":        dict(asset="Plastic012A", tile=0.2, rough=0.50,
                                color=(0.10, 0.10, 0.11)),
    "plastic_black":       dict(asset="Plastic012A", tile=0.2, rough=0.55,
                                color=(0.012, 0.012, 0.013)),
    "port_black":          dict(asset="Plastic012A", tile=0.2, rough=0.85,
                                color=(0.004, 0.004, 0.004)),
    "port_vga":            dict(asset="Plastic012A", tile=0.2, rough=0.50,
                                color=(0.02, 0.05, 0.18)),
    "label_white":         dict(asset="Plastic012A", tile=0.2, rough=0.60,
                                color=(0.80, 0.80, 0.78)),
    "display_glass":       dict(asset="Plastic012A", tile=0.2, rough=0.12,
                                color=(0.005, 0.005, 0.006)),
    # --- Raum v3 (lib.room_v3, Plan v3) -------------------------------------------------
    "window_alu":          dict(asset="Metal009", tile=0.5, rough=0.32, metal=1.0, noise=0.02,
                                color=(0.55, 0.56, 0.58)),           # Pfosten-Riegel-Fassade, eloxiert
    "glass_front":         dict(asset="Smear004", tile=1.5, size=512, rough=None, alpha=0.10),
    "facade":              dict(asset="Concrete030", tile=2.4, rough=0.79),
    "outside_paving":      dict(asset="PavingStones070", tile=2.5, size=1024, nsize=512, rough=0.80, noise=0.03),
    # Plan v11 R2b: Aussenwelt - Wiese und Buchstaben-Statue «vonam.ch»
    "meadow_grass":        dict(asset="Grass001", tile=2.0, size=1024, nsize=512, rough=0.92, noise=0.04),
    "statue_paint":        dict(asset="Metal027", tile=1.0, rough=0.26, noise=0.02, metal=0.90, color=(0.74, 0.40, 0.20)),  # warmes Kupfer (User 2026-12-08)
    "statue_base":         dict(asset="Concrete030", tile=1.0, size=1024, rough=0.85, noise=0.03),
    "corridor_paint":      dict(asset="PaintedPlaster017", tile=1.5, rough=0.78, noise=0.04, color=(0.86, 0.83, 0.77)),  # Plan v12: Gang, warmweiss
    "corridor_floor":      dict(asset="Plastic012A", tile=1.0, rough=0.50, noise=0.05, color=(0.38, 0.34, 0.30)),   # Linoleum, warmgrau
    "office_carpet":       dict(asset="Carpet016", tile=1.0, size=1024, nsize=512, rough=0.95, noise=0.03, color=(0.46, 0.50, 0.57)),  # Plan v13: Buero-Teppich graublau
    "trunking_white":      dict(asset="Plastic012A", tile=0.3, rough=0.40, color=(0.86, 0.86, 0.84)),   # Plan v13: Bruestungskanal
    "floor_marking":       dict(asset="Plastic012A", tile=0.3, rough=0.55,
                                color=(0.70, 0.52, 0.04)),           # gelbes Bodenmarkierungsband
    "chair_fabric":        dict(asset="Fabric030", tile=0.3, size=512, rough=0.90, noise=0.02,
                                color=(0.035, 0.037, 0.042)),        # Buerostuhl, anthrazit
    # Plan v16 T1: Gliederpuppe der Mitspieler (lib.figur) - Jacke/Muetze hellgrau, das Spiel setzt die Teamfarbe
    "figur_jacke":         dict(asset="Fabric030", tile=0.25, size=512, nsize=512, rough=0.88, noise=0.03, color=(0.62, 0.62, 0.62)),
    "figur_hose":          dict(asset="Fabric030", tile=0.25, size=512, nsize=512, rough=0.90, noise=0.03, color=(0.05, 0.06, 0.08)),
    "figur_haut":          dict(asset="Plastic012A", tile=0.2, size=256, nsize=256, rough=0.62, noise=0.02, color=(0.62, 0.45, 0.34)),
    "figur_schuh":         dict(asset="Plastic012A", tile=0.2, size=256, nsize=256, rough=0.55, noise=0.03, color=(0.03, 0.03, 0.035)),
    "figur_sohle":         dict(asset="Plastic012A", tile=0.2, size=256, nsize=256, rough=0.85, noise=0.03, color=(0.12, 0.12, 0.12)),
    # --- cabling + room props --------------------------------------------------------
    "cable_blue":          dict(asset="Plastic012A", tile=0.1, rough=0.45,
                                color=(0.02, 0.10, 0.45)),           # Cat6 PVC jacket
    "cable_yellow":        dict(asset="Plastic012A", tile=0.1, rough=0.45,
                                color=(0.60, 0.42, 0.02)),
    "cable_grey":          dict(asset="Plastic012A", tile=0.1, rough=0.45,
                                color=(0.25, 0.26, 0.27)),
    "cardboard":           dict(asset="Cardboard004", tile=0.6, rough=0.85, noise=0.03,
                                wear=("SurfaceImperfections015", "Opacity", 0.05, None)),
    "extinguisher_red":    dict(asset="PaintedMetal004", tile=0.4, rough=0.30, noise=0.02,
                                color=(0.42, 0.012, 0.010)),         # RAL 3000 gloss paint
    "tape":                dict(asset="Plastic012A", tile=0.2, rough=0.25,
                                color=(0.42, 0.30, 0.12)),           # brown packing tape
    "boot_clear":          dict(asset="Plastic012A", tile=0.1, rough=0.30,
                                color=(0.55, 0.57, 0.60)),           # RJ45 strain-relief boot
    "switch_white":        dict(asset="Plastic012A", tile=0.2, rough=0.45, color=(0.78, 0.78, 0.76)),   # Plan v4: Lichtschalter
    "plastic_aqua":        dict(asset="Plastic012A", tile=0.2, rough=0.45, color=(0.06, 0.42, 0.45)),   # LWL-Kupplungen OM3 (aqua)
    # Plan v17 K5: Endgeraete im Buero - Multifunktionsdrucker (lichtgrau, Deckel mit Fingerspuren), Tablet, Raum-Display
    "scope_holster":       dict(asset="Plastic012A", tile=0.15, rough=0.80, noise=0.04, color=(0.58, 0.40, 0.035),
                                wear=("SurfaceImperfections015", "Opacity", 0.06, None)),   # Plan v17 K6: Gummiholster, abgegriffen
    "printer_white":       dict(asset="Plastic012A", tile=0.25, rough=0.48, noise=0.03, color=(0.66, 0.67, 0.66)),
    "printer_white_worn":  dict(asset="Plastic012A", tile=0.25, rough=0.48, noise=0.03, color=(0.66, 0.67, 0.66),
                                wear=("Fingerprints002", "Roughness", 0.30, [(0.50, 0.35, 0.18)])),   # Regel 4: Griffmulde Scanner
    "printer_dark":        dict(asset="Plastic012A", tile=0.25, rough=0.55, noise=0.02, color=(0.055, 0.056, 0.060)),
    "paper_white":         dict(asset="Plastic012A", tile=0.12, rough=0.90, noise=0.05, color=(0.80, 0.80, 0.77)),  # Easteregg: zerknuelltes Papier (Set schon im Bausatz)
    "sign_housing":        dict(asset="Plastic012A", tile=0.3, rough=0.40,
                                color=(0.80, 0.80, 0.78)),
    # --- Plan v17 W: wohnliches Buero (User 2026-12-22: Pflanzen, warme Wandfarben, warmes Licht, Bilder, Stifte, Parkett)
    "office_parquet":      dict(asset="WoodFloor051", tile=1.6, size=2048, nsize=1024, rough=0.50, noise=0.05),          # Eiche hell, geoelt
    "office_parquet_worn": dict(asset="WoodFloor051", tile=1.6, size=2048, nsize=1024, rough=0.50, noise=0.05,
                                wear=("SurfaceImperfections015", "Opacity", 0.10, None)),                               # Regel 4: Laufwege matter
    "wall_warm":           dict(asset="PaintedPlaster017", tile=1.5, rough=0.82, noise=0.04, color=(0.90, 0.81, 0.67)),  # warmes Sandweiss
    "wall_terracotta":     dict(asset="PaintedPlaster017", tile=1.5, rough=0.84, noise=0.04, color=(0.46, 0.17, 0.085)),  # Akzentwand
    "wall_sage":           dict(asset="PaintedPlaster017", tile=1.5, rough=0.84, noise=0.04, color=(0.24, 0.29, 0.18)),  # Akzentwand salbei
    "wall_ochre":          dict(asset="PaintedPlaster017", tile=1.5, rough=0.84, noise=0.04, color=(0.56, 0.34, 0.10)),  # Akzentwand ocker
    "frame_wood":          dict(asset="Wood066", tile=0.35, size=1024, nsize=512, rough=0.45, noise=0.03),               # Bilderrahmen Nussbaum
    "passepartout":        dict(asset="Plastic012A", tile=0.3, rough=0.92, noise=0.03, color=(0.88, 0.86, 0.81)),
    "art_print":           dict(asset="Plastic012A", tile=1.0, rough=0.40, noise=0.02, image="blender/data/vonam_covers/atlas.png"),
    "plant_leaf":          dict(asset="Leaf001", tile=1.0, size=1024, nsize=512, rough=0.45, noise=0.04, color=(0.040, 0.076, 0.0075)),
    "plant_leaf_dark":     dict(asset="Leaf001", tile=1.0, size=1024, nsize=512, rough=0.40, noise=0.04, color=(0.022, 0.052, 0.0070)),   # Mittel inkl. schwarzem Rand (Leaf001 0.054/0.089/0.008)
    "plant_pot":           dict(asset="GlazedTerracotta001", tile=0.35, size=1024, nsize=512, rough=0.35, noise=0.04,
                                wear=("SurfaceImperfections015", "Opacity", 0.06, None)),                               # Kalkrand, Kratzer
    "plant_pot_cream":     dict(asset="Plastic010", tile=0.35, size=1024, nsize=512, rough=0.22, noise=0.03, color=(0.80, 0.75, 0.66)),  # glasierte Keramik, glatt
    "plant_soil":          dict(asset="Ground048", tile=0.4, size=512, rough=0.95, noise=0.04),
    "plant_bark":          dict(asset="Bark007", tile=0.25, size=512, rough=0.85, noise=0.03, color=(0.13, 0.11, 0.075)),
    "pen_cup":             dict(asset="GlazedTerracotta001", tile=0.2, size=1024, nsize=512, rough=0.42, noise=0.03, color=(0.10, 0.11, 0.12)),
    "pen_blue":            dict(asset="Plastic012A", tile=0.1, rough=0.35, color=(0.03, 0.10, 0.42)),
    "pen_red":             dict(asset="Plastic012A", tile=0.1, rough=0.35, color=(0.55, 0.04, 0.03)),
    "pen_black":           dict(asset="Plastic012A", tile=0.1, rough=0.40, color=(0.015, 0.015, 0.017)),
    "pencil_yellow":       dict(asset="Plastic012A", tile=0.1, rough=0.45, color=(0.85, 0.62, 0.06)),
    "pencil_wood":         dict(asset="Wood066", tile=0.05, size=1024, nsize=512, rough=0.70, color=(1.20, 1.05, 0.85)),
    # --- Plan v17 M: moderne Bueromoebel (weiss, mattschwarz, Eiche, Chrom)
    "desk_white":          dict(asset="Plastic010", tile=0.8, rough=0.36, noise=0.02, color=(0.74, 0.74, 0.72)),     # HPL weiss, seidenmatt
    "steel_black":         dict(asset="Metal027", tile=0.6, rough=0.48, noise=0.03, color=(0.018, 0.018, 0.020)),     # pulverbeschichtet
    "shelf_oak":           dict(asset="Wood066", tile=0.5, size=1024, nsize=512, rough=0.50, noise=0.03, color=(0.42, 0.27, 0.14)),
    "chair_mesh":          dict(asset="Fabric030", tile=0.08, size=512, rough=0.75, noise=0.02, color=(0.022, 0.022, 0.026)),
    "steel_chrome":        dict(asset="Metal009", tile=0.2, rough=0.12, metal=1.0, noise=0.02),
    "door_oak":            dict(asset="Wood066", tile=0.7, size=1024, nsize=512, rough=0.45, noise=0.03, color=(0.44, 0.29, 0.16)),  # Eiche furniert
    # --- Plan v17 A: Landschaft (Baeume, Buesche, Kiesweg)
    "tree_bark":           dict(asset="Bark007", tile=0.6, size=1024, nsize=512, rough=0.85, color=(0.055, 0.047, 0.038)),
    "tree_leaf":           dict(opacity=True, asset="Leaf001", tile=1.0, size=1024, nsize=512, rough=0.55, color=(0.047, 0.078, 0.008)),
    "tree_leaf_dark":      dict(opacity=True, asset="Leaf001", tile=1.0, size=1024, nsize=512, rough=0.60, color=(0.019, 0.043, 0.010)),
    "conifer_needle":      dict(opacity=True, asset="Leaf001", tile=1.0, size=1024, nsize=512, rough=0.60, color=(0.014, 0.034, 0.016)),   # Plan v17 Q6: Fichte
    "conifer_needle_dark": dict(opacity=True, asset="Leaf001", tile=1.0, size=1024, nsize=512, rough=0.65, color=(0.008, 0.022, 0.012)),
    "bush_leaf":           dict(opacity=True, asset="Leaf001", tile=1.0, size=1024, nsize=512, rough=0.55, color=(0.053, 0.085, 0.012)),
    "path_gravel":         dict(asset="Gravel022", tile=1.2, size=1024, nsize=512, rough=0.90, noise=0.03),
    "path_edge":           dict(asset="Metal027", tile=0.5, rough=0.55, color=(0.05, 0.045, 0.04)),
    "verge_grass":         dict(asset="Grass001", tile=1.0, rough=0.85),
    "forest_leaf":         dict(asset="Grass001", tile=1.0, rough=0.85),
    "stone_sill":          dict(asset="Marble006", tile=0.8, size=1024, nsize=512, rough=0.30, noise=0.03),           # Fensterbank Naturstein
    "window_anthracite":   dict(asset="Metal027", tile=0.5, rough=0.40, noise=0.02, color=(0.045, 0.047, 0.05)),      # Alu RAL 7016
    # --- Plan v17 Q5: Details je Raum
    "radiator_white":      dict(asset="Plastic010", tile=0.6, rough=0.30, noise=0.03, color=(0.80, 0.80, 0.77)),      # Heizkoerper RAL 9016, Einbrennlack
    "hydrant_red":         dict(asset="Metal027", tile=1.0, rough=0.35, noise=0.02, color=(0.50, 0.025, 0.02)),       # Wasserloeschposten RAL 3000
    "whiteboard_enamel":   dict(asset="Plastic010", tile=0.8, rough=0.12, noise=0.03, color=(0.84, 0.85, 0.84)),      # Email-Tafel
    # --- glazing ---------------------------------------------------------------------
    "picture_glass":       dict(asset="Smear004", tile=1.0, size=512, rough=0.05, alpha=0.055),
    "glass_smudged":       dict(asset="Smear004", tile=1.0, size=512, rough=None, alpha=0.15),  # subtle smear relief
    "polycarbonate_smudged": dict(asset="Smear004", tile=1.2, size=512, rough=None, alpha=0.22),
}


SIZE_DEFAULT = 1024
# Normal-Map-Groesse je ambientCG-Set fuer EINEN Build (z.B. room_v3: kleine Teile 512, Ladegroesse).
# Pro Set, nicht pro Material: alle Materialien eines Sets teilen ein Normal-Bild - eine Ausnahme fuer nur
# ein Material legte ein zweites Bild ins GLB. Geht vor `nsize`; vor dem ersten get() setzen.
NORMAL_SIZE = {}
ORM_SIZE = 1024          # Run C: ORM 1K everywhere (also floor/wall)
JPEG_QUALITY = 90


def _map(asset, kind, required=True):
    p = ACG / asset / f"{asset}_2K-JPG_{kind}.jpg"
    if not p.exists():
        if required:
            raise FileNotFoundError(p)
        return None
    return p


def _sized(asset, kind, size):
    """Path of the set's `kind` map at `size` px (2K source used as is, smaller
    sizes are resampled once into assets/build/textures/)."""
    src = _map(asset, kind)
    if size >= 2048:
        return src
    out = OUT / f"{asset}_{size}_{kind}.jpg"
    if not out.exists() or out.stat().st_mtime < src.stat().st_mtime:
        OUT.mkdir(parents=True, exist_ok=True)
        img = bpy.data.images.load(str(src), check_existing=False)
        img.colorspace_settings.name = "Non-Color"      # resample the stored values
        img.scale(size, size)
        img.filepath_raw = str(out)
        img.file_format = "JPEG"
        img.save(filepath=str(out), quality=JPEG_QUALITY)
        bpy.data.images.remove(img)
    return out


def _gray_sized(path, size):
    img = bpy.data.images.load(str(path), check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    if img.size[0] != size:
        img.scale(size, size)
    g = _gray(img)
    bpy.data.images.remove(img)
    return g


def _load(path, colorspace):
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def _gray(img):
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[..., 0].copy()


def _periodic_noise(shape, scale_px, seed):
    """Seamless low-frequency noise in [-1, 1] (Gaussian-filtered white noise in
    the Fourier domain -> periodic by construction)."""
    rng = np.random.default_rng(seed)
    f = np.fft.fft2(rng.standard_normal(shape))
    ky = np.fft.fftfreq(shape[0])[:, None]
    kx = np.fft.fftfreq(shape[1])[None, :]
    f *= np.exp(-((kx ** 2 + ky ** 2) * (scale_px ** 2)) * 2.0)
    n = np.real(np.fft.ifft2(f))
    return n / (np.abs(n).max() + 1e-9)


def _blob_mask(shape, blobs):
    h, w = shape
    v, u = np.mgrid[0:h, 0:w]
    u = u / w
    v = 1.0 - v / h               # image rows go top->bottom, UV v goes up
    m = np.zeros(shape, dtype=np.float32)
    for bu, bv, r in blobs:
        m = np.maximum(m, np.exp(-((u - bu) ** 2 + (v - bv) ** 2) / (2 * r * r)))
    return m


_MEANS = {}


def _tint(img, target):
    """Per-channel factor that moves the mean (linear) albedo of `img` to `target`."""
    if img.name not in _MEANS:
        w, h = img.size                       # read the original (a fresh copy has no pixels yet)
        a = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(h, w, 4)[::8, ::8, :3]
        if a.max() <= 0.0:
            raise RuntimeError(f"tint: no pixel data in {img.name}")
        lin = np.power(np.clip(a.reshape(-1, 3), 0, 1), 2.2)          # pixels are sRGB-encoded
        _MEANS[img.name] = lin.mean(0)
    m = _MEANS[img.name]
    return tuple(float(t / max(c, 1e-4)) for t, c in zip(target, m))


def _recolor(src_path, name, ratio):
    """Albedo too dark for a <= 1 glTF factor: bake `ratio` (linear) into a
    per-material copy, texture detail kept (normalised to the mean)."""
    out = OUT / f"{name}_Color.jpg"
    img = bpy.data.images.load(str(src_path), check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(-1, 4)
    lin = np.power(np.clip(a[:, :3], 0, 1), 2.2) * np.asarray(ratio, dtype=np.float32)
    a[:, :3] = np.power(np.clip(lin, 0, 1), 1 / 2.2)
    img.pixels.foreach_set(a.ravel())
    img.filepath_raw = str(out)
    img.file_format = "JPEG"
    img.save(filepath=str(out), quality=JPEG_QUALITY)
    bpy.data.images.remove(img)
    return out


def _roughness(d, size, rough, noise, seed):
    """Roughness channel of set `d` shifted to mean `rough`, plus noise and wear."""
    r = _gray_sized(_map(d["asset"], "Roughness"), size)
    src_mean = float(r.mean())
    if rough is not None:
        r = r - r.mean() + rough
    if noise:
        r = r + noise * _periodic_noise(r.shape, scale_px=r.shape[0] / 6, seed=seed)
    if d.get("wear"):
        w_asset, w_map, k, blobs = d["wear"]
        w = _gray_sized(_map(w_asset, w_map), size)
        w = (w - w.mean()) if w_map == "Roughness" else w      # roughness: deviation; masks: 0..1
        if blobs:
            w = w * _blob_mask(r.shape, blobs)
        r = r + k * w
    return np.clip(r, 0.02, 1.0), src_mean


def _write_orm(out, ao, r, metal):
    OUT.mkdir(parents=True, exist_ok=True)
    h, wd = r.shape
    img = bpy.data.images.new(f"{out.stem}_tmp", wd, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    rgba = np.ones((h, wd, 4), dtype=np.float32)
    rgba[..., 0], rgba[..., 1], rgba[..., 2] = ao, r, metal
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = str(out)
    img.file_format = "JPEG"
    img.save(filepath=str(out), quality=JPEG_QUALITY)
    bpy.data.images.remove(img)


def _ao(asset, like):
    ao_path = _map(asset, "AmbientOcclusion", required=False)
    return (_gray_sized(ao_path, ORM_SIZE) if ao_path else np.ones_like(like)), bool(ao_path)


def orm_group(asset):
    """Shared-ORM parameters of `asset`: base mean (max target roughness of its
    non-wear materials), noise (max of the group)."""
    ds = [d for d in SETS.values() if d["asset"] == asset and not d.get("wear")]
    roughs = [d["rough"] for d in ds if d.get("rough") is not None]
    base = min(1.0, max(roughs)) if roughs else None
    return base, max((d.get("noise", 0.0) for d in ds), default=0.0)


def derived_orm(name):
    """ORM for material `name` -> (path, stats). stats['rough_factor'] /
    stats['metal_factor'] are the per-material glTF factors.
    - wear materials: own <name>_orm.jpg, roughness mean = `rough`, factors (1, metal)
    - all others: shared <asset>_shared_orm.jpg, G mean = group base, B = 1,
      factors (rough / base, metal)"""
    d = SETS[name]
    metal = float(d.get("metal", 0.0))
    if d.get("wear"):
        out = OUT / f"{name}_orm.jpg"
        r, src_mean = _roughness(d, ORM_SIZE, d.get("rough"), d.get("noise"), sum(name.encode()))
        ao, has_ao = _ao(d["asset"], r)
        _write_orm(out, ao, r, metal)
        rf, mf, shared = 1.0, 1.0, False
    else:
        base, noise = orm_group(d["asset"])
        out = OUT / f"{d['asset']}_shared_orm.jpg"
        if out not in _SHARED:
            r, src_mean = _roughness(d | {"wear": None}, ORM_SIZE, base, noise, sum(d["asset"].encode()))
            ao, has_ao = _ao(d["asset"], r)
            _write_orm(out, ao, r, 1.0)
            _SHARED[out] = (float(r.mean()), src_mean, has_ao)
        g_mean, src_mean, has_ao = _SHARED[out]
        target = d.get("rough")
        rf = 1.0 if target is None else min(1.0, target / g_mean)
        mf, shared = metal, True
    stats = {"src_mean": src_mean, "size": ORM_SIZE, "ao": has_ao, "metal": metal,
             "rough_factor": rf, "metal_factor": mf, "shared": shared}
    return out, stats


_SHARED = {}   # shared ORM path -> (G mean, source mean, has AO), once per Blender session


def _rack_mask(size):
    """G01: 26 x 30 versetzte Reihen, 147 mm Kachel, 5 mm Schluesselweite."""
    folder = OUT / f"g01_{size}"
    folder.mkdir(parents=True, exist_ok=True)
    paths = [folder / f"rack_door_perf_{kind}.png" for kind in ("color", "normal")]
    if all(p.exists() and p.stat().st_mtime >= Path(__file__).stat().st_mtime for p in paths):
        return paths
    t = (np.arange(size, dtype=np.float32) + 0.5) / size
    x, y = t[None, :] * 26, t[:, None] * 15
    # Abstand zur naechsten Sechseckkante in beiden Teilgittern.
    def distance(shift):
        dx = abs((x + shift) % 1 - 0.5)
        dy = abs((y + shift) % 1 - 0.5)
        return np.maximum(dx, 0.5 * dx + 1.5 * dy)
    d = np.minimum(distance(0), distance(0.5)) - 2.5 * 26 / 147
    mask = np.clip(0.5 + d * size / 26, 0, 1)
    h = np.clip(d / 0.055, 0, 1) * (0.022 * size / 26)
    u, v = [(np.roll(h, 1, i) - np.roll(h, -1, i)) * 0.5 for i in (1, 0)]
    f = 0.5 / np.sqrt(1 + u*u + v*v)
    # Im PNG liegt die Deckung separat. Blatt und Stege behalten dieselbe Albedo.
    color = SETS["rack_door_perf"]["color"]
    rgba = [np.full_like(mask, 1.055 * c**(1 / 2.4) - 0.055) for c in color] + [mask]
    normal = (0.5 + u*f, 0.5 + v*f, 0.5 + f, np.ones_like(mask))
    for path, data in zip(paths, (rgba, normal)):
        img = bpy.data.images.new(path.stem, size, size, alpha=path == paths[0])
        img.colorspace_settings.name = "Non-Color"
        img.alpha_mode = "CHANNEL_PACKED"
        img.pixels.foreach_set(np.stack(data, axis=2).astype('f').ravel())
        img.file_format = "PNG"
        img.save(filepath=str(path))
        bpy.data.images.remove(img)
    return paths


def get(name):
    """Principled material `name` from SETS (created once per file)."""
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    d = SETS[name]
    size = d.get("size", SIZE_DEFAULT)
    perf = _rack_mask(size) if name == "rack_door_perf" else None
    maps = d.get("procedural")
    if maps:
        orm_path = maps["ORM"]
        stats = dict(rough_factor=1.0, metal_factor=1.0, ao=False)
    else:
        orm_path, stats = derived_orm(name)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = "UVMap"
    mp = nt.nodes.new("ShaderNodeMapping")
    s = 1.0 / d["tile"]
    mp.inputs["Scale"].default_value = (s, s, 1.0)
    nt.links.new(uv.outputs["UV"], mp.inputs["Vector"])

    def tex(path, cs):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = _load(path, cs)
        nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
        return t

    if perf:
        col = tex(perf[0], "sRGB")
    elif maps:
        col = tex(maps["BaseColor"], "sRGB")
    elif d.get("image"):                    # Plan v17 W: eigenes Bild als Grundfarbe (Bilder an der Wand), Normal/ORM aus dem Set
        col = nt.nodes.new("ShaderNodeTexImage")
        col.image = _load(ROOT / d["image"], "sRGB")
        nt.links.new(mp.outputs["Vector"], col.inputs["Vector"])
    else:
        col = tex(_sized(d["asset"], "Color", size), "sRGB")
    tint = None
    if not (maps or perf) and d.get("color"):
        tint = _tint(col.image, d["color"])
        if max(tint) > 1.0:               # brighter than the set: own albedo, no factor
            col.image = _load(_recolor(_sized(d["asset"], "Color", size), name, tint), "sRGB")
            tint = None
    if tint:
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        sock = {i.identifier: i for i in mix.inputs}          # names are ambiguous on Mix
        sock["Factor_Float"].default_value = 1.0
        nt.links.new(col.outputs["Color"], sock["A_Color"])
        sock["B_Color"].default_value = (*tint, 1.0)          # -> glTF baseColorFactor
        out = next(o for o in mix.outputs if o.identifier == "Result_Color")
        nt.links.new(out, bsdf.inputs["Base Color"])
    else:
        nt.links.new(col.outputs["Color"], bsdf.inputs["Base Color"])
    orm = tex(orm_path, "Non-Color")
    orm.label = "ORM"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(orm.outputs["Color"], sep.inputs["Color"])
    for ch, sock, f in (("Green", "Roughness", stats["rough_factor"]),
                        ("Blue", "Metallic", stats["metal_factor"])):
        mul = nt.nodes.new("ShaderNodeMath")          # -> glTF roughnessFactor / metallicFactor
        mul.operation = "MULTIPLY"
        mul.label = f"{sock} factor"
        nt.links.new(sep.outputs[ch], mul.inputs[0])
        mul.inputs[1].default_value = f
        nt.links.new(mul.outputs[0], bsdf.inputs[sock])
    normal = maps["NormalGL"] if maps else perf[1] if perf else _sized(
        d["asset"], "NormalGL", NORMAL_SIZE.get(d["asset"], d.get("nsize", size)))
    nrm = tex(normal, "Non-Color")
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.uv_map = "UVMap"
    nt.links.new(nrm.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if d.get("opacity"):
        packed = perf or d.get("packed_alpha")
        op = col if packed else tex(_sized(d["asset"], "Opacity", size), "Non-Color")
        rnd = nt.nodes.new("ShaderNodeMath")
        rnd.operation = "ROUND"                       # glTF alphaMode MASK, cutoff 0.5
        nt.links.new(op.outputs["Alpha" if packed else "Color"], rnd.inputs[0])
        nt.links.new(rnd.outputs[0], bsdf.inputs["Alpha"])
        mat.surface_render_method = "DITHERED"
    elif d.get("alpha") is not None:
        bsdf.inputs["Alpha"].default_value = d["alpha"]
        mat.surface_render_method = "BLENDED"
    mat["texset"] = {"source": "ambientCG", "asset": d["asset"], "license": "CC0",
                     "tile_m": d["tile"], "size": size, "orm": orm_path.name,
                     "rough_factor": round(stats["rough_factor"], 4),
                     "metal_factor": stats["metal_factor"], "orm_ao": stats["ao"]}
    if maps:
        mat["texset"].update({"source": "prozedural", "asset": name, "license": "Eigenentwicklung"})
    if tint:
        mat["texset"]["tint"] = [round(t, 4) for t in tint]
    if d.get("image"):
        mat["texset"]["image"] = d["image"]
    return mat
