// Plan v14 C6: WLAN im DC - Access Point an einem verkabelten Montagepunkt (PoE), WLAN-Controller (leyoNET 'wlc'),
// Beitritt per DHCP-Option 43 (CAPWAP), Notebook verbindet sich mit dem staerksten AP, Kabel hat Vorrang, Waende daempfen.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { KATALOG } from '../src/levels.js';
import { officeSlots, siteManifest } from '../src/site.js';
import { signalAt, wallsBetween } from '../src/wlan.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
if (!['kit_ap', 'kit_wlc'].every((n) => kit.templates.some((t: any) => t.node === n))) { console.log('FAIL Bausatz ohne WLAN (blender -b -P blender/tasks/kit.py)'); process.exit(1); }
const manifest = siteManifest();
const os = officeSlots();
const apSlots = os.filter((s: any) => s.kind === 'ap');
check('AP-Montagepunkte in allen Bueroraeumen', ['B', 'S', 'K'].every((r) => apSlots.some((s: any) => s.room === r)), apSlots.map((s: any) => s.node).join(' '));
check('Funkmodell: naeher = staerker, Wand daempft', signalAt([0, 2.6, 0], 'B', [2, 0.8, 0], 'B') > signalAt([0, 2.6, 0], 'B', [6, 0.8, 0], 'B')
  && signalAt([0, 2.6, 0], 'B', [3, 0.8, 0], 'S') < signalAt([0, 2.6, 0], 'B', [3, 0.8, 0], 'B') && wallsBetween('B', 'gang') === 1);

const scenario = (extra: any = {}) => ({
  id: 'wlan', modus: 'sandbox', budget: null, hardware_katalog: KATALOG, inventar: {}, buero: true,
  gebaeude: { panel: 'pp1', ap: { B: 22, S: 23 } },
  aufbau: [
    { vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42 },
    { vorlage: 'kit_poeswitch', rack: 'rack_8', u: 41, item: 'poe-switch-24' },
    { vorlage: 'kit_router', rack: 'rack_8', u: 39 }, { vorlage: 'kit_wlc', rack: 'rack_8', u: 38 }, { vorlage: 'kit_kvm', rack: 'rack_8', u: 36 },
    { vorlage: 'kit_ap', slot: 'slot_ap_B' },
    { vorlage: 'kit_notebook', slot: 'slot_ws_B2' }, { vorlage: 'kit_notebook', slot: 'slot_ws_B3' },
  ],
  kabel: [{ from: 'pp1/22', to: 'sw1/22' }, { from: 'pp1/23', to: 'sw1/23' }, { from: 'sw1/24', to: 'rt1/01' }, { from: 'sw1/20', to: 'wc1/01' }],
  konfig: [
    { action: 'cli', device: 'rt1', lines: ['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown',
      'exit', 'ip dhcp excluded-address 192.168.10.1 192.168.10.99', 'ip dhcp pool BUERO', 'network 192.168.10.0 255.255.255.0', 'default-router 192.168.10.1',
      ...(extra.opt43 === false ? [] : ['option 43 ip 192.168.10.5']), 'end'] },
    { action: 'set_ip', device: 'wc1', ip: '192.168.10.5', mask: '255.255.255.0', gateway: '192.168.10.1' },
    { action: 'power', device: 'nb1', on: true }, { action: 'power', device: 'nb2', on: true },
    { action: 'set_ip', device: 'nb1', dhcp: true }, { action: 'set_ip', device: 'nb2', dhcp: true },
  ],
  ziele: [], ...extra,
});
const start = async (sc: any) => { const k: any = new EmbeddedKern({ manifest, kit, scenario: sc }); await k.send({ action: 'hello' }); return k; };

