// Freie Dosen-Platzierung (2026-12-24): neue Doppeldose im Bruestungskanal planen, entfernen, beauftragen, setzen,
// anschliessen; Abstand, Raum ohne Kanal, Nummern, Offerte, Geraete im Kern, Nachspielen (Level 49).
import { readFileSync } from 'node:fs';
import { EmbeddedKern } from '../src/embedded-kern.js';
import { KATALOG } from '../src/levels.js';
import { PREISE, doseAnKanal, doseBuchsen, kanaele, neueDosenIds, offerte } from '../src/hausplan.js';
import { reduceState } from '../src/kern.js';
import { replay } from '../src/server-kern.js';
import { siteManifest } from '../src/site.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const manifest: any = siteManifest();

// --- reine Logik
const kanal = kanaele(manifest.slots, manifest.office.rooms);
const sides = (r: string) => kanal.filter((k: any) => k.room === r).length;
check('Kanalwaende aus den festen Dosen (B 3, S 3, K 2, C 2, L 2, E 1, D 1)', sides('B') === 3 && sides('S') === 3 && sides('K') === 2 && sides('C') === 2 && sides('L') === 2 && sides('E') === 1 && sides('D') === 1 && sides('G') === 0, kanal.length);
const l1 = doseAnKanal(kanal, 'B', 0.6, 6.0);
check('Einrasten: Klick im Raum -> naechste Kanalwand (Westwand B)', l1?.mitte[0] === 0.076 && l1.mitte[2] === 6 && l1.langs === 'z', JSON.stringify(l1?.mitte));
const b1 = doseBuchsen(l1);
check('Buchsen wie feste Dosen: entlang z ist a bei +2 cm', b1[0][2] === 6.02 && b1[1][2] === 5.98);
check('Raumende: nicht in die Ecke', doseAnKanal(kanal, 'B', 0.3, 9.9).mitte[2] <= 8.4 - 0.15);
check('Nummern je Raum fortlaufend', neueDosenIds('B', ['B-01', 'B-14', 'S-20']).join() === 'B-15,B-16');
check('Offerte: Doppeldose setzen', offerte([], 1).total === PREISE.anfahrt + PREISE.rahmen && offerte([{ ziel: 'B-15', m: 10 }], 1).total === PREISE.anfahrt + PREISE.rahmen + PREISE.dose + 10 * PREISE.meter + PREISE.messung);

// --- Kern
const RACK = [{ vorlage: 'kit_rack', slot: 'slot_rack_8' }, { vorlage: 'kit_patchpanel', rack: 'rack_8', u: 42 }, { vorlage: 'kit_switch', rack: 'rack_8', u: 41 },
  { vorlage: 'kit_desktop_pc', slot: 'slot_ws_B7' }];
const k: any = new EmbeddedKern({ manifest, kit, scenario: { id: 'h0', modus: 'sandbox', budget: 900, hardware_katalog: KATALOG, inventar: { 'patch-cat6-3.0-grau': 2 }, buero: true,
  elektriker: true, aufbau: RACK, kabel: [{ from: 'pp1/01', to: 'sw1/01' }], ziele: [] } });
