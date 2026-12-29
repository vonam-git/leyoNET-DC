// leyoOS im Spiel (User 2026-12-29): Oberflaeche ueber den Notebook-Browser, Anmeldung mit Konsolen-Benutzern (Uebung),
// Switch-Rolle (Level 20, Core-Switch CS1) und Router-Rolle (Level 47, RT1): Probe, Zuruecksetzen, Bestaetigen, Frist,
// Grenzen (CSRF, unbekannte Felder), Nachspielen auf dem Server.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { LEVELS } from '../src/levels.js';
import { READ_ONLY, replay } from '../src/server-kern.js';
import { siteManifest } from '../src/site.js';
import { LeyoosSitzung } from '../src/leyoos-adapter.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));

async function aufbau(level: string) {
  const L = LEVELS.find((l: any) => l.id === level)!;
  const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: L.scenario, kit });
  const log: any[] = [];
  const send = async (i: any) => { const r = await k.send(i); if (!READ_ONLY.has(i.action)) log.push(i); return r; };
  await k.send({ action: 'hello' });
  /** wie ein Spieler an der Konsole (KVM/Konsolkabel) */
  const konsole = async (device: string, lines: string[]) => {
    const o = await send({ action: 'console_open', device });
    for (const line of lines) await send({ action: 'console', session: o.session, line });
  };
  return { k, log, send, konsole };
}
const port = (s: any, name: string) => s.aktiv?.interfaces.find((p: any) => p.name === name);
const pk = (k: any, name: string) => k.interfaces.find((p: any) => p.name === name);

