// Plan v14 C6: Stoerungen in Telefonie und WLAN - Telefon dunkel (PoE am Port aus), Gespraech abgehackt (QoS-Vertrauen weg),
// WLAN weg (AP ohne PoE), Gaeste sehen das Buero-Netz (Gaeste-SSID im Buero-VLAN). Ticket kommt, Loesung schliesst es.
import { readFileSync } from 'node:fs';
import { EmbeddedKern, FAULTS, TICKET_CAT, TICKET_PRIO } from '../src/embedded-kern.js';
import { FAULT_FEATURE } from '../src/features.js';
import { KATALOG } from '../src/levels.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const manifest = siteManifest();
const NEU = ['poe_phone', 'voice_qos', 'ap_down', 'guest_vlan'];
check('Neue Arten mit Name, Prioritaet, Kategorie, Funktionsschalter', NEU.every((k) => FAULTS[k] && TICKET_PRIO[k] && TICKET_CAT[k] && FAULT_FEATURE[k]));

const scenario = {
  id: 'c6s', modus: 'sandbox', budget: null, hardware_katalog: KATALOG, inventar: {}, buero: true,
  gebaeude: { panel: 'pp1', ap: { K: 22 } },
  aufbau: [
    { vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42 },
    { vorlage: 'kit_poeswitch', rack: 'rack_8', u: 41, item: 'poe-switch-24' },
    { vorlage: 'kit_router', rack: 'rack_8', u: 39 }, { vorlage: 'kit_wlc', rack: 'rack_8', u: 38 }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 36 },
    { vorlage: 'kit_ap', slot: 'slot_ap_K' }, { vorlage: 'kit_ipphone', slot: 'slot_phone_B2' },
  ],
  kabel: [{ from: 'pp1/22', to: 'sw1/22' }, { from: 'sw1/24', to: 'rt1/01' }, { from: 'sw1/20', to: 'wc1/01' }, { from: 'sw1/03', to: 'ph1/01' }],
  konfig: [
    { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown',
      'exit', 'ip dhcp pool BUERO', 'network 192.168.10.0 255.255.255.0', 'default-router 192.168.10.1', 'option 43 ip 192.168.10.5', 'end'] },
    { action: 'set_ip', device: 'wc1', ip: '192.168.10.5', mask: '255.255.255.0', gateway: '192.168.10.1' },
    { action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Büro', password: 'geheim123', vlan: 1, band: 'both' },
      { id: 2, name: 'GAESTE', ssid: 'Gäste', password: 'willkommen1', vlan: 30, band: 'both' }] },
    { action: 'qos', device: 'sw1', enabled: true },
  ],
  ziele: [],
};
const k: any = new EmbeddedKern({ manifest, kit, scenario });
await k.send({ action: 'hello' });
const kinds = new Set(k.faultCandidates().map((c: any) => `${c.kind}:${c.target}`));
check('Kandidaten: ph1, ap1, sw1 (QoS), wc1 (Gaeste)', ['poe_phone:ph1', 'ap_down:ap1', 'voice_qos:sw1', 'guest_vlan:wc1'].every((x) => kinds.has(x)), [...kinds].filter((x) => NEU.some((n) => x.startsWith(n))).join(' '));
const fault = async (kind: string, target: string) => {
  const r = await k.send({ action: 'fault', kind, target });
  return k.tickets.find((t: any) => t.id === r.ticket);
};
const solved = (t: any) => k.tickets.find((x: any) => x.id === t.id).solved !== null;
const cons = async (dev: string, lines: string[]) => {
  const s = await k.send({ action: 'console_open', device: dev, from: 'kvm1' });
  if (s.type !== 'ack') return s;
  let out: any = null;
  for (const line of lines) out = await k.send({ action: 'console', session: s.session, line });
  return out;
};

// 1. Telefon dunkel
let t = await fault('poe_phone', 'ph1');
let info = await k.send({ action: 'device_info', device: 'ph1' });
check('Telefon dunkel: Ticket mit Person (Platz B2) und Port', t?.reporter?.includes('B2') && t.port === 'sw1/03' && !info.phone.poe.powered && info.phone.poe.reason === 'portOff', `${t?.reporter} ${t?.port} ${info.phone.poe.reason}`);
check('Telefon dunkel: offen, bis PoE wieder an ist', !solved(t));
let out = await cons('sw1', ['enable', 'configure terminal', 'interface fa0/3', 'power inline auto', 'end']);
check('power inline auto loest das Ticket', solved(t), out?.lines?.join(' | ') ?? out?.reason);

// 2. Gespraech abgehackt
t = await fault('voice_qos', 'sw1');
check('Gespraech abgehackt: DSCP-Vertrauen weg', k.t.devices.find((d: any) => d.id === k.coreId.get('sw1')).qos?.trust === false && !solved(t));
out = await cons('sw1', ['enable', 'configure terminal', 'mls qos trust dscp', 'end']);
check('mls qos trust dscp loest das Ticket', solved(t), out?.lines?.join(' | '));

// 3. WLAN weg
t = await fault('ap_down', 'ap1');
check('WLAN weg: Text nennt das Sitzungszimmer, AP ohne Strom', /Sitzungszimmer/.test(t?.text ?? '') && !(await k.send({ action: 'device_info', device: 'ap1' })).ap.poe.powered, t?.text);
await k.send({ action: 'qos', device: 'sw1', enabled: true }); // keine Wirkung auf das Ticket
check('WLAN weg: noch offen', !solved(t));
out = await cons('sw1', ['enable', 'configure terminal', 'interface fa0/22', 'power inline auto', 'end']);
check('PoE am AP-Port wieder an loest das Ticket', solved(t), out?.lines?.join(' | '));

// 4. Gaeste sehen das Buero-Netz
t = await fault('guest_vlan', 'wc1');
const prof = () => k.t.devices.find((d: any) => d.id === k.coreId.get('wc1')).wlc.profiles.find((p: any) => p.id === 2);
check('Gaeste-SSID im Buero-VLAN', prof().vlan === 1 && t.vlan === 30 && !solved(t), prof().vlan);
await k.send({ action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Büro', password: 'geheim123', vlan: 1, band: 'both' },
  { id: 2, name: 'GAESTE', ssid: 'Gäste', password: 'willkommen1', vlan: 30, band: 'both' }] });
check('VLAN 30 zurueck loest das Ticket', solved(t));
check('Rueckfrage-Antworten fuer alle neuen Arten', NEU.every((kind) => !/Keine weiteren Angaben/.test(k._ticketAnswer(k.tickets.find((x: any) => x.kind === kind)))));
console.log(ok ? 'ALLE OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
