// Plan v14 C1: Ticketsystem - Prioritaet, Kategorie, meldende Person, Uebernehmen, Notiz, Rueckfrage (kostet Praemie),
// Loesen nur durch den Kern, Ansichten/Filter (tickets.js ohne DOM) und Nachspielen auf dem Server.
import { readFileSync } from 'node:fs';
import { ASK_COST, EmbeddedKern, FAULTS, TICKET_NOTE_MAX } from '../src/embedded-kern.js';
import { reduceState } from '../src/kern.js';
import { LEVELS } from '../src/levels.js';
import { siteManifest } from '../src/site.js';
import { ticketCounts, ticketList } from '../src/tickets.js';
import { replay } from '../src/server-kern.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const kit = JSON.parse(readFileSync(new URL('../../assets/out/kit.kit.json', import.meta.url), 'utf8'));
const L29 = LEVELS.find((l: any) => l.id === 'L29')!;
const k: any = new EmbeddedKern({ manifest: siteManifest(), scenario: L29.scenario, kit });
let st: any = null;
k.onMessage((m: any) => { st = reduceState(st, m); });
const send = (i: any) => k.send(i) as Promise<any>;
await send({ action: 'hello' });
await Promise.resolve();

// --- Stoerung am Port von Platz B2 (Notebook im Dock) -> Buero-Ticket
let r = await send({ action: 'fault', kind: 'shutdown', target: 'sw1/03' });
const t0 = () => st.tickets.find((t: any) => t.id === r.ticket);
const id = r.ticket;
check('Stoerung -> Ticket', r.type === 'ack' && !!t0(), JSON.stringify(r));
check('Buero-Ticket: Kategorie Buero, P3, meldende Person mit Platz', t0().category === 'buero' && t0().prio === 3 && /\(Platz B\d\)$/.test(t0().reporter ?? ''), JSON.stringify([t0().category, t0().prio, t0().reporter]));
check('neu: nicht uebernommen, leerer Verlauf', t0().taken === false && t0().notes.length === 0 && t0().asks === 0);

// --- Uebernehmen, Notiz, Rueckfrage
r = await send({ action: 'ticket_take', ticket: id });
check('Uebernehmen', r.type === 'ack' && t0().taken && t0().notes[0].kind === 'take');
check('zweimal uebernehmen abgelehnt', (await send({ action: 'ticket_take', ticket: id })).type === 'reject');
check('leere Notiz abgelehnt', (await send({ action: 'ticket_note', ticket: id, text: '   ' })).type === 'reject');
r = await send({ action: 'ticket_note', ticket: id, text: `Port 3 an SW1 ist aus.\u0007${'x'.repeat(TICKET_NOTE_MAX)}` });
const n = t0().notes.at(-1);
check('Notiz gespeichert, Steuerzeichen weg, gekuerzt', r.type === 'ack' && n.kind === 'note' && !/[\u0000-\u001f]/.test(n.text) && n.text.length === TICKET_NOTE_MAX);
r = await send({ action: 'ticket_ask', ticket: id });
check('Rueckfrage: Antwort nennt Switch und Port', r.type === 'ack' && /SW1/.test(r.answer) && /Port 03/.test(r.answer) && t0().asks === 1, r.answer);
check('zweite Rueckfrage abgelehnt', (await send({ action: 'ticket_ask', ticket: id })).type === 'reject');
check('unbekanntes Ticket abgelehnt', (await send({ action: 'ticket_note', ticket: 'T99', text: 'x' })).type === 'reject');

// --- Loesen nur durch den Kern: Port wieder ein -> geloest, Praemie minus Rueckfrage
const s = await send({ action: 'console_open', device: 'sw1', from: 'kvm1' });
for (const line of ['enable', 'configure terminal', 'interface port3', 'no shutdown', 'end']) await send({ action: 'console', session: s.session, line });
const base = FAULTS.shutdown.bonus;
check('no shutdown -> geloest, Praemie minus Rueckfrage', t0().solved !== null && t0().bonus === base - ASK_COST, JSON.stringify([t0().solved, t0().bonus]));
check('geloestes Ticket: Notiz geht noch, Rueckfrage nicht', (await send({ action: 'ticket_note', ticket: id, text: 'Ursache: Port war administrativ aus.' })).type === 'ack'
  && (await send({ action: 'ticket_ask', ticket: id })).type === 'reject');

// --- Ansichten (ohne DOM)
const list = [
  { id: 'T1', name: 'Kabel', prio: 3, category: 'netz', opened: 1, solved: null, taken: false },
  { id: 'T2', name: 'Brand', prio: 1, category: 'sicherheit', opened: 4, solved: null, taken: false },
  { id: 'T3', name: 'Port', prio: 3, category: 'buero', reporter: 'Lea Brunner (Platz B1)', opened: 2, solved: null, taken: true },
  { id: 'T4', name: 'Strom', prio: 2, category: 'strom', opened: 0, solved: 3, taken: true },
];
check('Eingang: offen + nicht uebernommen, P1 zuerst', ticketList(list).map((t: any) => t.id).join() === 'T2,T1');
check('Meine / Erledigt', ticketList(list, { view: 'meine' }).map((t: any) => t.id).join() === 'T3' && ticketList(list, { view: 'erledigt' }).map((t: any) => t.id).join() === 'T4');
check('Filter Kategorie + Suche nach Person', ticketList(list, { view: 'alle', cat: 'buero' }).length === 1 && ticketList(list, { view: 'alle', q: 'brunner' })[0]?.id === 'T3');
check('Zaehler je Ansicht', JSON.stringify(ticketCounts(list)) === JSON.stringify({ eingang: 2, meine: 1, erledigt: 1, alle: 4 }));

// --- Nachspielen (Server): Ticket-Absichten sind gueltig und aendern das Ergebnis nicht
const intents = [{ action: 'fault', kind: 'shutdown', target: 'sw1/03' }, { action: 'ticket_take', ticket: 'T1' },
  { action: 'ticket_note', ticket: 'T1', text: 'geprueft' }, { action: 'ticket_ask', ticket: 'T1' }];
const rp = await replay({ level: 'L29', intents });
check('Nachspielen mit Ticket-Absichten', rp.total === 4 && rp.done === 0, JSON.stringify(rp));

console.log(ok ? 'check-tickets: alles OK' : 'check-tickets: FEHLER');
process.exit(ok ? 0 : 1);
