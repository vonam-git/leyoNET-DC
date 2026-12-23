// Plan v17 K3: Netzueberwachung aus leyoNET 1.22 - LLDP, IP SLA, Kennzahlen mit Alarm, SPAN, Telemetrie, NETCONF.
// Spielt L36-L38 durch (Konsole + Server-Dienste) und prueft den Ueberblick fuer den Wandbildschirm.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { levelById } from '../src/levels.js';
import { replay } from '../src/server-kern.js';
import { siteManifest } from '../src/site.js';
import { drawWall } from '../src/netplan.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
async function play(id: string) {
  const lv: any = levelById(id);
  const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: lv.scenario, kit });
  const log: any[] = [];
  const send = (i: any) => { log.push(structuredClone(i)); return k.send(i); };
  await k.send({ action: 'hello' });
  for (const d of ['sw1', 'sw2', 'rt1', 'srv1', 'srv2', 'srv3', 'kvm1']) await send({ action: 'power', device: d, on: true });
  const cons = async (dev: string, lines: string[]) => {
    const s = await send({ action: 'console_open', device: dev, from: 'kvm1' });
    let out: any = null;
    for (const line of lines) { out = await send({ action: 'console', session: s.session, line }); if (out.type !== 'ack') return out; }
    return out;
  };
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  return { k, send, cons, g, log, lv };
}

