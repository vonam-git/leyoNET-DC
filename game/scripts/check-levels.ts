// Alle Level gegen den echten leyoNET-Kern durchspielen (EmbeddedKern): Shop, Kabel, IP, Ping,
// Konsole, SSH. Start: npx tsx scripts/check-levels.ts
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { reduceState } from '../src/kern.js';
import { LEVELS, levelById, readyScenario } from '../src/levels.js';
import { READ_ONLY, replay } from '../src/server-kern.js';
import { awardsFor } from '../src/awards.js';
import { cableGrade } from '../src/ordnung.js';
import { puzzleFixed } from '../src/fehlersuche.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra = '') => { ok &&= cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
// Plan v3: leerer Raum v3 + Bausatz; play() kauft und baut den Bauplan des Levels (Budget muss reichen)
// Plan v13 B4: Standort = Serverraum + Buero (Arbeitsplaetze, Datendosen nur in Levels mit scenario.buero)
const manifest = siteManifest();
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const runs: any[] = [];
async function play(id: string, powerOn = true) {
  const lv: any = levelById(id);
  const k = new EmbeddedKern({ manifest, scenario: lv.scenario, kit });
  let st: any = null;
  k.onMessage((m: any) => { st = reduceState(st, m); });
  const log: any[] = [];
  runs.push({ id, log, goals: () => k.goals() });
  const send = (i: any) => { if (i.action !== 'hello' && !READ_ONLY.has(i.action)) log.push(structuredClone(i)); return k.send(i) as Promise<any>; };
  await send({ action: 'hello' });
  await Promise.resolve();
  let built = true;
  for (const [it, qty] of Object.entries(lv.bauplan?.kaufen ?? {})) {
    const r = await send({ action: 'buy', item: it, qty });
    if (r.type !== 'ack') { built = false; check(`${id}: Bauplan kaufen ${it}`, false, `(${r.reason})`); }
  }
  for (const e of lv.bauplan?.einbau ?? []) {
    const r = await send({ action: 'install', ...e });
    if (r.type !== 'ack') { built = false; check(`${id}: Bauplan einbauen ${e.item}`, false, `(${r.reason})`); }
  }
  if (!seen.has(id) && lv.bauplan) {
    seen.add(id);
    check(`${id}: Bauplan im Budget gekauft + eingebaut`, built, `(${st.devices.map((d: any) => d.id).join(' ')}, Rest CHF ${st.budget})`);
  }
  if (powerOn) {
    for (const d of st.devices.filter((x: any) => x.id.startsWith('nb'))) await send({ action: 'power', device: d.id, on: true });
    // Netzgeraete: Stromkabel von der rechten 0U-PDU (pdu2) an das Netzteil
    let n = 1;
    for (const d of st.devices.filter((x: any) => /^(sw|cs|rt|fw|kvm|srv)/.test(x.id))) {
      const r = await send({ action: 'link', from: `${d.id}/psu`, to: `pdu2/${String(n++).padStart(2, '0')}`, cable: cable('strom-c13-2.0') });
      if (r.type !== 'ack') check(`${id}: Strom ${d.id}`, false, `(${r.reason})`);
    }
  }
  // Strom-Ziel (id gs) separat, damit die Indizes der Fachziele stabil bleiben
  return { k, send, st: () => st, done: () => st.goals.filter((g: any) => g.id !== 'gs').map((g: any) => g.done),
    power: () => st.goals.find((g: any) => g.id === 'gs')?.done };
}
const seen = new Set<string>();
const item = (id: string) => LEVELS[0].scenario.hardware_katalog.find((c: any) => c.item === id)!;

