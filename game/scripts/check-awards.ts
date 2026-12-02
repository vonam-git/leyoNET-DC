// Plan v8: Abzeichen, XP, Raenge - gegen den echten Kern (EmbeddedKern) und das Nachspiel auf dem Server.
// Start: npx tsx scripts/check-awards.ts
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { reduceState } from '../src/kern.js';
import { levelById } from '../src/levels.js';
import { replay } from '../src/server-kern.js';
import { BADGES, SPARE_CHF, awardsFor, levelXp, loopGuarded, mergeBadges, rankFor, unusedValue, verbundAwards, verbundXp, xpFrom } from '../src/awards.js';

let ok = true;
const check = (name: string, cond: boolean, extra = '') => { ok &&= cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const manifest = JSON.parse(readFileSync(new URL('../../assets/out/room_v3.manifest.json', import.meta.url), 'utf8'));
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));

// ---------- XP und Raenge ----------
check('XP: L1 = 100, L14 = 360, L4+ = 80, unbekannt 0', levelXp('L1') === 100 && levelXp('L14') === 360 && levelXp('L4+') === 80 && levelXp('SB') === 0 && levelXp('L99') === 0);
const res = { L1: { count: 3, badges: ['schnell', 'schnell', 'sauber', 'erfunden'] }, 'L2+': { count: 1 }, L3: { count: 0, badges: ['team'] } };
check('XP: abgeleitet (Wiederholen zaehlt nicht, doppelte/unbekannte Abzeichen nicht, count 0 nicht)', xpFrom(res) === 100 + 2 * 25 + 60, `(${xpFrom(res)})`);
check('Rang: 0 Patch-Azubi, 499 Patch-Azubi, 500 Kabel-Profi, 9999 RZ-Architekt', rankFor(0).name === 'Patch-Azubi' && rankFor(499).name === 'Patch-Azubi'
  && rankFor(500).name === 'Kabel-Profi' && rankFor(9999).name === 'RZ-Architekt' && rankFor(9999).next === null);
check('Rang: Fortschritt bis zum naechsten', Math.abs(rankFor(1000).progress - 0.5) < 1e-9, `(${rankFor(1000).progress})`);
check('Abzeichen zusammenfuehren: Reihenfolge wie BADGES, ohne Doppelte', JSON.stringify(mergeBadges(['team', 'sauber'], ['sauber', 'schnell'])) === JSON.stringify(['sauber', 'schnell', 'team']));
const maxXp = xpFrom(Object.fromEntries(['', '+'].flatMap((v) => Array.from({ length: 14 }, (_, i) => [`L${i + 1}${v}`, { count: 1, badges: BADGES.map((b) => b.id) }]))));
check('Raenge erreichbar: hoechster Rang unter dem Maximum', maxXp > 5000, `(max ${maxXp} XP)`);

