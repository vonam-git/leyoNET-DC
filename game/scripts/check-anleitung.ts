// Anleitung, Kaufliste, Hinweise, Geld-Taste, Web-Sperre und Modi der Verbundaufgaben. Start: npx tsx scripts/check-anleitung.ts
import { existsSync, readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { FEHLER_ARTEN, FEHLER_MAX, puzzleFixed } from '../src/fehlersuche.js';
import { kannUeben, uebungLevel } from '../src/uebung.js';
import { reduceState, CASH_CHF } from '../src/kern.js';
import { LEVELS, levelById } from '../src/levels.js';
import { ANLEITUNG, bedarf, hatHinweis, hinweise, kaufliste, schrittStand, zielHinweise } from '../src/anleitung.js';
import { awardsFor } from '../src/awards.js';
import { versionBlock } from '../src/desktop.js';
import { Ladestand, restText } from '../src/ladeanzeige.js';
import { ACTIONS, Settings } from '../src/settings.js';
import { createLoesungen, judge, replay } from '../src/server-kern.js';
import { MODI, TASKS, seatPlan, taskGoals, verbundLevel } from '../src/verbund.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra = '') => { ok &&= cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const manifest = siteManifest();
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
async function start(scenario: any) {
  const k: any = new EmbeddedKern({ manifest, scenario, kit });
  let st: any = null;
  k.onMessage((m: any) => { st = reduceState(st, m); });
  await k.send({ action: 'hello' });
  await Promise.resolve();
  return { k, st: () => st };
}

// --- Hinweise: jedes Ziel hat einen eigenen Text ---
{
  const all = [...LEVELS.flatMap((l: any) => (l.scenario.ziele ?? []).map((z: any) => [l.id, z])), ...TASKS.flatMap((t: any) => t.ziele(seatPlan(1)).map((z: any) => [t.id, z]))];
  const miss = all.filter(([, z]: any) => !hatHinweis(z)).map(([id, z]: any) => `${id}/${z.id}:${z.typ}/${z.check?.type ?? ''}`);
  check(`Hinweise: alle ${all.length} Ziele haben einen eigenen Text`, !miss.length, miss.join(' '));
  const bad = all.flatMap(([id, z]: any) => zielHinweise(z, levelById(id)).filter((t: string) => /undefined|null|NaN/.test(t)).map((t: string) => `${id}/${z.id}: ${t}`));
  check('Hinweise: keine Luecken im Text', !bad.length, bad.slice(0, 4).join(' | '));
  const ids = new Set(ACTIONS.map((a: any) => a.id));
  const keys = [...all.flatMap(([, z]: any) => zielHinweise(z)), ...Object.values(ANLEITUNG).flatMap((a: any) => a.schritte.map((s: any) => s.t))].join(' ').match(/\{\w+\}/g) ?? [];
  check('Tastennamen in den Texten gibt es', keys.every((x) => ids.has(x.slice(1, -1))), [...new Set(keys)].join(' '));
}

// --- Kaufliste: im Budget, im Katalog ---
{
  const bad = LEVELS.filter((l: any) => l.bauplan).filter((l: any) => {
    const rows = kaufliste(l);
    return rows.length !== Object.keys(bedarf(l)).length || (l.scenario.budget !== null && rows.reduce((n: number, r: any) => n + r.need * r.preis, 0) > l.scenario.budget);
  });
  check('Kaufliste: alle Artikel im Katalog und im Budget', !bad.length, bad.map((l: any) => l.id).join(' '));
  const l1 = levelById('L1');
  const r = kaufliste(l1, { bought: { notebook: 1, 'patch-cat6-3.0-grau': 1 } });
  check('Kaufliste: laengeres Kabel zaehlt, halber Kauf bleibt offen', r.find((x: any) => x.item === 'notebook').have === 1 && r.find((x: any) => /^patch/.test(x.item)).have === 1);
  check('Kaufliste: «Fertig aufgebaut» hat den Bauplan schon', kaufliste(levelById('L2'), { ready: true }).every((x: any) => x.have === x.need));
}

/** Fehlersuche ueben: derselbe Aufbau, dazu zufaellige Fehler - nie leer, nie schon behoben */
async function uebenGeht(lv: any, log: any[], min: number) {
  const bad: string[] = [], kinds = new Set<string>();
  for (let seed = 1; seed <= 10; seed++) {
    const { k } = await start((uebungLevel(lv) as any).scenario);
    await k.resume([...log, { action: 'puzzle', seed: seed * 104729 }]);
    const fs: any[] = k.puzzle?.faults ?? [], goal = k.goals().find((g: any) => g.id === 'fs');
    fs.forEach((f) => kinds.add(f.kind));
    if (fs.length < min || !goal || goal.done || fs.some((f) => puzzleFixed(k, f))) bad.push(`seed ${seed}: ${JSON.stringify(fs)}`);
  }
  check(`${lv.id}: Fehlersuche üben, immer mindestens ${min} offene Fehler`, kannUeben(lv) && !bad.length, `(${[...kinds].join(' ')}) ${bad.slice(0, 2).join(' | ')}`);
}

// --- Levels 1-6 nur mit der Kaufliste, Levels 1-5 mit den Befehlen der Anleitung ---
const NETZ: any = {
  L1: { kabel: [['nb1/01', 'nb2/01', 'patch-cat6-1.0-gelb']], ip: [['nb1', '192.168.1.10', ''], ['nb2', '192.168.1.11', '']] },
  L2: { kabel: [['sw1/07', 'pp1/07', 'patch-cat6-0.25-blau'], ['pp1/13', 'sw2/13', 'patch-cat6-0.5-blau'], ['sw1/24', 'sw2/24', 'patch-cat6-0.25-blau']], ip: [] },
  L3: { kabel: [['nb1/con', 'sw1/con', 'konsolkabel-usb-3.0'], ['nb1/01', 'sw1/03', 'patch-cat6-5.0-grau']], con: 'sw1', ip: [['nb1', '192.168.1.10', '']] },
  L4: { kabel: [['nb1/01', 'rt1/01', 'patch-cat6-5.0-grau'], ['nb2/01', 'rt1/02', 'patch-cat6-5.0-grau'], ['nb1/con', 'rt1/con', 'konsolkabel-usb-3.0']], con: 'rt1', ip: [['nb1', '192.168.10.10', '192.168.10.1'], ['nb2', '192.168.20.10', '192.168.20.1']] },
  L5: { kabel: [['nb1/01', 'fw1/02', 'patch-cat6-5.0-grau'], ['nb2/01', 'fw1/03', 'patch-cat6-5.0-grau'], ['nb1/con', 'fw1/con', 'konsolkabel-usb-3.0']], con: 'fw1', ip: [['nb1', '192.168.1.10', '192.168.1.1'], ['nb2', '192.168.2.10', '192.168.2.1']] },
};
for (const [id, n] of Object.entries(NETZ) as any) {
  const lv: any = levelById(id);
  const { k, st } = await start(lv.scenario);
  const bad: string[] = [], log: any[] = [];
  const send = async (i: any) => { log.push(i); const r: any = await k.send(i); if (r.type === 'reject') bad.push(`${i.action}: ${r.reason}`); return r; };
  check(`${id}: erster Hinweis nennt die Kaufliste`, /Kaufliste/.test(hinweise(lv, st(), { bought: k.bought })!.texte[0]));
  for (const r of kaufliste(lv)) await send({ action: 'buy', item: r.item, qty: r.need });
  for (const e of lv.bauplan.einbau) await send({ action: 'install', ...e });
  for (const d of st().devices.filter((x: any) => x.id.startsWith('nb'))) await send({ action: 'power', device: d.id, on: true });
  let s = 1;
  for (const d of st().devices.filter((x: any) => /^(sw|rt|fw)/.test(x.id))) await send({ action: 'link', from: `${d.id}/psu`, to: `pdu2/0${s++}`, cable: { item: 'strom-c13-2.0' } });
  for (const [from, to, item] of n.kabel) await send({ action: 'link', from, to, cable: { item } });
  for (const [device, ip, gateway] of n.ip) await send({ action: 'set_ip', device, ip, mask: '255.255.255.0', gateway });
  if (n.con) {
    const session = (await send({ action: 'console_open', device: n.con, from: 'nb1' })).session;
    for (const line of ANLEITUNG[id].schritte.flatMap((x: any) => x.cli ?? [])) {
      const o = await send({ action: 'console', session, line });
      if (o.lines?.some((t: string) => /^%|invalid|unknown/i.test(t))) bad.push(`${line} -> ${o.lines.join(' ')}`);
    }
  }
  for (const x of ANLEITUNG[id].schritte) for (const m of x.t.matchAll(/ping (\d+\.\d+\.\d+\.\d+)/g)) await send({ action: 'host_ping', device: 'nb1', target: m[1] });
  if (id === 'L5') await k.send({ action: 'host_ping', device: 'nb2', target: '192.168.1.10' });
  check(`${id}: mit Kaufliste und Anleitung alle Ziele`, !bad.length && k.goals().every((g: any) => g.done), `${bad.join(' | ')} ${JSON.stringify(k.goals().map((g: any) => g.done))}`);
  const steps = schrittStand(lv, { ...st(), goals: k.goals() });
  check(`${id}: alle Schritte abgehakt`, steps.every((x: boolean, i: number) => x || ANLEITUNG[id].schritte[i].extra), JSON.stringify(steps));
  await uebenGeht(lv, log, 1);
  check(`${id}: danach keine Hinweise mehr`, hinweise(lv, { ...st(), goals: k.goals() }) === null);
}

// --- Levels 6-11: gleicher Ablauf, Befehle je Geraet (dev) aus der Anleitung; was im Fenster geklickt wird, steht in NACH ---
const web = (d: string) => ({ action: 'server_web', device: d, enabled: true, file: { path: '/index.html', content: `<h1>${d}</h1>` } });
const ip = (device: string, a: string, gateway = '') => ({ action: 'set_ip', device, ip: a, mask: '255.255.255.0', gateway });
const http = (url: string) => ({ action: 'host_http', device: 'nb1', url });
const P5 = 'patch-cat6-5.0-grau', P2 = 'patch-cat6-2.0-gruen', P05 = 'patch-cat6-0.5-blau';
const MEHR: any = {
  L6: { kabel: [['sw1/07', 'pp1/07', 'patch-cat6-0.25-blau'], ['pp1/13', 'sw2/13', P05]], nach: [{ action: 'sfp_insert', port: 'sw1/25', item: 'sfp-1g-sx' }, { action: 'sfp_insert', port: 'sw2/25', item: 'sfp-1g-sx' },
    { action: 'link', from: 'sw1/25', to: 'sw2/25', cable: { item: 'lwl-om3-1.0' } }] },
  L7: { kabel: [['nb1/01', 'cs1/01', P5], ['nb2/01', 'cs1/02', P5]], vor: [ip('nb1', '192.168.10.10', '192.168.10.1'), ip('nb2', '192.168.20.10', '192.168.20.1')],
    nach: [{ action: 'host_ping', device: 'nb1', target: '192.168.20.10' }, { action: 'ssh', from: 'nb1', target: '192.168.10.1', user: 'admin', password: 'Geheim123' }] },
  L8: { kabel: [['srv1/01', 'sw1/01', P2], ['srv2/01', 'sw1/02', P2], ['srv3/01', 'sw1/03', P2], ['nb1/01', 'sw1/10', P5]],
    vor: [ip('srv1', '192.168.1.80'), ip('srv2', '192.168.1.81'), ip('srv3', '192.168.1.82'), ip('nb1', '192.168.1.10'), web('srv2'), web('srv3')],
    nach: [http('192.168.1.81'), http('192.168.1.82'), { action: 'server_lb', device: 'srv1', config: { port: 80, method: 'roundRobin', backends: [{ ip: '192.168.1.81' }, { ip: '192.168.1.82' }] } }, ...Array(4).fill(http('192.168.1.80'))] },
  L9: { kabel: [['nb1/01', 'sw1/10', P5], ['rt1/01', 'sw1/01', P05], ['rt2/01', 'sw1/02', P05], ['rt1/02', 'sw2/01', P05], ['rt2/02', 'sw2/02', P05], ['srv1/01', 'sw2/10', P2]],
    vor: [ip('nb1', '192.168.1.10', '192.168.1.1'), ip('srv1', '192.168.2.80', '192.168.2.1'), web('srv1')], nach: [http('192.168.2.80')] },
  L10: { kabel: [['nb1/01', 'sw1/10', P5], ['rt1/01', 'sw1/01', P05], ['srv1/01', 'sw1/02', P2]],
    vor: [ip('srv1', '192.168.1.80', '192.168.1.1'), ip('nb1', '192.168.1.10', '192.168.1.1'), web('srv1'), { action: 'host_protect', device: 'srv1', key: 'synCookies', on: true }, { action: 'host_protect', device: 'srv1', key: 'syslogServer', on: true }],
    nach: [http('192.168.1.80'), { action: 'ssh', from: 'nb1', target: '192.168.1.1', user: 'admin', password: 'Zug-nach-Sursee-17' }] },
  L11: { kabel: [['nb1/01', 'sw1/10', P5], ['rt1/01', 'sw1/01', P05], ['srv1/01', 'sw1/02', P2]], vor: [ip('srv1', '192.168.1.80', '192.168.1.1'), web('srv1')],
    nach: [{ action: 'set_ip', device: 'nb1', dhcp: true }, http('192.168.1.80'), { action: 'host_protect', device: 'nb1', key: 'arpGuard', on: true }] },
};
check('Anleitungen: Levels 1-11 ohne Luecke', Object.keys(ANLEITUNG).join() === [...Object.keys(NETZ), ...Object.keys(MEHR)].join(), Object.keys(ANLEITUNG).join(' '));
for (const [id, n] of Object.entries(MEHR) as any) {
  const lv: any = levelById(id);
  const { k, st } = await start(lv.scenario);
  const bad: string[] = [], log: any[] = [];
  const send = async (i: any) => { log.push(i); const r: any = await k.send(i); if (r.type === 'reject') bad.push(`${i.action}: ${r.reason}`); return r; };
  for (const r of kaufliste(lv)) await send({ action: 'buy', item: r.item, qty: r.need });
  for (const e of lv.bauplan.einbau) await send({ action: 'install', ...e });
  for (const d of st().devices.filter((x: any) => x.id.startsWith('nb'))) await send({ action: 'power', device: d.id, on: true });
  for (const d of st().devices.filter((x: any) => /^(sw|rt|fw|cs|srv|kvm)\d/.test(x.id))) {
    let r: any = null;
    for (let s = 1; s <= 24 && r?.type !== 'ack'; s++) if (!k.linkAt(`pdu2/${String(s).padStart(2, '0')}`)) { const i = { action: 'link', from: `${d.id}/psu`, to: `pdu2/${String(s).padStart(2, '0')}`, cable: { item: 'strom-c13-2.0' } }; r = await k.send(i); if (r.type === 'ack') log.push(i); }
    if (r?.type !== 'ack') bad.push(`Strom ${d.id}: ${r?.reason}`);
  }
  for (const [from, to, item] of n.kabel) await send({ action: 'link', from, to, cable: { item } });
  for (const i of n.vor ?? []) await send(i);
  for (const s of ANLEITUNG[id].schritte.filter((x: any) => x.cli)) {
    const r = await send({ action: 'console_open', device: s.dev, from: 'kvm1' });
    const mode = s.cli[0] === 'enable' || s.cli[0] === 'configure terminal' ? [] : ['enable', 'configure terminal'];
    if (s.cli[0] === 'configure terminal') await send({ action: 'console', session: r.session, line: 'enable' });
    for (const line of [...mode, ...s.cli]) {
      const o = await send({ action: 'console', session: r.session, line });
      if (o.lines?.some((t: string) => /^%|invalid|unknown/i.test(t))) bad.push(`${line} -> ${o.lines.join(' ')}`);
    }
  }
  for (const i of n.nach) await send(i);
  check(`${id}: mit Kaufliste und Anleitung alle Ziele`, !bad.length && k.goals().every((g: any) => g.done), `${bad.join(' | ')} ${JSON.stringify(k.goals().map((g: any) => g.done))}`);
  const steps = schrittStand(lv, { ...st(), goals: k.goals() });
  check(`${id}: alle Schritte abgehakt`, steps.every(Boolean), JSON.stringify(steps));
  await uebenGeht(lv, log, 2);
}
check('Üben: nicht im Betrieb, in L16 und im Verbund', !kannUeben(levelById('L12')) && !kannUeben(levelById('L16')) && !kannUeben(verbundLevel('V1', 1)) && !kannUeben(uebungLevel(levelById('L2'))));

// --- Geld-Taste ---
{
  const lv: any = levelById('L1');
  const { k, st } = await start(lv.scenario);
  const r: any = await k.send({ action: 'cash' });
  check('Geld: Budget steigt', r.type === 'ack' && st().budget === lv.scenario.budget + CASH_CHF, `(CHF ${st().budget})`);
  check('Geld: keine Abzeichen', awardsFor(k, { ms: 1000 }).length === 0);
  const sb = await start((levelById('SB') as any).scenario);
  check('Geld: in der Sandbox abgelehnt', ((await sb.k.send({ action: 'cash' })) as any).type === 'reject');
  // Server: cash wirkt nicht, das dritte Notebook ist dann zu teuer -> Ziele bleiben offen
  const intents = [{ action: 'cash' }, { action: 'buy', item: 'server-1u' }, { action: 'buy', item: 'notebook', qty: 2 }, { action: 'install', item: 'notebook', slot: 'slot_nb_1' }, { action: 'install', item: 'notebook', slot: 'slot_nb_2' },
    { action: 'cash' }, { action: 'cash' }, { action: 'cash' }, { action: 'buy', item: 'switch-24' }];
  const a: any = await replay({ level: 'L1', intents });
  check('Geld: der Server rechnet ohne', a.done === 0 && a.awards.every((x: string) => x !== 'fehlerfrei'), JSON.stringify(a));
}

// --- Web-Sperre, Ladeanzeige, Tasten ---
{
  const locked = LEVELS.filter((l: any) => versionBlock(l)).map((l: any) => l.id);
  check('Web: nur Levels mit Buero gesperrt', locked.join() === 'L28,L29,L30,L31,L32,L33,L34,L35,L39,L40,L43,L44,L49,SBB,DEMOB', locked.join(' '));
  let t = 0;
  const s = new Ladestand({ a: 8e6, b: 2e6 }, 4000, () => t);
  check('Laden: am Anfang keine Restzeit', s.view().rest === null && restText(null).startsWith('Restzeit'));
  t = 2000; s.progress('a', 4e6); s.progress('b', 1e6);
  check('Laden: Haelfte nach 2 s -> 2 s + Vorbereiten', Math.round(s.view().rest!) === 6000 && s.view().share === 0.425, JSON.stringify(s.view()));
  s.prepare(); t = 5000;
  check('Laden: Vorbereiten zaehlt herunter', s.view().phase === 'vorbereiten' && s.view().rest === 1000 && s.view().share < 1);
  t = 99_000;
  check('Laden: nie ueber 99 %', s.view().share === 0.99 && restText(0) === 'gleich fertig');
  const mem: any = { v: JSON.stringify({ keys: { jump: 'KeyF' } }), getItem() { return this.v; }, setItem(_: string, v: string) { this.v = v; } };
  const set = new Settings(mem);
  check('Tasten: eigene Belegung auf F bleibt, Anleitung weicht aus', set.keys.jump === 'KeyF' && set.keys.guide !== 'KeyF' && new Set(Object.values(set.keys)).size === ACTIONS.length, set.keys.guide);
}

// --- Verbundaufgaben: Modi ---
for (const t of TASKS as any[]) {
  const lv: any = verbundLevel(t.id, 3, 'fertig');
  const { k, st } = await start(lv.scenario);
  const want = Object.entries(t.aufbau).filter(([i]) => !/^sfp/.test(i)).reduce((n, [, q]: any) => n + q, 0);
  check(`${t.id} fertig aufgebaut: ${want} Teile stehen, Budget ohne deren Preis`, !k.startRejects && st().placed.filter((p: any) => p.item || p.ids).length >= want && lv.scenario.budget >= 0 && st().budget === lv.scenario.budget && !k.goals().some((g: any) => g.done && g.id !== 'nd'),
    `(${st().devices.map((d: any) => d.id).join(' ')}, CHF ${st().budget})`);
}
check('Modi: bauen ist unveraendert', JSON.stringify(verbundLevel('V2', 5)) === JSON.stringify(verbundLevel('V2', 5, 'bauen')) && MODI.length === 3 && taskGoals('V1', 'fehler').length === taskGoals('V1', 'bauen').length + 1);
const SOL = process.env.DC_LOESUNGEN || new URL('../../privat/loesungen.json', import.meta.url).pathname;
if (!existsSync(SOL)) console.log('SKIP Fehlersuche der Verbundaufgaben: privat/loesungen.json fehlt');
else {
  const { loesungIntents } = createLoesungen(JSON.parse(readFileSync(SOL, 'utf8')));
  for (const t of TASKS as any[]) {
    if (!loesungIntents(t.id, 3)) { console.log(`SKIP Fehlersuche ${t.id}: keine Musterloesung`); continue; }
    const kinds = new Set<string>();
    let few = 0, solvedAtStart = 0, notFixed = '';
    for (let seed = 1; seed <= 12; seed++) {
      const { k, st } = await start((verbundLevel(t.id, 3, 'fehler') as any).scenario);
      const log: any[] = [...loesungIntents(t.id, 3), { action: 'puzzle', seed: seed * 7919 }];
      await k.resume(log);
      const faults = k.puzzle.faults;
      faults.forEach((f: any) => kinds.add(f.kind));
      if (faults.length < 2) { few++; if (few === 1) console.log('    wenige:', JSON.stringify(faults), JSON.stringify(k.faultCandidates()), [...k.powered].join()); }
      if (k.goals().every((g: any) => g.done)) solvedAtStart++;
      const send = async (i: any) => { log.push(i); const r: any = await k.send(i); if (r.type === 'reject') notFixed += ` !${i.action}: ${r.reason}`; return r; };
      for (const f of [...faults].sort((a: any, b: any) => Number(b.kind === 'power') - Number(a.kind === 'power'))) { // Strom zuerst, sonst keine Konsole
        const x = f.t;
        if (f.kind === 'flag') { const l = k.links.find((y: any) => y.id === x.link); if (l) await send({ action: 'cable_label', port: l.a, text: `${l.a}-${l.b}`.toUpperCase().slice(0, 20) }); }
        if (f.kind === 'loop') await send({ action: 'unlink', port: x.a });
        if (f.kind === 'cable') { const l = k.links.find((y: any) => y.id === x.link); await send({ action: 'unlink', port: l.a }); await send({ action: 'buy', item: l.item }); await send({ action: 'link', from: l.a, to: l.b, cable: { item: l.item } }); }
        if (f.kind === 'power') { if (!(k.inventory['strom-c13-2.0'] > 0)) await send({ action: 'buy', item: 'strom-c13-2.0' }); for (let n = 1; n <= 24 && !k.powered.has(x.device); n++) { const i = { action: 'link', from: `${x.device}/psu`, to: `pdu2/${String(n).padStart(2, '0')}`, cable: { item: 'strom-c13-2.0' } }; if ((await k.send(i)).type === 'ack') log.push(i); } }
        if (f.kind === 'ip') { const d: any = await k.send({ action: 'device_info', device: x.device }); await send({ action: 'set_ip', device: x.device, ip: x.ip, mask: d.mask, gateway: d.gateway ?? '' }); }
        if (f.kind === 'shutdown') { const [dev, port] = x.port.split('/'); const iface = Number(port) > 24 ? `sfp${Number(port) - 24}` : `port${Number(port)}`; if (!(k.inventory['konsolkabel-usb-3.0'] > 0)) await send({ action: 'buy', item: 'konsolkabel-usb-3.0' }); await send({ action: 'link', from: 'nb1/con', to: `${dev}/con`, cable: { item: 'konsolkabel-usb-3.0' } });
          const session = (await send({ action: 'console_open', device: dev, from: 'nb1' })).session;
          for (const line of ['enable', 'configure terminal', `interface ${iface}`, 'no shutdown', 'end', 'write memory']) { const r = await send({ action: 'console', session, line }); if (r.lines?.some((l: string) => /invalid/i.test(l))) notFixed += ` ${line}: ${r.lines.join(' ')}`; }
          await send({ action: 'unlink', port: 'nb1/con' }); }
        if (!puzzleFixed(k, f)) notFixed += ` ${f.kind}:${JSON.stringify(x)}`;
      }
      if (!k.goals().every((g: any) => g.done || g.id === 'sh')) notFixed += ` [${seed}: offen ${k.goals().filter((g: any) => !g.done).map((g: any) => g.id)}]`;
      if (seed === 1) { const j: any = await judge({ task: t.id, seat: 3, modus: 'fehler', intents: log }); check(`${t.id} Fehlersuche: der Server kommt zum gleichen Urteil`, JSON.stringify(j.goals.map((g: any) => g.done)) === JSON.stringify(k.goals().map((g: any) => g.done)) && j.goals.some((g: any) => g.id === 'fs')); }
      void st;
    }
    check(`${t.id} Fehlersuche: mindestens 2 Fehler, nie schon geloest`, !few && !solvedAtStart, `(${[...kinds].join(' ')}; zu wenige: ${few}, geloest: ${solvedAtStart})`);
    // Auswahl der Lehrperson: nur die gewuenschten Arten, hoechstens so viele wie verlangt
    const wrong: string[] = [];
    const counts: string[] = [];
    for (const a of FEHLER_ARTEN) for (const anzahl of [1, 3, FEHLER_MAX]) {
      const { k } = await start((verbundLevel(t.id, 3, 'fehler', { anzahl, arten: [a.id] } as any) as any).scenario);
      await k.resume([...loesungIntents(t.id, 3), { action: 'puzzle', seed: anzahl * 31 }]);
      const fs = k.puzzle.faults;
      counts.push(`${a.id} ${fs.length}/${anzahl}`);
      if (!fs.length || fs.length > anzahl || fs.some((f: any) => puzzleFixed(k, f)) || (fs.length > 1 || t.id !== 'V1' ? fs.some((f: any) => !a.kinds.includes(f.kind)) : false)) wrong.push(`${a.id}/${anzahl}: ${fs.map((f: any) => f.kind).join()}`);
    }
    check(`${t.id} Fehlersuche: Anzahl und Arten wählbar`, !wrong.length, `(${counts.join(', ')}) ${wrong.join(' | ')}`);
    check(`${t.id} Fehlersuche: lösbar`, !notFixed, notFixed.slice(0, 500));
  }
}
console.log(ok ? 'ALLES OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