// --- Level-Anzahl ueberall gleich (2026-12-08): README und Texte, nie von Hand «Levels 1-17»
{
  const { LEVEL_COUNT } = await import('../src/levels.js');
  const { readdirSync } = await import('node:fs');
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
  const hard = readdirSync(new URL('../src/', import.meta.url)).filter((f: string) => f.endsWith('.js') && f !== 'info.js') // info.js: Versionsgeschichte (0.0.2: «Levels 1–3»)
    .filter((f: string) => /Levels? 1[–-]\d+(?!\})/.test(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').replace(/Levels? 1[–-]\$\{LEVEL_COUNT\}/g, '')));
  check(`Level-Anzahl: ${LEVEL_COUNT} eingebaute Levels, README nennt sie, keine feste Zahl im Code`, LEVEL_COUNT === LEVELS.filter((l: any) => /^L\d+$/.test(l.id)).length
    && readme.includes(`**${LEVEL_COUNT} Levels**`) && !hard.length, hard.join(', '));
}
// --- Kabellaengen (2026-12-08): jedes vorgegebene Kabel im selben Rack ist lang genug fuer den Weg durch den Kabelkanal
// und nicht unter Zug - in jedem Level, in beiden Startarten («selbst aufbauen» und «fertig aufgebaut»)
{
  const { RACK_TAUT } = await import('../src/rackweg.js');
  const bad: string[] = [];
  let n = 0;
  for (const lv of LEVELS as any[]) {
    for (const ready of lv.bauplan ? [false, true] : [false]) {
      const k: any = new EmbeddedKern({ manifest, scenario: ready ? readyScenario(lv) : lv.scenario, kit });
      k.quiet = true;
      await k.send({ action: 'hello' });
      for (const l of k.links) {
        const need = l.length ? k.cableNeed(l.a, l.b) : null;
        if (need === null) continue;
        n++;
        if (l.length < need || need / l.length > RACK_TAUT) bad.push(`${lv.id}${ready ? '+' : ''} ${l.a}-${l.b}: ${l.length} m, Weg ${need} m`);
      }
    }
  }
  check(`Kabellaengen: alle vorgegebenen Kabel im Rack passen (${n} geprueft)`, !bad.length, bad.join('; '));
}
const cable = (id: string) => ({ item: id, length: item(id).laenge, color: item(id).farbe });

// --- Strom Notebook ----------------------------------------------------------------------------
{
  const { send, st, done } = await play('L1', false);
  check('Notebooks starten ausgeschaltet', st().power.nb1 === 'off' && st().power.nb2 === 'off', JSON.stringify(st().power));
  let r = await send({ action: 'set_ip', device: 'nb1', ip: '10.0.0.1', mask: '255.255.255.0' });
  check('aus: IP setzen -> reject', r.type === 'reject' && /ausgeschaltet/.test(r.reason), `(${r.reason})`);
  await send({ action: 'buy', item: 'patch-cat6-1.0-gelb' });
  await send({ action: 'link', from: 'nb1/01', to: 'nb2/01', cable: cable('patch-cat6-1.0-gelb') });
  check('aus: Kabel steckt, aber kein Link (connected ok, Ping offen)', done()[0] && !done()[2], JSON.stringify(done()));
  r = await send({ action: 'power', device: 'nb1', on: true });
  await send({ action: 'power', device: 'nb2', on: true });
  check('einschalten -> power on', r.type === 'ack' && st().power.nb1 === 'on' && st().power.nb2 === 'on');
  await send({ action: 'set_ip', device: 'nb1', ip: '10.0.0.1', mask: '255.255.255.0' });
  await send({ action: 'set_ip', device: 'nb2', ip: '10.0.0.2', mask: '255.255.255.0' });
  await send({ action: 'host_ping', device: 'nb1', target: 'nb2' }); // Ping per Name
  check('an + IP + ping -> Ping-Ziel erfuellt', done().every(Boolean), JSON.stringify(done()));
  await send({ action: 'power', device: 'nb2', on: false });
  check('NB2 ausschalten -> Ping-Ziel wieder offen', !done()[2], JSON.stringify(done()));
}

// --- Strom Netzgeraete -------------------------------------------------------------------------
{
  const { send, st, done, power } = await play('L2', false);
  check('L2: Switches ohne Strom', st().power.sw1 === 'off' && st().power.sw2 === 'off' && st().leds['sw1/led_pwr'] === 'off', JSON.stringify(st().power));
  await send({ action: 'link', from: 'sw1/07', to: 'pp1/07', cable: cable('patch-cat6-0.25-blau') });
  await send({ action: 'link', from: 'sw2/13', to: 'pp1/13', cable: cable('patch-cat6-0.5-blau') });
  await send({ action: 'link', from: 'sw1/24', to: 'sw2/24', cable: cable('patch-cat6-0.25-blau') });
  check('L2: alles gepatcht, aber ohne Strom kein Ping', done()[0] && done()[1] && !done()[2], JSON.stringify(done()));
  let r = await send({ action: 'link', from: 'sw1/psu', to: 'sw2/01', cable: cable('strom-c13-2.0') });
  check('Stromkabel an Netzwerkport -> reject', r.type === 'reject', `(${r.reason})`);
  r = await send({ action: 'link', from: 'sw1/psu', to: 'pdu2/01', cable: cable('patch-cat6-0.25-blau') });
  check('Patchkabel an PSU -> reject', r.type === 'reject', `(${r.reason})`);
  await send({ action: 'link', from: 'sw1/psu', to: 'pdu2/01', cable: cable('strom-c13-2.0') });
  await send({ action: 'link', from: 'pdu2/02', to: 'sw2/psu', cable: cable('strom-c13-2.0') });
  check('L2: Strom an -> pwr-LED an, Ping + Strom-Ziel', st().leds['sw1/led_pwr'] === 'on' && done().every(Boolean) && power(), JSON.stringify(done()));
  await send({ action: 'unlink', port: 'sw2/psu' });
  check('L2: Stecker von SW2 gezogen -> Ping weg', st().power.sw2 === 'off' && !done()[2] && !power(), JSON.stringify(done()));
  const { send: s7 } = await play('L7', false);
  r = await s7({ action: 'console_open', device: 'cs1', from: 'kvm1' });
  check('L7: Core-Switch ohne Strom -> KVM-Konsole abgelehnt', r.type === 'reject' && /Strom/.test(r.reason), `(${r.reason})`);
}

// --- L1 -------------------------------------------------------------------------------------
{
  const { send, st, done } = await play('L1');
  let r = await send({ action: 'link', from: 'nb1/01', to: 'nb2/01', cable: cable('patch-cat6-1.0-gelb') });
  check('L1: ohne Kabel im Inventar -> reject budget', r.code === 'budget', `(${r.reason})`);
  r = await send({ action: 'buy', item: 'patch-cat6-1.0-gelb', qty: 1 });
  check('L1: Shop kaufen -> Budget 100 -> 92 (nach 2 Notebooks), Inventar 1', r.type === 'ack' && st().budget === 92 && st().inventory['patch-cat6-1.0-gelb'] === 1, `(CHF ${st().budget})`);
  r = await send({ action: 'buy', item: 'server-1u', qty: 1 });
  check('L1: zu teuer -> reject budget', r.code === 'budget', `(${r.reason})`);
  r = await send({ action: 'link', from: 'nb1/con', to: 'nb2/con', cable: cable('patch-cat6-1.0-gelb') });
  check('L1: Patchkabel an Konsolports -> reject (Klasse)', r.type === 'reject', `(${r.reason})`);
  r = await send({ action: 'link', from: 'nb1/01', to: 'nb2/01', cable: cable('patch-cat6-1.0-gelb') });
  check('L1: NB1 <-> NB2 verbunden, Ziel 1 erfuellt', r.type === 'ack' && JSON.stringify(done()) === '[true,false,false]', JSON.stringify(done()));
  r = await send({ action: 'host_ping', device: 'nb1', target: '10.0.0.2' });
  check('L1: ping ohne IP scheitert', r.ok === false, `(${r.lines.at(-1)})`);
  await send({ action: 'set_ip', device: 'nb1', ip: '10.0.0.1', mask: '255.255.255.0' });
  r = await send({ action: 'set_ip', device: 'nb2', ip: '10.0.0.2', mask: '255.255.255.0', gateway: '' });
  check('L1: IPs gesetzt -> Ping-Ziel nur bereit, nicht erfuellt (erst pingen)', r.type === 'ack' && JSON.stringify(done()) === '[true,true,false]'
    && st().goals[2].ready === true, JSON.stringify(done()));
  r = await send({ action: 'host_ping', device: 'nb1', target: '10.0.0.2' });
  check('L1: ping 10.0.0.2 ok -> alle Ziele erfuellt', r.ok === true && done().every(Boolean), `(${r.lines[1]}) ${JSON.stringify(done())}`);
  r = await send({ action: 'device_info', device: 'nb2' });
  check('L1: device_info liefert die IP', r.ip === '10.0.0.2' && r.mask === '255.255.255.0');
  r = await send({ action: 'set_ip', device: 'nb1', ip: '10.0.0.999', mask: '255.255.255.0' });
  check('L1: ungueltige IP -> reject', r.type === 'reject', `(${r.reason})`);
}

// --- Plan v7: Stolperfalle kostet (Busse je gemeldetem Kabel, einmal je gestecktem Kabel) -----------------
{
  const { send, st } = await play('L1');
  await send({ action: 'buy', item: 'patch-cat6-1.0-gelb', qty: 2 });
  await send({ action: 'link', from: 'nb1/01', to: 'nb2/01', cable: cable('patch-cat6-1.0-gelb') });
  const id = st().links.find((l: any) => l.a === 'nb1/01' || l.b === 'nb1/01').id;
  const b0 = st().budget;
  let r = await send({ action: 'trip', links: [id, 'L999', 42] });
  check('Stolperfalle: gemeldetes Kabel kostet CHF 50, Unbekanntes zaehlt nicht', r.type === 'ack' && r.fine === 50 && st().budget === b0 - 50
    && JSON.stringify(st().trips) === JSON.stringify({ links: [id], fines: 50, watch: false }), `(CHF ${b0} -> ${st().budget}, ${JSON.stringify(st().trips)})`);
  r = await send({ action: 'trip', links: [id] });
  check('Stolperfalle: nochmals gemeldet -> keine zweite Busse', r.fine === 0 && st().budget === b0 - 50);
  await send({ action: 'trip', links: [] });
  r = await send({ action: 'trip', links: [id] });
  check('Stolperfalle: weg und wieder da (gleiches Kabel) -> keine zweite Busse', r.fine === 0 && st().budget === b0 - 50 && st().trips.links.length === 1);
  await send({ action: 'unlink', port: 'nb1/01' });
  await send({ action: 'link', from: 'nb1/01', to: 'nb2/01', cable: cable('patch-cat6-1.0-gelb') });
  const id2 = st().links.find((l: any) => l.a === 'nb1/01' || l.b === 'nb1/01').id;
  r = await send({ action: 'trip', links: [id2] });
  check('Stolperfalle: neu gestecktes Kabel liegt wieder im Gang -> neue Busse', id2 !== id && r.fine === 50 && st().budget === b0 - 100, `(${id} -> ${id2}, CHF ${st().budget})`);
  check('Stolperfalle: ungueltige Meldung -> reject', (await send({ action: 'trip', links: 'L1' })).type === 'reject');
}

// --- L2 -------------------------------------------------------------------------------------
{
  const { send, done } = await play('L2');
  await send({ action: 'link', from: 'sw1/07', to: 'pp1/07', cable: cable('patch-cat6-0.25-blau') });
  await send({ action: 'link', from: 'pp1/13', to: 'sw2/13', cable: cable('patch-cat6-0.5-blau') });
  check('L2: ohne Uplink kein Ping', JSON.stringify(done()) === '[true,true,false]', JSON.stringify(done()));
  await send({ action: 'link', from: 'sw1/24', to: 'sw2/24', cable: cable('patch-cat6-0.25-blau') });
  check('L2: mit Uplink alle Ziele', done().every(Boolean), JSON.stringify(done()));
}

// --- L3 -------------------------------------------------------------------------------------
{
  const { send, st, done } = await play('L3');
  let r = await send({ action: 'console_open', device: 'sw1', from: 'nb1' });
  check('L3: Konsole ohne Konsolkabel -> reject', r.type === 'reject', `(${r.reason})`);
  r = await send({ action: 'link', from: 'nb1/01', to: 'sw1/03', cable: cable('konsolkabel-usb-3.0') });
  check('L3: Konsolkabel an RJ45 -> reject (Klasse)', r.type === 'reject', `(${r.reason})`);
  r = await send({ action: 'link', from: 'nb1/con', to: 'sw1/con', cable: cable('konsolkabel-usb-3.0') });
  check('L3: Konsolkabel NB1 -> sw1 CON', r.type === 'ack' && st().links.some((l: any) => l.console?.to === 'sw1'));
  r = await send({ action: 'console_open', device: 'sw1', from: 'nb1' });
  const sid = r.session;
  check('L3: Konsole offen', r.type === 'ack' && r.prompt === 'sw1>', `(${r.prompt})`);
  for (const line of ['enable', 'configure terminal', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'end']) {
    r = await send({ action: 'console', session: sid, line });
  }
  check('L3: Verwaltungsadresse gesetzt -> Ziel 1', done()[0] === true && done()[1] === false, JSON.stringify(done()));
  r = await send({ action: 'console', session: sid, line: 'write memory' });
  check('L3: write memory -> Ziel 2', done()[1] === true, `(${r.lines.join(' | ')})`);
  r = await send({ action: 'link', from: 'nb1/01', to: 'sw1/03', cable: cable('patch-cat6-5.0-grau') });
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.1.50', mask: '255.255.255.0' });
  r = await send({ action: 'host_ping', device: 'nb1', target: '192.168.1.2' });
  check('L3: NB1 am Netz, Ping auf Switch -> alle Ziele', r.type === 'ack' && done().every(Boolean), JSON.stringify(done()));
  r = await send({ action: 'ssh', from: 'nb1', target: '192.168.1.2', user: 'admin', password: 'Geheim123' });
  check('L3: ssh auf L2-Switch -> klare Ablehnung (leyoNET: nur Layer 3)', r.type === 'reject' && /Layer-3|L3/.test(r.reason), `(${r.reason})`);
  r = await send({ action: 'ssh', from: 'nb1', target: '192.168.9.9', user: 'admin', password: 'x' });
  check('L3: ssh auf unerreichbare Adresse -> reject', r.type === 'reject' && /nicht erreichbar/.test(r.reason), `(${r.reason})`);
}
// --- KVM (Konsolserver im Rack) ------------------------------------------------------------------
{
  const { send } = await play('L7');
  let r = await send({ action: 'console_open', device: 'cs1', from: 'kvm1' });
  check('KVM: Konsole auf cs1 ohne Konsolkabel', r.type === 'ack' && /cs1/.test(r.prompt), `(${r.prompt})`);
  r = await send({ action: 'console_open', device: 'nb1', from: 'kvm1' });
  check('KVM: Notebooks nicht ueber KVM', r.type === 'reject', `(${r.reason})`);
  r = await send({ action: 'console_open', device: 'cs1', from: 'nb1' });
  check('Laptop ohne Konsolkabel weiterhin abgelehnt', r.type === 'reject', `(${r.reason})`);
}

// --- L4 Router -------------------------------------------------------------------------------
{
  const { send, done } = await play('L4');
  let r = await send({ action: 'link', from: 'nb1/01', to: 'rt1/01', cable: cable('patch-cat6-5.0-grau') });
  await send({ action: 'link', from: 'nb2/01', to: 'rt1/02', cable: cable('patch-cat6-5.0-grau') });
  await send({ action: 'link', from: 'nb1/con', to: 'rt1/con', cable: cable('konsolkabel-usb-3.0') });
  r = await send({ action: 'console_open', device: 'rt1', from: 'nb1' });
  const sid = r.session;
  check('L4: Konsole am Router', r.type === 'ack' && /rt1/.test(r.prompt), `(${r.prompt})`);
  for (const line of ['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.10.1 255.255.255.0',
    'interface eth1', 'ip address 192.168.20.1 255.255.255.0', 'end']) r = await send({ action: 'console', session: sid, line });
  check('L4: Router-Adressen -> Ziele 1+2', done()[0] && done()[1] && !done()[2], JSON.stringify(done()));
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.10.10', mask: '255.255.255.0', gateway: '192.168.10.1' });
  await send({ action: 'set_ip', device: 'nb2', ip: '192.168.20.10', mask: '255.255.255.0', gateway: '192.168.20.1' });
  r = await send({ action: 'host_ping', device: 'nb1', target: '192.168.20.10' }); // Ziel per Name (nb2), Ping per IP
  check('L4: Gateways gesetzt -> Ping ueber den Router, alle Ziele', r.type === 'ack' && done().every(Boolean), JSON.stringify(done()));
  for (const line of ['configure terminal', 'username admin password Geheim123', 'ip ssh', 'end']) await send({ action: 'console', session: sid, line });
  r = await send({ action: 'ssh', from: 'nb1', target: '192.168.10.1', user: 'admin', password: 'Geheim123' });
  check('L4: ssh admin@192.168.10.1 vom NB1 (Router: Layer 3)', r.type === 'ack' && !!r.session, `(${r.prompt ?? r.reason})`);
  if (r.session) {
    r = await send({ action: 'console', session: r.session, line: 'show ip route' });
    check('L4: ueber ssh: show ip route zeigt beide Netze', r.lines.some((x: string) => x.includes('192.168.10.0')) && r.lines.some((x: string) => x.includes('192.168.20.0')), `(${r.lines.length} Zeilen)`);
  }
}

// --- L5 Firewall -----------------------------------------------------------------------------
{
  const { send, done } = await play('L5');
  check('L5: am Anfang kein Ziel erfuellt (noPing zaehlt erst mit Netz)', done().every((x: boolean) => !x), JSON.stringify(done()));
  await send({ action: 'link', from: 'nb1/01', to: 'fw1/02', cable: cable('patch-cat6-5.0-grau') });
  await send({ action: 'link', from: 'nb2/01', to: 'fw1/03', cable: cable('patch-cat6-5.0-grau') });
  await send({ action: 'link', from: 'nb1/con', to: 'fw1/con', cable: cable('konsolkabel-usb-3.0') });
  let r = await send({ action: 'console_open', device: 'fw1', from: 'nb1' });
  const sid = r.session;
  for (const line of ['enable', 'configure terminal', 'interface eth1', 'ip address 192.168.1.1 255.255.255.0',
    'interface eth2', 'ip address 192.168.2.1 255.255.255.0', 'end']) r = await send({ action: 'console', session: sid, line });
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' });
  await send({ action: 'set_ip', device: 'nb2', ip: '192.168.2.10', mask: '255.255.255.0', gateway: '192.168.2.1' });
  await send({ action: 'host_ping', device: 'nb1', target: '192.168.2.10' });
  check('L5: LAN -> DMZ geht, DMZ -> LAN ab Werk auch (Ziel 2 offen)', done()[0] && !done()[1], JSON.stringify(done()));
  for (const line of ['configure terminal', 'firewall rule 1 deny ip any 192.168.1.0/24 in dmz', 'end']) {
    r = await send({ action: 'console', session: sid, line });
  }
  check('L5: Regel deny in dmz -> LAN erreicht DMZ, DMZ nicht das LAN', done()[0] && done()[1], JSON.stringify(done()));
  r = await send({ action: 'console', session: sid, line: 'write memory' });
  check('L5: write memory -> alle Ziele', done().every(Boolean), JSON.stringify(done()));
}
// --- L6 Glasfaser -----------------------------------------------------------------------------
{
  const { send, st, done } = await play('L6');
  await send({ action: 'link', from: 'sw1/07', to: 'pp1/07', cable: cable('patch-cat6-0.25-blau') });
  await send({ action: 'link', from: 'pp1/13', to: 'sw2/13', cable: cable('patch-cat6-0.5-blau') });
  await send({ action: 'buy', item: 'lwl-om3-1.0' });
  let r = await send({ action: 'link', from: 'sw1/25', to: 'sw2/25', cable: cable('lwl-om3-1.0') });
  check('L6: Glasfaser ohne Modul -> reject mit Hinweis', r.type === 'reject' && /SFP-Modul/.test(r.reason), `(${r.reason})`);
  r = await send({ action: 'link', from: 'sw1/24', to: 'sw2/24', cable: cable('lwl-om3-1.0') });
  check('L6: Glasfaserkabel an Kupferport -> reject (Klasse)', r.type === 'reject', `(${r.reason})`);
  r = await send({ action: 'buy', item: 'sfp-1g-sx' });
  const r2 = await send({ action: 'buy', item: 'sfp-1g-lx' });
  check('L6: SFP-Module gekauft (SX + LX)', r.type === 'ack' && r2.type === 'ack', `(Budget ${st().budget})`);
  r = await send({ action: 'sfp_insert', port: 'sw1/25', item: 'sfp-1g-sx' });
  check('L6: SFP einsetzen -> Zustand sfp', r.type === 'ack' && st().sfp['sw1/25'] === '1G-SX' && st().inventory['sfp-1g-sx'] === 0);
  r = await send({ action: 'sfp_insert', port: 'sw1/25', item: 'sfp-1g-lx' });
  check('L6: belegter Einschub -> reject', r.code === 'occupied', `(${r.reason})`);
  r = await send({ action: 'sfp_insert', port: 'sw2/25', item: 'sfp-1g-lx' });
  check('L6: LX in sw2/25', r.type === 'ack', `(${r.reason ?? ''})`);
  r = await send({ action: 'link', from: 'sw1/25', to: 'sw2/25', cable: cable('lwl-om3-1.0') });
  check('L6: SX <-> LX: Kabel steckt, aber kein Link (sfpMismatch)', r.type === 'ack' && !done()[2] && st().leds['sw1/led_p25'] === 'off', JSON.stringify(done()));
  r = await send({ action: 'sfp_remove', port: 'sw2/25' });
  check('L6: Modul mit Kabel entfernen -> reject', r.code === 'occupied', `(${r.reason})`);
  await send({ action: 'unlink', port: 'sw2/25' });
  r = await send({ action: 'sfp_remove', port: 'sw2/25' });
  check('L6: LX-Modul zurueck ins Inventar', r.type === 'ack' && st().inventory['sfp-1g-lx'] === 1 && !st().sfp['sw2/25']);
  await send({ action: 'buy', item: 'sfp-1g-sx' });
  await send({ action: 'sfp_insert', port: 'sw2/25', item: 'sfp-1g-sx' });
  r = await send({ action: 'link', from: 'sw1/25', to: 'sw2/25', cable: cable('lwl-om3-1.0') });
  check('L6: SX <-> SX: Glasfaser-Link up, LED p25 an, alle Ziele', r.type === 'ack' && done().every(Boolean) && st().leds['sw1/led_p25'] === 'on', JSON.stringify(done()));
}
// --- L7 Core-Switch ---------------------------------------------------------------------------
{
  const { send, done } = await play('L7');
  await send({ action: 'link', from: 'nb1/01', to: 'cs1/01', cable: cable('patch-cat6-5.0-grau') });
  await send({ action: 'link', from: 'nb2/01', to: 'cs1/02', cable: cable('patch-cat6-5.0-grau') });
  let r = await send({ action: 'console_open', device: 'cs1', from: 'kvm1' });
  const sid = r.session;
  check('L7: KVM-Konsole am Core-Switch', r.type === 'ack' && /cs1/.test(r.prompt), `(${r.prompt})`);
  for (const line of ['enable', 'configure terminal', 'vlan 10', 'vlan 20', 'interface port1', 'switchport access vlan 10',
    'interface port2', 'switchport access vlan 20', 'interface vlan 10', 'ip address 192.168.10.1 255.255.255.0',
    'interface vlan 20', 'ip address 192.168.20.1 255.255.255.0', 'end']) await send({ action: 'console', session: sid, line });
  check('L7: VLANs zugeordnet -> Ziele 1+2', done()[0] && done()[1] && !done()[2], JSON.stringify(done()));
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.10.10', mask: '255.255.255.0', gateway: '192.168.10.1' });
  await send({ action: 'set_ip', device: 'nb2', ip: '192.168.20.10', mask: '255.255.255.0', gateway: '192.168.20.1' });
  await send({ action: 'host_ping', device: 'nb1', target: '192.168.20.10' });
  check('L7: Routing zwischen VLANs -> Ping', done()[2], JSON.stringify(done()));
  for (const line of ['configure terminal', 'username admin password Geheim123', 'ip ssh', 'end']) await send({ action: 'console', session: sid, line });
  r = await send({ action: 'ssh', from: 'nb1', target: '192.168.10.1', user: 'admin', password: 'Geheim123' });
  check('L7: ssh admin@192.168.10.1 auf den L3-Switch -> alle Ziele', r.type === 'ack' && done().every(Boolean), `(${r.prompt ?? r.reason}) ${JSON.stringify(done())}`);
}
// --- L8 Webserver + Load Balancer (Plan v5 D) ------------------------------------------------------
{
  const { send, done, power } = await play('L8');
  check('L8: Strom fuer Switch und drei Server', power() === true);
  for (const [d, p] of [['srv1', '01'], ['srv2', '02'], ['srv3', '03']]) {
    const r = await send({ action: 'link', from: `${d}/01`, to: `sw1/${p}`, cable: cable('patch-cat6-2.0-gruen') });
    if (r.type !== 'ack') check(`L8: ${d} NIC1 an den Switch`, false, `(${r.reason})`);
  }
  await send({ action: 'link', from: 'nb1/01', to: 'sw1/10', cable: cable('patch-cat6-5.0-grau') });
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0' });
  for (const [d, ip] of [['srv1', '80'], ['srv2', '81'], ['srv3', '82']]) {
    const r = await send({ action: 'set_ip', device: d, ip: `192.168.1.${ip}`, mask: '255.255.255.0' });
    if (r.type !== 'ack') check(`L8: IP ${d}`, false, `(${r.reason})`);
  }
  let r = await send({ action: 'server_web', device: 'nb1', enabled: true });
  check('L8: Webserver nur auf Servern', r.type === 'reject', `(${r.reason})`);
  for (const d of ['srv2', 'srv3']) await send({ action: 'server_web', device: d, enabled: true, file: { path: '/index.html', content: `<h1>Hallo von ${d}</h1>` } });
  r = await send({ action: 'device_info', device: 'srv2' });
  check('L8: device_info zeigt die Seite', r.web?.files?.[0]?.content === '<h1>Hallo von srv2</h1>', JSON.stringify(r.web));
  check('L8: Webserver laufen, aber noch nicht im Browser geoeffnet -> nur bereit', !done()[0] && !done()[1], JSON.stringify(done()));
  r = await send({ action: 'host_http', device: 'nb1', url: '192.168.1.81' });
  check('L8: Browser NB1 -> SRV2', r.ok && /Hallo von srv2/.test(r.body), r.steps?.at(-1));
  await send({ action: 'host_http', device: 'nb1', url: 'http://192.168.1.82/index.html' });
  check('L8: beide Webserver geoeffnet -> Ziele 1+2', done()[0] && done()[1] && !done()[2], JSON.stringify(done()));
  r = await send({ action: 'server_lb', device: 'srv1', config: { port: 80, method: 'roundRobin', backends: [{ ip: '192.168.1.81' }, { ip: '192.168.1.82' }] } });
  check('L8: Load Balancer eingerichtet', r.type === 'ack', r.reason ?? '');
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) { r = await send({ action: 'host_http', device: 'nb1', url: '192.168.1.80' }); seen.add(r.body.match(/srv\d/)?.[0] ?? '-'); }
  check('L8: Load Balancer antwortet abwechselnd von SRV2 und SRV3', seen.has('srv2') && seen.has('srv3'), [...seen].join(' '));
  check('L8: alle Ziele (LB, Verteilung, Ausfall)', done().every(Boolean), JSON.stringify(done()));
  r = await send({ action: 'server_lb', device: 'srv1', config: { port: 80, method: 'roundRobin', backends: [{ ip: 'abc' }] } });
  check('L8: ungueltige Backend-IP -> reject', r.type === 'reject', `(${r.reason})`);
}
// --- L9 VRRP (Plan v5 D) ------------------------------------------------------------------------
{
  const { send, done, power } = await play('L9');
  check('L9: Strom fuer alles', power() === true);
  const L = [['nb1/01', 'sw1/10', 'patch-cat6-5.0-grau'], ['rt1/01', 'sw1/01'], ['rt2/01', 'sw1/02'], ['rt1/02', 'sw2/01'], ['rt2/02', 'sw2/02'], ['srv1/01', 'sw2/10', 'patch-cat6-2.0-gruen']];
  for (const [a, b, c] of L) {
    const r = await send({ action: 'link', from: a, to: b, cable: cable(c ?? 'patch-cat6-0.5-blau') });
    if (r.type !== 'ack') check(`L9: Kabel ${a} -> ${b}`, false, `(${r.reason})`);
  }
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' });
  await send({ action: 'set_ip', device: 'srv1', ip: '192.168.2.80', mask: '255.255.255.0', gateway: '192.168.2.1' });
  await send({ action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Shop</h1>' } });
  const cfg = async (rt: string, x: string, extra: string[]) => {
    const r = await send({ action: 'console_open', device: rt, from: 'kvm1' });
    const out: string[] = [];
    for (const line of ['enable', 'configure terminal', 'interface eth0', `ip address 192.168.1.${x} 255.255.255.0`, 'vrrp 1 ip 192.168.1.1',
      ...extra.filter((l) => l.startsWith('vrrp 1')), 'interface eth1', `ip address 192.168.2.${x} 255.255.255.0`, 'vrrp 2 ip 192.168.2.1',
      ...extra.filter((l) => l.startsWith('vrrp 2')), 'end', 'write memory']) out.push(...((await send({ action: 'console', session: r.session, line })).lines ?? []));
    return out.filter((l) => /%|invalid/i.test(l));
  };
  const e1 = await cfg('rt1', '2', ['vrrp 1 priority 110', 'vrrp 1 track eth1 decrement 20', 'vrrp 2 priority 110', 'vrrp 2 track eth0 decrement 20']);
  const e2 = await cfg('rt2', '3', []);
  check('L9: VRRP auf beiden Routern ohne Fehler', !e1.length && !e2.length, JSON.stringify([...e1, ...e2]));
  check('L9: Seite ueber das virtuelle Gateway bereit, noch nicht geoeffnet', !done()[0], JSON.stringify(done()));
  const r = await send({ action: 'host_http', device: 'nb1', url: '192.168.2.80' });
  check('L9: Browser NB1 -> SRV1 ueber VRRP-Gateway', r.ok, r.steps?.at(-1));
  check('L9: alle Ziele (Master, Backup, Ausfall)', done().every(Boolean), JSON.stringify(done()) + JSON.stringify(r.type === 'ack' ? '' : r));
}
// --- L10 / L11 Sicherheit (Plan v5 F) ---------------------------------------------------------
async function secBase(id: string) {
  const g = await play(id);
  check(`${id}: Strom fuer alles`, g.power() === true);
  for (const [a, b, c] of [['nb1/01', 'sw1/10', 'patch-cat6-5.0-grau'], ['rt1/01', 'sw1/01'], ['srv1/01', 'sw1/02', 'patch-cat6-2.0-gruen']]) {
    const r = await g.send({ action: 'link', from: a, to: b, cable: cable(c ?? 'patch-cat6-0.5-blau') });
    if (r.type !== 'ack') check(`${id}: Kabel ${a} -> ${b}`, false, `(${r.reason})`);
  }
  await g.send({ action: 'set_ip', device: 'srv1', ip: '192.168.1.80', mask: '255.255.255.0', gateway: '192.168.1.1' });
  await g.send({ action: 'server_web', device: 'srv1', enabled: true, file: { path: '/index.html', content: '<h1>Shop</h1>' } });
  const s = await g.send({ action: 'console_open', device: 'rt1', from: 'kvm1' });
  const cli = async (lines: string[]) => {
    const out: string[] = [];
    for (const line of lines) out.push(...((await g.send({ action: 'console', session: s.session, line })).lines ?? []));
    return out.filter((l) => /%|invalid/i.test(l));
  };
  const goal = (gid: string) => g.st().goals.find((x: any) => x.id === gid);
  return { ...g, cli, goal };
}
{
  const t0 = Date.now();
  const { k, send, cli, goal } = await secBase('L10');
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' });
  const e = await cli(['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'exit',
    'username admin password cisco', 'ip ssh', 'end']);
  check('L10: Router ohne Fehler', !e.length, JSON.stringify(e));
  await send({ action: 'host_http', device: 'nb1', url: '192.168.1.80' });
  check('L10: Seite da, SYN-Flood wirkt ohne SYN-Cookies', goal('g1').done && !goal('g2').done, JSON.stringify([goal('g1'), goal('g2')]));
  // Plan v5 F/G: Live-Angriff (Lehrperson / automatisch) - wirkt nur in der laufenden Simulation, nicht im Protokoll
  k.setAttack('synFlood');
  const a1 = k.attackStatus();
  const b1 = await send({ action: 'host_http', device: 'nb1', url: '192.168.1.80' });
  const al = await send({ action: 'device_info', device: 'srv1' });
  check('L10 live: SYN-Flood wirkt, Seite laedt nicht, Waechter warnt', a1?.effect === 'effective' && a1.stride === 'D' && !b1.ok && al.alerts.some((x: any) => x.kind === 'synFlood'),
    JSON.stringify([a1, b1.ok, b1.lines?.slice(-1), al.alerts]));
  check('L10 live: wirksamer Angriff gefunden', k.effectiveAttack() !== null, String(k.effectiveAttack()));
  const r1 = await send({ action: 'host_protect', device: 'srv1', key: 'synCookies', on: true });
  check('L10: SYN-Cookies -> D abgewehrt', r1.type === 'ack' && goal('g2').done, JSON.stringify(goal('g2')));
  const b2 = await send({ action: 'host_http', device: 'nb1', url: '192.168.1.80' });
  check('L10 live: mit SYN-Cookies abgewehrt, Seite laedt', k.attackStatus()?.effect === 'blocked' && b2.ok, JSON.stringify([k.attackStatus(), b2.lines?.slice(-1)]));
  k.setAttack(null);
  check('L10 live: Angriff beendet', k.attackStatus() === null);
  const ssh = await send({ action: 'ssh', from: 'nb1', target: '192.168.1.1', user: 'admin', password: 'cisco' });
  check('L10: SSH-Login, schwaches Passwort wird erraten', goal('g3').done && !goal('g4').done, JSON.stringify([ssh.type, goal('g3'), goal('g4')]));
  await cli(['configure terminal', 'username admin password Zug-nach-Sursee-17', 'end']);
  check('L10: starkes Passwort -> E abgewehrt, noch nicht protokolliert', goal('g4').done && !goal('g5').done, JSON.stringify([goal('g4'), goal('g5')]));
  await send({ action: 'host_protect', device: 'srv1', key: 'syslogServer', on: true });
  await cli(['configure terminal', 'logging host 192.168.1.80', 'end']);
  check('L10: Syslog -> R erfuellt', goal('g5').done, JSON.stringify(goal('g5')));
  const info = await send({ action: 'device_info', device: 'srv1' });
  check('L10: Server-Info zeigt Schutz', info.protect?.synCookies && info.protect?.syslogServer, JSON.stringify(info.protect));
  console.log(`     L10 Laufzeit ${Date.now() - t0} ms`);
}
{
  const t0 = Date.now();
  const { send, cli, goal, done } = await secBase('L11');
  const e = await cli(['enable', 'configure terminal', 'interface eth0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'exit',
    'ip dhcp excluded-address 192.168.1.1 192.168.1.99', 'ip dhcp pool LAN', 'network 192.168.1.0 255.255.255.0', 'default-router 192.168.1.1', 'end']);
  check('L11: Router-DHCP ohne Fehler', !e.length, JSON.stringify(e));
  const r = await send({ action: 'set_ip', device: 'nb1', dhcp: true });
  const info = await send({ action: 'device_info', device: 'nb1' });
  check('L11: NB1 per DHCP', r.type === 'ack' && info.dhcp && /^192\.168\.1\.1\d\d$/.test(info.lease?.ip ?? '') && goal('g1').done, JSON.stringify([info.lease, goal('g1')]));
  await send({ action: 'host_http', device: 'nb1', url: '192.168.1.80' });
  check('L11: Seite da, beide Angriffe wirken ohne Abwehr', goal('g2').done && !goal('g3').done && !goal('g4').done, JSON.stringify(done()));
  const sw = await send({ action: 'console_open', device: 'sw1', from: 'kvm1' });
  const swOut: string[] = [];
  for (const line of ['enable', 'configure terminal', 'ip dhcp snooping', 'interface port1', 'ip dhcp snooping trust', 'exit'])
    swOut.push(...((await send({ action: 'console', session: sw.session, line })).lines ?? []));
  check('L11: nur Snooping reicht nicht (Vorrat leer)', !goal('g3').done, JSON.stringify(goal('g3')));
  for (const line of ['interface range port2-24', 'switchport port-security', 'end'])
    swOut.push(...((await send({ action: 'console', session: sw.session, line })).lines ?? []));
  check('L11: Snooping + Port-Security -> T abgewehrt', goal('g3').done && !goal('g4').done, JSON.stringify([swOut.filter((l) => /%/.test(l)), goal('g3'), goal('g4')]));
  await send({ action: 'host_protect', device: 'nb1', key: 'arpGuard', on: true });
  check('L11: ARP-Waechter -> S abgewehrt, alle Ziele', done().every(Boolean), JSON.stringify(done()));
  console.log(`     L11 Laufzeit ${Date.now() - t0} ms`);
}
// --- L12 Betrieb: Stoerungen als Tickets (Plan v5 I) + Geld verdienen (J) -----------------------------
{
  const { k, send, st, done } = await play('L12', false);
  const tick = () => send({ action: 'betrieb_tick' });
  const b = () => st().betrieb;
  const budget0 = st().budget;
  await tick();
  check('L12: aufgebaut, beide Dienste laufen, Einnahmen', b().services.every((x: any) => x.up) && st().budget === budget0 + 60, JSON.stringify([b().services.map((x: any) => x.up), budget0, st().budget]));
  const kinds = new Set(k.faultCandidates().map((c: any) => c.kind));
  check('L12: alle Stoerungsarten moeglich', ['cable', 'power', 'shutdown', 'webOff'].every((x) => kinds.has(x)), JSON.stringify([...kinds]));
  check('L12: unmoegliche Stoerung abgelehnt', (await send({ action: 'fault', kind: 'webOff', target: 'srv1' })).type === 'reject');
  // 1) Webdienst gestoppt
  await send({ action: 'fault', kind: 'webOff', target: 'srv3' });
  await tick(); await tick(); await tick(); await tick();
  const praxis = b().services.find((x: any) => x.id === 'praxis');
  check('L12: Webdienst weg -> Praxis aus, Shop laeuft ueber den Load Balancer weiter, SLA-Strafe', !praxis.up && b().services[0].up && b().penalty === 20 && st().tickets[0].solved === null,
    JSON.stringify([b(), st().tickets]));
  await send({ action: 'server_web', device: 'srv3', enabled: true, file: { path: '/index.html', content: 'zurueck' } });
  const t1 = st().tickets[0];
  check('L12: Webdienst neu gestartet -> Ticket geloest, Praemie (spaeter = weniger)', t1.solved === 5 && t1.bonus === 80, JSON.stringify(t1));
  // 2) Kabel defekt
  const srv2link = st().links.find((l: any) => [l.a, l.b].includes('srv2/01')).id;
  await send({ action: 'fault', kind: 'cable', target: srv2link });
  const inv = st().inventory['patch-cat6-2.0-gruen'] ?? 0;
  await send({ action: 'unlink', port: 'sw1/02' });
  check('L12: defektes Kabel kommt nicht ins Inventar', (st().inventory['patch-cat6-2.0-gruen'] ?? 0) === inv && st().tickets[1].solved === null);
  await send({ action: 'buy', item: 'patch-cat6-2.0-gruen', qty: 1 });
  await send({ action: 'link', from: 'srv2/01', to: 'sw1/02', cable: cable('patch-cat6-2.0-gruen') });
  check('L12: neues Kabel -> Ticket geloest', st().tickets[1].solved !== null, JSON.stringify(st().tickets[1]));
  // 3) Port am Switch abgeschaltet
  await send({ action: 'fault', kind: 'shutdown', target: 'sw1/01' });
  await tick();
  check('L12: Port des Load Balancers aus -> Shop aus', !b().services[0].up);
  const s = await send({ action: 'console_open', device: 'sw1', from: 'kvm1' });
  for (const line of ['enable', 'configure terminal', 'interface port1', 'no shutdown', 'end']) await send({ action: 'console', session: s.session, line });
  check('L12: no shutdown -> Ticket geloest', st().tickets[2].solved !== null, JSON.stringify(st().tickets[2]));
  // 4) Stromkabel heraus
  await send({ action: 'fault', kind: 'power', target: 'srv2' });
  check('L12: Stromkabel liegt im Inventar, SRV2 aus', st().power.srv2 === 'off' && (st().inventory['strom-c13-2.0'] ?? 0) === 1);
  const free = ['06', '07', '08'].map((n) => `pdu2/${n}`).find((p) => !st().links.some((l: any) => l.a === p || l.b === p));
  await send({ action: 'link', from: 'srv2/psu', to: free, cable: cable('strom-c13-2.0') });
  check('L12: Strom wieder da -> Ticket geloest, Ziel 3 Tickets', st().tickets[3].solved !== null && done()[0], JSON.stringify(done()));
  for (let i = 0; i < 40 && !done()[1]; i++) await tick();
  check('L12: CHF 1500 verdient -> alle Ziele', done().every(Boolean), JSON.stringify([b().ticks, b().income, b().penalty, b().bonus]));
}
// --- L13 Zwei Standorte (Plan v5 E) ------------------------------------------------------------
{
  const { send, done, power, st } = await play('L13');
  check('L13: Strom fuer beide Standorte', power() === true);
  const pps = st().devices.filter((d: any) => d.id.startsWith('pp')).map((d: any) => `${d.id}@${d.rack}`);
  check('L13: Patchpanels pp1 Zuerich (rack_8), pp2 Bern (rack_1)', pps.includes('pp1@rack_8') && pps.includes('pp2@rack_1'), pps.join(' '));
  const tr = await send({ action: 'trunk', a: 'pp1', b: 'pp2', item: 'trunk-cat6-24' });
  check('L13: Trunk Zuerich <-> Bern', tr.type === 'ack', tr.reason ?? '');
  const L = [['nb1/01', 'sw1/10', 'patch-cat6-5.0-grau'], ['rt1/01', 'sw1/01'], ['srv1/01', 'sw1/02', 'patch-cat6-2.0-gruen'], ['srv2/01', 'sw1/03', 'patch-cat6-2.0-gruen'], ['rt1/02', 'pp1/24'],
    ['rt2/01', 'sw2/01'], ['srv3/01', 'sw2/02', 'patch-cat6-2.0-gruen'], ['pp2/24', 'rt2/02']];
  for (const [a, b, c] of L) {
    const r = await send({ action: 'link', from: a, to: b, cable: cable(c ?? 'patch-cat6-0.5-blau') });
    if (r.type !== 'ack') check(`L13: Kabel ${a} -> ${b}`, false, `(${r.reason})`);
  }
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' });
  for (const [d, ip] of [['srv1', '192.168.1.80'], ['srv2', '192.168.1.81'], ['srv3', '192.168.2.81']]) {
    await send({ action: 'set_ip', device: d, ip, mask: '255.255.255.0', gateway: ip.replace(/\d+$/, '1') });
  }
  await send({ action: 'server_web', device: 'srv2', enabled: true, file: { path: '/index.html', content: '<h1>Shop AG Zuerich</h1>' } });
  await send({ action: 'server_web', device: 'srv3', enabled: true, file: { path: '/index.html', content: '<h1>Shop AG Bern</h1>' } });
  const cfg = async (rt: string, lan: string, wan: string, route: string) => {
    const r = await send({ action: 'console_open', device: rt, from: 'kvm1' });
    const out: string[] = [];
    for (const line of ['enable', 'configure terminal', 'interface eth0', `ip address ${lan} 255.255.255.0`, 'no shutdown', 'interface eth1', `ip address ${wan} 255.255.255.252`,
      'no shutdown', 'exit', route, 'end', 'write memory']) out.push(...((await send({ action: 'console', session: r.session, line })).lines ?? []));
    return out.filter((l) => /%|invalid/i.test(l));
  };
  const e = [...await cfg('rt1', '192.168.1.1', '10.0.0.1', 'ip route 192.168.2.0 255.255.255.0 10.0.0.2'),
    ...await cfg('rt2', '192.168.2.1', '10.0.0.2', 'ip route 192.168.1.0 255.255.255.0 10.0.0.1')];
  check('L13: Router ohne Fehler', !e.length, JSON.stringify(e));
  await send({ action: 'server_lb', device: 'srv1', config: { port: 80, method: 'roundRobin', backends: [{ ip: '192.168.1.81' }, { ip: '192.168.2.81' }] } });
  await send({ action: 'host_http', device: 'nb1', url: '192.168.1.81' });
  await send({ action: 'host_ping', device: 'nb1', target: '10.0.0.2' });
  const r3 = await send({ action: 'host_http', device: 'nb1', url: '192.168.2.81' });
  check('L13: Seite aus Bern ueber den Trunk', r3.ok && /Bern/.test(r3.body ?? ''), r3.steps?.at(-1));
  await send({ action: 'host_http', device: 'nb1', url: '192.168.1.80' });
  check('L13: alle Ziele (Verteilung, Ausfall Zuerich)', done().every(Boolean), JSON.stringify(st().goals.map((g: any) => [g.id, g.done, g.reason ?? g.hint ?? ''])));
}
// --- L14 Physische Sicherheit (Plan v5 H) -------------------------------------------------------
{
  const { send, st, done } = await play('L14', false);
  const tick = () => send({ action: 'betrieb_tick' });
  const inc = () => st().incidents;
  const open = (kind: string) => st().tickets.find((t: any) => t.kind === kind && t.solved === null);
  await tick();
  // BadUSB: einstecken ist falsch - neu aufsetzen loest das Ticket, zaehlt aber nicht fuer das Ziel
  await send({ action: 'fault', kind: 'badusb', target: 'tisch' });
  check('L14: Stick liegt auf dem Tisch, Ticket offen', inc().usb?.state === 'liegt' && !!open('badusb'));
  await send({ action: 'usb_plug', device: 'nb1' });
  const nbi = await send({ action: 'device_info', device: 'nb1' });
  check('L14: Stick eingesteckt -> NB1 kompromittiert, Netzwerk weg', nbi.compromised === true && nbi.ip === '' && !!open('badusb'), JSON.stringify([nbi.compromised, nbi.ip]));
  await send({ action: 'host_reset', device: 'nb1' });
  check('L14: neu aufgesetzt -> Ticket geloest, Ziel «gemeldet» aber offen', !open('badusb') && !done()[0], JSON.stringify(st().tickets.at(-1)));
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '' });
  await send({ action: 'fault', kind: 'badusb', target: 'tisch' });
  await send({ action: 'usb_report' });
  check('L14: zweiter Stick gemeldet -> Ziel 1', done()[0] && st().tickets.at(-1).how === 'gemeldet', JSON.stringify(st().tickets.at(-1)));
  // Festplatte: RAID 1 degradiert, Hot-Swap mit Ersatz-Disk aus dem Shop
  await send({ action: 'fault', kind: 'disk', target: 'srv2' });
  check('L14: Disk defekt -> Einschub-LED gelb, Server laeuft', st().leds['srv2/led_bay01'] === 'act' && st().leds['srv2/led_bay02'] === 'on' && st().power.srv2 === 'on', JSON.stringify([st().leds['srv2/led_bay01'], st().leds['srv2/led_bay03']]));
  check('L14: ohne Ersatz-Disk kein Tausch', (await send({ action: 'disk_replace', device: 'srv2', slot: 0 })).type === 'reject');
  await send({ action: 'buy', item: 'disk-2tb', qty: 1 });
  await send({ action: 'disk_replace', device: 'srv2', slot: 0 });
  check('L14: Disk getauscht -> Ziel 2, LED gruen', done()[1] && st().leds['srv2/led_bay01'] === 'on');
  // beide Disks defekt: Daten weg
  await send({ action: 'fault', kind: 'disk', target: 'srv3' });
  await send({ action: 'fault', kind: 'disk', target: 'srv3' });
  const s3 = await send({ action: 'device_info', device: 'srv3' });
  check('L14: zweite Disk auch defekt -> Webserver weg', s3.web === null && s3.disks.every((d: string) => d === 'defekt'), JSON.stringify([s3.web, s3.disks]));
  await send({ action: 'buy', item: 'disk-2tb', qty: 2 });
  await send({ action: 'disk_replace', device: 'srv3', slot: 0 });
  await send({ action: 'disk_replace', device: 'srv3', slot: 1 });
  await send({ action: 'server_web', device: 'srv3', enabled: true, file: { path: '/index.html', content: 'aus dem Backup' } });
  // Brand: ohne Loescher nichts zu machen, mit CO2 rechtzeitig geloescht
  await send({ action: 'fault', kind: 'fire', target: 'srv3' });
  check('L14: Brand ohne Loescher', (await send({ action: 'extinguish', device: 'srv3' })).type === 'reject' && inc().fires.includes('srv3'));
  await send({ action: 'buy', item: 'co2-loescher', qty: 1 });
  await send({ action: 'extinguish', device: 'srv3' });
  check('L14: geloescht -> Ziel 3, Loescher verbraucht', done()[2] && !(st().inventory['co2-loescher'] > 0) && st().tickets.at(-1).how === 'rechtzeitig gelöscht', JSON.stringify(st().tickets.at(-1)));
  // zu spaet: Geraet ausgebrannt, laesst sich nicht mehr einschalten, Ausbau = Schrott
  await send({ action: 'fault', kind: 'fire', target: 'srv1' });
  await send({ action: 'fire_damage', device: 'srv1' });
  check('L14: ausgebrannt -> aus, Ticket offen', st().power.srv1 === 'off' && inc().broken.includes('srv1') && !!open('fire'));
  await send({ action: 'unlink', port: 'srv1/psu' });
  const free = ['06', '07', '08'].map((n) => `pdu2/${n}`).find((q) => !st().links.some((l: any) => l.a === q || l.b === q));
  await send({ action: 'link', from: 'srv1/psu', to: free, cable: cable('strom-c13-2.0') });
  check('L14: abgebranntes Geraet bleibt aus', st().power.srv1 === 'off');
  await send({ action: 'unlink', port: 'srv1/psu' });
  await send({ action: 'unlink', port: 'srv1/01' });
  const servers = st().inventory['server-1u'] ?? 0;
  const u = await send({ action: 'uninstall', device: 'srv1' });
  check('L14: Ausbau -> Schrott (nicht im Inventar), Ticket geloest', u.type === 'ack' && (st().inventory['server-1u'] ?? 0) === servers && !open('fire'), JSON.stringify([u.reason, st().tickets.at(-1)]));
  check('L14: alle Ziele', done().every(Boolean), JSON.stringify(done()));
}
// --- L15 Ring ohne Sturm (Plan v8) ---------------------------------------------------------------
{
  const { k, send, st, done, power } = await play('L15');
  check('L15: Strom fuer alles', power() === true);
  const L = [['sw1/07', 'pp1/07'], ['sw2/13', 'pp1/13'], ['sw1/23', 'sw2/23'], ['sw2/24', 'sw3/24'], ['sw3/23', 'sw1/24', 'patch-cat6-0.5-blau']];
  for (const [a, b, c] of L) {
    const r = await send({ action: 'link', from: a, to: b, cable: cable(c ?? 'patch-cat6-0.25-blau') });
    if (r.type !== 'ack') check(`L15: Kabel ${a} -> ${b}`, false, `(${r.reason})`);
  }
  const goal = (id: string) => st().goals.find((g: any) => g.id === id);
  check('L15: Ring ohne Spanning Tree -> Broadcast-Sturm, Ping scheitert', !goal('g3').done, JSON.stringify(goal('g3')));
  const cfg = async (sw: string, lines: string[]) => {
    const r = await send({ action: 'console_open', device: sw, from: 'kvm1' });
    const out: string[] = [];
    for (const line of ['enable', 'configure terminal', ...lines, 'end']) out.push(...((await send({ action: 'console', session: r.session, line })).lines ?? []));
    return out.filter((l) => /%|invalid/i.test(l));
  };
  let errs: string[] = [];
  for (const sw of ['sw1', 'sw2', 'sw3']) errs.push(...(await cfg(sw, ['spanning-tree'])));
  check('L15: klassisches STP -> Ping geht, Ausfall zu langsam, kein RSTP', !errs.length && goal('g3').done && !goal('g4').done && !goal('g5').done,
    JSON.stringify([errs, done()]));
  errs = [];
  for (const sw of ['sw1', 'sw2', 'sw3']) errs.push(...(await cfg(sw, ['spanning-tree mode rapid-pvst'])));
  check('L15: RSTP auf allen -> alle Ziele (Ausfall in Sekunden, kein Sturm)', !errs.length && done().every(Boolean), JSON.stringify([errs, st().goals.map((g: any) => [g.id, g.done, g.reason])]));
  check('L15: Abzeichen Loop-Killer', awardsFor(k, {}).includes('loopkiller'), JSON.stringify(awardsFor(k, {})));
}
// --- L16 Fehlersuche (Plan v9): zufaellige Fehler aus einem Startwert, Hinweise, jede Mischung loesbar -------
{
  const kindsSeen = new Map<string, number>();
  let solved = 0, tried = 0;
  const SEEDS = Array.from({ length: 40 }, (_, i) => (i * 2654435761) >>> 0);
  for (const seed of SEEDS) {
    const { k, send, st, done } = await play('L16', false);
    const g = () => Object.fromEntries(st().goals.map((x: any) => [x.id, x.done]));
    const before = JSON.stringify(g());
    const r = await send({ action: 'puzzle', seed });
    if (r.type !== 'ack' || r.count !== 4) { check(`L16 Startwert ${seed}: 4 Fehler verteilt`, false, JSON.stringify(r)); continue; }
    if (k.puzzle.faults.some((f: any) => puzzleFixed(k, f))) check(`L16 Startwert ${seed}: kein Fehler schon behoben`, false, JSON.stringify(k.puzzle.faults.map((f: any) => f.kind)));
    const faults = k.puzzle.faults.map((f: any) => ({ kind: f.kind, t: structuredClone(f.t) }));
    faults.forEach((f: any) => kindsSeen.set(f.kind, (kindsSeen.get(f.kind) ?? 0) + 1));
    if (seed === SEEDS[0]) {
      check('L16: vor den Fehlern alles in Ordnung (sauberer Grundaufbau)', !before.includes('false') || JSON.parse(before).g3 === false, before);
      check('L16: nach den Fehlern ist etwas kaputt', Object.values(g()).some((x) => !x), JSON.stringify(g()));
      const again = await send({ action: 'puzzle', seed: 1 });
      check('L16: Fehler nur einmal verteilen', again.type === 'reject');
      const h1 = await send({ action: 'hint' }), h2 = await send({ action: 'hint' });
      check('L16: Hinweise erst allgemein, dann genau', h1.type === 'ack' && h2.type === 'ack' && h1.hint !== h2.hint && st().puzzle.hints.length === 2, JSON.stringify([h1.hint, h2.hint]));
      // derselbe Startwert in einem zweiten Kern -> dieselben Fehler
      const k2 = (await play('L16', false));
      await k2.send({ action: 'puzzle', seed });
      check('L16: gleicher Startwert -> gleiche Fehler', JSON.stringify(k2.k.puzzle.faults.map((f: any) => [f.kind, f.t])) === JSON.stringify(k.puzzle.faults.map((f: any) => [f.kind, f.t])));
    }
    // reparieren, je Art
    for (const f of faults) {
      const t = f.t;
      if (f.kind === 'swap') for (const n of [t.a, t.b]) { const p = st().placed.find((x: any) => x.node === n); await send({ action: 'label', device: p.ids[0], text: p.ids[0].toUpperCase() }); }
      if (f.kind === 'loop') await send({ action: 'unlink', port: t.a });
      if (f.kind === 'ip') await send({ action: 'set_ip', device: t.device, ip: t.ip, mask: '255.255.255.0', gateway: t.device === 'nb1' ? '192.168.1.1' : '' });
      if (f.kind === 'web') await send({ action: 'server_web', device: t.device, enabled: true, file: { path: '/index.html', content: '<h1>Praxis Meier</h1>' } });
      if (f.kind === 'shutdown') {
        const [sw, n] = t.port.split('/');
        const c = await send({ action: 'console_open', device: sw, from: 'kvm1' });
        for (const line of ['enable', 'configure terminal', `interface port${Number(n)}`, 'no shutdown', 'end']) await send({ action: 'console', session: c.session, line });
      }
      if (f.kind === 'power') {
        for (const o of ['pdu2/05', 'pdu2/06', 'pdu2/07', 'pdu2/08', 'pdu1/01']) { const q = await send({ action: 'link', from: `${t.device}/psu`, to: o, cable: { item: 'strom-c13-2.0' } }); if (q.type === 'ack') break; }
      }
      if (f.kind === 'cable') {
        const item = k.links.find((l: any) => l.id === t.link)?.item;
        await send({ action: 'unlink', port: t.ports[0] });
        await send({ action: 'buy', item, qty: 1 });
        await send({ action: 'link', from: t.ports[0], to: t.ports[1], cable: { item } });
      }
    }
    // Fahnen zuletzt (ersetzte Kabel brauchen eine neue), Text aus den echten Enden
    for (const l of k.links) {
      if (!['patchkabel', 'glasfaser'].includes(k.catalog.get(l.item)?.typ ?? 'patchkabel')) continue;
      const want = `${l.a}-${l.b}`.toUpperCase();
      if (st().cableLabels[l.id] !== want) {
        if (!(l.id in st().cableLabels)) await send({ action: 'buy', item: 'etikett-kabel', qty: 1 });
        await send({ action: 'cable_label', port: l.a, text: want });
      }
    }
    await send({ action: 'host_http', device: 'nb1', url: '192.168.1.80' });
    tried++;
    const open = k.puzzle.faults.filter((f: any) => !puzzleFixed(k, f)).length;
    if (done().every(Boolean) && open === 0) solved++;
    else check(`L16 Startwert ${seed}: geloest`, false, JSON.stringify([faults.map((f: any) => f.kind), g(), open]));
  }
  check(`L16: alle ${tried} Zufallsmischungen loesbar`, solved === tried && tried === SEEDS.length, `(${solved}/${tried})`);
  check('L16: alle 8 Fehler-Arten kommen vor', kindsSeen.size === 8, JSON.stringify(Object.fromEntries(kindsSeen)));
  const { k, send } = await play('L16', false);
  await send({ action: 'puzzle', seed: 7 });
  check('L16: Spuernase ohne Hinweis, nach einem Hinweis nicht', awardsFor(k, {}).includes('spuernase')
    && (await send({ action: 'hint' })).type === 'ack' && !awardsFor(k, {}).includes('spuernase'));
}
// --- L17 Strom-Redundanz (Plan v9): A/B-Speisung, USV, PDU-Ausfall, Blackout ---------------------------------------
{
  const { k, send, st, done } = await play('L17', false);
  const up = () => st().betrieb.services.map((x: any) => x.up);
  const until = async (kind: string) => { for (let i = 0; i < 6 && st().tickets.some((t: any) => t.kind === kind && t.solved === null); i++) await send({ action: 'betrieb_tick' }); };
  await send({ action: 'host_http', device: 'nb1', url: '192.168.1.80' });
  await send({ action: 'betrieb_tick' });
  check('L17: Start - Dienste laufen, alles an PDU2', JSON.stringify(up()) === '[true,true]' && ['sw1', 'srv1', 'srv2', 'srv3'].every((d) => k.powered.has(d)), JSON.stringify(up()));
  // ohne Redundanz: PDU2 faellt aus -> alles dunkel, Ticket nicht ueberbrueckt
  let r = await send({ action: 'fault', kind: 'pdu_fail', target: 'pdu2' });
  check('L17: PDU-Ausfall ohne Redundanz -> Server und Switch aus', r.type === 'ack' && !k.powered.has('srv1') && !k.powered.has('sw1'));
  await until('pdu_fail');
  const t1 = st().tickets.find((t: any) => t.kind === 'pdu_fail');
  check('L17: nach dem Ausfall wieder an, Ticket «Dienste ausgefallen», keine Praemie', k.powered.has('srv1') && t1.solved !== null && t1.how === 'Dienste ausgefallen' && t1.bonus === 0, JSON.stringify(t1));
  check('L17: Stromausfall nur im Betrieb moeglich (L16 ohne Betrieb)', !(await play('L16', false)).k.faultCandidates().some((c: any) => c.kind === 'pdu_fail'));
  // umbauen: USV kaufen, einbauen, Eingang an PDU1, SW1 an die USV, PSU2 der Server an die USV
  check('L17: USV kaufen', (await send({ action: 'buy', item: 'usv-2u', qty: 1 })).type === 'ack');
  r = await send({ action: 'install', item: 'usv-2u', rack: 'rack_8', u: 30 });
  check('L17: USV einbauen (2 HE, ups1)', r.type === 'ack' && st().devices.some((d: any) => d.id === 'ups1'), JSON.stringify(r));
  await send({ action: 'buy', item: 'strom-c13-2.0', qty: 5 });
  const L = (from: string, to: string) => send({ action: 'link', from, to, cable: { item: 'strom-c13-2.0' } });
  check('L17: USV nicht hintereinander', (await L('ups1/psu', 'ups1/01')).type === 'reject');
  check('L17: USV-Eingang an PDU1', (await L('ups1/psu', 'pdu1/01')).type === 'ack' && k.upsOnLine('ups1'));
  await send({ action: 'unlink', port: 'sw1/psu' });
  check('L17: Switch ohne Stromkabel aus', !k.powered.has('sw1'));
  await L('sw1/psu', 'ups1/01');
  for (const [d, o] of [['srv1', '02'], ['srv2', '03'], ['srv3', '04']]) await L(`${d}/psu2`, `ups1/${o}`);
  const g = () => Object.fromEntries(st().goals.map((x: any) => [x.id, x.done]));
  check('L17: A/B-Speisung + USV -> g1, g2', g().g1 && g().g2 && k.powered.has('sw1'), JSON.stringify(g()));
  check('L17: USV-LEDs Netz an, Last 4', st().leds['ups1/led_line'] === 'on' && st().leds['ups1/led_load4'] === 'on' && st().leds['ups1/led_batt'] === 'off');
  // PDU1 faellt aus -> USV auf Akku, alles laeuft
  await send({ action: 'fault', kind: 'pdu_fail', target: 'pdu1' });
  check('L17: PDU1 aus -> USV auf Akku (LED orange), alle an', st().leds['ups1/led_batt'] === 'act' && st().leds['ups1/led_line'] === 'off' && ['sw1', 'srv1', 'srv2', 'srv3'].every((d) => k.powered.has(d)));
  await until('pdu_fail');
  await send({ action: 'fault', kind: 'pdu_fail', target: 'pdu2' });
  check('L17: PDU2 aus -> Server ueber PSU2 an der USV weiter an', ['sw1', 'srv1', 'srv2', 'srv3'].every((d) => k.powered.has(d)) && !k.powered.has('kvm1'));
  await until('pdu_fail');
  await send({ action: 'fault', kind: 'blackout', target: 'netz' });
  check('L17: Blackout -> nur KVM aus, Dienste laufen', !k.powered.has('kvm1') && k.powered.has('sw1') && k.powered.has('srv2'));
  await until('blackout');
  const tk = st().tickets.filter((t: any) => /pdu_fail|blackout/.test(t.kind)).map((t: any) => `${t.kind}:${t.how}`);
  check('L17: alle Ziele, Ausfaelle ueberbrueckt', done().every(Boolean) && tk.filter((x: string) => x.endsWith('überbrückt')).length === 3, JSON.stringify([g(), tk]));
  await send({ action: 'unlink', port: 'ups1/psu' });
  check('L17: USV-Eingang ab -> USV aus, SW1 aus, Server ueber PSU1 weiter an', !k.powered.has('ups1') && !k.powered.has('sw1') && k.powered.has('srv1') && st().leds['ups1/led_line'] === 'off');
}
// --- L18 Kuehlung (Plan v10 B1): Waerme, In-Row-Kuehler, Einhausung, Ueberhitzung, Kuehlungsausfall ------------------
{
  const { computeThermal, stateOf } = await import('../src/thermal.js');
  const one = (kw: number, cont: boolean, coolers: number) => computeThermal({ racks: [{ node: 'r', row: 'B', x: 3.7, ids: Array.from({ length: Math.round(kw / 0.4) }, (_, i) => `srv${i}`) }],
    coolers: Array.from({ length: coolers }, (_, i) => ({ id: `ac${i}`, node: `c${i}`, row: 'B', x: 3.1 - i * 0.6, on: true })),
    powered: new Set(Array.from({ length: 20 }, (_, i) => `srv${i}`)), containment: cont, raumKw: 3 }).racks.r.t;
  check('Waerme: mehr Last = waermer, Einhausung + Kuehler = kuehler', one(4.8, false, 0) > one(1.2, false, 0) && one(4.8, true, 2) < one(4.8, false, 2) && one(4.8, true, 2) <= 27,
    JSON.stringify([one(1.2, false, 0), one(4.8, false, 0), one(4.8, false, 2), one(4.8, true, 2)]));
  check('Waerme: Grenzen 27/32/35', stateOf(27) === 'ok' && stateOf(30) === 'warm' && stateOf(34) === 'heiss' && stateOf(36) === 'kritisch');

  const { k, send, st, done } = await play('L18', false);
  const T = () => st().thermal.racks.rack_8;
  check('L18: Start - 3 Server laufen, Rack kuehl, neue Server aus', T().t <= 27 && !k.powered.has('srv4') && k.powered.has('srv1'), JSON.stringify(st().thermal));
  const L = (from: string, to: string) => send({ action: 'link', from, to, cable: { item: 'strom-c13-2.0' } });
  await send({ action: 'buy', item: 'strom-c13-2.0', qty: 12 });
  // zuerst ohne Kuehlung alle Server einschalten -> zu heiss, nach OVERHEAT_TICKS Schutzabschaltung
  for (let n = 4; n <= 12; n++) await L(`srv${n}/psu`, `pdu1/${String(n).padStart(2, '0')}`);
  check('L18: 12 Server ohne Kuehlung -> kritisch', T().state === 'kritisch' && !done()[2], JSON.stringify(T()));
  for (let i = 0; i < 8; i++) await send({ action: 'betrieb_tick' });
  check('L18: Schutzabschaltung - Rack aus, Dienste weg', !k.powered.has('srv2') && !k.powered.has('sw1') && st().thermal.overheated.includes('rack_8'));
  // Kuehler kaufen, auf Platz 7 (neben Rack 8) und 6, Strom; Einhausung
  check('L18: 2 Kuehler + Einhausung kaufen', (await send({ action: 'buy', item: 'kuehler-inrow', qty: 2 })).type === 'ack' && (await send({ action: 'buy', item: 'einhausung-kaltgang', qty: 1 })).type === 'ack');
  let r = await send({ action: 'install', item: 'kuehler-inrow', slot: 'slot_rack_7' });
  check('L18: Kuehler auf Rack-Platz 7 -> ac1', r.type === 'ack' && st().devices.some((d: any) => d.id === 'ac1'), JSON.stringify(r));
  check('L18: Kuehler nicht ins Rack', (await send({ action: 'install', item: 'kuehler-inrow', rack: 'rack_8', u: 5 })).type === 'reject');
  check('L18: Platz besetzt', (await send({ action: 'install', item: 'kuehler-inrow', slot: 'slot_rack_8' })).type === 'reject');
  await send({ action: 'install', item: 'kuehler-inrow', slot: 'slot_rack_6' });
  check('L18: Kuehler ohne Strom kuehlt nicht', !st().thermal.coolers.ac1);
  await L('ac1/psu', 'pdu2/20'); // Plan v10 B2: PDU1 traegt schon die 9 neuen Server (3.6 kW von 3.7)
  await L('ac2/psu', 'pdu2/21');
  check('L18: Kuehler mit Strom laufen, LED run an', st().thermal.coolers.ac1 && st().thermal.coolers.ac2 && st().leds['ac1/led_run'] === 'on');
  r = await send({ action: 'install', item: 'einhausung-kaltgang' });
  check('L18: Einhausung aufgebaut, nur einmal', r.type === 'ack' && st().thermal.contained && !!k._install({ vorlage: 'kit_containment' }).error, JSON.stringify(r));
  await send({ action: 'betrieb_tick' });
  check('L18: abgekuehlt -> Rack laeuft wieder, alle Server an, Ziele 1-3', !st().thermal.overheated.length && k.powered.has('srv12') && k.powered.has('sw1') && done().slice(0, 3).every(Boolean),
    JSON.stringify([T(), done()]));
  // Kuehler 1 faellt aus: Kuehler 2 allein reicht (N+1)
  r = await send({ action: 'fault', kind: 'cooling_fail', target: 'ac1' });
  check('L18: Kuehlungsausfall ac1 -> STOERUNG, LED alarm, Rack bleibt unter 35', r.type === 'ack' && !st().thermal.coolers.ac1 && st().leds['ac1/led_alarm'] === 'on' && T().t <= 35, JSON.stringify(T()));
  for (let i = 0; i < 4; i++) await send({ action: 'betrieb_tick' });
  const tk = st().tickets.find((t: any) => t.kind === 'cooling_fail');
  check('L18: Ausfall vorbei, ueberbrueckt, alle Ziele', tk?.how === 'überbrückt' && done().every(Boolean), JSON.stringify([tk, done()]));
  check('L18: Kuehler mit Kabel nicht ausbaubar', (await send({ action: 'uninstall', device: 'ac2' })).type === 'reject');
}
// --- L19 Strombudget (Plan v10 B2): Last je PDU, Sicherung, Kaskade, A/B nur bis zur Haelfte ------------------------
{
  const { k, send, st, done } = await play('L19', false);
  const L = (from: string, to: string) => send({ action: 'link', from, to, cable: { item: 'strom-c13-2.0' } });
  const up = () => st().betrieb.services.map((x: any) => x.up);
  await send({ action: 'buy', item: 'strom-c13-2.0', qty: 14 });
  check('L19: Start - PDU2 traegt 1.31 kW', Math.abs(st().pduLoad.pdu2.kw - 1.31) < 0.02 && !st().pduLoad.pdu2.tripped, JSON.stringify(st().pduLoad));
  // alle neuen Server an PDU2 -> 4.1 kW > 3.7: Sicherung loest aus, alles an PDU2 dunkel, Ticket
  for (let n = 4; n <= 10; n++) await L(`srv${n}/psu`, `pdu2/${String(n + 2).padStart(2, '0')}`);
  check('L19: Ueberlast -> PDU2 ausgeloest, SW1 aus, Ticket', st().pduLoad.pdu2.tripped && !k.powered.has('sw1') && st().tickets.some((t: any) => t.kind === 'overload' && t.solved === null),
    JSON.stringify(st().pduLoad.pdu2));
  // drei Server umstecken auf PDU1 -> PDU2 passt wieder, geht von selbst ein
  for (const n of [8, 9, 10]) { await send({ action: 'unlink', port: `srv${n}/psu` }); await L(`srv${n}/psu`, `pdu1/${String(n).padStart(2, '0')}`); }
  check('L19: Last verteilt -> PDU2 wieder ein, Ticket geloest', !st().pduLoad.pdu2.tripped && k.powered.has('sw1') && st().tickets.find((t: any) => t.kind === 'overload').solved !== null,
    JSON.stringify(st().pduLoad));
  // A/B nur fuer die Shop-Server, SW1 an PDU1 (ein Netzteil), die neuen Server einfach gespeist
  for (const n of [1, 2, 3]) await L(`srv${n}/psu2`, `pdu1/${String(n).padStart(2, '0')}`);
  await send({ action: 'unlink', port: 'sw1/psu' });
  await L('sw1/psu', 'pdu1/04'); // oberste freie Steckdose: von U41 bis ganz unten (pdu1/20) braucht es 2.04 m
  const g = () => Object.fromEntries(st().goals.map((x: any) => [x.id, x.done]));
  check('L19: A/B + Budget -> g1-g3', g().g1 && g().g2 && g().g3, JSON.stringify([g(), st().pduLoad]));
  await send({ action: 'betrieb_tick' });
  let r = await send({ action: 'fault', kind: 'pdu_fail', target: 'pdu2' });
  check('L19: Wartung PDU2 -> PDU1 traegt allein, Dienste laufen', r.type === 'ack' && !st().pduLoad.pdu1.tripped && k.powered.has('srv2') && k.powered.has('sw1'), JSON.stringify(st().pduLoad));
  for (let i = 0; i < 4; i++) await send({ action: 'betrieb_tick' });
  const tk = st().tickets.find((t: any) => t.kind === 'pdu_fail');
  check('L19: Wartung ueberbrueckt, alle Ziele', tk?.how === 'überbrückt' && done().every(Boolean), JSON.stringify([tk, g()]));
  // Kaskade: alle sieben neuen Server doppelt -> beim Ausfall von PDU2 traegt PDU1 > 3.7 kW
  const k2 = (await play('L19', false));
  await k2.send({ action: 'buy', item: 'strom-c13-2.0', qty: 17 });
  const L2 = (from: string, to: string) => k2.send({ action: 'link', from, to, cable: { item: 'strom-c13-2.0' } });
  for (let n = 4; n <= 10; n++) { await L2(`srv${n}/psu`, `pdu1/${String(n).padStart(2, '0')}`); await L2(`srv${n}/psu2`, `pdu2/${String(n + 2).padStart(2, '0')}`); }
  for (const n of [1, 2, 3]) await L2(`srv${n}/psu2`, `pdu1/${String(n).padStart(2, '0')}`);
  check('L19: alles doppelt - im Normalbetrieb je PDU ~2 kW', !k2.st().pduLoad.pdu1.tripped && !k2.st().pduLoad.pdu2.tripped, JSON.stringify(k2.st().pduLoad));
  await k2.send({ action: 'betrieb_tick' });
  r = await k2.send({ action: 'fault', kind: 'pdu_fail', target: 'pdu2' });
  check('L19: alles doppelt -> Ausfall PDU2 loest PDU1 aus (Kaskade)', k2.st().pduLoad.pdu1.tripped && !k2.k.powered.has('srv4'), JSON.stringify(k2.st().pduLoad));
}
// --- Kabelordnung (Plan v10 B3): Note aus Laenge, Struktur, Fahnen, Strom, Gang ------------------------------------
{
  const { k, send } = await play('L19', false);
  check('B3: ohne eigene Kabel keine Note', cableGrade(k) === null);
  await send({ action: 'buy', item: 'strom-c13-2.0', qty: 10 });
  await send({ action: 'buy', item: 'patch-cat6-1.0-gelb', qty: 1 });
  await send({ action: 'buy', item: 'patch-cat6-5.0-grau', qty: 1 });
  for (let n = 4; n <= 7; n++) await send({ action: 'link', from: `srv${n}/psu`, to: `pdu1/0${n}`, cable: { item: 'strom-c13-2.0' } });
  for (let n = 8; n <= 10; n++) await send({ action: 'link', from: `srv${n}/psu`, to: `pdu2/${n + 2}`, cable: { item: 'strom-c13-2.0' } });
  let g: any = cableGrade(k);
  check('B3: nur sauberer Strom -> Note 6', g?.note === 6, JSON.stringify(g?.teile.map((x: any) => [x.id, x.ok, x.n])));
  // SRV1 mit beiden Netzteilen an PDU2 -> Abzug Strom
  await send({ action: 'link', from: 'srv1/psu2', to: 'pdu2/06', cable: { item: 'strom-c13-2.0' } }); // pdu2/20 waere 2.01 m Weg
  g = cableGrade(k);
  check('B3: zwei Netzteile an einer PDU -> Abzug', g.note < 6 && g.fehler.some((f: string) => /SRV1/.test(f)), JSON.stringify([g.note, g.fehler]));
  await send({ action: 'unlink', port: 'srv1/psu2' });
  await send({ action: 'link', from: 'srv1/psu2', to: 'pdu1/20', cable: { item: 'strom-c13-2.0' } });
  // Datenkabel: SRV4 (U22) -> SW1 (U41) braucht durch den Kanal 2.07 m - 5 m ist zu lang (3 m reicht);
  // SRV5 -> SRV6 (Nachbarn, hinten) braucht 0.50 m - 1 m passt (0.5 m waere unter Zug)
  await send({ action: 'link', from: 'srv4/01', to: 'sw1/04', cable: { item: 'patch-cat6-5.0-grau' } });
  await send({ action: 'link', from: 'srv5/01', to: 'srv6/01', cable: { item: 'patch-cat6-1.0-gelb' } });
  g = cableGrade(k);
  const laenge = g.teile.find((x: any) => x.id === 'laenge');
  check('B3: Ueberlaenge erkannt, passendes Kabel ok', laenge.n === 2 && laenge.ok === 1 && g.fehler.some((f: string) => /zu lang/.test(f)), JSON.stringify([laenge, g.fehler]));
  check('B3: Datenkabel ohne Fahne -> Abzug Fahnen', g.teile.find((x: any) => x.id === 'fahnen').wert === 0);
  await send({ action: 'trip', links: [k.links.at(-1).id], watch: true });
  g = cableGrade(k);
  check('B3: Kabel im Gang -> Abzug Gang', g.teile.find((x: any) => x.id === 'gang').wert === 0, JSON.stringify(g.note));
  check('B3: schlechte Note -> kein Abzeichen Ordnung', !awardsFor(k, {}).includes('ordnung'), `Note ${g.note}`);
}
// --- Kollision 3: Kabel unter Zug - schlechtere Note, Stecker rutscht im Betrieb heraus, Ticket ----------------------
{
  const { k, send } = await play('L19', false);
  await send({ action: 'buy', item: 'patch-cat6-2.0-gruen', qty: 2 });
  await send({ action: 'buy', item: 'patch-cat6-3.0-grau', qty: 1 });
  await send({ action: 'buy', item: 'patch-cat6-1.5-rot', qty: 2 });
  let r0: any = await send({ action: 'link', from: 'srv9/01', to: 'sw1/04', cable: { item: 'patch-cat6-1.5-rot' } });
  check('Zug: im Rack zu kurz (1.5 m, Weg 1.98 m) -> Kern lehnt ab, Kabel bleibt im Inventar', r0.type === 'reject' && /zu kurz/.test(r0.reason) && k.inventory['patch-cat6-1.5-rot'] === 2, r0.reason);
  // Im Rack rechnet der Kern den Weg selbst: 2 m fuer 1.98 m Weg (Switch vorne -> Server hinten) ist straff, auch ohne Meldung des Spiels
  await send({ action: 'link', from: 'srv9/01', to: 'sw1/04', cable: { item: 'patch-cat6-2.0-gruen' } });
  const l = k.links.at(-1);
  let g: any = cableGrade(k);
  check('Zug: straffes Kabel gemerkt, Note zieht ab', l.zug === true && g.fehler.some((f: string) => /zu knapp/.test(f)), JSON.stringify(g?.fehler));
  const inv = k.inventory['patch-cat6-2.0-gruen'];
  for (let n = 0; n < 3; n++) await send({ action: 'betrieb_tick' });
  const t = k.tickets.find((x: any) => x.kind === 'zug');
  check('Zug: nach 3 Takten Stecker heraus, Ticket, Kabel im Inventar', !!t && !k.linkAt('srv9/01') && k.inventory['patch-cat6-2.0-gruen'] === inv + 1, JSON.stringify(t?.text));
  await send({ action: 'link', from: 'srv9/01', to: 'sw1/04', cable: { item: 'patch-cat6-2.0-gruen', zug: false } });
  await send({ action: 'betrieb_tick' });
  check('Zug: wieder straff eingesteckt -> Ticket offen', t.solved === null);
  await send({ action: 'unlink', port: 'srv9/01' });
  await send({ action: 'link', from: 'srv9/01', to: 'sw1/04', cable: { item: 'patch-cat6-3.0-grau' } });
  await send({ action: 'betrieb_tick' });
  check('Zug: mit Durchhang eingesteckt (3 m) -> Ticket geloest', t.solved !== null, JSON.stringify(t));
}
// Ausserhalb des Kanals (vorne-vorne, zwei Switches) meldet das Spiel den Zug
{
  const { k, send } = await play('L2', false);
  await send({ action: 'buy', item: 'patch-cat6-0.25-blau', qty: 1 });
  const r1: any = await send({ action: 'link', from: 'sw1/05', to: 'sw2/05', cable: { item: 'patch-cat6-0.25-blau', zug: true } });
  check('Zug: vorne-vorne zaehlt die Meldung des Spiels', r1.type === 'ack' && k.links.at(-1).zug === true && k.cableNeed('sw1/05', 'sw2/05') === null, r1.reason ?? '');
}
// --- L20 Change-Management (Plan v10 B4): TFTP sichern, Wartungsfenster, Werkseinstellungen, zurueckspielen -----------
{
  const run20 = async (withBackup: boolean, restoreAt: number) => {
    const { k, send, st, done } = await play('L20', false);
    const tick = () => send({ action: 'betrieb_tick' });
    const sh = async (sid: string, lines: string[]) => { const out: string[] = []; for (const line of lines) out.push(...((await send({ action: 'console', session: sid, line })) as any).lines); return out; };
    await send({ action: 'link', from: 'nb1/con', to: 'cs1/con', cable: { item: 'konsolkabel-usb-3.0' } });
    let r: any = await send({ action: 'console_open', device: 'cs1', from: 'nb1' });
    const sid = r.session;
    await tick();
    const up0 = st().betrieb.services.map((x: any) => x.up);
    const tk = () => st().tickets.find((t: any) => t.kind === 'change');
    let out: string[] = [];
    if (withBackup) {
      r = await send({ action: 'host_service', device: 'srv1', service: 'tftpServer', on: true });
      out = await sh(sid, ['enable', 'copy running-config tftp://192.168.10.80/cs1-confg']);
    }
    return { k, send, st, done, tick, sh, sid, up0, tk, out, r };
  };
  let x = await run20(true, 0);
  check('L20: Start - Dienste laufen ueber CS1 (Routing VLAN 10/20), Change angekuendigt', x.up0.every(Boolean) && x.tk()?.phase === 'angekündigt', JSON.stringify([x.up0, x.tk()?.text]));
  check('L20: TFTP-Server an, copy running-config tftp -> Datei auf SRV1', x.r.type === 'ack' && x.out.some((l) => /bytes copied/.test(l)) && x.done()[0], JSON.stringify(x.out));
  const info: any = await x.send({ action: 'device_info', device: 'srv1' });
  check('L20: Server zeigt Dienst und Datei', info.services?.tftpServer && info.files?.[0]?.name === 'cs1-confg' && /ip routing/.test(info.files[0].content), JSON.stringify(info.files?.map((f: any) => f.name)));
  for (let n = 2; n <= 10; n++) await x.tick();
  check('L20: Fenster - CS1 aus, Dienste weg, aber keine SLA-Strafe', !x.k.powered.has('cs1') && x.st().betrieb.services.every((s: any) => !s.up) && x.st().betrieb.penalty === 0 && x.tk().backup,
    JSON.stringify([x.st().betrieb.penalty, x.tk().phase]));
  check('L20: Konsole im Fenster weg', ((await x.send({ action: 'console', session: x.sid, line: 'show version' })) as any).type === 'reject');
  for (let n = 11; n <= 13; n++) await x.tick();
  check('L20: neuer CS1 mit Werkseinstellungen - Dienste weiter aus', x.k.powered.has('cs1') && x.tk().phase === 'zurück' && x.st().betrieb.services.every((s: any) => !s.up), JSON.stringify(x.tk().text));
  const sid2 = ((await x.send({ action: 'console_open', device: 'cs1', from: 'nb1' })) as any).session;
  const back = await x.sh(sid2, ['enable', 'configure terminal', 'vlan 10', 'exit', 'interface port1', 'switchport access vlan 10', 'exit', 'interface vlan 10', 'ip address 192.168.10.1 255.255.255.0', 'end',
    'copy tftp://192.168.10.80/cs1-confg running-config']);
  await x.tick();
  check('L20: Konfig per TFTP zurueck -> Dienste laufen, Change planmaessig, alle Ziele', x.tk().how === 'planmässig' && x.st().betrieb.services.every((s: any) => s.up), JSON.stringify([back.slice(-3), x.tk().how, x.tk().phase]));
  for (let n = 0; n < 6; n++) await x.tick();
  check('L20: alle Ziele erfuellt', x.done().every(Boolean), JSON.stringify(x.done()));
  // ohne Sicherung: Ziel 1 offen, Ticket meldet es; Kern verweigert «cli» ausserhalb des Szenarios
  x = await run20(false, 0);
  check('L20: cli-Absicht nur beim Aufbau', ((await x.send({ action: 'cli', device: 'cs1', lines: ['enable'] })) as any).type === 'reject');
  for (let n = 2; n <= 10; n++) await x.tick();
  check('L20: ohne Sicherung - Ticket warnt, Ziel 1 offen', !x.tk().backup && /keine Sicherung/.test(x.tk().text) && !x.done()[0]);
  for (let n = 11; n <= 16; n++) await x.tick();
  check('L20: zu spaet zurueck -> SLA-Strafe nach dem Fenster', x.st().betrieb.penalty > 0, JSON.stringify(x.st().betrieb.penalty));
}
// --- L21 Internet und NAT (Plan v10 N1): ONT, Default-Route, NAT --------------------------------------------------
{
  const { k, send, st, done } = await play('L21', false);
  const cab = (item: string) => ({ item });
  await send({ action: 'buy', item: 'strom-c13-2.0', qty: 3 });
  for (const [d, o] of [['isp1', '01'], ['rt1', '02'], ['sw1', '03']]) await send({ action: 'link', from: `${d}/psu`, to: `pdu2/${o}`, cable: cab('strom-c13-2.0') });
  let r: any = await send({ action: 'uninstall', device: 'isp1' });
  check('L21: Uebergabepunkt nicht ausbaubar', r.type === 'reject' && /Provider/.test(r.reason), r.reason);
  await send({ action: 'link', from: 'rt1/01', to: 'isp1/01', cable: cab('patch-cat6-1.0-gelb') });
  await send({ action: 'link', from: 'rt1/02', to: 'sw1/01', cable: cab('patch-cat6-1.0-gelb') });
  await send({ action: 'link', from: 'nb1/con', to: 'rt1/con', cable: cab('konsolkabel-usb-3.0') });
  const sid = ((await send({ action: 'console_open', device: 'rt1', from: 'nb1' })) as any).session;
  const sh = async (lines: string[]) => { for (const line of lines) await send({ action: 'console', session: sid, line }); };
  await sh(['enable', 'configure terminal', 'interface eth0', 'ip address 203.0.113.2 255.255.255.252', 'exit', 'interface eth1', 'ip address 192.168.1.1 255.255.255.0', 'exit',
    'ip route 0.0.0.0 0.0.0.0 203.0.113.1', 'end']);
  r = await send({ action: 'host_ping', device: 'nb1', target: '203.0.113.1' });
  let http: any = await send({ action: 'host_http', device: 'nb1', url: 'http://198.51.100.10/' });
  check('L21: ohne NAT - Ping zum Provider? Seite laedt nicht', !/Willkommen im Internet/.test(http.body ?? ''), JSON.stringify([r.ok ?? r.lines?.slice(-1), (http.body ?? http.reason ?? '').slice(0, 60)]));
  await sh(['configure terminal', 'interface eth0', 'ip nat outside', 'exit', 'interface eth1', 'ip nat inside', 'end']);
  await send({ action: 'host_ping', device: 'nb1', target: '203.0.113.1' });
  http = await send({ action: 'host_http', device: 'nb1', url: 'http://198.51.100.10/' });
  check('L21: mit NAT - Internet-Seite laedt', /Willkommen im Internet/.test(http.body ?? ''), (http.body ?? http.reason ?? '').slice(0, 80));
  check('L21: alle Ziele', done().every(Boolean), JSON.stringify(st().goals.map((g: any) => g.done)));
}
// --- L22 DNS (Plan v10 N2): eigener DNS-Server, Forwarder, DNS am Notebook ------------------------------------------
{
  const { send, done } = await play('L22', false);
  const page = async (url: string) => (((await send({ action: 'host_http', device: 'nb1', url })) as any).body ?? '');
  check('L22: Start - Internet per IP geht schon', /Willkommen/.test(await page('http://198.51.100.10/')));
  check('L22: ohne DNS - Name geht nicht', !/Shop AG/.test(await page('http://shop.firma.test/')));
  let r: any = await send({ action: 'server_dns', device: 'srv1', add: { name: 'shop.firma.test', value: '192.168.1.80' } });
  check('L22: Eintrag erst mit eingeschaltetem DNS', r.type === 'reject' && /einschalten/.test(r.reason), r.reason);
  await send({ action: 'server_dns', device: 'srv1', enabled: true });
  r = await send({ action: 'server_dns', device: 'srv1', add: { name: 'shop.firma.test', value: '192.168.1.80' } });
  const bad: any = await send({ action: 'server_dns', device: 'srv1', add: { name: 'x y', value: '1.2.3.4' } });
  check('L22: Eintrag angelegt, ungueltiger Name abgelehnt', r.type === 'ack' && bad.type === 'reject', bad.reason);
  await send({ action: 'set_ip', device: 'nb1', ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1', dns: '192.168.1.53' });
  const info: any = await send({ action: 'device_info', device: 'srv1' });
  check('L22: DNS am Notebook, Server zeigt Eintraege', info.dnsServer?.records?.length === 1 && ((await send({ action: 'device_info', device: 'nb1' })) as any).dns === '192.168.1.53');
  check('L22: shop.firma.test laedt', /Shop AG/.test(await page('http://shop.firma.test/')));
  check('L22: ohne Forwarder kein Internet-Name', !/Willkommen/.test(await page('http://www.provider.example/')));
  await send({ action: 'server_dns', device: 'srv1', forwarder: '198.51.100.53' });
  check('L22: mit Forwarder laedt www.provider.example', /Willkommen/.test(await page('http://www.provider.example/')));
  check('L22: alle Ziele', done().every(Boolean), JSON.stringify(done()));
}
// --- L23 IPv6 (Plan v10 N3): Router-Adressen, SLAAC am Notebook, feste Adresse am Server -----------------------------
{
  const { send, done } = await play('L23', false);
  await send({ action: 'buy', item: 'strom-c13-2.0', qty: 3 });
  for (const [d, o] of [['rt1', '01'], ['sw1', '02'], ['srv1', '03']]) await send({ action: 'link', from: `${d}/psu`, to: `pdu2/${o}`, cable: { item: 'strom-c13-2.0' } });
  await send({ action: 'link', from: 'nb1/con', to: 'rt1/con', cable: { item: 'konsolkabel-usb-3.0' } });
  const sid = ((await send({ action: 'console_open', device: 'rt1', from: 'nb1' })) as any).session;
  for (const line of ['enable', 'configure terminal', 'interface eth1', 'ipv6 address 2001:db8:1::1/64', 'exit', 'interface eth2', 'ipv6 address 2001:db8:10::1/64', 'end'])
    await send({ action: 'console', session: sid, line });
  let r: any = await send({ action: 'set_ip6', device: 'srv1', auto: false, address: '2001:db8:10::80', gateway: '2001:db8:10::1' });
  const bad: any = await send({ action: 'set_ip6', device: 'srv1', auto: false, address: '2001:zz::1/64' });
  check('L23: feste IPv6 am Server, ungueltige abgelehnt', (r.type === 'ack' || /Praefix|Präfix/.test(r.reason ?? '')) && bad.type === 'reject', JSON.stringify([r.reason, bad.reason]));
  if (r.type !== 'ack') r = await send({ action: 'set_ip6', device: 'srv1', auto: false, address: '2001:db8:10::80/64', gateway: '2001:db8:10::1' });
  r = await send({ action: 'set_ip6', device: 'nb1', auto: true });
  const info: any = await send({ action: 'device_info', device: 'nb1' });
  check('L23: Notebook bezieht per SLAAC eine Adresse aus 2001:db8:1::/64', r.type === 'ack' && info.ipv6?.auto && info.ipv6.learned.some((a: string) => a.startsWith('2001:db8:1:')), JSON.stringify(info.ipv6));
  const ping: any = await send({ action: 'host_ping', device: 'nb1', target: '2001:db8:10::80' });
  const http: any = await send({ action: 'host_http', device: 'nb1', url: 'http://[2001:db8:10::80]/' });
  check('L23: Ping und Seite ueber IPv6', ping.ok && /Intranet/.test(http.body ?? ''), JSON.stringify([ping.lines?.at(-1), (http.body ?? http.reason ?? '').slice(0, 40)]));
  check('L23: alle Ziele', done().every(Boolean), JSON.stringify(done()));
}
// --- L24 VPN (Plan v10 N4): zwei Standorte, zwei Provider-Anschluesse, IPsec-Tunnel --------------------------------
{
  const { send, done } = await play('L24', false);
  const page = async (url: string) => (((await send({ action: 'host_http', device: 'nb1', url })) as any).body ?? '');
  check('L24: beide Standorte im Internet (NAT)', /Willkommen/.test(await page('http://198.51.100.10/')));
  check('L24: ohne VPN kein Weg nach Bern', !/Intranet Bern/.test(await page('http://192.168.2.80/')));
  await send({ action: 'link', from: 'nb1/con', to: 'rt1/con', cable: { item: 'konsolkabel-usb-3.0' } });
  const s1 = ((await send({ action: 'console_open', device: 'rt1', from: 'nb1' })) as any).session;
  const s2 = ((await send({ action: 'console_open', device: 'rt2', from: 'kvm2' })) as any).session ?? ((await send({ action: 'console_open', device: 'rt2', from: 'kvm1' })) as any).session;
  check('L24: Konsole RT1 (Kabel) und RT2 (KVM Bern)', !!s1 && !!s2, JSON.stringify([s1, s2]));
  const run = async (sid: string, lines: string[]) => { let out: string[] = []; for (const line of lines) out = ((await send({ action: 'console', session: sid, line })) as any).lines ?? []; return out; };
  await run(s1, ['enable', 'configure terminal', 'crypto vpn ZH-BE peer 203.0.113.10 local 192.168.1.0/24 remote 192.168.2.0/24 key Rz2026sicher', 'end']);
  check('L24: nur eine Seite -> noch kein Tunnel', !/Intranet Bern/.test(await page('http://192.168.2.80/')));
  await run(s2, ['enable', 'configure terminal', 'crypto vpn BE-ZH peer 203.0.113.2 local 192.168.2.0/24 remote 192.168.1.0/24 key Rz2026sicher', 'end']);
  await send({ action: 'host_ping', device: 'nb1', target: '192.168.2.80' });
  check('L24: Tunnel steht - Intranet Bern laedt', /Intranet Bern/.test(await page('http://192.168.2.80/')));
  const sess = await run(s1, ['show crypto session']);
  check('L24: show crypto session', sess.length > 0, sess.slice(0, 3).join(' | '));
  check('L24: alle Ziele', done().every(Boolean), JSON.stringify(done()));
}
// --- L25 Backup (Plan v10 N5): Sicherungsjob, Totalausfall, Wiederherstellung -----------------------------------------
{
  const { send, st, done } = await play('L25', false);
  const page = async () => (((await send({ action: 'host_http', device: 'nb1', url: 'http://192.168.1.81/' })) as any).body ?? '');
  check('L25: Start - Shop auf SRV2', /Shop AG/.test(await page()));
  let r: any = await send({ action: 'backup_now', device: 'srv2' });
  check('L25: ohne Job keine Sicherung', r.type === 'reject' && /Sicherungsserver/.test(r.reason), r.reason);
  await send({ action: 'backup_job', device: 'srv2', server: '192.168.1.82' });
  r = await send({ action: 'backup_now', device: 'srv2' });
  check('L25: Sicherungsserver aus -> Fehler', r.type === 'reject', r.reason);
  await send({ action: 'host_service', device: 'srv3', service: 'backupServer', on: true });
  r = await send({ action: 'backup_now', device: 'srv2' });
  const info: any = await send({ action: 'device_info', device: 'srv2' });
  check('L25: gesichert, Liste zeigt die Sicherung', r.type === 'ack' && info.backups?.length >= 1 && done()[0], JSON.stringify([r.reason, info.backups]));
  await send({ action: 'betrieb_tick' });
  await send({ action: 'fault', kind: 'disk', target: 'srv2' });
  await send({ action: 'fault', kind: 'disk', target: 'srv2' });
  const lost: any = await send({ action: 'device_info', device: 'srv2' });
  check('L25: beide Disks weg -> Shop weg, Job weg', !/Shop AG/.test(await page()) && !lost.backupJob, JSON.stringify(lost.backupJob));
  await send({ action: 'buy', item: 'disk-2tb', qty: 2 });
  await send({ action: 'disk_replace', device: 'srv2', slot: 0 });
  await send({ action: 'disk_replace', device: 'srv2', slot: 1 });
  await send({ action: 'backup_job', device: 'srv2', server: '192.168.1.82' });
  r = await send({ action: 'backup_restore', device: 'srv2', name: info.backups[0].name });
  check('L25: Wiederherstellung -> Shop wieder da, alle Ziele', r.type === 'ack' && /Shop AG/.test(await page()) && done().every(Boolean), JSON.stringify([r.reason, done()]));
}
// --- L26 Monitoring (Plan v10 N6): NTP, Syslog, SNMP ---------------------------------------------------------------
{
  const { send, st } = await play('L26', false);
  const g = () => Object.fromEntries(st().goals.map((x: any) => [x.id, x.done]));
  await send({ action: 'host_service', device: 'srv3', service: 'ntpServer', on: true });
  let r: any = await send({ action: 'snmp_manager', device: 'srv3', community: 'rzmon', targets: ['192.168.1.2'] });
  const bad: any = await send({ action: 'snmp_manager', device: 'srv3', community: 'rzmon', targets: ['192.168.1.300'] });
  check('L26: SNMP-Manager eingerichtet, falsche Adresse abgelehnt', r.type === 'ack' && bad.type === 'reject', bad.reason);
  check('L26: Switch noch nicht eingerichtet -> nichts erfuellt', !g().g1 && !g().g2 && !g().g3, JSON.stringify(g()));
  await send({ action: 'link', from: 'nb1/con', to: 'sw1/con', cable: { item: 'konsolkabel-usb-3.0' } });
  const sid = ((await send({ action: 'console_open', device: 'sw1', from: 'nb1' })) as any).session;
  for (const line of ['enable', 'configure terminal', 'ntp server 192.168.1.82', 'snmp-server community rzmon ro', 'end'])
    await send({ action: 'console', session: sid, line });
  check('L26: NTP und SNMP-Abfrage erfuellt, ohne Trap-Ziel noch kein Trap', g().g1 && g().g2 && !g().g3, JSON.stringify(g()));
  for (const line of ['configure terminal', 'snmp-server host 192.168.1.82 version 2c rzmon', 'snmp-server enable traps', 'end'])
    await send({ action: 'console', session: sid, line });
  const info: any = await send({ action: 'device_info', device: 'srv3' });
  check('L26: Server zeigt den ueberwachten Switch', info.snmpManager?.devices?.[0]?.status === 'ok', JSON.stringify(info.snmpManager?.devices?.[0]));
  check('L26: Trap linkDown/linkUp von SW1 kommt bei SRV3 an', g().g3, JSON.stringify(g()));
}
// --- L27 Zutritt: Badges, Schloesser, Protokoll, Vorfall in der Nacht ----------------------------------------------
{
  const { k, send, done } = await play('L27', false);
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  check('L27: Start - nichts erfuellt, Tueren offen', !Object.values(g()).some(Boolean) && k.state().racksec?.rack_8 === undefined, JSON.stringify(g()));
  let r: any = await send({ action: 'rack_lock', rack: 'rack_8', locked: true });
  check('L27: offene Tueren lassen sich nicht abschliessen', r.type === 'reject' && /Türen schliessen/.test(r.reason), r.reason);
  await send({ action: 'rack_door', rack: 'rack_8', side: 'front', open: false });
  await send({ action: 'rack_door', rack: 'rack_8', side: 'rear', open: false });
  r = await send({ action: 'rack_lock', rack: 'rack_8', locked: true });
  check('L27: Tueren zu -> abgeschlossen', r.type === 'ack' && g().g3, JSON.stringify(k.state().racksec));
  r = await send({ action: 'unlink', port: 'srv1/01' });
  check('L27: am abgeschlossenen Rack geht nichts', r.type === 'reject' && r.code === 'locked', r.reason);
  r = await send({ action: 'rack_door', rack: 'rack_8', side: 'front', open: true });
  check('L27: abgeschlossene Tuer geht nicht auf', r.type === 'reject');
  r = await send({ action: 'badge_set', badge: 'B-101', zones: ['raum', 'rack_99'] });
  check('L27: unbekannte Zone abgelehnt', r.type === 'reject');
  await send({ action: 'badge_set', badge: 'B-101', zones: ['raum'] });
  await send({ action: 'badge_set', badge: 'B-207', zones: ['raum', 'rack_8'] });
  check('L27: Rechte nach Least Privilege', g().g1 && g().g2 && !g().g4, JSON.stringify(g()));
  for (let n = 0; n < 3; n++) await send({ action: 'betrieb_tick' });
  const st: any = k.state();
  const t = st.tickets.find((x: any) => x.kind === 'zutritt');
  const entry = st.zutritt.log.find((e: any) => e.badge === 'B-314');
  check('L27: Vorfall nachts -> Protokoll (02:14, B-314, Rack 8) und Ticket', !!t && entry?.time === '02:14' && entry.zone === 'rack_8', JSON.stringify(st.zutritt.log));
  await send({ action: 'badge_set', badge: 'B-314', active: false });
  await send({ action: 'betrieb_tick' });
  check('L27: Badge gesperrt -> Ticket geloest, alle Ziele', t && k.tickets.find((x: any) => x.id === t.id).solved !== null && done(), JSON.stringify(g()));
}
// --- L28-L30 Buero (Plan v13 B4): Arbeitsplaetze, Servicedesk-Tickets, Gaeste-VLAN ----------------------------------
const kvm = async (send: any, device: string, lines: string[]) => {
  const s = await send({ action: 'console_open', device, from: 'kvm1' });
  let bad = '';
  for (const line of lines) { const r = await send({ action: 'console', session: s.session, line }); if (r.lines?.some((l: string) => l.startsWith('%'))) bad += `${line}: ${r.lines.join(' ')} `; }
  return bad;
};
const DHCP = ['enable', 'configure terminal', 'ip dhcp excluded-address 192.168.10.1 192.168.10.99', 'ip dhcp pool BUERO', 'network 192.168.10.0 255.255.255.0', 'default-router 192.168.10.1', 'end'];
{
  const { k, send, st } = await play('L28', false);
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  check('L28: Start - nichts erfuellt, Plaetze ohne Netz', !Object.values(g()).some(Boolean) && st().devices.some((d: any) => d.id === 'wd1' && d.dose === 'B-01'), JSON.stringify(g()));
  for (const [a, b] of [['pc1/01', 'wd1/01'], ['dk1/01', 'wd3/01'], ['nb2/01', 'wd5/01']]) {
    const r = await send({ action: 'link', from: a, to: b, cable: cable('patch-cat6-3.0-grau') });
    if (r.type !== 'ack') check(`L28: ${a} an ${b}`, false, r.reason);
  }
  check('L28: drei Plaetze an den Dosen', g().g1 && g().g2 && g().g3, JSON.stringify(g()));
  for (const n of ['01', '03', '05']) {
    const r = await send({ action: 'link', from: `pp1/${n}`, to: `sw1/${n}`, cable: cable('patch-cat6-0.5-blau') });
    if (r.type !== 'ack') check(`L28: PP1/${n} auf SW1`, false, r.reason);
  }
  for (const d of ['nb1', 'nb2']) await send({ action: 'power', device: d, on: true });
  for (const d of ['pc1', 'nb1', 'nb2']) await send({ action: 'set_ip', device: d, dhcp: true });
  check('L28: ohne DHCP-Server keine Adresse', !g().g4 && !g().g5, JSON.stringify(g()));
  check('L28: DHCP am Router (Rack-Konsole)', (await kvm(send, 'rt1', DHCP)) === '');
  check('L28: alle drei Plaetze per DHCP', g().g4 && g().g5 && g().g6, JSON.stringify(g()));
  let r: any = await send({ action: 'host_ping', device: 'pc1', target: '192.168.10.80' });
  check('L28: Ping PC1 -> Intranet', r.ok && g().g7, JSON.stringify(r.lines?.slice(0, 2)));
  r = await send({ action: 'host_http', device: 'nb1', url: 'http://192.168.10.80/' });
  check('L28: NB1 im Dock oeffnet das Intranet -> alle Ziele', r.ok && /Intranet/.test(r.body) && Object.values(g()).every(Boolean), JSON.stringify(g()));
}
{
  const { k, send, st } = await play('L29', false);
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  const tick = () => send({ action: 'betrieb_tick' });
  await tick();
  check('L29: Start - Buero laeuft (Intranet vom Servicedesk), Noah ohne Netz', st().betrieb.services[0].up && !g().g1, JSON.stringify([st().betrieb.services, g()]));
  // Noah: Dose B-10 = PP1 Port 10 ist nicht gepatcht
  await send({ action: 'link', from: 'pp1/10', to: 'sw1/10', cable: cable('patch-cat6-0.5-blau') });
  check('L29: PP1 Port 10 gepatcht -> PC2 bekommt eine Adresse', g().g1, JSON.stringify(g()));
  // Stoerungen wie im Spiel (raiseFault: Ziel = Geraet oder Port)
  const raise = async (kind: string, target: string) => {
    const c = k.faultCandidates().find((x: any) => x.kind === kind && (x.target === target || x.about.includes(target)));
    if (!c) return null;
    const r = await send({ action: 'fault', kind, target: c.target });
    return r.type === 'ack' ? st().tickets.at(-1) : null;
  };
  const t1 = await raise('cable', 'pc1');
  check('L29: Kabel-Stoerung am Platz B1 -> Ticket von Lea Brunner', !!t1 && /Lea Brunner \(Platz B1\)/.test(t1.text), t1?.text);
  const bad = st().links.find((l: any) => l.id === t1.target);
  const item = bad.item ?? 'patch-cat6-3.0-grau';
  await send({ action: 'unlink', port: bad.a });
  await send({ action: 'buy', item, qty: 1 });
  r0: {
    const r = await send({ action: 'link', from: bad.a, to: bad.b, cable: cable(item) });
    check('L29: neues Kabel -> Ticket geloest', r.type === 'ack' && k.tickets.find((x: any) => x.id === t1.id).solved !== null, JSON.stringify([r.reason, bad]));
  }
  const t2 = await raise('shutdown', 'sw1/03');
  check('L29: Port SW1/03 aus -> Ticket von Jonas Keller (B2, Dock)', !!t2 && /Jonas Keller \(Platz B2\)/.test(t2.text) && /Notebook/.test(t2.text), t2?.text);
  check('L29: no shutdown an der Konsole', (await kvm(send, 'sw1', ['enable', 'configure terminal', 'interface port3', 'no shutdown', 'end'])) === ''
    && k.tickets.find((x: any) => x.id === t2.id).solved !== null);
  const t3 = await raise('vlan', 'sw1/05');
  r1: {
    const r: any = await send({ action: 'host_ping', device: 'nb2', target: '192.168.10.80' });
    check('L29: Port SW1/05 im falschen VLAN -> Mia Huber (B3) ohne Intranet, Lampe leuchtet', !!t3 && /Mia Huber \(Platz B3\)/.test(t3.text) && !r.ok
      && st().leds['sw1/led_p05'] !== 'off', JSON.stringify([t3?.text, st().leds['sw1/led_p05']]));
  }
  check('L29: switchport access vlan 1 -> Ticket geloest, alle Ziele', (await kvm(send, 'sw1', ['enable', 'configure terminal', 'interface port5', 'switchport access vlan 1', 'end'])) === ''
    && k.tickets.find((x: any) => x.id === t3.id).solved !== null && Object.values(g()).every(Boolean), JSON.stringify(g()));
  check('L29: VLAN-Stoerung nur mit Buero', !(await play('L12', false)).k.faultCandidates().some((c: any) => c.kind === 'vlan'));
}
{
  const { k, send } = await play('L30', false);
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  let r: any = await send({ action: 'link', from: 'nb3/01', to: 'wd23/01', cable: cable('patch-cat6-5.0-grau') });
  check('L30: Gast-Notebook (K1) an Dose K-01', r.type === 'ack' && g().g1, r.reason ?? '');
  await send({ action: 'link', from: 'pp1/23', to: 'sw1/23', cable: cable('patch-cat6-0.5-blau') });
  check('L30: im Buero-VLAN bekommt der Gast eine Bueroadresse (Ziel 3 offen)', g().g2 && !g().g3, JSON.stringify(g()));
  check('L30: VLAN 30 am Switch', (await kvm(send, 'sw1', ['enable', 'configure terminal', 'vlan 30', 'name GAESTE', 'exit',
    'interface port22', 'switchport access vlan 30', 'exit', 'interface port23', 'switchport access vlan 30', 'end'])) === '');
  check('L30: Router ETH2 + Pool GAESTE', (await kvm(send, 'rt1', ['enable', 'configure terminal', 'interface eth2', 'ip address 192.168.30.1 255.255.255.0', 'ip nat inside', 'no shutdown', 'exit',
    'ip dhcp pool GAESTE', 'network 192.168.30.0 255.255.255.0', 'default-router 192.168.30.1', 'end'])) === '');
  check('L30: Gast im Gaestenetz', g().g2 && g().g3, JSON.stringify(g()));
  r = await send({ action: 'host_http', device: 'nb3', url: 'http://198.51.100.10/' });
  check('L30: Gast im Internet', r.ok && g().g4, JSON.stringify([r.steps?.at(-1), g()]));
  r = await send({ action: 'host_ping', device: 'nb3', target: '192.168.10.80' });
  check('L30: ohne Zugriffsliste erreicht der Gast das Intranet (Router verbindet die Netze)', r.ok && !g().g5, JSON.stringify(g()));
  check('L30: Zugriffsliste GAESTE an Port 23', (await kvm(send, 'sw1', ['enable', 'configure terminal', 'ip access-list extended GAESTE',
    'deny ip 192.168.30.0 0.0.0.255 192.168.10.0 0.0.0.255', 'permit ip any any', 'exit', 'interface port23', 'ip access-group GAESTE in', 'end'])) === '');
  r = await send({ action: 'host_ping', device: 'nb3', target: '192.168.10.80' });
  check('L30: Gast erreicht das Intranet nicht mehr, Internet geht weiter', !r.ok && g().g5 && (await send({ action: 'host_http', device: 'nb3', url: 'http://198.51.100.10/' })).ok, JSON.stringify(g()));
  await send({ action: 'host_http', device: 'pc1', url: 'http://198.51.100.10/' });
  check('L30: Buero im Internet -> alle Ziele', Object.values(g()).every(Boolean), JSON.stringify(g()));
}
// Plan v14 C4: L31 PoE-Budget und Telefonanlage, L32 QoS am Engpass
{
  const { k, send } = await play('L31', false);
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  check('L31: Start - Telefone dunkel', !Object.values(g()).some(Boolean), JSON.stringify(g()));
  let r = await send({ action: 'buy', item: 'poe-switch-24', qty: 1 });
  check('L31: PoE-Switch 370 W zu teuer', r.type === 'reject', r.reason);
  r = await send({ action: 'buy', item: 'poe-switch-24-65', qty: 1 });
  r = await send({ action: 'install', item: 'poe-switch-24-65', rack: 'rack_8', u: 40 });
  check('L31: PoE-Switch 65 W gekauft und eingebaut', r.type === 'ack', r.reason);
  await send({ action: 'link', from: 'sw1/psu', to: 'pdu2/03', cable: cable('strom-c13-2.0') });
  const ports = [2, 4, 6, 8, 10, 12, 16, 18, 24];
  for (const [k2, n] of ports.entries()) {
    const rr = await send({ action: 'link', from: `pp1/${String(n).padStart(2, '0')}`, to: `sw1/${String(k2 + 1).padStart(2, '0')}`, cable: cable('patch-cat6-0.5-blau') });
    if (rr.type !== 'ack') check(`L31: patch ${n}`, false, rr.reason);
  }
  r = await send({ action: 'link', from: 'srv1/01', to: 'sw1/20', cable: cable('patch-cat6-2.0-gruen') });
  check('L31: Server mit 2-m-Kabel am PoE-Switch', r.type === 'ack', r.reason);
  check('L31: alle gepatcht - Tischtelefone an, Konferenztelefon dunkel (Budget)', g().g1 && g().g2 && g().g3 && !g().g4, JSON.stringify(g()));
  check('L31: Konsole show power inline', (await kvm(send, 'sw1', ['enable', 'show power inline'])) === '');
  check('L31: power inline never am leeren Platz B6 (SW1 Port 6)', (await kvm(send, 'sw1', ['enable', 'configure terminal', 'interface port6', 'power inline never', 'end'])) === '' && g().g4, JSON.stringify(g()));
  check('L31: ohne Telefonanlage kein Anruf', !g().g5);
  r = await send({ action: 'server_sip', device: 'srv1', enabled: true });
  check('L31: Telefonanlage auf SRV1 -> alle Ziele', r.type === 'ack' && Object.values(g()).every(Boolean), JSON.stringify(g()));
}
{
  const { k, send } = await play('L32', false);
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  check('L32: Start - Anruf ohne Last ok, unter Last schlecht', g().g1 && !g().g2, JSON.stringify(g()));
  let r: any = await send({ action: 'phone_call', device: 'ph1', target: '202', last: true });
  check('L32: Telefon-Fenster zeigt das abgehackte Gespraech', r.call.stats.loss > 1, JSON.stringify(r.call.stats));
  check('L32: mls qos am Router', (await kvm(send, 'rt1', ['enable', 'configure terminal', 'mls qos', 'end', 'show mls qos'])) === '' && g().g2, JSON.stringify(g()));
  r = await send({ action: 'phone_call', device: 'ph1', target: '202', last: true });
  check('L32: mit QoS gut', r.call.stats.quality === 'good', JSON.stringify(r.call.stats));
}
// Plan v14 C6: L33 Etagenverteiler (Elektriker), L34 WLAN mit Controller, L35 Gaeste-WLAN
{
  const { k, send } = await play('L33', false);
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  check('L33: Start - nichts erfuellt', !Object.values(g()).some(Boolean), JSON.stringify(g()));
  let r = await send({ action: 'install_plan', lines: [{ ziel: 'L-01', panel: 'pp2', port: 1 }, { ziel: 'L-02', panel: 'pp2', port: 2 }, { ziel: 'AP-L', panel: 'pp2', port: 3 }] });
  check('L33: Plan auf PP2 (Wandschrank)', r.type === 'ack', r.reason);
  r = await send({ action: 'install_order' });
  check('L33: Elektriker beauftragt', r.type === 'ack', r.reason);
  await send({ action: 'install_done', order: 'A1' });
  let h = (await send({ action: 'hello' })).state?.haus ?? k.state().haus;
  const bad = h.auftraege[0].protokoll.filter((p: any) => !p.ok);
  for (const p of bad) { r = await send({ action: 'install_claim', line: p.id }); await send({ action: 'install_done', order: r.order }); }
  r = await send({ action: 'install_accept', order: 'A1' });
  check('L33: Abnahme (nach Reklamation ohne Maengel)', r.type === 'ack' && g().g1, `${bad.length} Reklamation(en) ${r.reason ?? ''} ${JSON.stringify(g())}`);
  for (const it of ['pdu-1u', 'poe-switch-24-65', 'access-point']) { r = await send({ action: 'buy', item: it, qty: 1 }); if (r.type !== 'ack') check(`L33: kaufen ${it}`, false, r.reason); }
  r = await send({ action: 'install', item: 'pdu-1u', rack: 'wallrack_1', u: 1 });
  check('L33: Stromleiste in den Wandschrank', r.type === 'ack', r.reason);
  r = await send({ action: 'install', item: 'poe-switch-24-65', rack: 'wallrack_1', u: 10 });
  check('L33: PoE-Switch in den Wandschrank', r.type === 'ack', r.reason);
  const pdu = k.state().devices.find((d: any) => d.id.startsWith('pdu') && d.rack === 'wallrack_1')?.id;
  r = await send({ action: 'link', from: 'sw2/psu', to: `${pdu}/01`, cable: cable('strom-c13-2.0') });
  check('L33: Switch am Strom', r.type === 'ack', `${pdu} ${r.reason ?? ''}`);
  r = await send({ action: 'install', item: 'access-point', slot: 'slot_ap_L' });
  check('L33: AP an AP-L montiert', r.type === 'ack', r.reason);
  check('L33: ohne Patch kein Strom am AP', !g().g2);
  r = await send({ action: 'link', from: 'pp2/03', to: 'sw2/03', cable: cable('patch-cat6-0.5-blau') });
  check('L33: PP2 Port 3 auf den PoE-Switch -> AP hat Strom', r.type === 'ack' && Object.values(g()).every(Boolean), `${r.reason ?? ''} ${JSON.stringify(g())}`);
}
{
  const { k, send } = await play('L34', false);
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  check('L34: Start - nichts erfuellt', !Object.values(g()).some(Boolean), JSON.stringify(g()));
  for (const slot of ['slot_ap_B', 'slot_ap_K']) {
    await send({ action: 'buy', item: 'access-point', qty: 1 });
    const r = await send({ action: 'install', item: 'access-point', slot });
    if (r.type !== 'ack') check(`L34: AP ${slot}`, false, r.reason);
  }
  check('L34: APs ohne Controller-Adresse nicht angemeldet', !g().g1, JSON.stringify(g()));
  let r = await send({ action: 'set_ip', device: 'wc1', ip: '192.168.10.5', mask: '255.255.255.0', gateway: '192.168.10.1' });
  check('L34: Controller-Adresse', r.type === 'ack', r.reason);
  check('L34: Option 43 am Router', (await kvm(send, 'rt1', ['enable', 'configure terminal', 'ip dhcp pool BUERO', 'option 43 ip 192.168.10.5', 'end'])) === '' && g().g1 && g().g2, JSON.stringify(g()));
  r = await send({ action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Büro', password: 'Sommer2026!', vlan: 1, band: 'both' }] });
  check('L34: WLAN am Controller', r.type === 'ack', r.reason);
  r = await send({ action: 'wifi', device: 'nb1', ssid: 'leyoNET-Büro', password: 'Sommer2026!' });
  await send({ action: 'host_http', device: 'nb1', url: 'http://192.168.10.80/' });
  check('L34: NB1 im WLAN -> Intranet', g().g3 && g().g4, `${JSON.stringify(r.wifi)} ${JSON.stringify(g())}`);
  r = await send({ action: 'wifi', device: 'nb2', ssid: 'leyoNET-Büro', password: 'Sommer2026!' });
  await send({ action: 'host_http', device: 'nb2', url: 'http://192.168.10.80/' });
  check('L34: NB2 (Besprechung) ueber AP-K -> alle Ziele', r.wifi.ap?.id === 'ap2' && Object.values(g()).every(Boolean), `${JSON.stringify(r.wifi)} ${JSON.stringify(g())}`);
}
{
  const { k, send } = await play('L35', false);
  const g = () => Object.fromEntries(k.goals().map((x: any) => [x.id, x.done]));
  check('L35: Start - Buero-WLAN laeuft, Gaeste nicht', !g().g1 && k.goals().find((x: any) => x.id === 'g5'), JSON.stringify(g()));
  let r = await send({ action: 'wlc_config', device: 'wc1', profiles: [{ id: 1, name: 'BUERO', ssid: 'leyoNET-Büro', password: 'Sommer2026!', vlan: 1, band: 'both' },
    { id: 2, name: 'GAESTE', ssid: 'leyoNET-Gäste', password: 'Willkommen26', vlan: 30, band: 'both' }] });
  check('L35: Gaeste-WLAN am Controller', r.type === 'ack', r.reason);
  r = await send({ action: 'wifi', device: 'nb2', ssid: 'leyoNET-Gäste', password: 'Willkommen26' });
  check('L35: Gast verbunden, aber ohne Trunk keine Gaeste-Adresse', g().g1 && !g().g2, JSON.stringify(g()));
  check('L35: AP-Ports als Trunk', (await kvm(send, 'sw1', ['enable', 'configure terminal', 'interface port21', 'switchport mode trunk', 'exit', 'interface port22', 'switchport mode trunk', 'end'])) === '');
  await send({ action: 'host_http', device: 'nb2', url: 'http://198.51.100.10/' });
  await send({ action: 'host_ping', device: 'nb2', target: '192.168.10.80' });
  await send({ action: 'host_http', device: 'nb1', url: 'http://192.168.10.80/' });
  check('L35: Router-ACL GAESTE zaehlt Treffer', (await (async () => { const ss = await send({ action: 'console_open', device: 'rt1', from: 'kvm1' });
    await send({ action: 'console', session: ss.session, line: 'enable' });
    return (await send({ action: 'console', session: ss.session, line: 'show access-lists' })).lines.join(' '); })()).includes('GAESTE'));
  check('L35: alle Ziele', Object.values(g()).every(Boolean), JSON.stringify(k.goals().map((x: any) => [x.id, x.done, x.reason ?? x.hint ?? ''])));
}
// --- Geraete-Etiketten (Plan v9) ----------------------------------------------------------------
{
  const { k, send, st } = await play('L2', false);
  const sw = st().placed.find((p: any) => p.ids.includes('sw1'));
  check('Etikett: selbst gebaut = unbeschriftet', !st().labels?.[sw.node], JSON.stringify(st().labels));
  let r = await send({ action: 'label', device: 'sw1', text: 'Core' });
  check('Etikett: ohne Etikett im Inventar abgelehnt', r.type === 'reject', r.reason);
  await send({ action: 'buy', item: 'etikett-geraet', qty: 1 });
  r = await send({ action: 'label', device: 'sw1', text: 'a<b>' });
  check('Etikett: unerlaubte Zeichen abgelehnt', r.type === 'reject' && st().inventory['etikett-geraet'] === 1, r.reason);
  r = await send({ action: 'label', device: 'sw1', text: '  Zugang  Stock 2 ' });
  check('Etikett: angebracht (Leerzeichen bereinigt), eins verbraucht', r.type === 'ack' && st().labels[sw.node] === 'Zugang Stock 2' && !st().inventory['etikett-geraet'],
    JSON.stringify([st().labels, st().inventory]));
  r = await send({ action: 'label', device: 'sw1', text: 'SW1 Zugang' });
  check('Etikett: umschreiben kostet nichts', r.type === 'ack' && st().labels[sw.node] === 'SW1 Zugang', r.reason);
  r = await send({ action: 'label', device: 'sw2', text: 'x'.repeat(17) });
  check('Etikett: hoechstens 16 Zeichen', r.type === 'reject');
  r = await send({ action: 'uninstall', device: 'sw1' });
  check('Etikett: geht mit dem ausgebauten Geraet weg', r.type === 'ack' && !(sw.node in st().labels), JSON.stringify(st().labels));
  check('Etikett: abgelehnte Schritte zaehlen als Fehlgriff (3)', k.rejects === 3, `(${k.rejects})`);
  // Kabelfahnen + «Dokumentiert»
  {
    const g = await play('L1', false);
    const it = 'patch-cat6-1.0-gelb';
    await g.send({ action: 'buy', item: it, qty: 1 });
    await g.send({ action: 'link', from: 'nb1/01', to: 'nb2/01', cable: { item: it } });
    let q = await g.send({ action: 'cable_label', port: 'nb1/01', text: 'NB1-NB2' });
    check('Kabelfahne: ohne Fahne im Inventar abgelehnt', q.type === 'reject', q.reason);
    await g.send({ action: 'buy', item: 'etikett-kabel', qty: 1 });
    await g.send({ action: 'buy', item: 'etikett-geraet', qty: 2 });
    q = await g.send({ action: 'cable_label', port: 'nb2/01', text: 'NB1/01-NB2/01' });
    const lid = g.st().links[0].id;
    check('Kabelfahne: angebracht (von beiden Enden aus erreichbar), eine verbraucht', q.type === 'ack' && g.st().cableLabels[lid] === 'NB1/01-NB2/01' && !g.st().inventory['etikett-kabel'], q.reason);
    check('Dokumentiert: Kabel ja, Geraete noch nicht -> nein', !awardsFor(g.k, {}).includes('dokumentiert'));
    await g.send({ action: 'label', device: 'nb1', text: 'NB1' });
    await g.send({ action: 'label', device: 'nb2', text: 'NB2' });
    check('Dokumentiert: alle Geraete + Datenkabel beschriftet -> ja', awardsFor(g.k, {}).includes('dokumentiert'), JSON.stringify(awardsFor(g.k, {})));
    q = await g.send({ action: 'cable_label', port: 'nb1/02', text: 'x' });
    check('Kabelfahne: leerer Port abgelehnt', q.type === 'reject', q.reason);
    await g.send({ action: 'unlink', port: 'nb1/01' });
    check('Kabelfahne: geht mit dem abgezogenen Kabel weg', !(lid in g.st().cableLabels), JSON.stringify(g.st().cableLabels));
  }
  {
    // fertig verlegte Datenkabel tragen schon ihre Fahne (Level 12: laufendes RZ)
    const k12 = new EmbeddedKern({ manifest, scenario: levelById('L12').scenario, kit });
    let s12: any = null;
    k12.onMessage((m: any) => { s12 = reduceState(s12, m); });
    await k12.send({ action: 'hello' });
    const data = s12.links.filter((l: any) => ['patchkabel', 'glasfaser'].includes(k12.catalog.get(l.item)?.typ ?? 'patchkabel'));
    check('Kabelfahne: Szenario-Datenkabel beschriftet, Stromkabel nicht', data.length > 0 && data.every((l: any) => s12.cableLabels[l.id])
      && s12.links.filter((l: any) => !data.includes(l)).every((l: any) => !s12.cableLabels[l.id]), `(${data.length} Datenkabel, z. B. ${Object.values(s12.cableLabels)[0]})`);
    check('Dokumentiert: fertig beschriftetes Level 12 allein -> nein', !awardsFor(k12, {}).includes('dokumentiert'));
    const nbLink = s12.links.find((l: any) => l.a.startsWith('nb1') || l.b.startsWith('nb1'));
    const budget = k12.budget;
    const tr: any = await k12.send({ action: 'trip', links: [nbLink.id], watch: true });
    check('Stolperfalle: vom Szenario verlegtes Kabel kostet keine Busse', tr.type === 'ack' && tr.fine === 0 && k12.budget === budget, JSON.stringify([tr, budget, k12.budget]));
  }
  const rk = new EmbeddedKern({ manifest, scenario: readyScenario(levelById('L2')), kit });
  let rs: any = null;
  rk.onMessage((m: any) => { rs = reduceState(rs, m); });
  await rk.send({ action: 'hello' });
  const names = Object.values(rs.labels ?? {}).sort();
  check('Etikett: fertig aufgebaut = schon beschriftet (PP1, SW1, SW2)', JSON.stringify(names) === JSON.stringify(['PP1', 'SW1', 'SW2']), JSON.stringify(rs.labels));
}
// Plan v4 F: der Server spielt das Protokoll nach (server-kern.js) und muss zum selben Urteil kommen
for (const id of new Set(runs.map((r) => r.id))) {
  const done = (r: any) => r.goals().filter((g: any) => g.done).length;
  const best = runs.filter((r) => r.id === id).sort((a, b) => done(b) - done(a))[0];
  const r = await replay({ level: id, intents: JSON.parse(JSON.stringify(best.log)) });
  check(`${id}: Nachspiel auf dem Server = Spiel`, r.done === done(best) && r.done > 0, `(${r.done}/${r.total} Ziele, ${best.log.length} Schritte)`);
}
process.exit(ok ? 0 : 1);