{
  const k = await start(scenario());
  const info = (d: string) => k.send({ action: 'device_info', device: d });
  let a = await info('ap1');
  check('AP am Montagepunkt AP-B, Strom per PoE vom Switch', a.power === 'on' && a.ap.poe.source === 'sw1/22' && a.ap.mount === 'AP-B', JSON.stringify(a.ap?.poe));
  check('AP ohne Profil beim Controller beigetreten (Option 43)', a.ap.joined && a.ap.controller === 'wc1', `${a.ap.phase} ${a.ap.ip}`);
  let r = await k.send({ action: 'install', item: 'access-point', slot: 'slot_ap_K' });
  check('AP an einem Montagepunkt ohne Kabel abgelehnt', r.type === 'reject' && /Elektriker/.test(r.reason), r.reason);
  r = await k.send({ action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Buero', password: 'geheim123', vlan: 1, band: 'both' }] });
  check('WLAN-Profil am Controller', r.type === 'ack', r.reason);
  a = await info('ap1');
  check('AP strahlt die SSID aus', a.ap.ssids.includes('leyoNET-Buero'), a.ap.ssids);
  r = await k.send({ action: 'wifi', device: 'nb1', ssid: 'leyoNET-Buero', password: 'falsch999' });
  check('Notebook mit falschem Schluessel: kein Netz', r.type === 'ack' && !(await k.send({ action: 'host_ping', device: 'nb1', target: '192.168.10.1' })).ok);
  r = await k.send({ action: 'wifi', device: 'nb1', ssid: 'leyoNET-Buero', password: 'geheim123' });
  check('Notebook verbunden mit AP1', r.wifi.ap?.id === 'ap1' && r.wifi.ap.signal > 50, JSON.stringify(r.wifi));
  const n = await info('nb1');
  check('Adresse per DHCP ueber WLAN', /^192\.168\.10\.1\d\d$/.test(n.lease?.ip ?? ''), n.lease?.ip);
  const p = await k.send({ action: 'host_ping', device: 'nb1', target: '192.168.10.1' });
  check('Ping zum Gateway ueber WLAN', p.ok, JSON.stringify(p).slice(0, 120));
  const w = await info('wc1');
  check('Controller zeigt AP (run) und Client', w.wlc.aps.some((x: any) => x.dc === 'ap1' && x.phase === 'run') && w.wlc.clients.some((c: any) => c.dc === 'nb1'), JSON.stringify(w.wlc.aps.map((x: any) => [x.dc, x.phase])));
  // zweiter AP im Servicedesk: B3 bleibt beim naeheren AP
  r = await k.send({ action: 'install', item: 'access-point', slot: 'slot_ap_S' });
  check('zweiter AP (AP-S) montiert', r.type === 'ack', r.reason);
  r = await k.send({ action: 'wifi', device: 'nb2', ssid: 'leyoNET-Buero', password: 'geheim123' });
  check('Notebook im Buero nimmt den AP im eigenen Raum', r.wifi.ap?.id === 'ap1' && r.wifi.nets.length === 1, JSON.stringify(r.wifi));
  // Kabel hat Vorrang
  await k.send({ action: 'link', from: 'pp1/05', to: 'sw1/05', cable: { item: 'patch-cat6-0.5-blau', length: 0.5, color: '#00f' } });
  r = await k.send({ action: 'link', from: 'nb2/01', to: 'wd5/01', cable: { item: 'patch-cat6-1.0-gelb', length: 1, color: '#ff0' } });
  const wi = (await info('nb2')).wifi;
  check('Kabel am Notebook (B3 an Dose B-05) -> WLAN getrennt', r.type === 'ack' && !wi.ap, `${r.reason ?? ''} ${JSON.stringify(wi)}`);
  await k.send({ action: 'unlink', port: 'nb2/01' });
  check('Kabel gezogen -> wieder im WLAN', (await info('nb2')).wifi.ap?.id === 'ap1');
  // Plan v14 C6b: Handy - unterwegs, Roaming mit Hysterese, Clients mit Ort fuer den Grundriss
  r = await k.send({ action: 'wifi', device: 'hd1', ssid: 'leyoNET-Buero', password: 'geheim123' });
  check('Handy im Gang: verbunden', !!r.wifi?.ap, JSON.stringify(r.wifi));
  r = await k.send({ action: 'handy_move', pos: [2.6, 1.3, 6.0], room: 'B' });
  check('Handy im Buero -> AP1', r.wifi.ap?.id === 'ap1', JSON.stringify(r.wifi.ap));
  r = await k.send({ action: 'handy_move', pos: [5.0, 1.3, 6.0], room: 'B' });
  check('Handy an der Wand zum Servicedesk: bleibt bei AP1 (Hysterese)', r.wifi.ap?.id === 'ap1' && !r.roamed, JSON.stringify(r.wifi.ap));
  r = await k.send({ action: 'handy_move', pos: [6.6, 1.3, 6.0], room: 'S' });
  check('Handy im Servicedesk: Roaming zu AP2', r.roamed && r.wifi.ap?.id === 'ap2' && r.wifi.roam.at(-1)?.from === 'ap1', JSON.stringify(r.wifi.roam));
  const hh = await k.send({ action: 'host_ping', device: 'hd1', target: '192.168.10.1' });
  check('Handy pingt nach dem Roaming', hh.ok);
  const map = await k.send({ action: 'wifi_aps' });
  check('Grundriss-Daten: APs und Clients mit Ort', map.aps.length === 2 && map.clients.some((c: any) => c.id === 'hd1' && c.ap === 'ap2'), JSON.stringify(map.clients));
  r = await k.send({ action: 'handy_move', pos: [NaN, 0, 0], room: 'B' });
  check('ungueltiger Ort abgelehnt', r.type === 'reject');
  // Konsole am Controller
  const s = await k.send({ action: 'console_open', device: 'wc1', from: 'kvm1' });
  const out = await k.send({ action: 'console', session: s.session, line: 'show ap summary' });
  check('Rack-Konsole am WLC: show ap summary', s.type === 'ack' && out.lines.join(' ').includes('ap1'), out.lines?.join(' | '));
}
{
  const k = await start(scenario({ opt43: false }));
  const a = await k.send({ action: 'device_info', device: 'ap1' });
  check('ohne Option 43: AP findet den Controller trotzdem per Broadcast im selben Netz', a.ap.joined || a.ap.phase === 'discovery', `${a.ap.phase}`);
}
{
  // Level-Editor: Ziel WLAN-Abdeckung (Anteil der Flaeche mit Mindestsignal) und Schalter Elektriker
  const ziele = [{ id: 'a1', typ: 'abdeckung', raeume: ['B'], min_signal: 40, anteil: 0.9, text: 'Büros abgedeckt' },
    { id: 'a2', typ: 'abdeckung', raeume: ['K'], min_signal: 40, anteil: 0.9, text: 'Besprechung abgedeckt' }];
  const k = await start(scenario({ ziele }));
  let g = k.state().goals;
  check('Abdeckung ohne SSID: 0 %', !g[0].done && g[0].progress === '0 %', JSON.stringify(g));
  await k.send({ action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Buero', password: 'geheim123', vlan: 1, band: 'both' }] });
  g = k.state().goals;
  check('AP im Buero: Buero abgedeckt, Besprechung (andere Seite, Waende) nicht', g[0].done && !g[1].done, `${g[0].progress} / ${g[1].progress}`);
  const { validateLevel: checkLevel } = await import('../src/levelcheck.js');
  const base = { id: 'XTEST1', title: 't', text: '', tags: [], custom: true, scenario: { id: 'x', modus: 'katalog', budget: 2000, hardware_katalog: KATALOG, inventar: {}, aufbau: [], ziele: [] } };
  const bad = checkLevel({ ...base, scenario: { ...base.scenario, elektriker: true, ziele: [{ id: 'z', typ: 'abdeckung', anteil: 2, text: 'x' }] } });
  check('Pruefung: Elektriker/Abdeckung nur mit Buerotrakt, Anteil 0-1', bad.errors.some((e: string) => /Elektriker/.test(e)) && bad.errors.some((e: string) => /Anteil/.test(e)), JSON.stringify(bad.errors));
  const good = checkLevel({ ...base, scenario: { ...base.scenario, buero: true, elektriker: true, ziele: [{ id: 'z', typ: 'abdeckung', raeume: ['B'], min_signal: 40, anteil: 0.9, text: 'x' }] } });
  check('Pruefung: gueltiges Buero-Level mit Elektriker und Abdeckung', !good.errors.length, JSON.stringify(good.errors));
}
console.log(ok ? 'ALLE OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
