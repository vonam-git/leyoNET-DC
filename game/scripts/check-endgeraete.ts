// Plan v17 K5: Drucker, Tablet, Raum-Display - L40 durchspielen: kaufen, aufstellen (nur auf ihren Plaetzen), verkabeln, DHCP,
// Seite am Display, Tablet ins WLAN, drucken; Bildschirm-Infos; Nachspielen auf dem Server.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { levelById } from '../src/levels.js';
import { replay } from '../src/server-kern.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
for (const n of ['kit_printer', 'kit_tablet', 'kit_roompanel']) check(`Bausatz: ${n}`, kit.templates.some((t: any) => t.node === n));
const lv: any = levelById('L40');
const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: lv.scenario, kit });
const log: any[] = [];
const send = (i: any) => { log.push(structuredClone(i)); return k.send(i); };
await k.send({ action: 'hello' });
const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
for (const d of ['sw1', 'rt1', 'srv1', 'kvm1', 'wc1']) await send({ action: 'power', device: d, on: true });
for (const [item, qty] of [['drucker-mfp', 1], ['tablet', 1], ['raum-display', 1], ['patch-cat6-3.0-grau', 2], ['patch-cat6-0.5-blau', 2]] as const) {
  const r = await send({ action: 'buy', item, qty });
  if (r.type !== 'ack') check(`kaufen ${item}`, false, r.reason);
}
check('Drucker nicht auf den Tisch', (await send({ action: 'install', item: 'drucker-mfp', slot: 'slot_tablet_K' })).type === 'reject');
let r = await send({ action: 'install', item: 'drucker-mfp', slot: 'slot_printer_B' });
check('Drucker auf dem Druckerplatz', r.type === 'ack' && r.ids?.[0] === 'pr1', JSON.stringify(r).slice(0, 120));
r = await send({ action: 'install', item: 'raum-display', slot: 'slot_panel_K' });
check('Raum-Display an der Wand', r.type === 'ack' && r.ids?.[0] === 'dp1', JSON.stringify(r).slice(0, 120));
r = await send({ action: 'install', item: 'tablet', slot: 'slot_tablet_K' });
check('Tablet auf dem Tisch', r.type === 'ack' && r.ids?.[0] === 'tb1', JSON.stringify(r).slice(0, 120));
for (const [from, to, item] of [['pr1/01', 'wd7/01', 'patch-cat6-3.0-grau'], ['dp1/01', 'wd26/01', 'patch-cat6-3.0-grau'],
  ['pp1/07', 'sw1/07', 'patch-cat6-0.5-blau'], ['pp1/12', 'sw1/12', 'patch-cat6-0.5-blau']]) {
  r = await send({ action: 'link', from, to, cable: { item } });
  if (r.type !== 'ack') check(`Kabel ${from} - ${to}`, false, r.reason);
}
check('Drucker per DHCP im Netz', g().g1, JSON.stringify(g()));
const ip = (await k.send({ action: 'device_info', device: 'pr1' })).lease?.ip;
check('Drucker-Adresse aus dem Pool', /^192\.168\.10\.\d+$/.test(ip ?? ''), ip);
const pinfo = await k.send({ action: 'device_info', device: 'pc1' });
check('PC1 kennt den Drucker', pinfo.printers?.includes('pr1'), JSON.stringify(pinfo.printers));
r = await send({ action: 'print', device: 'pc1', printer: 'pr1', doc: 'Testseite' });
check('PC1 druckt', r.type === 'ack' && r.ok, JSON.stringify(r));
r = await send({ action: 'panel_url', device: 'dp1', url: '192.168.10.80/gibtsnicht.html' });
check('falsche Seite: Display zeigt nichts', r.type === 'ack' && !r.panel.ok, JSON.stringify(r.panel));
r = await send({ action: 'panel_url', device: 'dp1', url: '192.168.10.80/raum.html' });
check('Raum-Display zeigt die Belegung', r.type === 'ack' && r.panel.ok && g().g3, JSON.stringify(r.panel));
r = await send({ action: 'print', device: 'tb1', printer: 'pr1' });
check('Tablet ohne WLAN druckt nicht', r.type === 'ack' && !r.ok, JSON.stringify(r));
r = await send({ action: 'wifi', device: 'tb1', ssid: 'leyoNET-Büro', password: 'Sommer2026!' });
check('Tablet im WLAN', r.type === 'ack' && g().g4, JSON.stringify(r.wifi));
r = await send({ action: 'print', device: 'tb1', printer: 'pr1', doc: 'Agenda' });
check('Tablet druckt', r.type === 'ack' && r.ok, JSON.stringify(r));
check('alle Ziele erfuellt', Object.values(g()).every(Boolean), JSON.stringify(g()));
const pr = await k.send({ action: 'device_info', device: 'pr1' });
check('Drucker zeigt zwei Auftraege', pr.printer?.jobs?.length === 2 && pr.printer.jobs[1].from === 'tb1', JSON.stringify(pr.printer));
const leds = k.state().leds ?? {};
check('LEDs: Drucker an, Link an', leds['pr1/led_pwr'] === 'on' && leds['pr1/led_p01'] !== 'off', JSON.stringify([leds['pr1/led_pwr'], leds['pr1/led_p01']]));
const rp = await replay({ level: 'L40', intents: log });
check('Nachspielen auf dem Server', rp.done === rp.total, JSON.stringify(rp).slice(0, 160));
// Level-Editor: jedes eingebaute Level als Vorlage besteht die Pruefung (Ziel-Arten und Netz-Pruefungen bekannt)
const { LEVELS } = await import('../src/levels.js');
const { levelFrom, validateLevel } = await import('../src/levelcheck.js');
const badTpl = LEVELS.map((l: any) => [l.id, validateLevel(levelFrom(l)).errors.filter((e: string) => /nicht unterstützt|unbekannt/i.test(e))]).filter(([, e]: any) => e.length);
check('Editor: eingebaute Levels als Vorlage ohne unbekannte Pruefungen', !badTpl.length, JSON.stringify(badTpl).slice(0, 300));
if (!ok) process.exit(1);
console.log('Endgeraete OK');
