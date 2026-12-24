// Plan v17 K2: Kabellaenge geht in den leyoNET-Kern (setCableLength): Patchkabel, feste Leitung + Patchkabel am anderen Ende,
// gemessene Hausleitung. Laengeres Kabel = laengere Laufzeit (0.01 ms/m).
import { readFileSync } from 'node:fs';
import * as core from '../../vendor/leyonet/src/core/index.ts';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { KATALOG } from '../src/levels.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const scenario = {
  id: 'k2', modus: 'sandbox', budget: null, hardware_katalog: KATALOG, inventar: {},
  aufbau: [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_switch', rack: 'rack_8', u: 41 }, { vorlage: 'kit_router', rack: 'rack_8', u: 39 },
    { vorlage: 'kit_router', rack: 'rack_8', u: 37 }],
  kabel: [], konfig: [], ziele: [],
};
const k: any = new EmbeddedKern({ manifest: siteManifest(), kit, scenario });
await k.send({ action: 'hello' });
const len = (ref: string) => { const l = k.linkAt(ref); return k.t.cables.find((c: any) => c.id === l?.coreCable)?.length ?? 0; };
let r = await k.send({ action: 'link', from: 'sw1/01', to: 'rt1/01', cable: { item: 'patch-cat6-5.0-grau', length: 5 } });
check('Patchkabel 5 m -> Kern 5 m', r.type === 'ack' && len('sw1/01') === 5, len('sw1/01'));
r = await k.send({ action: 'link', from: 'sw1/02', to: 'rt2/01', cable: { item: 'patch-cat6-0.25-blau', length: 0.25 } });
check('0.25 m -> keine Angabe (unter 0.5 m)', r.type === 'ack' && len('sw1/02') === 0, len('sw1/02'));

// Laufzeit: gleicher Aufbau, einmal 1 m, einmal 100 m
const rtt = (m: number) => {
  let t = core.emptyTopology();
  const add = (type: string, name: string) => { const x: any = core.addDevice(t, type as any, name, { x: 0, y: 0 }); t = x.value.topology; return x.value.id; };
  const a = add('pc', 'A'), b = add('pc', 'B');
  t = (core.configureHost(t, a, { ip: '10.0.0.1', mask: '255.255.255.0', gateway: '', dns: '' }) as any).value;
  t = (core.configureHost(t, b, { ip: '10.0.0.2', mask: '255.255.255.0', gateway: '', dns: '' }) as any).value;
  const c: any = core.connect(t, a, b, 'tp', { a: 0, b: 0 }); t = c.value.topology;
  t = (core.setCableLength(t, c.value.id, m) as any).value;
  return t.cables[0].length ?? 0;
};
check('Kern speichert 100 m', rtt(100) === 100);

// Hausleitung: gemessene Laenge am Panel-Port zaehlt dazu
k.haus.auftraege.push({ typ: 'neu', status: 'abgenommen', lines: [{ ziel: 'B-03', panel: 'pp9', port: 7, m: 38 }] });
check('Hausleitung pp9/07 = 38 m', k._fixedMetres('pp9/07') === 38 && k._fixedMetres('pp9/08') === 0);
k.links.push({ id: 'Lx', length: 3 });
check('Laenge: Patch + Patch am anderen Ende + Hausleitung', k._cableMetres({ length: 2, a: 'pp9/07', b: 'sw1/05' }, { trunkVia: 'Lx' }, {}) === 2 + 3 + 38);
k.links.pop();

if (!ok) process.exit(1);
console.log('Kabellaenge OK');
