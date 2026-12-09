// Plan v13 B3: Buerotrakt im Kern - Datendosen fest am Gebaeude-Panel, Desktop-PC, Notebook im Dock, DHCP/Ping vom
// Arbeitsplatz bis ins Rechenzentrum, Level-Pruefung der Gebaeudeverkabelung, Netzplan.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { reduceState } from '../src/kern.js';
import { KATALOG } from '../src/levels.js';
import { checkBuero, validateLevel } from '../src/levelcheck.js';
import { planModel } from '../src/netplan.js';
import { DOSEN, officeSlots, siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const manifest = siteManifest();
const need = ['kit_wall_outlet', 'kit_desktop_pc', 'kit_dock'];
if (!need.every((n) => kit.templates.some((t: any) => t.node === n))) {
  console.log('FAIL Bausatz ohne Buero-Geraete (blender -b -P blender/tasks/kit.py)');
  process.exit(1);
}

// --- Standort-Manifest
const os = officeSlots();
// Plan v14 C3: 28 im Bestand + 20 im Ostfluegel; die Bestands-Dosen behalten ihre Nummern (wd1-wd28), der Ostfluegel kommt hinten dran
check('48 Datendosen als feste Plaetze', os.filter((s: any) => s.vorlage === 'kit_wall_outlet').length === 48 && DOSEN.length === 48, DOSEN.slice(0, 3).join(' '));
check('Ostfluegel-Dosen hinten: C, L, E, D', DOSEN[27] === 'K-06' && DOSEN[28] === 'C-01' && DOSEN.at(-1) === 'D-02', DOSEN.slice(26, 30).join(' '));
check('Docks an den Notebook-Dock-Plaetzen', os.filter((s: any) => s.vorlage === 'kit_dock').length === os.filter((s: any) => s.ws === 'notebook_dock').length);
check('Dosen der Reihe nach: Bueros, Servicedesk, Besprechung', DOSEN[0] === 'B-01' && DOSEN[14] === 'S-01' && DOSEN[22] === 'K-01');

// --- ohne Buero: nichts davon im Kern
const plain: any = new EmbeddedKern({ manifest, scenario: { id: 'ohne', modus: 'sandbox', budget: null, hardware_katalog: KATALOG, inventar: {}, ziele: [] }, kit });
await plain.send({ action: 'hello' });
check('Level ohne Buero: keine Dosen, keine Docks', !plain.manifest.json.devices.some((d: any) => /^(wd|dk)/.test(d.id)));
let r: any = await plain.send({ action: 'install', item: 'desktop-pc', slot: 'slot_ws_B1' });
check('Level ohne Buero: Arbeitsplatz nimmt nichts an', r.type === 'reject', r.reason);

// --- Buero-Level: Rack mit Switch + Gebaeude-Panel, Router als DHCP-Server, Arbeitsplaetze
const scenario = {
  id: 'buero', modus: 'sandbox', budget: null, hardware_katalog: KATALOG, inventar: {}, buero: true,
  gebaeude: { panel: 'pp1', dosen: { 'B-01': 1, 'B-03': 2, 'B-05': 3, 'S-01': 5 } },
  aufbau: [
    { vorlage: 'kit_rack', slot: 'slot_rack_8' },
    { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42, etikett: 'Gebäude' },
    { vorlage: 'kit_switch', rack: 'rack_8', u: 41 },
    { vorlage: 'kit_desktop_pc', slot: 'slot_ws_B1' },
    { vorlage: 'kit_notebook', slot: 'slot_ws_B2' },
  ],
  ziele: [{ id: 'p', typ: 'core', text: 'PC pingt den Kollegen', check: { type: 'ping', from: 'pc1', to: '192.168.10.12' } }],
};
const k: any = new EmbeddedKern({ manifest, scenario, kit });
let st: any = null;
k.onMessage((m: any) => { st = reduceState(st, m); });
const send = (i: any) => k.send(i) as Promise<any>;
await send({ action: 'hello' });
await Promise.resolve();
const dose = (id: string) => st.devices.find((d: any) => d.dose === id)?.id;
check('Dosen im Kern (wd, Beschriftung)', st.devices.filter((d: any) => d.id.startsWith('wd')).length === 48 && !!dose('B-01'), dose('B-01'));
check('Desktop-PC pc1 am Platz B1 (immer an)', st.placed.some((p: any) => p.node === 'ws_B1_pc' && p.ids[0] === 'pc1') && st.power.pc1 === 'on');
check('Notebook nb1 steckt im Dock', st.docked && Object.values(st.docked).includes('nb1'), JSON.stringify(st.docked));
const dk = Object.keys(st.docked)[0];
check('Gebaeude-Leitungen: 4 feste Leitungen auf pp1', st.trunks.filter((t: any) => t.building && t.b === 'pp1').length === 4);
check('Dose B-03 -> pp1 Port 02', k._trunkFar(`${dose('B-03')}/01`) === 'pp1/02' && k._trunkFar('pp1/02') === `${dose('B-03')}/01`);
check('Dose ohne Leitung: nicht verbunden', k._trunkFar(`${dose('B-02')}/01`) === null);
check('Gebaeude-Leitungen werden nicht in der Rinne gezeichnet', st.trunks.filter((t: any) => !t.building).length === 0);
r = await send({ action: 'uninstall', device: dose('B-01') });
check('Datendose laesst sich nicht ausbauen', r.type === 'reject', r.reason);
r = await send({ action: 'link', from: 'nb1/01', to: `${dose('B-05')}/01`, cable: { item: 'patch-cat6-3.0-grau' } });
check('Notebook im Dock: Kabel ans Dock, nicht ans Notebook', r.type === 'reject' && /Dock/.test(r.reason), r.reason);

// Router als DHCP-Server am Switch, PC und Dock an die Dosen, Dosen am Panel auf den Switch gepatcht
await send({ action: 'install', item: 'router-4', rack: 'rack_8', u: 39 });
const cab = { item: 'patch-cat6-3.0-grau' };
for (const [a, b] of [['pc1/01', `${dose('B-01')}/01`], [`${dk}/01`, `${dose('B-03')}/01`], ['pp1/01', 'sw1/01'], ['pp1/02', 'sw1/02'], ['rt1/01', 'sw1/24']]) {
  r = await send({ action: 'link', from: a, to: b, cable: cab });
  check(`Kabel ${a} <-> ${b}`, r.type === 'ack', r.reason ?? '');
}
check('Kern-Verbindung PC <-> Switch ueber Dose und Panel', k.links.some((l: any) => l.coreCable && [l.a, l.b].includes('pp1/01')));
check('Kern-Verbindung Notebook (Dock) <-> Switch', k.links.some((l: any) => l.coreCable && [l.a, l.b].includes('pp1/02')));
check('Link-LED am PC', st.leds['pc1/led_p01'] === 'on');
check('Dock: Link-LED aus, solange das Notebook aus ist', st.leds[`${dk}/led_p01`] === 'off' && st.leds[`${dk}/led_pwr`] === 'on');
// feste Adressen (DHCP-Server-Einrichtung ist Sache von B4) - PC und Notebook im selben Netz
await send({ action: 'power', device: 'nb1', on: true });
check('Dock: Link-LED an mit eingeschaltetem Notebook', st.leds[`${dk}/led_p01`] === 'on');
r = await send({ action: 'set_ip', device: 'pc1', ip: '192.168.10.11', mask: '255.255.255.0' });
check('PC: Adresse setzen', r.type === 'ack', r.reason ?? '');
await send({ action: 'set_ip', device: 'nb1', ip: '192.168.10.12', mask: '255.255.255.0' });
r = await send({ action: 'host_ping', device: 'pc1', target: '192.168.10.12' });
check('Ping PC -> Notebook im Dock (Dose, Panel, Switch)', r.ok === true, (r.lines ?? []).slice(-1)[0]);
await new Promise((res) => setTimeout(res, 50));
check('Ziel «PC pingt» erfuellt', k._goalsNow().find((g: any) => g.id === 'p')?.done === true);

// Netzplan: benutzte Dosen und Dock sichtbar, unbenutzte nicht
const plan = planModel(st);
const ids = new Set(plan.nodes.map((n: any) => n.id));
check('Netzplan: PC, Dosen B-01/B-03, Dock, Notebook', ['pc1', dose('B-01'), dose('B-03'), dk, 'nb1'].every((x) => ids.has(x)) && !ids.has(dose('K-06')), [...ids].join(' '));
check('Netzplan: Dose heisst «Dose B-01»', plan.nodes.find((n: any) => n.id === dose('B-01'))?.label === 'Dose B-01');

// Notebook aus dem Dock nehmen und zurueck: Verbindung geht und kommt
r = await send({ action: 'uninstall', device: 'ws_B2_notebook' });
check('Notebook aus dem Dock genommen', r.type === 'ack', r.reason ?? '');
const dockPath = () => k.links.some((l: any) => l.coreCable && ([l.a, l.b].includes('pp1/02') || [l.a, l.b].includes(`${dk}/01`)));
check('ohne Notebook: Dock-Leitung ohne Kern-Verbindung', !dockPath());
r = await send({ action: 'install', item: 'notebook', slot: 'slot_ws_B2' });
check('Notebook zurueck ins Dock: wieder verbunden', dockPath() && k.t.cables.length === 3, r.reason ?? '');
r = await send({ action: 'install', item: 'notebook', slot: 'slot_ws_B1' });
check('PC-Platz nimmt kein Notebook', r.type === 'reject', r.reason);
r = await send({ action: 'install', item: 'desktop-pc', slot: 'slot_ws_B3' });
check('Notebook-Platz nimmt keinen Desktop-PC', r.type === 'reject', r.reason);

// --- Level-Pruefung
const e1 = checkBuero({ gebaeude: { panel: 'pp1' } }).errors;
check('Pruefung: Gebaeudeverkabelung ohne Buero', e1.length === 1, e1.join(' '));
const e2 = checkBuero({ buero: true, gebaeude: { panel: 'pp1', dosen: { 'B-01': 1, 'B-02': 1, 'X-99': 3, 'S-01': 30 } } }).errors;
check('Pruefung: doppelter Port, unbekannte Dose, Port > 24', e2.length === 3, e2.join(' | '));
const lv = { id: 'XBUERO', title: 'Buero', text: 'x', custom: true, scenario: { ...scenario, modus: 'katalog', budget: 1000 } };
check('Pruefung: gueltiges Buero-Level', validateLevel(lv).errors.length === 0, validateLevel(lv).errors.join(' '));
process.exit(ok ? 0 : 1);
