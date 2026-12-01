// Plan v6 Team: zwei bis drei Spiele (EmbeddedKern + Team) gegen den echten Server. Gleiche Reihenfolge = gleiches Rechenzentrum,
// gleichzeitiger Zugriff auf denselben Port: eine Person gewinnt, spaeter Beitretende spielen das Protokoll nach.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { reduceState } from '../src/kern.js';
import { levelById } from '../src/levels.js';
import { Team } from '../src/team.js';

let ok = true;
const check = (name: string, cond: boolean, extra = '') => { ok &&= cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const require = createRequire(import.meta.url);
const { createApp } = require('../../server/app.cjs');
const dir = mkdtempSync(join(tmpdir(), 'dc-team-'));
const app = createApp({ dataDir: dir, env: { DC_ADMIN_INVITE: 'x'.repeat(24) } });
await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', () => r()));
const base = `http://127.0.0.1:${app.server.address().port}/api/`;
const manifest = JSON.parse(readFileSync(new URL('../../assets/out/room_v3.manifest.json', import.meta.url), 'utf8'));
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const fetchFn = (u: string, o: any) => fetch(u, { ...o, headers: { ...o.headers, 'X-Forwarded-For': '10.9.9.9' } });

async function client(intents: any[] = []) {
  const k = new EmbeddedKern({ manifest, scenario: levelById('L1').scenario, kit });
  let st: any = null;
  k.onMessage((m: any) => { st = reduceState(st, m); });
  await k.send({ action: 'hello' });
  if (intents.length) await k.resume(intents);
  st = k.state();
  const t = new Team({ base, fetchFn });
  return { k, t, st: () => st };
}
const settle = () => new Promise((r) => setTimeout(r, 900)); // Abfragen alle 300 ms
const view = (c: any) => JSON.stringify({ links: c.st().links.map((l: any) => [l.a, l.b]).sort(), inv: c.st().inventory, power: c.st().power, goals: c.st().goals.map((g: any) => g.done) });

const A = await client();
await A.t.open('L1', false, []);
const detachA = A.t.attach(A.k);
check('A oeffnet ein Team', /^[A-Z2-9]{6}$/.test(A.t.me.code) && A.t.host);
const r = await new Team({ base, fetchFn }).join('falsch1').catch((e: any) => e.message);
check('falscher Code', r === 'teamUnknown', r);
const B = await client();
const jb = await B.t.join(A.t.me.code);
B.t.attach(B.k);
check('B tritt bei', jb.members.length === 2 && !B.t.host);
// beide kaufen ein Kabel, beide wollen dasselbe Notebook einschalten und denselben Port belegen
await Promise.all([A.k.send({ action: 'buy', item: 'notebook', qty: 1 }), B.k.send({ action: 'buy', item: 'notebook', qty: 1 })]);
const [ia, ib] = await Promise.all([A.k.send({ action: 'install', item: 'notebook', slot: 'slot_nb_1' }), B.k.send({ action: 'install', item: 'notebook', slot: 'slot_nb_2' })]);
check('beide stellen gleichzeitig ein Notebook auf', ia.type === 'ack' && ib.type === 'ack', JSON.stringify([ia.reason, ib.reason]));
await Promise.all([A.k.send({ action: 'buy', item: 'patch-cat6-2.0-gruen', qty: 1 }), B.k.send({ action: 'buy', item: 'patch-cat6-2.0-gruen', qty: 1 })]);
await Promise.all([A.k.send({ action: 'power', device: 'nb1', on: true }), B.k.send({ action: 'power', device: 'nb2', on: true })]);
const [la, lb] = await Promise.all([
  A.k.send({ action: 'link', from: 'nb1/01', to: 'nb2/01', cable: { item: 'patch-cat6-2.0-gruen' } }),
  B.k.send({ action: 'link', from: 'nb2/01', to: 'nb1/01', cable: { item: 'patch-cat6-2.0-gruen' } }),
]);
check('gleicher Port gleichzeitig: genau eine Person gewinnt', [la.type, lb.type].sort().join() === 'ack,reject', JSON.stringify([la.type, lb.type, lb.reason ?? la.reason]));
await A.k.send({ action: 'set_ip', device: 'nb1', ip: '10.0.0.1', mask: '255.255.255.0', gateway: '' });
await B.k.send({ action: 'set_ip', device: 'nb2', ip: '10.0.0.2', mask: '255.255.255.0', gateway: '' });
const p = await B.k.send({ action: 'host_ping', device: 'nb1', target: '10.0.0.2' });
check('B pingt von NB1 (das A eingerichtet hat)', p.ok === true, JSON.stringify(p.lines?.slice(-1)));
await settle();
check('A und B haben dasselbe Rechenzentrum', view(A) === view(B), `${view(A)} | ${view(B)}`);
check('Ziele bei beiden erfuellt', A.st().goals.every((g: any) => g.done) && B.st().goals.every((g: any) => g.done), JSON.stringify(A.st().goals.map((g: any) => g.done)));
// Positionen
A.t.onPose = () => ({ x: 5, y: 0, z: -3, yaw: 1, pitch: 0, crouch: false });
await settle();
const seenA = B.t.members.find((m: any) => !m.me);
check('B sieht die Position von A', seenA?.pose?.x === 5 && seenA.online, JSON.stringify(seenA));
// spaeter Beitritt: Protokoll nachspielen
const t3 = new Team({ base, fetchFn });
const j3 = await t3.join(A.t.me.code);
const C = await client(j3.log.map((e: any) => e.intent));
t3.attach(C.k);
await settle();
check('C tritt spaet bei und hat denselben Stand', view(C) === view(A), view(C));
// Host geht -> B fuehrt
await A.t.leave();
detachA();
await settle();
check('A geht, B fuehrt jetzt', B.t.host === true && B.t.members.length === 2);
await B.t.leave();
await t3.leave();
app.server.close();
app.server.closeAllConnections?.();
rmSync(dir, { recursive: true, force: true });
process.exit(ok ? 0 : 1);
