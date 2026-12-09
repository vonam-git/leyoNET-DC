// Plan v14 C3b: Hausinstallationsplan - Plan -> Offerte -> Auftrag -> Ausfuehrung -> Messprotokoll -> Reklamation -> Abnahme.
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { KATALOG, LEVELS } from '../src/levels.js';
import { MAX_LWL, MAX_M, PREISE, hash01, messung, offerte, rollFault, routeLength, steigZiel } from '../src/hausplan.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const manifest = siteManifest();

// --- reine Logik
check('Trassenlaenge: hoch, rechtwinklig, runter, Reserve', routeLength([0, 0.85, 0], [3, 1.5, 4]) === Math.ceil(3 + 4 + 2.05 + 1.4 + 3));
const of = offerte([{ ziel: 'C-01', m: 20 }, { ziel: 'AP-C', m: 30 }]);
check('Offerte: Anfahrt + Dose + AP + Kabel + Messung', of.total === PREISE.anfahrt + PREISE.dose + PREISE.ap + 50 * PREISE.meter + 2 * PREISE.messung, of.total);
check('hash01 deterministisch', hash01('abc') === hash01('abc') && hash01('abc') !== hash01('abd'));
const mock = [{ id: 'A1-1', ziel: 'C-01' }, { id: 'A1-2', ziel: 'C-02' }];
check('rollFault: nie bei einer Leitung', rollFault('x', [mock[0]]) === null);

// --- Szenario: Rack mit Gebaeude-Panel (noch leer), Switch, PC im Grossraumbuero 2 an C-01 (Dose noch nicht verkabelt)
const RACK = [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42 }, { vorlage: 'kit_switch', rack: 'rack_8', u: 41 },
  { vorlage: 'kit_desktop_pc', slot: 'slot_ws_B7' }];
const KABEL = [{ from: 'pc1/01', to: 'wd29/01' }, { from: 'pp1/01', to: 'sw1/01' }, { from: 'pp1/02', to: 'sw1/02' }];
const LINES = [{ ziel: 'C-01', panel: 'pp1', port: 1 }, { ziel: 'C-02', panel: 'pp1', port: 2 }, { ziel: 'AP-C', panel: 'pp1', port: 3 }];
const make = async (id: string, extra: any = {}) => {
  const k: any = new EmbeddedKern({ manifest, kit, scenario: { id, modus: 'sandbox', budget: 500, hardware_katalog: KATALOG, inventar: {}, buero: true,
    elektriker: true, aufbau: RACK, kabel: KABEL, ziele: [], ...extra } });
  await k.send({ action: 'hello' });
  return k;
};
// Szenario-IDs suchen, bei denen der Elektriker keinen / einen bestimmten Fehler macht (deterministisch)
const lineMock = LINES.map((l, i) => ({ id: `A1-${i + 1}`, ziel: l.ziel }));
const idFor = (want: string | null) => {
  for (let i = 0; i < 500; i++) { const f = rollFault(`h${i}:A1`, lineMock); if ((f?.kind ?? null) === want) return `h${i}`; }
  throw new Error(`keine Szenario-ID fuer ${want}`);
};
const pc1 = (k: any) => k.links.find((l: any) => l.a === 'pc1/01' || l.b === 'pc1/01');

