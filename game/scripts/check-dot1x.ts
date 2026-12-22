// Plan v17 K4: Portzugang 802.1X mit RADIUS (leyoNET 1.19) - L39 durchspielen: RADIUS-Dienst, Anmeldung am Notebook,
// Switch-Konsole, Besucher bleibt draussen; Zustand im Netzwerk-Reiter; Nachspielen auf dem Server.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { levelById } from '../src/levels.js';
import { replay } from '../src/server-kern.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const lv: any = levelById('L39');
const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: lv.scenario, kit });
const log: any[] = [];
const send = (i: any) => { log.push(structuredClone(i)); return k.send(i); };
await k.send({ action: 'hello' });
const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
for (const d of ['sw1', 'rt1', 'srv1', 'kvm1']) await send({ action: 'power', device: d, on: true });
check('Start: Besucher kommt ins Netz, niemand angemeldet', !g().g1 && !g().g4, JSON.stringify(g()));
check('RADIUS: ohne Strom/als Nicht-Server abgelehnt', (await send({ action: 'radius_server', device: 'nb2', secret: 'x', users: [] })).type === 'reject');
let r = await send({ action: 'radius_server', device: 'srv1', secret: 'Rz-Geheim26', users: [{ user: 'b1', pass: 'Bern-2026' }, { user: 'b2', pass: 'Thun-2026' }, { user: 'b3', pass: 'Biel-2026' }, { user: '', pass: 'x' }] });
check('RADIUS-Server eingerichtet (leere Zeile weg)', r.type === 'ack' && k._dev('srv1').radiusServer.users.length === 3);
const info0 = await k.send({ action: 'device_info', device: 'srv1' });
check('Server zeigt RADIUS', info0.radius?.users?.length === 3);
r = await send({ action: 'dot1x_login', device: 'nb2', user: 'b3', pass: 'Biel-2026' });
check('Anmeldung an NB2', r.type === 'ack' && k._dev('nb2').dot1x?.user === 'b3');
const s = await send({ action: 'console_open', device: 'sw1', from: 'kvm1' });
for (const line of ['enable', 'configure terminal', 'radius-server host 192.168.10.80 key Rz-Geheim26', 'dot1x system-auth-control',
  'interface port1', 'dot1x port-control auto', 'exit', 'interface port3', 'dot1x port-control auto', 'exit', 'interface port5', 'dot1x port-control auto', 'exit',
  'interface port23', 'dot1x port-control auto', 'end']) {
  const o = await send({ action: 'console', session: s.session, line });
  if (o.type !== 'ack' || o.lines?.some((x: string) => /^%/.test(x))) check(`Konsole: ${line}`, false, JSON.stringify(o.lines ?? o.reason));
}
await send({ action: 'host_http', device: 'pc1', url: 'http://192.168.10.80/' });
check('alle Ziele erfuellt', Object.values(g()).every(Boolean), JSON.stringify(k.goals().find((x: any) => x.id === 'g5')));
const i2 = await k.send({ action: 'device_info', device: 'nb2' });
check('NB2: Port geschuetzt und freigeschaltet', i2.dot1x?.user === 'b3' && i2.dot1x.port?.protected && i2.dot1x.port.authorized, JSON.stringify(i2.dot1x));
const i3 = await k.send({ action: 'device_info', device: 'nb3' });
check('Besucher: kein Konto, Port geschuetzt', !i3.dot1x?.user, JSON.stringify(i3.dot1x));
await send({ action: 'dot1x_login', device: 'nb2', user: 'b3', pass: 'falsch' });
check('falsches Passwort -> NB2 nicht angemeldet', !g().g3, JSON.stringify(g()));
await send({ action: 'dot1x_login', device: 'nb2', user: 'b3', pass: 'Biel-2026' });
const rp = await replay({ level: 'L39', intents: log });
check('Nachspielen auf dem Server', rp.done === rp.total, JSON.stringify(rp).slice(0, 160));
if (!ok) process.exit(1);
console.log('802.1X OK');
