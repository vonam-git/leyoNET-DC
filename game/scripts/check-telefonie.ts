// Plan v14 C4: Telefonie und PoE im Kern - Wandschrank im Etagenverteiler, PoE-Switch (Budget), IP-Telefone (Strom nur per
// PoE), Telefonanlage auf dem Server, Anruf, QoS bei einem Engpass.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { KATALOG } from '../src/levels.js';
import { officeSlots, siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const need = ['kit_ipphone', 'kit_confphone', 'kit_poeswitch', 'kit_wallrack'];
if (!need.every((n) => kit.templates.some((t: any) => t.node === n))) { console.log('FAIL Bausatz ohne Telefonie (blender -b -P blender/tasks/kit.py)'); process.exit(1); }
const manifest = siteManifest();
const os = officeSlots();
check('Telefonplaetze an allen Arbeitsplaetzen ausser der Besprechung', os.filter((s: any) => s.kind === 'phone').length === os.filter((s: any) => s.kind === 'workstation' && s.room !== 'K').length,
  os.filter((s: any) => s.kind === 'phone').length);
check('Konferenztelefon-Platz und Wandschrank (fest)', os.some((s: any) => s.kind === 'conf') && os.some((s: any) => s.vorlage === 'kit_wallrack' && s.kind === 'fixed'));

const scenario = (extra: any = {}) => ({
  id: 'tel', modus: 'sandbox', budget: null, hardware_katalog: KATALOG, inventar: {}, buero: true,
  aufbau: [
    { vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_server', rack: 'rack_8', u: 30 },
    { vorlage: 'kit_poeswitch', rack: 'wallrack_1', u: 6, item: extra.poeItem ?? 'poe-switch-24', poe_w: extra.poeW },
    { vorlage: 'kit_ipphone', slot: 'slot_phone_B7' }, { vorlage: 'kit_ipphone', slot: 'slot_phone_B8' },
    { vorlage: 'kit_confphone', slot: 'slot_conf_K' },
  ],
  kabel: [{ from: 'sw1/01', to: 'ph1/01' }, { from: 'sw1/02', to: 'ph2/01' }, { from: 'sw1/03', to: 'ph3/01' }, { from: 'sw1/10', to: 'srv1/01' },
    { from: 'srv1/psu', to: 'pdu2/01' }],
  konfig: [
    { action: 'set_ip', device: 'srv1', ip: '192.168.20.5', mask: '255.255.255.0', gateway: '' },
    { action: 'set_ip', device: 'ph1', ip: '192.168.20.21', mask: '255.255.255.0', gateway: '' },
    { action: 'set_ip', device: 'ph2', ip: '192.168.20.22', mask: '255.255.255.0', gateway: '' },
    { action: 'set_ip', device: 'ph3', ip: '192.168.20.30', mask: '255.255.255.0', gateway: '' },
  ],
  ziele: [], ...extra,
});
const start = async (sc: any) => { const k: any = new EmbeddedKern({ manifest, kit, scenario: sc }); await k.send({ action: 'hello' }); return k; };

{
  const k = await start(scenario());
  const st = k.state();
  const wr = k.placed.find((p: any) => p.vorlage === 'kit_wallrack');
  check('Wandschrank im Etagenverteiler, PoE-Switch eingebaut', wr?.node === 'wallrack_1' && k.placed.some((p: any) => p.rack === 'wallrack_1' && p.vorlage === 'kit_poeswitch'));
  check('Telefone als ph1..ph3 (Konferenztelefon conf_K_phone)', ['ph1', 'ph2', 'ph3'].every((id) => k.coreId.has(id)) && k.manifest.byId.get('ph3')?.node === 'conf_K_phone');
  let info: any = await k.send({ action: 'device_info', device: 'ph1' });
  check('Telefon hat Strom per PoE (Klasse 2, Port SW1/01)', info.phone?.poe.powered && info.phone.poeClass === 2 && info.phone.poe.source === 'sw1/01', JSON.stringify(info.phone?.poe));
  info = await k.send({ action: 'device_info', device: 'ph3' });
  check('Konferenztelefon Klasse 3', info.phone?.poeClass === 3 && info.phone.poe.powered);
  let r: any = await k.send({ action: 'server_sip', device: 'srv1', enabled: true });
  check('Telefonanlage auf SRV1 eingeschaltet', r.type === 'ack', r.reason);
  for (const [ph, n] of [['ph1', '201'], ['ph2', '202'], ['ph3', '300']]) await k.send({ action: 'phone_voip', device: ph, number: n, server: '192.168.20.5' });
  info = await k.send({ action: 'device_info', device: 'ph1' });
  check('Telefon bei der Anlage angemeldet', info.phone?.registered && info.phone.voip?.number === '201', JSON.stringify(info.phone?.voip));
  r = await k.send({ action: 'phone_call', device: 'ph1', target: '202' });
  check('Anruf 201 -> 202: gute Qualitaet', r.call?.phase === 'ended' && r.call.stats?.quality === 'good', JSON.stringify(r.call));
  r = await k.send({ action: 'phone_call', device: 'ph1', target: '299' });
  check('unbekannte Nummer: 404', r.call?.phase === 'failed' && r.call.reason === '404', JSON.stringify(r.call));
  check('Ziel-Pruefung des Kerns: poePowered und call', (await import('../../vendor/leyonet/src/core/index.ts')).evaluateGoal(k._simT(), { id: 'x', text: '', check: { type: 'call', from: 'ph2', to: 'ph1' } }).passed);
}
{
  // 65 W: 2 Telefone (7 W) + Konferenz (15.4 W) passen; mit Budget 20 W bleibt das letzte (nach Portnummer) dunkel
  const k = await start(scenario({ poeItem: 'none', poeW: 20 }));
  const info: any = await k.send({ action: 'device_info', device: 'ph3' });
  check('PoE-Budget aufgebraucht: Konferenztelefon dunkel (budget)', !info.phone.poe.powered && info.phone.poe.reason === 'budget', JSON.stringify(info.phone.poe));
  const r: any = await k.send({ action: 'phone_call', device: 'ph3', target: '192.168.20.21' });
  check('ohne Strom kein Anruf', r.call.phase === 'failed', JSON.stringify(r.call));
}
{
  const k = await start(scenario());
  const r: any = await k.send({ action: 'port_rate', device: 'sw1', port: 1, kbps: 1000 });
  check('Engpass nur im Aufbau', r.type === 'reject');
  const q: any = await k.send({ action: 'qos', device: 'sw1', enabled: true });
  check('QoS am Switch einschaltbar', q.type === 'ack' && !!k.t.devices.find((d: any) => d.id === k.coreId.get('sw1'))?.qos, q.reason);
}
process.exit(ok ? 0 : 1);