// --- L36 LLDP
{
  const { k, cons, g, log, lv } = await play('L36');
  check('L36: am Anfang nichts erfuellt', !g().g1 && !g().g2 && !g().g3, JSON.stringify(g()));
  for (const d of ['sw1', 'sw2']) await cons(d, ['enable', 'configure terminal', 'lldp run', 'end']);
  // LLDP-Netzkarte (Nachtsitzung 2026-12-24): RT1 noch ohne LLDP -> Leitung SW1-RT1 ist eine Luecke
  const half = (await k.send({ action: 'nms_status' })).nms.lldpMap;
  check('L36: LLDP-Karte zeigt die Lücke zu RT1', half && half.found.some(([a, b]: string[]) => a === 'sw1' && b === 'sw2') && half.missing.some((p: string[]) => p.includes('rt1')), JSON.stringify(half));
  await cons('rt1', ['enable', 'configure terminal', 'lldp run', 'end']);
  const full = (await k.send({ action: 'nms_status' })).nms.lldpMap;
  check('L36: LLDP-Karte vollständig', full && !full.missing.length && full.found.length === full.expected, JSON.stringify(full));
  // Wandbildschirm mit LLDP-Karte zeichnen (Attrappe der Zeichenflaeche: jede Methode tut nichts) - faengt Laufzeitfehler ohne Browser
  const ctx: any = new Proxy({}, { get: (o: any, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (o: any, k, v) => { o[k] = v; return true; } });
  const plan = { nodes: [['sw1', 'switch', 0, 0], ['sw2', 'switch', 200, 0], ['rt1', 'router', 0, -150]].map(([id, type, x, y]) => ({ id, type, variant: '', role: 'distribution', tier: 1, label: String(id).toUpperCase(), sub: '', on: true, x, y })),
    edges: [{ a: 'sw1', b: 'sw2', kind: 'copper', n: 1, up: 1, pa: '24', pb: '24' }, { a: 'rt1', b: 'sw1', kind: 'copper', n: 1, up: 1, pa: '1', pb: '23' }] };
  (globalThis as any).Path2D ??= function Path2D() { return new Proxy({}, { get: () => () => {} }); }; // Symbole als Pfade (im Browser Path2D)
  let drew = '';
  try { drawWall(ctx, plan, { w: 1600, h: 900, title: 'L36', nms: { lldp: [{ device: 'sw1', n: 1 }], lldpMap: half } }); drew = 'ok'; } catch (e: any) { drew = String(e?.message ?? e); }
  check('Wandbildschirm zeichnet die LLDP-Karte ohne Fehler', drew === 'ok', drew);
  const out = await cons('sw1', ['enable', 'show lldp neighbors']);
  check('L36: show lldp neighbors nennt SW2 und RT1', /sw2/i.test(out.lines.join('\n')) && /rt1/i.test(out.lines.join('\n')), out.lines.join(' | '));
  check('L36: alle Ziele', g().g1 && g().g2 && g().g3, JSON.stringify(g()));
  const nms = (await k.send({ action: 'nms_status' })).nms;
  check('L36: Ueberblick zaehlt LLDP-Nachbarn', nms.lldp.find((x: any) => x.device === 'sw1')?.n >= 2, JSON.stringify(nms.lldp));
  const r = await replay({ level: lv.id, intents: log });
  check('L36: Nachspielen auf dem Server', r.done === r.total, JSON.stringify(r).slice(0, 200));
}

// --- L37 IP SLA, Kennzahlen, Alarm
{
  const { k, send, cons, g, log, lv } = await play('L37');
  let out = await cons('rt1', ['enable', 'configure terminal', 'ip sla 1 icmp-echo 192.168.1.81', 'end', 'show ip sla']);
  check('L37: show ip sla', /192\.168\.1\.81/.test(out.lines.join(' ')), out.lines.join(' | '));
  check('L37: SLA erfuellt', g().g1, JSON.stringify(g()));
  for (const d of ['srv1', 'srv2']) check(`L37: ${d} Kennzahlen anbieten`, (await send({ action: 'host_service', device: d, service: 'metricsExporter', on: true })).type === 'ack');
  check('L37: falsche Adresse abgelehnt', (await send({ action: 'metrics_server', device: 'srv3', targets: ['192.168.1.999'] })).type === 'reject');
  check('L37: Metrik-Server mit Alarm', (await send({ action: 'metrics_server', device: 'srv3', targets: ['192.168.1.80', '192.168.1.81'], alarm: true })).type === 'ack');
  check('L37: Kennzahlen erfuellt, Alarm noch nicht', g().g2 && !g().g3, JSON.stringify(g()));
  const info = await k.send({ action: 'device_info', device: 'srv3' });
  check('L37: Server zeigt zwei Ziele erreichbar', info.nms?.targets?.length === 2 && info.nms.targets.every((x: any) => x.up), JSON.stringify(info.nms?.targets));
  await send({ action: 'unlink', port: 'srv2/01' });
  let nms = (await k.send({ action: 'nms_status' })).nms;
  check('L37: Kabel gezogen -> Alarm aktiv (Wandbildschirm)', nms.alerts.some((a: any) => a.state === 'firing' && a.target === '192.168.1.81') && g().g3 === false, JSON.stringify(nms.alerts));
  out = await send({ action: 'link', from: 'srv2/01', to: 'sw1/02', cable: { item: 'patch-cat6-2.0-gruen' } });
  nms = (await k.send({ action: 'nms_status' })).nms;
  check('L37: wieder eingesteckt -> Alarm weg, Ziel erfuellt', out.type === 'ack' && !nms.alerts.some((a: any) => a.state === 'firing') && g().g3, JSON.stringify([out.reason, g()]));
  const r = await replay({ level: lv.id, intents: log });
  check('L37: Nachspielen auf dem Server', r.done === r.total, JSON.stringify(r).slice(0, 200));
}

// --- L38 SPAN, Telemetrie, NETCONF
{
  const { k, send, cons, g, log, lv } = await play('L38');
  await cons('sw1', ['enable', 'configure terminal', 'monitor session 1 source interface port2', 'monitor session 1 destination interface port12', 'end']);
  check('L38: SPAN erfuellt', g().g1, JSON.stringify(g()));
  let out = await cons('rt1', ['enable', 'configure terminal', 'telemetry destination 192.168.1.82 tls', 'netconf-yang', 'end', 'show telemetry']);
  check('L38: show telemetry', /192\.168\.1\.82/.test(out.lines.join(' ')) && /TLS/.test(out.lines.join(' ')), out.lines.join(' | '));
  check('L38: ohne Collector noch keine Telemetrie, NETCONF schon', !g().g2 && g().g3, JSON.stringify(g()));
  check('L38: Switch kennt telemetry nicht', /Invalid/.test((await cons('sw1', ['enable', 'configure terminal', 'telemetry destination 192.168.1.82'])).lines.join(' ')));
  await send({ action: 'host_service', device: 'srv3', service: 'telemetryCollector', on: true });
  check('L38: Collector ein -> alle Ziele', g().g1 && g().g2 && g().g3, JSON.stringify(g()));
  const info = await k.send({ action: 'device_info', device: 'srv3' });
  check('L38: Collector zeigt RT1 mit Werten', info.nms?.telemetry?.some((x: any) => x.samples.length > 0), JSON.stringify(info.nms?.telemetry?.[0]).slice(0, 160));
  const r = await replay({ level: lv.id, intents: log });
  check('L38: Nachspielen auf dem Server', r.done === r.total, JSON.stringify(r).slice(0, 200));
}

if (!ok) process.exit(1);
console.log('NMS OK');
