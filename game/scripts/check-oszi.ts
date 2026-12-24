// Plan v17 K6: Oszilloskop - Kern liefert die Leitung am Port (Laenge, Link, Defekte), oszi.js formt daraus Kurve und Auge:
// gute kurze Leitung offen, lange Leitung kleiner, CRC-Defekt zu, Wackelkontakt bricht ab, ohne Kabel/Strom nur Rauschen.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { LEVELS } from '../src/levels.js';
import { READ_ONLY, replay } from '../src/server-kern.js';
import { scopeTrace } from '../src/oszi.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
check('Bausatz: kit_oszi', kit.templates.some((t: any) => t.node === 'kit_oszi'));
check('Messen wird nachgespielt (Ziel «gemessen», Level 41)', !READ_ONLY.has('scope'));
const L29 = LEVELS.find((l: any) => l.id === 'L29')!;
const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: L29.scenario, kit });
await k.send({ action: 'hello' });
const scope = async (port: string) => (await k.send({ action: 'scope', port })).scope;
let sc = await scope('sw1/03');
check('sw1/03: Kabel, Link oben, Laenge Patch + Hausleitung', sc.cable && sc.up && sc.metres > 3, JSON.stringify(sc));
let t = scopeTrace(sc);
check('gute Leitung: Auge offen', t.state === 'ok' && t.opening >= 0.5, `${t.opening}`);
const t10 = scopeTrace(sc, { code: 'manchester' });
check('10BASE-T Manchester: 2 Teilschritte je Bit', t10.unitsPerBit === 2 && t10.opening >= 0.5);
check('lange Leitung (95 m): Auge kleiner, aber offen', (() => { const x = scopeTrace({ ...sc, metres: 95 }); return x.opening > 0.1 && x.opening < t.opening; })());
await k.send({ action: 'fault', kind: 'port_crc', target: 'sw1/03' });
sc = await scope('sw1/03');
t = scopeTrace(sc);
check('CRC-Defekt: Auge praktisch zu', sc.near.fault === 'crc' && t.opening !== null && t.opening < 0.2 && t.notes.some((n) => /beschädigt/.test(n)), `${t.opening}`);
const k2: any = new EmbeddedKern({ manifest: siteManifest(), scenario: L29.scenario, kit });
await k2.send({ action: 'hello' });
await k2.send({ action: 'fault', kind: 'port_flap', target: 'sw1/03' });
t = scopeTrace((await k2.send({ action: 'scope', port: 'sw1/03' })).scope);
check('Wackelkontakt: Signal bricht ab', t.state === 'flap' && t.samples.some((v) => Math.abs(v) > 0.3) && t.notes.some((n) => /Wackelkontakt/.test(n)), t.state);
await k.send({ action: 'unlink', port: 'sw1/03' });
t = scopeTrace(await scope('sw1/03'));
check('ohne Kabel: nur Rauschen', t.state === 'nocable' && Math.max(...t.samples.map(Math.abs)) < 0.05);
t = scopeTrace(await scope('sw1/psu'));
check('Stromanschluss: kein Datensignal', t.state === 'nocable' && /Strom/.test(t.notes[0]));
check('Server aus: Leitung ruhig', scopeTrace({ cable: true, up: false, metres: 2, near: { device: 'sw1', powered: true }, far: { device: 'srv1', powered: false } }).state === 'nolink');
// Level 41: drei Port-Defekte nacheinander, messen, beheben - und auf dem Server nachspielen
{
  const L41: any = LEVELS.find((l: any) => l.id === 'L41');
  const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: L41.scenario, kit });
  const log: any[] = [];
  const send = async (i: any) => { const r = await k.send(i); if (i.action !== 'hello' && i.action !== 'device_info') log.push(i); return r; };
  await send({ action: 'hello' });
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  await send({ action: 'host_http', device: 'nb1', url: 'http://192.168.1.80/' });
  check('L41: Shop laeuft am Anfang', g().g5, JSON.stringify(g()));
  for (const v of L41.scenario.betrieb.vorfaelle) await send({ action: 'fault', kind: v.kind, target: v.target });
  await send({ action: 'scope', port: 'sw1/02' });
  check('L41: Messen ohne Oszilloskop zaehlt nicht', !g().g1);
  await send({ action: 'buy', item: 'oszilloskop', qty: 1 });
  await send({ action: 'scope', port: 'sw1/02' });
  await send({ action: 'scope', port: 'sw1/04' }); // heiler, leerer Port zaehlt nicht
  check('L41: ein defekter Port gemessen', !g().g1 && k.measured.size === 1, [...k.measured].join());
  await send({ action: 'scope', port: 'srv3/01' }); // auch am anderen Ende der Leitung
  check('L41: zwei defekte Ports gemessen', g().g1, [...k.measured].join());
  for (const [dev, from, to] of [['srv2', 'sw1/02', 'sw1/05'], ['srv3', 'sw1/03', 'sw1/06']]) {
    await send({ action: 'unlink', port: from });
    await send({ action: 'link', from: `${dev}/01`, to, cable: { item: 'patch-cat6-2.0-gruen' } });
  }
  const s = await send({ action: 'console_open', device: 'sw1', from: 'kvm1' });
  for (const line of ['enable', 'configure terminal', 'interface port1', 'duplex auto', 'end']) await send({ action: 'console', session: s.session, line });
  await send({ action: 'host_http', device: 'nb1', url: 'http://192.168.1.80/' });
  check('L41: alle Ziele', Object.values(g()).every(Boolean), JSON.stringify(g()));
  const rp = await replay({ level: 'L41', intents: log });
  check('L41: Nachspielen auf dem Server', rp.done === rp.total, JSON.stringify(rp).slice(0, 160));
}
if (!ok) process.exit(1);
console.log('Oszilloskop OK');
