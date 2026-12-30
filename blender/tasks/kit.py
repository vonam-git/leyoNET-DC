"""Plan v3 Etappe 2: Bausatz - je Geraetetyp EINE Vorlage (Rack 42 HE inkl. 2 PDU-0U, Switch,
Core-Switch, Patchpanel, Server, Router, Firewall, KVM, Blindplatten, Notebook). Das Spiel klont
sie zur Laufzeit (Kauf + Einbau). Polycount, Front + Turntable, Export via bake.export_kit
-> assets/out/kit.raw.glb + kit.kit.json, danach OPTIMIZE_CMD (kit.bake.json).

blender -b -P blender/tasks/kit.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bpy  # noqa: E402

import check_mesh  # noqa: E402
from lib import bake, devices, furniture, incidents, render, workplace  # noqa: E402

NAME = "kit"
render.reset_scene()

rack = devices.build_rack_42he(name="kit_rack")
for side in (-1, 1):
    devices.mount_pdu_0u(rack, devices.build_pdu(f"kit_rack_pdu_0u_{'L' if side < 0 else 'R'}", style="0u",
                                                 amps="0.0"), side=side)
devices.build_rack_doors(rack)                         # 2026-12-08: Tueren vorne/hinten (Kinder, Scharnier = Ursprung)
units = [
    devices.build_switch_24("kit_switch", seed=41),
    devices.build_switch_24("kit_coreswitch", seed=37, core=True),
    devices.build_patchpanel_24("kit_patchpanel"),
    devices.build_lwl_panel_12("kit_lwlpanel"),          # Hausplan: Glasfaser-Steigleitung (LWL-Panel 12 LC-Duplex)
    devices.build_server_1u("kit_server", seed=101),
    devices.build_router_1u("kit_router"),
    devices.build_firewall_1u("kit_firewall"),
    devices.build_kvm_1u("kit_kvm"),
    devices.build_blank(1, name="kit_blank_1u"),
    devices.build_blank(2, name="kit_blank_2u"),
    devices.build_pdu("kit_pdu_1u", style="1u", amps="0.0"),
    devices.build_ups_2u("kit_ups"),                    # Plan v9: USV 2 HE
    devices.build_isp_ont_1u("kit_isp"),                # Plan v10 N1: Provider-Uebergabepunkt (ONT)
    devices.build_switch_24("kit_poeswitch", seed=53, poe=True),   # Plan v14 C4: PoE+-Switch (802.3at)
    devices.build_wlc_1u("kit_wlc"),                    # Plan v14 C6: WLAN-Controller 1 HE
]
bench = furniture.build_bench("kit_bench")             # Plan v4 D: Pult - Gestell, Steckdosenleiste, Tischdose
desk_units = [devices.build_desk_strip("kit_desk_strip"), devices.build_table_outlet("kit_table_outlet")]
nb = furniture.build_notebook("kit_notebook")
# Plan v5 H: physische Vorfaelle - gefundener USB-Stick (BadUSB), CO2-Feuerloescher 2 kg
props_h = [incidents.build_usb_stick("kit_usbstick"), incidents.build_co2_extinguisher("kit_co2"),
           workplace.build_oscilloscope("kit_oszi")]   # Plan v17 K6: Hand-Oszilloskop (liegt auf dem Pult)
# Plan v10 B1: Kuehlung - In-Row-Kuehler (steht auf einem Rack-Platz) und Kaltgang-Einhausung (Gang 2.4 x 1.2 m)
cooler = devices.build_inrow_cooler("kit_cooler")
containment = devices.build_containment("kit_containment", length=2.4, width=1.2, height=2.0)
badge = devices.build_badge_reader("kit_badge")        # 2026-12-08: Zutritt - Badge-Leser an der Raumtuer
# Plan v13 B3: Buerokomplex - Datendose (Keystone je Buchse), Arbeitsplatz-PC (Tower + Monitor), Dockingstation
office_units = [workplace.build_wall_jack("kit_wall_outlet"), workplace.build_workstation_pc("kit_desktop_pc"),
                workplace.build_dock("kit_dock"),
                workplace.build_ip_phone("kit_ipphone"), workplace.build_conference_phone("kit_confphone"),   # Plan v14 C4
                workplace.build_access_point("kit_ap"),                                                       # Plan v14 C6
                workplace.build_printer("kit_printer"), workplace.build_tablet("kit_tablet"),                 # Plan v17 K5
                workplace.build_room_panel("kit_roompanel"),
                workplace.build_ble_sensor("kit_sensor")]                                                     # 2026-12-24: BLE-Sensor
wallrack = devices.build_wallrack_12he("kit_wallrack")  # Plan v14 C4: Wandschrank 12 HE im Etagenverteiler
easter = [workplace.build_wastebasket("kit_papierkorb"), workplace.build_paper_ball("kit_papierkugel")]  # Easteregg (User 2026-12-09)
baustelle = workplace.build_site_ladder("kit_baustelle")   # Hausplan: Elektriker bei der Arbeit
dosenrahmen = workplace.build_outlet_frame("kit_outlet_frame")  # 2026-12-24: freie Dosen-Platzierung (neue Doppeldose)

# Aufstellung nur fuer die Renders (das Spiel setzt die Transformation jeder Kopie selbst)
for k, d in enumerate(units):
    d.location = (0.9, 0.0, 0.15 + k * 0.12)
nb.location = (1.6, 0.0, 0.6)
bench.location = (1.6, 0.0, 1.0)
for k, d in enumerate(props_h):
    d.location = (2.3, 0.0, 0.6 + k * 0.3)
for k, d in enumerate(desk_units):
    d.location = (1.6, 0.0, 1.5 + k * 0.15)
cooler.location = (-0.8, 0.0, 0.0)
containment.location = (-2.9, 0.6, 0.0)
badge.location = (2.3, 0.0, 1.4)
wallrack.location = (-4.2, 0.0, 1.0)
easter[0].location = (3.2, 0.6, 0.0)
easter[1].location = (3.5, 0.6, workplace.BALL_R)
baustelle.location = (4.4, 0.8, 0.0)
dosenrahmen.location = (3.2, -0.3, 0.6)
for k, d in enumerate(office_units):
    d.location = (3.2 + k * 0.6, 0.0, 0.3)
bpy.context.view_layer.update()

ok, poly = check_mesh.report(render.RENDER_DIR / f"{NAME}_polycount.json")
if not ok:
    sys.exit("ABORT: polycount over limit")

meta = {"kit_rack": {"z_u1": rack["z_u1"], "y_front_rail": rack["y_front_rail"], "y_rear_rail": rack["y_rear_rail"],
                     "u": devices.U, "slots": int(rack["he"]), "width": rack["width"], "height": rack["height"],
                     "depth": float(rack["depth"]),
                     # Einbau-Ursprung von HE 1 im Rack-Lokalraum (glTF: x, z, -y) - Geraet: + (u-1)*u auf y
                     "mount_gltf": [0.0, rack["z_u1"], -rack["y_front_rail"]]}}
meta["kit_bench"] = {"z_u1": bench["z_u1"], "y_front_rail": bench["y_front_rail"], "y_rear_rail": bench["y_rear_rail"],
                     "u": devices.U, "slots": int(bench["he"]), "width": bench["width"], "height": bench["height"],
                     "depth": float(bench["depth"]), "mount_gltf": [0.0, bench["z_u1"], -bench["y_front_rail"]]}
for d in [*units, *desk_units]:
    meta[d.name] = {"depth": float(d.get("depth", 0.0))}
meta["kit_wallrack"] = {"z_u1": wallrack["z_u1"], "y_front_rail": wallrack["y_front_rail"], "y_rear_rail": wallrack["y_rear_rail"],
                        "u": devices.U, "slots": int(wallrack["he"]), "width": wallrack["width"], "height": wallrack["height"],
                        "depth": float(wallrack["depth"]), "mount_gltf": [0.0, wallrack["z_u1"], -wallrack["y_front_rail"]]}
meta["kit_ipphone"] = {"footprint": [workplace.PHONE_W, workplace.PHONE_D]}
meta["kit_confphone"] = {"footprint": [2 * workplace.CONF_R, 2 * workplace.CONF_R]}
meta["kit_printer"] = {"footprint": [workplace.PRN_W, workplace.PRN_D], "height": workplace.PRN_H}   # Plan v17 K5
meta["kit_tablet"] = {"footprint": [workplace.TAB_W, 0.10]}
meta["kit_roompanel"] = {"footprint": [workplace.PANEL_W, workplace.PANEL_H], "wall": True}
meta["kit_sensor"] = {"footprint": [workplace.SENS_W, workplace.SENS_D + 0.010], "height": workplace.SENS_H + 0.003}
meta["kit_ap"] = {"footprint": [2 * workplace.AP_R, 2 * workplace.AP_R], "ceiling": True}
meta["kit_papierkorb"] = {"r0": workplace.BIN_R0, "r1": workplace.BIN_R1, "height": workplace.BIN_H}
meta["kit_papierkugel"] = {"r": workplace.BALL_R}
meta["kit_baustelle"] = {"ceiling": workplace.CEIL_H, "height": workplace.LADDER_H}
meta["kit_notebook"] = {"footprint": [furniture.NB_W, furniture.NB_D]}
meta["kit_desktop_pc"] = {"footprint": [workplace.PC_W, workplace.PC_D]}
meta["kit_dock"] = {"footprint": [workplace.DOCK_W, workplace.DOCK_D]}
meta["kit_cooler"] = {"width": float(cooler["width"]), "height": float(cooler["height"]), "depth": float(cooler["depth"])}
meta["kit_containment"] = {"length": float(containment["length"]), "width": float(containment["width"]),
                           "height": float(containment["height"])}

objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
for obj in objs:
    if obj.get("leyonet_overlay") == "port":
        obj.hide_render = True  # Unsichtbare Klickflaechen im Spiel
render.setup_lights(objs)
render.render_front(NAME, objs, res_long=1600, samples=32, front=(0, -1, 0))
render.render_turntable(NAME, objs, frames=8, res=(960, 720), samples=12, elevation=0.4)

templates = [rack, *units, nb, bench, *desk_units, *props_h, cooler, containment, badge, *office_units, wallrack, *easter, baustelle, dosenrahmen]
for t in templates:   # Vorlagen fuer den Export in den Ursprung (Spiel klont + positioniert)
    t.location = (0.0, 0.0, 0.0)
bpy.context.view_layer.update()
path, kit = bake.export_kit(NAME, templates, meta)
print(f"DONE {path} {path.stat().st_size / 1e6:.1f} MB, {len(kit['templates'])} Vorlagen")
