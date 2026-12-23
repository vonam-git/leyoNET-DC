// Plan v17 D: Demo-Levels - DEMO (Web: acht volle Racks) und DEMOB (Desktop: dazu das ganze Buero); Aufbau ohne Abweisung, alle Endgeraete im Netz,
// WLAN ueber drei APs, Telefonie, Drucker, Intranet aus dem Ostfluegel.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { levelById } from '../src/levels.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
async function load(id: string) {
  const warn: string[] = [];
  const ow = console.warn;
  console.warn = (...a: any[]) => warn.push(a.join(' '));
  const kern: any = new EmbeddedKern({ manifest: siteManifest(), scenario: (levelById(id) as any).scenario, kit });
  await kern.send({ action: 'hello' });
  console.warn = ow;
  check(`${id}: Aufbau, Kabel und Konfiguration ohne Abweisung`, warn.length === 0, warn.slice(0, 3).join(' | '));
  check(`${id}: alle 8 Racks stehen`, kern.state().placed.filter((p: any) => p.vorlage === 'kit_rack').length === 8);
  return kern;
}
check('DEMO ist fürs Web (ohne Büro), DEMOB für die Desktop-App', !(levelById('DEMO') as any).scenario.buero && (levelById('DEMOB') as any).scenario.buero === true);
const web: any = await load('DEMO');
check('DEMO: keine Büro-Geräte', !web.state().placed.some((p: any) => /^slot_(ws|phone|ap|conf|printer|tablet|panel)_/.test(p.slot ?? '')));
const k: any = await load('DEMOB');
const info = (d: string) => k.send({ action: 'device_info', device: d });
for (const d of ['pc1', 'pc2', 'pc3', 'pc4', 'nb4', 'nb5', 'nb6', 'nb7', 'pr1', 'dp1', 'tb1', 'nb8', 'nb9', 'nb10', 'nb11', 'nb12']) {
  const ip = (await info(d)).lease?.ip;
  check(`${d} hat eine Adresse aus dem Büronetz`, /^192\.168\.10\.\d+$/.test(ip ?? ''), ip);
}
for (const d of ['ap1', 'ap2', 'ap3']) check(`${d} beim Controller angemeldet`, (await info(d)).ap?.joined === true);
const call = await k.send({ action: 'phone_call', device: 'ph1', target: '207' });
check('Anruf B1 (201) an den Servicedesk (207)', call.call?.stats?.quality === 'good', call.call?.reason ?? '');
const conf = await k.send({ action: 'phone_call', device: 'ph7', target: '300' });
check('Servicedesk ruft das Konferenztelefon (300)', conf.call?.stats?.quality === 'good', conf.call?.reason ?? '');
const http = await k.send({ action: 'host_http', device: 'nb12', url: 'http://192.168.10.80/' });
check('Empfang (WLAN, Ostflügel) öffnet das Intranet', http.ok === true);
check('PC1 druckt', (await k.send({ action: 'print', device: 'pc1', printer: 'pr1', doc: 'Demo' })).ok === true);
check('Raum-Display zeigt die Belegung', (await info('dp1')).panel?.url?.includes('raum.html') ?? JSON.stringify(await info('dp1')).includes('raum.html'));
if (!ok) process.exit(1);
console.log('check-demo: alles OK');
