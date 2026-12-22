// Plan v17 K1: Port-Defekte aus leyoNET 1.22 (NetInterface.fault) - CRC, Duplex-Konflikt, flackernder Link als Stoerung,
// Ticket, Fehlerzaehler an der Konsole, Loesung durch Umstecken bzw. «duplex auto». Und: Fehlersuche-Gruppe «Port-Defekte».
import { readFileSync } from 'node:fs';
import { EmbeddedKern, FAULTS, PORT_FAULT, TICKET_CAT, TICKET_PRIO } from '../src/embedded-kern.js';
import { FAULT_FEATURE } from '../src/features.js';
import { FEHLER_ARTEN, rollPuzzle, puzzleFixed } from '../src/fehlersuche.js';
import { LEVELS } from '../src/levels.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const NEU = Object.keys(PORT_FAULT);
check('Neue Arten mit Name, Prioritaet, Kategorie, Funktionsschalter', NEU.length === 3 && NEU.every((k) => FAULTS[k] && TICKET_PRIO[k] && TICKET_CAT[k] && FAULT_FEATURE[k]));

const L29 = LEVELS.find((l: any) => l.id === 'L29')!;
const fresh = async () => { const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: L29.scenario, kit }); await k.send({ action: 'hello' }); await k.send({ action: 'buy', item: 'patch-cat6-3.0-grau', qty: 2 }); return k; };
const ping = (k: any) => k._ping?.('nb1') ?? null;
const cons = async (k: any, lines: string[]) => {
  const s = await k.send({ action: 'console_open', device: 'sw1', from: 'kvm1' });
  let out: any = null;
  for (const line of lines) out = await k.send({ action: 'console', session: s.session, line });
  return out;
};
const solved = (k: any, id: string) => k.tickets.find((x: any) => x.id === id).solved !== null;
const iface = (k: any, ref: string) => { const e = k._endpoint(ref); return k.t.devices.find((d: any) => d.id === e.device).interfaces[e.iface]; };

// 1. CRC: Ticket, LED bleibt gruen, Zaehler, Loesung durch Umstecken
let k = await fresh();
check('Kandidaten am Port sw1/03', NEU.every((kind) => k.faultCandidates().some((c: any) => c.kind === kind && c.target === 'sw1/03')));
let r = await k.send({ action: 'fault', kind: 'port_crc', target: 'sw1/03' });
let t = k.tickets.find((x: any) => x.id === r.ticket);
check('CRC: Ticket mit Person (Buero) und Gegenstelle', r.type === 'ack' && /Platz B/.test(t.reporter ?? '') && !!t.far && iface(k, 'sw1/03').fault === 'crc', `${t?.reporter} ${t?.far}`);
check('CRC: Link-LED leuchtet weiter (Link up)', k._leds()['sw1/led_p03'] === 'on');
let out = await cons(k, ['enable', 'show interfaces counters errors']);
const row = out.lines.find((x: string) => /\b3\b|fa0\/3|port3/i.test(x.split(/\s+/)[0]));
check('show interfaces counters errors: FCS-Fehler am Port', !!row && Number(row.split(/\s+/)[2]) > 0, `${out.lines[0]} | ${row}`);
check('CRC: Ticket offen', !solved(k, t.id));
const far = t.far;
await k.send({ action: 'unlink', port: 'sw1/03' });
check('Kabel ab: noch offen (Gegenstelle ohne Link)', !solved(k, t.id));
const free = ['10', '11', '12', '13', '14'].find((n) => !k.linkAt(`sw1/${n}`))!;
r = await k.send({ action: 'link', from: far, to: `sw1/${free}`, cable: { item: 'patch-cat6-3.0-grau' } });
check(`Umstecken auf sw1/${free}: geloest`, r.type === 'ack' && solved(k, t.id), JSON.stringify(r).slice(0, 160));
check('Defekter Port bleibt defekt', iface(k, 'sw1/03').fault === 'crc');

// 2. Duplex: «duplex auto» an der Konsole
k = await fresh();
r = await k.send({ action: 'fault', kind: 'port_duplex', target: 'sw1/03' });
t = k.tickets.find((x: any) => x.id === r.ticket);
check('Duplex: Ticket «langsam»', /langsam/.test(t.text), t.text);
out = await cons(k, ['enable', 'configure terminal', 'duplex auto']);
check('duplex ausserhalb Interface abgelehnt', /Invalid/.test(out.lines.join(' ')) && !solved(k, t.id));
const ifn = k.t.devices.find((d: any) => d.id === k._endpoint('sw1/03').device);
out = await cons(k, ['enable', 'configure terminal', 'interface port3', 'duplex auto', 'end']);
check('interface port3 + duplex auto: geloest', solved(k, t.id) && !iface(k, 'sw1/03').fault, out?.lines?.join(' | '));

// 3. Flap: LED blinkt (act), Loesung durch Umstecken
k = await fresh();
r = await k.send({ action: 'fault', kind: 'port_flap', target: 'sw1/03' });
t = k.tickets.find((x: any) => x.id === r.ticket);
check('Flap: Link-LED blinkt orange', k._leds()['sw1/led_p03'] === 'act');
check('Flap: duplex auto hilft nicht', (await cons(k, ['enable', 'configure terminal', 'interface port3', 'duplex auto', 'end']), !solved(k, t.id)));
await k.send({ action: 'unlink', port: 'sw1/03' });
r = await k.send({ action: 'link', from: t.far, to: 'sw1/12', cable: { item: 'patch-cat6-3.0-grau' } });
check('Flap: Umstecken loest', solved(k, t.id) && k._leds()['sw1/led_p12'] === 'on');

// 4. Fehlersuche: Gruppe «Port-Defekte», ohne Gruppe nie (alte Verteilung bleibt)
check('Gruppe Port-Defekte', FEHLER_ARTEN.some((g: any) => g.id === 'hardware' && g.kinds.length === 3));
let never = true;
for (let seed = 1; seed <= 20; seed++) { const kk = await fresh(); const p = rollPuzzle(kk, seed, 4); if (p.faults.some((f: any) => NEU.includes(f.kind))) never = false; }
check('ohne Gruppe: nie ein Port-Defekt (alte Spielstaende gleich)', never);
k = await fresh();
const p = rollPuzzle(k, 7, 2, ['hardware']);
check('mit Gruppe: zwei Port-Defekte', p.faults.length === 2 && p.faults.every((f: any) => NEU.includes(f.kind)), p.faults.map((f: any) => `${f.kind}:${f.t.port}`).join(' '));
check('Fehlersuche: offen, bis behoben', p.faults.every((f: any) => !puzzleFixed(k, f)));

if (!ok) process.exit(1);
console.log('Port-Defekte OK');