await k.send({ action: 'hello' });
const h = () => k.state().haus;
const n0 = h().ziele.length;
let r: any = await k.send({ action: 'install_dose', room: 'G', x: 10, z: 1 });
check('Gang ohne Kanal -> abgelehnt', r.type === 'reject', r.reason);
r = await k.send({ action: 'install_dose', room: 'B', x: 2.55, z: 8.2 });
check('zu nah an B-07/B-08 -> abgelehnt', r.type === 'reject' && /B-0[78]/.test(r.reason), r.reason);
r = await k.send({ action: 'install_dose', room: 'B', x: 1.5, z: 8.0 });
check('Doppeldose an der Nordwand B: B-15/B-16', r.type === 'ack' && r.ids.join() === 'B-15,B-16', JSON.stringify(r.ids));
const f = h().neu[0];
check('Lage auf dem Kanal (z = 8.324), Blick in den Raum', f.mitte[2] === 8.324 && f.mitte[0] === 1.5 && Math.abs(f.yaw - Math.PI) < 1e-3 && f.status === 'plan', JSON.stringify(f.mitte));
check('neue Ziele im Plan (frei, neu)', h().ziele.length === n0 + 2 && h().ziele.find((z: any) => z.ziel === 'B-15')?.neu === 'B-15' && h().ziele.find((z: any) => z.ziel === 'B-15').status === 'frei');
r = await k.send({ action: 'install_dose', room: 'B', x: 1.55, z: 8.0 });
check('zweite Dose direkt daneben -> abgelehnt', r.type === 'reject', r.reason);
r = await k.send({ action: 'install_dose', room: 'K', x: -2.0, z: 0.5 });
check('Doppeldose im Besprechungsraum: K-07/K-08', r.type === 'ack' && r.ids.join() === 'K-07,K-08');
check('Offerte mit 2 Doppeldosen', h().offerte.total === PREISE.anfahrt + 2 * PREISE.rahmen, h().offerte.total);
r = await k.send({ action: 'install_dose_remove', dose: 'K-08' });
check('geplante Dose entfernen (auch per Buchse)', r.type === 'ack' && h().neu.length === 1 && !k.slots.has('outlet_K-07'));
r = await k.send({ action: 'install_plan', lines: [{ ziel: 'B-15', panel: 'pp1', port: 1 }] });
check('Leitung auf die neue Dose planen', r.type === 'ack' && h().entwurf.length === 1);
const b0 = k.budget;
r = await k.send({ action: 'install_order' });
check('Auftrag mit Doppeldose: Budget inkl. Rahmen', r.type === 'ack' && b0 - k.budget === r.chf && r.chf > PREISE.anfahrt + PREISE.rahmen + PREISE.dose && h().neu[0].status === 'bestellt', r.chf);
r = await k.send({ action: 'install_dose_remove', dose: 'B-15' });
check('bestellte Dose nicht entfernbar', r.type === 'reject');
r = await k.send({ action: 'install_plan', lines: [{ ziel: 'B-16', panel: 'pp1', port: 2 }] });
check('zweite Buchse erst nach dem Setzen planbar', r.type === 'reject', r.reason);
check('vor der Ausfuehrung kein Geraet', !k.placed.some((p: any) => p.slot === 'outlet_B-15'));
let full = 0;
k.onMessage?.((m: any) => { if (m.type === 'state') full++; });
r = await k.send({ action: 'install_done', order: 'A1' });
const wd = k.placed.find((p: any) => p.slot === 'outlet_B-15')?.ids[0];
check('Ausgefuehrt: Keystones gesetzt (Kern-Geraete), Dose gesetzt', r.type === 'ack' && !!wd && !!k.placed.find((p: any) => p.slot === 'outlet_B-16') && h().neu[0].status === 'gesetzt', wd);
await new Promise((res) => setTimeout(res, 0));
check('voller Zustand gesendet (Geraete neu)', full >= 1, full);
check('feste Leitung neue Dose -> PP1/01', k._trunkFar(`${wd}/01`) === 'pp1/01' && h().ziele.find((z: any) => z.ziel === 'B-15').status === 'verkabelt');
r = await k.send({ action: 'install_plan', lines: [{ ziel: 'B-16', panel: 'pp1', port: 2 }] });
check('jetzt B-16 planbar', r.type === 'ack');
r = await k.send({ action: 'link', from: 'pc1/01', to: `${wd}/01`, cable: { item: 'patch-cat6-3.0-grau' } });
const pl = k.links.find((l: any) => l.a === 'pc1/01' || l.b === 'pc1/01');
check('PC an der neuen Dose bis zum Switch durchverbunden', r.type === 'ack' && !!pl?.coreCable, r.reason ?? '');

// --- Spiel-Zustand: Deltas behalten den Hausplan (frueher fiel haus nach dem ersten Delta weg)
{
  const msgs: any[] = [];
  const z: any = new EmbeddedKern({ manifest, kit, scenario: { id: 'r', modus: 'sandbox', budget: 900, hardware_katalog: KATALOG, inventar: {}, buero: true, elektriker: true, aufbau: RACK, ziele: [] } });
  z.onMessage((m: any) => msgs.push(m));
  await z.send({ action: 'hello' });
  await new Promise((res) => setTimeout(res, 0));
  await z.send({ action: 'install_dose', room: 'E', x: 16, z: 3 });
  const st = msgs.reduce((acc: any, m: any) => reduceState(acc, m), null);
  check('reduceState: Hausplan bleibt nach Deltas, neue Dose drin', st?.haus?.neu?.[0]?.id === 'E-03', st?.haus?.neu?.length);
}

// --- Level 49 nachspielen
const log: any[] = [];
const L: any = new EmbeddedKern({ manifest, kit, scenario: (await import('../src/levels.js')).LEVELS.find((l: any) => l.id === 'L49').scenario });
await L.send({ action: 'hello' });
const send = async (i: any) => { const x: any = await L.send(i); if (x.type === 'ack') log.push(i); return x; };
r = await send({ action: 'install_dose', room: 'E', x: 16.0, z: 3.2 });
check('L49: Dose am Empfang = E-03/E-04', r.type === 'ack' && r.ids.join() === 'E-03,E-04', JSON.stringify(r.ids ?? r.reason));
await send({ action: 'install_plan', lines: [{ ziel: 'E-03', panel: 'pp1', port: 1 }, { ziel: 'E-04', panel: 'pp1', port: 2 }] });
r = await send({ action: 'install_order' });
check('L49: Budget reicht', r.type === 'ack', r.reason ?? r.chf);
await send({ action: 'install_done', order: 'A1' });
const a = L.state().haus.auftraege[0];
const mangel = a.protokoll.find((p: any) => !p.ok);
if (mangel) { await send({ action: 'install_claim', line: a.lines.find((l: any) => l.ziel === mangel.ziel)?.id ?? a.lines[0].id }); await send({ action: 'install_done', order: 'A2' }); }
r = await send({ action: 'install_accept', order: 'A1' });
check('L49: abgenommen', r.type === 'ack', r.reason ?? '');
check('L49: Ziel erfuellt', L.goals().every((g: any) => g.done));
const rp = await replay({ level: 'L49', intents: log });
check('L49: Nachspielen 1/1', rp.done === 1 && rp.total === 1, JSON.stringify(rp));
const rp0 = await replay({ level: 'L49', intents: log.filter((i) => i.action !== 'install_dose') });
check('L49: ohne neue Dose nicht erfuellt', rp0.done === 0, JSON.stringify(rp0));

console.log(ok ? 'ALLE OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