// ---------- echter Kern: L1 ----------
async function l1({ extraBuy = false, spare = 0, wrong = false, trip = 'watch' as 'watch' | 'none' | 'off' | 'fine' } = {}) {
  const lv: any = levelById('L1');
  const k: any = new EmbeddedKern({ manifest, scenario: lv.scenario, kit });
  let st: any = null;
  k.onMessage((m: any) => { st = reduceState(st, m); });
  const log: any[] = [];
  const send = (i: any) => { if (i.action !== 'hello') log.push(structuredClone(i)); return k.send(i); };
  await send({ action: 'hello' });
  if (trip !== 'none') await send({ action: 'trip', links: [], watch: true });
  for (const [it, qty] of Object.entries(lv.bauplan.kaufen)) await send({ action: 'buy', item: it, qty });
  await send({ action: 'buy', item: 'patch-cat6-1.0-gelb', qty: 1 + spare });
  if (extraBuy) await send({ action: 'buy', item: 'notebook', qty: 1 }); // dritter Notebook, nie eingebaut - Budget reicht nicht -> abgelehnt
  if (extraBuy) await send({ action: 'buy', item: 'patch-cat6-3.0-grau', qty: 3 });
  for (const e of lv.bauplan.einbau) await send({ action: 'install', ...e });
  if (wrong) await send({ action: 'link', from: 'nb1/01', to: 'nb1/01', cable: { item: 'patch-cat6-1.0-gelb' } }); // gleicher Port
  const c = lv.scenario.hardware_katalog.find((x: any) => x.item === 'patch-cat6-1.0-gelb');
  await send({ action: 'link', from: 'nb1/01', to: 'nb2/01', cable: { item: c.item, length: c.laenge, color: c.farbe } });
  if (trip === 'off') await send({ action: 'trip', links: [], watch: false });
  if (trip === 'fine') await send({ action: 'trip', links: [st.links.at(-1).id], watch: true });
  return { k, st: () => st, log };
}
{
  const { k, log } = await l1();
  const a = awardsFor(k, { level: 'L1', ms: 5 * 60e3 });
  check('L1 sauber gebaut: sauber, sparfuchs, fehlerfrei, schnell', JSON.stringify(a) === JSON.stringify(['sauber', 'sparfuchs', 'fehlerfrei', 'schnell']), JSON.stringify(a));
  check('L1: aus Spielstand fortgesetzt -> nicht «schnell»; Team -> «team»', !awardsFor(k, { level: 'L1', ms: 1000, resumed: true }).includes('schnell')
    && awardsFor(k, { level: 'L1', ms: 11 * 60e3, team: true }).includes('team') && !awardsFor(k, { level: 'L1', ms: 11 * 60e3 }).includes('schnell'));
  const r = await replay({ level: 'L1', intents: JSON.parse(JSON.stringify(log)), ms: 5 * 60e3 });
  check('Server-Nachspiel: dieselben Abzeichen', JSON.stringify(r.awards) === JSON.stringify(a), JSON.stringify(r.awards));
  check('L1: ein Kabel gekauft und gesteckt -> nichts Unbenutztes', unusedValue(k) === 0, `(CHF ${unusedValue(k)})`);
  const spare = (await l1({ spare: 2 })).k;
  check(`Sparfuchs: 2 Reservekabel (CHF ${unusedValue(spare)}) <= ${SPARE_CHF} -> ja`, awardsFor(spare, { level: 'L1' }).includes('sparfuchs'));
}
{
  const { k } = await l1({ extraBuy: true, wrong: true, trip: 'none' });
  const a = awardsFor(k, { level: 'L1', ms: 5 * 60e3 });
  check('L1 mit 3 unbenutzten 3-m-Kabeln, Fehlgriffen, ohne Stolperfalle: nur «schnell»', JSON.stringify(a) === JSON.stringify(['schnell']),
    `${JSON.stringify(a)} (unbenutzt CHF ${unusedValue(k)}, Fehlgriffe ${k.rejects})`);
}
{
  const off = awardsFor((await l1({ trip: 'off' })).k, { level: 'L1' });
  const fine = awardsFor((await l1({ trip: 'fine' })).k, { level: 'L1' });
  check('Stolperfalle ausgeschaltet oder Busse -> nicht «sauber»', !off.includes('sauber') && !fine.includes('sauber'), JSON.stringify([off, fine]));
  check('Stolperfalle: automatische Meldung zaehlt nicht als Fehlgriff', fine.includes('fehlerfrei'));
}
// ---------- Loop-Killer: Schleife zwischen Switches ----------
{
  const sw = (id: string, stp = false, mode?: string) => ({ id, type: 'switch', stp, ...(mode ? { stpMode: mode } : {}) });
  const cab = (a: string, b: string) => ({ id: `${a}-${b}`, a: { device: a }, b: { device: b } });
  const T = (devices: any[], cables: any[]) => ({ devices: [...devices, { id: 'pc1', type: 'pc' }], cables });
  check('Loop: Kette ohne Schleife -> null', loopGuarded(T([sw('s1'), sw('s2'), sw('s3')], [cab('s1', 's2'), cab('s2', 's3'), cab('s3', 'pc1'), cab('s1', 'pc1')])) === null);
  check('Loop: Ring ohne STP -> false', loopGuarded(T([sw('s1'), sw('s2'), sw('s3')], [cab('s1', 's2'), cab('s2', 's3'), cab('s3', 's1')])) === false);
  check('Loop: Ring mit klassischem STP -> false', loopGuarded(T([sw('s1', true), sw('s2', true), sw('s3', true)], [cab('s1', 's2'), cab('s2', 's3'), cab('s3', 's1')])) === false);
  check('Loop: doppelte Verbindung mit RSTP -> true', loopGuarded(T([sw('s1', true, 'rstp'), sw('s2', true, 'rstp')], [cab('s1', 's2'), cab('s2', 's1')])) === true);
  check('Loop: ein Switch im Ring ohne RSTP -> false', loopGuarded(T([sw('s1', true, 'rstp'), sw('s2', true, 'rstp'), sw('s3', true)], [cab('s1', 's2'), cab('s2', 's3'), cab('s3', 's1')])) === false);
}
// ---------- Verbundaufgaben (Plan v9) ----------
{
  const a1 = verbundAwards(undefined, { passed: true, ms: 25 * 60e3, dauer: 30 });
  check('Verbund: erste Abnahme bestanden, in 25 von 30 min -> beide Abzeichen', JSON.stringify(a1) === JSON.stringify({ badges: ['erstabnahme', 'imzeitplan'], ever: true }), JSON.stringify(a1));
  const fail = verbundAwards(undefined, { passed: false, ms: 10e3, dauer: 30 });
  const late = verbundAwards(fail, { passed: true, ms: 40 * 60e3, dauer: 30 });
  check('Verbund: erst gescheitert, dann zu spaet bestanden -> keine Abzeichen, aber bestanden', fail.ever === false && late.ever === true && late.badges.length === 0, JSON.stringify([fail, late]));
  const again = verbundAwards({ passed: true, ever: true, badges: ['erstabnahme'] }, { passed: false, ms: 1, dauer: 30 });
  check('Verbund: spaetere Abnahme scheitert -> bleibt bestanden, Abzeichen bleiben', again.ever && JSON.stringify(again.badges) === JSON.stringify(['erstabnahme']), JSON.stringify(again));
  const xp = verbundXp({ V1: { passed: true, sterne: 1, badges: ['erstabnahme', 'imzeitplan'] }, V3: { passed: false, ever: true, sterne: 3, badges: [] }, V5: { passed: false, sterne: 5 } });
  check('Verbund-XP: 150 je Stern + 25 je Abzeichen, nicht bestandene 0', xp === 150 + 50 + 450, `(${xp})`);
}
process.exit(ok ? 0 : 1);
