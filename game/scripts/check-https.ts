// Nachtsitzung 2026-12-23 (leyoNET 1.23): HTTPS mit eigener Zertifizierungsstelle - Level 42 durchspielen: ohne Zertifikat
// weist Port 443 ab, CA einschalten, Zertifikat ausstellen und installieren, Browser warnt (CA unbekannt), vertrauen -> Schloss;
// falscher Name warnt, Widerruf warnt (OCSP); Nachspielen auf dem Server.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { LEVELS } from '../src/levels.js';
import { READ_ONLY, replay } from '../src/server-kern.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const L42 = LEVELS.find((l: any) => l.id === 'L42')!;
check('Level 42 vorhanden', !!L42);
const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: L42.scenario, kit });
const log: any[] = [];
const send = async (i: any) => { const r = await k.send(i); if (!READ_ONLY.has(i.action)) log.push(i); return r; }; // wie classroom.record (Browser-Aufrufe zaehlen)
await k.send({ action: 'hello' });
const goals = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
const http = async (url: string) => send({ action: 'host_http', device: 'nb1', url });
let r = await http('http://192.168.1.80/');
check('Intranet per http erreichbar', r.ok && r.status === 200 && !r.secure, r.steps?.at(-1));
r = await http('https://192.168.1.80/');
check('https ohne Zertifikat: Port 443 abgewiesen', !r.ok && /443/.test(r.why ?? ''), r.why);
check('vor dem Zertifikat: Ziel 2 offen', !goals().g2);
check('Zertifikat ohne CA: abgelehnt', (await send({ action: 'server_cert', device: 'srv2', subject: '192.168.1.80', days: 365, install: 'srv1' })).type === 'reject');
check('CA nur auf Servern', (await send({ action: 'server_ca', device: 'nb1', on: true })).type === 'reject');
check('CA auf SRV2 einschalten', (await send({ action: 'server_ca', device: 'srv2', on: true })).type === 'ack');
let info = await k.send({ action: 'device_info', device: 'srv2' });
check('SRV2 zeigt die Wurzel', /Root CA/.test(info.ca?.root ?? ''), info.ca?.root);
check('Zertifikat auf ein Notebook installieren: abgelehnt', (await send({ action: 'server_cert', device: 'srv2', subject: '192.168.1.80', days: 365, install: 'nb1' })).type === 'reject');
check('Zertifikat ausstellen und auf SRV1 installieren', (await send({ action: 'server_cert', device: 'srv2', subject: '192.168.1.80', days: 365, install: 'srv1' })).type === 'ack');
info = await k.send({ action: 'device_info', device: 'srv1' });
check('SRV1 hat das Zertifikat', info.serverCert?.subject === '192.168.1.80' && /Root CA/.test(info.serverCert.issuer), JSON.stringify(info.serverCert));
r = await http('https://192.168.1.80/');
check('Browser warnt: CA nicht vertrauenswürdig', !r.ok && !r.secure && /nicht vertraut/.test(r.why ?? ''), r.why);
info = await k.send({ action: 'device_info', device: 'nb1' });
check('NB1 kennt die CA (Trust Store leer)', info.cas?.some((c: any) => c.id === 'srv2') && !info.trusted?.length, JSON.stringify(info.cas));
check('CA vertrauen', (await send({ action: 'ca_trust', device: 'nb1', ca: 'srv2', trust: true })).type === 'ack');
r = await http('https://192.168.1.80/');
check('Schloss: https gültig und vertraut', r.ok && r.secure && r.cert?.subject === '192.168.1.80' && /Intranet/.test(r.body), r.steps?.at(-1));
check('Ziel 1 und 2 erfüllt', goals().g1 && goals().g2, JSON.stringify(goals()));
// falscher Name: Zertifikat fuer einen anderen Namen
const k2: any = new EmbeddedKern({ manifest: siteManifest(), scenario: L42.scenario, kit });
await k2.send({ action: 'hello' });
await k2.send({ action: 'server_ca', device: 'srv2', on: true });
await k2.send({ action: 'server_cert', device: 'srv2', subject: 'intranet.shop.example', days: 365, install: 'srv1' });
await k2.send({ action: 'ca_trust', device: 'nb1', ca: 'srv2', trust: true });
r = await k2.send({ action: 'host_http', device: 'nb1', url: 'https://192.168.1.80/' });
check('falscher Name im Zertifikat: Warnung', !r.ok && /passt nicht/.test(r.why ?? ''), r.why);
// Widerruf
await k2.send({ action: 'server_cert', device: 'srv2', subject: '192.168.1.80', days: 365, install: 'srv1' });
r = await k2.send({ action: 'host_http', device: 'nb1', url: 'https://192.168.1.80/' });
check('richtiger Name: Schloss', r.ok && r.secure, r.steps?.at(-1));
await k2.send({ action: 'cert_revoke', device: 'srv2', serial: '3' });
r = await k2.send({ action: 'host_http', device: 'nb1', url: 'https://192.168.1.80/' });
check('widerrufen: Warnung (OCSP)', !r.ok && /widerrufen/.test(r.why ?? ''), r.why);
const rp = await replay({ level: 'L42', intents: log });
check('Nachspielen auf dem Server: Level gelöst', rp.done === rp.total && rp.total === 2, JSON.stringify(rp).slice(0, 160));
const rp0 = await replay({ level: 'L42', intents: log.filter((i) => i.action !== 'ca_trust') });
check('ohne Vertrauen: nur Ziel 1', rp0.done === 1, JSON.stringify(rp0).slice(0, 120));
console.log(ok ? 'ALLE OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
