// show environment (Spiel-Erweiterung der Konsole): Zuluft des Racks aus der Waermerechnung, Netzteile mit Stromquelle,
// Ausfall einer PDU, Luefter, Leistung; nur an Netzgeraeten; laeuft in jedem Modus (auch «do show env»).
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { LEVELS } from '../src/levels.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const L18 = LEVELS.find((l: any) => l.id === 'L18')!;
const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: L18.scenario, kit });
await k.send({ action: 'hello' });
const s = await k.send({ action: 'console_open', device: 'sw1', from: 'kvm1' });
const run = async (line: string) => (await k.send({ action: 'console', session: s.session, line })).lines ?? [];
let out = await run('show environment');
check('Kopf mit Gerät und Rack', /^Umgebung SW1 \(Rack/.test(out[0]), out[0]);
check('Temperatur OK bei wenig Last', out.some((l: string) => /^Temperatur\s+Einlass \d+ °C\s+OK/.test(l)), out[1]);
check('PSU1 an einer PDU, OK', out.some((l: string) => /^PSU1\s+an PDU\d \(\d+\)\s+OK/.test(l)), out[2]);
check('Leistung des Switches', out.some((l: string) => /^Leistung\s+80 W/.test(l)));
check('Kurzform «sh env» und «do show env» im Konfigurationsmodus', (await run('sh env'))[0] === out[0] && (await run('enable'), await run('configure terminal'), (await run('do show env'))[0] === out[0]));
await run('end');
// Last hoch: die neun Server bekommen Strom -> Zuluft steigt
const outlets = Object.keys(k.manifest.json.devices.find((d: any) => d.id === 'pdu1').ports).filter((p) => /^\d+$/.test(p));
const used = new Set(k.links.filter((l: any) => l.outlet).map((l: any) => l.outlet));
let n = 0;
for (const id of ['srv4', 'srv5', 'srv6', 'srv7', 'srv8', 'srv9', 'srv10', 'srv11', 'srv12']) {
  const pdu = n % 2 ? 'pdu2' : 'pdu1';
  const o = outlets.map((p) => `${pdu}/${p}`).find((x) => !used.has(x));
  used.add(o!); n++;
  await k.send({ action: 'buy', item: 'strom-c13-2.0', qty: 1 });
  const r = await k.send({ action: 'link', from: `${id}/psu`, to: o, cable: { item: 'strom-c13-2.0' } });
  if (r.type !== 'ack') console.log('link', id, o, r.reason);
}
out = await run('show environment');
const temp = out.find((l: string) => l.startsWith('Temperatur')) ?? '';
check('volle Last ohne Kühler: Zuluft zu warm, Hinweis', /(erhöht|WARNUNG|KRITISCH)/.test(temp) && out.some((l: string) => /Kühlung oder Einhausung/.test(l)), temp);
// PDU faellt aus -> PSU meldet Ausfall
const pduOfSw = (out.find((l: string) => l.startsWith('PSU1')) ?? '').match(/PDU(\d)/)?.[1];
k.outages.push({ kind: 'pdu_fail', target: `pdu${pduOfSw}` });
out = await run('show environment');
check('PDU-Ausfall: PSU1 meldet AUSFALL', out.some((l: string) => /^PSU1.*AUSFALL/.test(l)), out.find((l: string) => l.startsWith('PSU1')));
// an einem Server (keine Netz-Befehlszeile) bzw. Notebook gibt es den Befehl nicht
const net = k.manifest.json.devices.filter((d: any) => /^(cs|rt|fw)\d/.test(d.id)).map((d: any) => d.id);
for (const id of net) {
  const s2 = await k.send({ action: 'console_open', device: id, from: 'kvm1' });
  const r2 = s2.session ? (await k.send({ action: 'console', session: s2.session, line: 'show environment' })).lines : [];
  check(`${id.toUpperCase()}: ebenfalls verfügbar`, r2[0]?.startsWith(`Umgebung ${id.toUpperCase()}`), r2[0] ?? s2.reason);
}
console.log(ok ? 'ALLE OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