{
  const k = await make(idFor(null));
  const h = () => k.state().haus;
  check('Zustand: Hausplan erlaubt, 48 Dosen + 11 AP-Punkte, Panel PP1', h().erlaubt && h().ziele.length === 59 && h().panels[0]?.id === 'pp1', h().ziele.length);
  check('Dose C-01 frei, PC daran ohne Verbindung', h().ziele.find((z: any) => z.ziel === 'C-01').status === 'frei' && !pc1(k).coreCable);
  let r: any = await k.send({ action: 'install_plan', lines: [...LINES, { ziel: 'C-03', panel: 'pp1', port: 1 }] });
  check('Plan: Port doppelt -> abgelehnt', r.type === 'reject', r.reason);
  r = await k.send({ action: 'install_plan', lines: [{ ziel: 'X-99', panel: 'pp1', port: 4 }] });
  check('Plan: unbekannte Dose -> abgelehnt', r.type === 'reject', r.reason);
  r = await k.send({ action: 'install_plan', lines: LINES });
  const e = h().entwurf;
  check('Plan gespeichert, Laengen berechnet (< 90 m)', r.type === 'ack' && e.length === 3 && e.every((l: any) => l.m > 5 && l.m <= MAX_M), e.map((l: any) => l.m).join(' '));
  check('Offerte im Zustand', h().offerte.total > 200 && h().offerte.total < 500, h().offerte.total);
  const budget0 = k.budget;
  r = await k.send({ action: 'install_order' });
  check('Auftrag: Budget belastet, Status bestellt', r.type === 'ack' && k.budget === +(budget0 - r.chf).toFixed(2) && h().ziele.find((z: any) => z.ziel === 'C-01').status === 'bestellt', `${budget0} -> ${k.budget}`);
  r = await k.send({ action: 'install_plan', lines: [{ ziel: 'C-01', panel: 'pp1', port: 5 }] });
  check('bestellte Dose nicht nochmals planbar', r.type === 'reject', r.reason);
  r = await k.send({ action: 'install_done', order: 'A1' });
  check('Ausgefuehrt: C-01 verkabelt, feste Leitung wd29 <-> PP1/01', r.type === 'ack' && k._trunkFar('wd29/01') === 'pp1/01' && h().ziele.find((z: any) => z.ziel === 'C-01').status === 'verkabelt');
  check('PC an C-01 jetzt durchverbunden (bis SW1)', !!pc1(k).coreCable);
  check('AP-Montagepunkt C bereit (PP1/03)', h().ap.C?.port === 3);
  const prot = h().auftraege[0].protokoll;
  check('Messprotokoll: 3 Leitungen, alle ok', prot.length === 3 && prot.every((x: any) => x.ok));
  r = await k.send({ action: 'install_claim', line: 'A1-2' });
  await k.send({ action: 'install_done', order: r.order });
  const rk = h().auftraege.find((a: any) => a.id === r.order);
  check('Reklamation ohne Fehler: Anfahrt verrechnet', rk.status === 'erledigt' && /in Ordnung/.test(rk.befund) && rk.chf === PREISE.anfahrt, rk.befund);
  r = await k.send({ action: 'install_accept', order: 'A1' });
  check('Abnahme', r.type === 'ack' && h().auftraege[0].status === 'abgenommen');
  r = await k.send({ action: 'install_claim', line: 'A1-1' });
  check('nach der Abnahme keine Reklamation mehr', r.type === 'reject', r.reason);
}
{
  const k = await make(idFor('etikett'));
  await k.send({ action: 'install_plan', lines: LINES });
  await k.send({ action: 'install_order' });
  await k.send({ action: 'install_done', order: 'A1' });
  const a = k.state().haus.auftraege[0];
  check('Etiketten vertauscht: Messprotokoll sagt trotzdem ok', a.protokoll.every((x: any) => x.ok));
  const swapped = k._trunkFar('wd29/01') === 'pp1/02' && k._trunkFar('wd30/01') === 'pp1/01';
  check('... aber C-01 landet auf PP1/02 und C-02 auf PP1/01', swapped, k._trunkFar('wd29/01'));
  const r: any = await k.send({ action: 'install_claim', line: 'A1-1', text: 'C-01 kommt auf Port 2 an' });
  await k.send({ action: 'install_done', order: r.order });
  check('Reklamation: Elektriker tauscht zurueck, PC wieder verbunden', k._trunkFar('wd29/01') === 'pp1/01' && k._trunkFar('wd30/01') === 'pp1/02' && !!pc1(k).coreCable);
}
{
  const k = await make(idFor('durchgang'));
  await k.send({ action: 'install_plan', lines: LINES });
  await k.send({ action: 'install_order' });
  await k.send({ action: 'install_done', order: 'A1' });
  const a = k.state().haus.auftraege[0];
  const bad = a.protokoll.find((x: any) => !x.ok);
  check('Leitung ohne Durchgang: Messprotokoll zeigt sie', !!bad && !bad.durchgang, bad?.ziel);
  let r: any = await k.send({ action: 'install_accept', order: 'A1' });
  check('Abnahme mit Maengeln im Protokoll abgelehnt', r.type === 'reject', r.reason);
  r = await k.send({ action: 'install_claim', line: bad.id });
  r = await k.send({ action: 'install_accept', order: 'A1' });
  check('Abnahme waehrend offener Reklamation abgelehnt', r.type === 'reject', r.reason);
  await k.send({ action: 'install_done', order: 'A2' });
  r = await k.send({ action: 'install_accept', order: 'A1' });
  check('nach der Reklamation alle Ziele verkabelt, Abnahme ok', r.type === 'ack' && k.state().haus.ziele.filter((z: any) => ['C-01', 'C-02', 'AP-C'].includes(z.ziel)).every((z: any) => z.status === 'verkabelt'));
}
{
  const k = await make('budget', { budget: 50 });
  await k.send({ action: 'install_plan', lines: LINES });
  const r: any = await k.send({ action: 'install_order' });
  check('Budget reicht nicht -> abgelehnt', r.type === 'reject' && r.code === 'budget', r.reason);
}
{
  const L28 = LEVELS.find((l: any) => l.id === 'L28')!;
  const k: any = new EmbeddedKern({ manifest, kit, scenario: L28.scenario });
  await k.send({ action: 'hello' });
  const r: any = await k.send({ action: 'install_plan', lines: [] });
  check('Level mit vorgegebener Verkabelung: Plan nur lesbar', r.type === 'reject' && !k.state().haus.erlaubt && k.state().haus.ziele.find((z: any) => z.ziel === 'B-01').status === 'verkabelt', r.reason);
}
{
  const SB = LEVELS.find((l: any) => l.id === 'SBB');
  check('Sandbox Büro mit Elektriker vorhanden', !!SB?.scenario.elektriker && SB.scenario.buero && SB.scenario.budget === null);
}
// --- Glasfaser-Steigleitung: LWL-Panel im Server-Rack <-> LWL-Panel im Wandschrank, Uplink per SFP ueber die feste Leitung
{
  const of2 = offerte([{ ziel: 'LWL-PP2-PP3', panel: 'pp2', panel2: 'pp3', fasern: 4, m: 30 }]);
  check('Offerte Steigleitung: Glasfaser, Spleisse beidseitig, OTDR', of2.total === PREISE.anfahrt + 30 * PREISE.lwlMeter + 8 * PREISE.spleiss + 4 * PREISE.otdr, of2.total);
  check('Messung: Steigleitung bis 300 m', messung({ id: 'x', ziel: 'LWL-A-B', m: 120 }).ok && !messung({ id: 'x', ziel: 'C-01', m: 120 }).ok && MAX_LWL === 300);
  const k: any = await make('steig', { budget: 5000, inventar: { 'sfp-1g-sx': 2 },
    aufbau: [...RACK, { vorlage: 'kit_lwlpanel', rack: 'rack_8', u: 39 },
      { vorlage: 'kit_lwlpanel', rack: 'wallrack_1', u: 12 }, { vorlage: 'kit_poeswitch', rack: 'wallrack_1', u: 10, item: 'poe-switch-24' }] });
  const ids = k.placed.filter((p: any) => p.vorlage === 'kit_lwlpanel').map((p: any) => p.ids[0]);
  check('zwei LWL-Panels als Patchpanels (pp)', ids.length === 2 && ids.every((x: string) => /^pp\d/.test(x)), ids.join(' '));
  const [a, b] = ids;
  const sw2 = k.placed.find((p: any) => p.vorlage === 'kit_poeswitch').ids[0];
  let r = await k.send({ action: 'install_plan', lines: [{ ziel: 'C-01', panel: a, port: 1 }] });
  check('Dose auf LWL-Panel abgelehnt', r.type === 'reject' && /LWL-Panel/.test(r.reason), r.reason);
  r = await k.send({ action: 'install_plan', lines: [{ typ: 'steig', panel: a, panel2: 'pp1', fasern: 4 }] });
  check('Steigleitung nur zwischen LWL-Panels', r.type === 'reject', r.reason);
  r = await k.send({ action: 'install_plan', lines: [{ typ: 'steig', panel: a, panel2: b, fasern: 4 }] });
  const h = k._hausState();
  check('Steigleitung geplant mit Laenge und Offerte', r.type === 'ack' && h.entwurf[0].ziel === steigZiel(a, b) && h.entwurf[0].m > 5 && h.offerte.total > 300, JSON.stringify(h.entwurf[0]));
  r = await k.send({ action: 'install_order' });
  await k.send({ action: 'install_done', order: r.order });
  const st = k._hausState();
  const p = st.auftraege[0].protokoll?.[0];
  check('Messprotokoll der Steigleitung', p?.panel2 === b && p.fasern === 4, JSON.stringify(p));
  if (p?.durchgang) {
    r = await k.send({ action: 'install_accept', order: st.auftraege[0].id });
    check('abgenommen', r.type === 'ack', r.reason);
  }
  check('Ports 1-4 beider Panels belegt', [1, 2, 3, 4].every((n) => st.panels.find((x: any) => x.id === a).belegt[n] && st.panels.find((x: any) => x.id === b).belegt[n]));
  // Uplink: SW1 SFP 25 -> LWL A/01 ... LWL B/01 -> SW2 SFP 25
  await k.send({ action: 'sfp_insert', port: 'sw1/25', item: 'sfp-1g-sx' });
  await k.send({ action: 'sfp_insert', port: `${sw2}/25`, item: 'sfp-1g-sx' });
  const fib = { item: 'lwl-om3-1.0', length: 1, color: '#2fc7c9' };
  const l1 = await k.send({ action: 'link', from: 'sw1/25', to: `${a}/01`, cable: fib });
  const l2 = await k.send({ action: 'link', from: `${sw2}/25`, to: `${b}/01`, cable: fib });
  check('Glasfaser-Patchkabel an den LWL-Panels', l1.type === 'ack' && l2.type === 'ack', `${l1.reason ?? ''} ${l2.reason ?? ''}`);
  const cu = await k.send({ action: 'link', from: 'sw1/05', to: `${a}/02`, cable: { item: 'patch-cat6-1.0-gelb', length: 1, color: '#ff0' } });
  check('Kupfer-Patchkabel passt nicht ans LWL-Panel', cu.type === 'reject', cu.reason);
  const c = k.t.cables.find((x: any) => x.medium === 'fiber');
  const durch = !!p?.durchgang;
  check(durch ? 'Glasfaser-Link SW1 <-> Wandschrank-Switch ueber die Steigleitung' : 'Steigleitung ohne Durchgang: kein Link', durch ? !!c : !c, JSON.stringify(c ?? null));
}
process.exit(ok ? 0 : 1);