// ---------------------------------------------------------------- Switch (L20)
{
  const { k, log, send, konsole } = await aufbau('L20');
  let z = await send({ action: 'leyoos_ziel', from: 'nb1', url: '192.168.20.1' });
  check('Browser: CS1 unter 192.168.20.1 antwortet mit leyoOS', z.device === 'cs1' && z.host === '192.168.20.1', JSON.stringify(z).slice(0, 120));
  z = await send({ action: 'leyoos_ziel', from: 'nb1', url: 'https://192.168.99.1/' });
  check('fremde Adresse: kein leyoOS (gewöhnlicher Browser)', z.type === 'ack' && !z.device && !z.host);
  const s = new LeyoosSitzung(() => ({ send }), 'cs1');
  const a = (methode: string, pfad: string, koerper: any = null, csrf = true) => s.anfrage({ methode, pfad, koerper, kopf: csrf && s.sitzung ? { 'x-csrf': s.sitzung.csrf } : {} });
  let r: any = await a('GET', '/api/sitzung');
  check('ab Werk: abgemeldet, kein Konto eingerichtet', r.status === 401 && r.daten.eingerichtet === false, JSON.stringify(r));
  r = await a('POST', '/api/anmelden', { name: 'admin', passwort: 'x' });
  check('Anmelden ohne Konto: keinKonto (Übung: Konto an der Konsole)', r.status === 401 && r.daten.code === 'keinKonto');
  await konsole('cs1', ['enable', 'configure terminal', 'username admin password Geheim123', 'end']);
  r = await a('POST', '/api/anmelden', { name: 'admin', passwort: 'falsch' });
  check('falsches Passwort: abgelehnt', r.status === 401 && r.daten.code === 'falsch');
  r = await a('POST', '/api/anmelden', { name: 'admin', passwort: 'Geheim123' });
  check('Anmelden mit Konsolen-Benutzer', r.status === 200 && r.daten.name === 'admin' && !!r.daten.csrf);
  r = await a('GET', '/api/schnittstellen');
  check('Schnittstellen: 28 Anschlüsse, p10 up (NB1)', r.daten.liste?.length === 28 && r.daten.liste[9].zustand === 'up' && r.daten.liste[9].beschriftung === '10',
    String(JSON.stringify(r.daten.liste?.[9])).slice(0, 120));
  check('Hinweis: VLAN-Schnittstellen nur an der Konsole', r.daten.nurKonsole?.some((x: string) => /interface vlan/.test(x)), JSON.stringify(r.daten.nurKonsole));
  let st: any = (await a('GET', '/api/switch')).daten;
  check('Switch-Stand: Format leyoos-switch, p10 in VLAN 20, VLAN 10/20 angelegt', st.aktiv?.format === 'leyoos-switch' && port(st, 'p10')?.vlan === 20
    && JSON.stringify(st.aktiv.vlanDb) === '[10,20]', JSON.stringify(st.aktiv?.vlanDb));
  const neu = structuredClone(st.aktiv);
  pk(neu, 'p5').vlan = 20;
  r = await a('POST', '/api/switch/probe', { konfig: neu, frist: 120 }, false);
  check('ohne CSRF-Kopf: abgelehnt', r.status === 403);
  r = await a('POST', '/api/switch/probe', { konfig: neu, frist: 120 });
  check('Probe: p5 in VLAN 20, Probe läuft', r.status === 200 && port(r.daten, 'p5')?.vlan === 20 && r.daten.probe?.restMs > 100_000, JSON.stringify(r.daten.probe));
  const dev = () => k._dev('cs1');
  check('Kern: Port 5 wirklich in VLAN 20', dev().interfaces[4].vlan === 20);
  r = await a('POST', '/api/switch/zuruecksetzen', { nummer: r.daten.probe.nummer });
  check('Zurücksetzen: p5 wieder VLAN 1', r.status === 200 && !port(r.daten, 'p5')?.vlan && (dev().interfaces[4].vlan ?? 1) === 1 && r.daten.letztes === 'zurueckgesetzt');
  neu.vlanDb = [10, 20, 30];
  neu.vlanNames = [{ vlan: 30, name: 'Gaeste' }];
  pk(neu, 'p6').trunk = true;
  pk(neu, 'p6').allowedVlans = [10, 30];
  r = await a('POST', '/api/switch/probe', { konfig: neu, frist: 60 });
  r = await a('POST', '/api/switch/bestaetigen', { nummer: r.daten.probe?.nummer });
  check('Bestätigen: VLAN 30 «Gaeste», p6 Trunk 10,30', r.status === 200 && r.daten.letztes === 'bestaetigt' && dev().vlanDb?.includes(30)
    && dev().vlanNames?.some((n: any) => n.vlan === 30 && n.name === 'Gaeste') && dev().interfaces[5].trunk && JSON.stringify(dev().interfaces[5].allowedVlans) === '[10,30]');
  const frist = structuredClone(r.daten.aktiv);
  pk(frist, 'p7').shutdown = true;
  r = await a('POST', '/api/switch/probe', { konfig: frist, frist: 60 });
  check('Probe: p7 aus', r.status === 200 && dev().interfaces[6].shutdown === true);
  const g = (s as any)._g();
  g.probe.bis = Date.now();
  (s as any)._zurueckNach(g);
  await new Promise((res) => setTimeout(res, 50));
  check('Frist abgelaufen: p7 wieder an, letztes = frist', !dev().interfaces[6].shutdown && g.letztes === 'frist' && !g.probe);
  const bpdu = structuredClone(frist);
  pk(bpdu, 'p7').shutdown = false;
  pk(bpdu, 'p8').bpduGuard = true;
  r = await a('POST', '/api/switch/probe', { konfig: bpdu, frist: 60 });
  check('BPDU Guard: im Spiel noch nicht (Kern-Lücke)', r.status === 400 && r.daten.code === 'sw.imSpiel', JSON.stringify(r.daten));
  const fremd = structuredClone(frist);
  fremd.interfaces.push({ name: 'p99' });
  r = await a('POST', '/api/switch/probe', { konfig: fremd, frist: 60 });
  check('unbekannter Anschluss: abgelehnt', r.status === 400 && r.daten.code === 'sw.anschluss');
  r = await a('POST', '/api/mitschnitt/start', { schnittstelle: 'p1' });
  check('Mitschnitt: im Spiel nicht verfügbar (Meldung statt Absturz)', r.status === 400 && r.daten.code === 'imSpiel');
  r = await a('POST', '/api/abmelden', {});
  check('Abmelden', r.status === 200 && (await a('GET', '/api/switch')).status === 401);
  const rp: any = await replay({ level: 'L20', intents: log });
  check('Nachspielen auf dem Server läuft (leyoOS-Änderungen sind gewöhnliche Absichten)', rp && !rp.error && log.some((i) => i.action === 'leyoos_setzen'), JSON.stringify(rp).slice(0, 120));
  check('Lesende leyoOS-Aktionen nicht im Protokoll', !log.some((i) => /^leyoos_(stand|anmelden|ziel)$/.test(i.action)));
}

