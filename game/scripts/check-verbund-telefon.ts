// Plan v17 K7: Verbund-Aufgabe V6 - Telefone hinter den Dosen (PoE), Telefonanlage mit SIP-Trunk zur Zentrale, Anruf beim
// Partner-Standort (Referenz mit eigener Anlage). Aufbau per Absichten, Router-Konfiguration ueber den Szenario-Weg (cli).
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { HUB_IP, partnerSeat, seatPlan, taskById, verbundLevel } from '../src/verbund.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const load = (p: string) => JSON.parse(readFileSync(new URL(`../../assets/out/${p}`, import.meta.url), 'utf8'));
const SEAT = 5;
const p = seatPlan(SEAT);
const lv: any = verbundLevel('V6', SEAT);
check('Aufgabe V6 mit Telefonen hinter Dose 11/12', !!taskById('V6') && lv.scenario.dosen['pp1/11']?.type === 'ipphone');
const k: any = new EmbeddedKern({ manifest: load('room_v3.manifest.json'), scenario: lv.scenario, kit: load('kit.kit.json') });
await k.send({ action: 'hello' });
const must = async (i: any) => { const r = await k.send(i); if (r.type !== 'ack') check(`${i.action} ${JSON.stringify(i).slice(0, 80)}`, false, r.reason); return r; };
for (const [item, qty] of Object.entries({ 'rack-42he': 1, 'patchpanel-24': 1, 'router-4': 1, 'poe-switch-24': 1, 'server-1u': 1, 'strom-c13-2.0': 3, 'patch-cat6-1.0-gelb': 6, 'patch-cat6-2.0-gruen': 2 })) await must({ action: 'buy', item, qty });
await must({ action: 'install', item: 'rack-42he', slot: 'slot_rack_8' });
for (const [item, u] of [['patchpanel-24', 42], ['poe-switch-24', 40], ['router-4', 35], ['server-1u', 33]] as const) await must({ action: 'install', item, rack: 'rack_8', u });
const pdu = k.manifest.json.devices.map((d: any) => d.id).filter((id: string) => /^pdu\d/.test(id))[0];
for (const [d, n] of [['rt1', '01'], ['sw1', '02'], ['srv1', '03']]) await must({ action: 'link', from: `${d}/psu`, to: `${pdu}/${n}`, cable: { item: 'strom-c13-2.0' } });
await must({ action: 'link', from: 'srv1/01', to: 'sw1/02', cable: { item: 'patch-cat6-2.0-gruen' } });
for (const [a, b] of [['rt1/01', 'pp1/24'], ['rt1/02', 'sw1/01'], ['pp1/11', 'sw1/11'], ['pp1/12', 'sw1/12']]) await must({ action: 'link', from: a, to: b, cable: { item: 'patch-cat6-1.0-gelb' } });
const L = p.lan(10);
k._inSetup = true;
await must({ action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'interface eth0', `ip address ${p.wan} 255.255.255.252`, 'ip nat outside', 'no shutdown', 'exit',
  'interface eth1', `ip address ${L}.1 255.255.255.0`, 'ip nat inside', 'no shutdown', 'exit', `ip route 0.0.0.0 0.0.0.0 ${p.gw}`,
  `ip dhcp excluded-address ${L}.1 ${L}.20`, 'ip dhcp pool LAN', `network ${L}.0 255.255.255.0`, `default-router ${L}.1`, 'exit', 'end', 'write memory'] });
k._inSetup = false;
await must({ action: 'set_ip', device: 'srv1', ip: `${L}.10`, mask: '255.255.255.0', gateway: `${L}.1` });
const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
check('Telefon per PoE mit Adresse', g().d1, JSON.stringify(g()));
check('Trunk ohne Telefonanlage abgelehnt', (await k.send({ action: 'server_pbx', device: 'srv1', trunk: { provider: HUB_IP } })).type === 'reject');
await must({ action: 'server_sip', device: 'srv1', enabled: true });
check('intern: 201 ruft 202', g().in, JSON.stringify(k.goals().find((x: any) => x.id === 'in')));
check('ohne Trunk kein Anruf beim Partner', !g().pa);
await must({ action: 'server_pbx', device: 'srv1', trunk: { provider: HUB_IP, user: p.sipUser, password: 'falsch', ddi: p.ddi }, dialPlan: [{ pattern: '0.', action: 'trunk' }] });
check('falsches Trunk-Passwort: kein Anruf', !g().pa);
let info = await k.send({ action: 'device_info', device: 'srv1' });
check('Trunk-Zustand sichtbar (fehlgeschlagen)', info.sipTrunk === 'failed', info.sipTrunk);
await must({ action: 'server_pbx', device: 'srv1', trunk: { provider: HUB_IP, user: p.sipUser, password: p.pw, ddi: p.ddi }, dialPlan: [{ pattern: '0.', action: 'trunk' }] });
info = await k.send({ action: 'device_info', device: 'srv1' });
check('Trunk angemeldet', info.sipTrunk === 'registered', info.sipTrunk);
const pa = k.goals().find((x: any) => x.id === 'pa');
check(`Anruf beim Partner (Platz ${partnerSeat(SEAT)}, Referenz-Anlage)`, pa.done, JSON.stringify(pa));
// Telefon hinter der Dose direkt bedienen (3D-Telefon auf dem Pult): Anruf auf die Nummer aus dem Auftragsblatt
const ph = await k.send({ action: 'device_info', device: 'dose:pp1/11' });
check('Telefon hinter Dose 11: Strom per PoE, angemeldet', ph.phone?.poe?.powered && ph.phone?.registered, JSON.stringify(ph.phone ?? ph).slice(0, 160));
const tel = `${seatPlan(partnerSeat(SEAT)).ddi}201`;
const call = await k.send({ action: 'phone_call', device: 'dose:pp1/11', target: tel });
check(`Anruf von Hand auf ${tel} (Nummer im Auftragsblatt)`, call.call?.stats?.received > 0, JSON.stringify(call.call ?? call).slice(0, 200));
const intern = await k.send({ action: 'phone_call', device: 'dose:pp1/12', target: '201' });
check('Anruf von Hand 202 -> 201', intern.call?.stats?.received > 0, intern.call?.reason ?? '');
check('alle Ziele erfuellt', Object.values(g()).every(Boolean), JSON.stringify(g()));
if (!ok) process.exit(1);
console.log('Verbund-Telefonie OK');