// ---------------------------------------------------------------- Router (L47)
{
  const { k, send, konsole } = await aufbau('L47');
  const z = await send({ action: 'leyoos_ziel', from: 'nb2', url: 'https://203.0.113.2' });
  check('Browser: RT1 von aussen (NB2) erreichbar', z.device === 'rt1', JSON.stringify(z).slice(0, 100));
  await konsole('rt1', ['enable', 'configure terminal', 'username netz password Router!1', 'end']);
  const s = new LeyoosSitzung(() => ({ send }), 'rt1');
  const a = (methode: string, pfad: string, koerper: any = null) => s.anfrage({ methode, pfad, koerper, kopf: s.sitzung ? { 'x-csrf': s.sitzung.csrf } : {} });
  await a('POST', '/api/anmelden', { name: 'netz', passwort: 'Router!1' });
  let st: any = (await a('GET', '/api/switch')).daten;
  check('Router-Stand: Format leyoos-router, p1 = 203.0.113.2', st.aktiv?.format === 'leyoos-router' && st.aktiv.interfaces[0].ip === '203.0.113.2', JSON.stringify(st.aktiv?.interfaces?.[0]));
  const vorher = structuredClone(k._dev('rt1'));
  const neu = structuredClone(st.aktiv);
  neu.routes.push({ network: '10.20.0.0', mask: '255.255.0.0', gateway: '203.0.113.1' });
  let r: any = await a('POST', '/api/switch/probe', { konfig: neu, frist: 120 });
  check('Probe: statische Route im Kern', r.status === 200 && k._dev('rt1').routes.some((x: any) => x.network === '10.20.0.0'), JSON.stringify(r.daten).slice(0, 120));
  check('VPN-Einwahl und anderes bleibt erhalten', JSON.stringify(k._dev('rt1').vpnServer ?? null) === JSON.stringify(vorher.vpnServer ?? null)
    && JSON.stringify(k._dev('rt1').cli) === JSON.stringify(vorher.cli));
  r = await a('POST', '/api/switch/zuruecksetzen', { nummer: r.daten.probe.nummer });
  check('Zurücksetzen: Route wieder weg', r.status === 200 && !k._dev('rt1').routes?.some((x: any) => x.network === '10.20.0.0'));
  const dhcp = structuredClone(st.aktiv);
  dhcp.interfaces[0].dhcp = true;
  r = await a('POST', '/api/switch/probe', { konfig: dhcp, frist: 120 });
  check('DHCP aussen: im Spiel noch nicht (Kern-Lücke)', r.status === 400 && r.daten.code === 'sw.imSpiel', JSON.stringify(r.daten));
  const kaputt = structuredClone(st.aktiv);
  kaputt.interfaces[1].ip = '999.1.1.1';
  kaputt.interfaces[1].mask = '255.255.255.0';
  r = await a('POST', '/api/switch/probe', { konfig: kaputt, frist: 120 });
  check('ungültige Adresse: Kern lehnt ab, nichts geändert', r.status === 400 && JSON.stringify(k._dev('rt1').interfaces) === JSON.stringify(vorher.interfaces), JSON.stringify(r.daten));
  const sw = structuredClone(st.aktiv);
  r = await a('POST', '/api/switch/probe', { konfig: { ...sw, format: 'leyoos-switch' }, frist: 120 });
  check('Switch-Rolle auf dem Router: abgelehnt', r.status === 400);
}

console.log(ok ? 'ALLE OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
