// Plan v14 C1: Ticketsystem als eigene Oberflaeche (Eingang, Meine, Erledigt, Alle; Detail mit Verlauf, Notiz, Rueckfrage).
// Geloest wird ein Ticket nur durch den Kern (Ursache behoben) - hier gibt es bewusst keinen «Schliessen»-Knopf.
import { el } from './dom.js';
import { ASK_COST, TICKET_NOTE_MAX } from './embedded-kern.js';

export const CATEGORIES = { netz: 'Netz', dienste: 'Dienste', strom: 'Strom', kuehlung: 'Kühlung', sicherheit: 'Sicherheit',
  hardware: 'Hardware', change: 'Change', buero: 'Büro' };
export const PRIO_TEXT = { 1: 'P1 sofort', 2: 'P2 hoch', 3: 'P3 normal', 4: 'P4 geplant' };
const VIEWS = { eingang: 'Eingang', meine: 'Meine', erledigt: 'Erledigt', alle: 'Alle' };

/** Tickets einer Ansicht, gefiltert und sortiert (offen: Prioritaet, dann aelteste zuerst; erledigt: neueste zuerst). Ohne DOM. */
export function ticketList(tickets, { view = 'eingang', cat = '', q = '' } = {}) {
  const needle = q.trim().toLowerCase();
  const keep = (t) => (view === 'eingang' ? t.solved === null && !t.taken
    : view === 'meine' ? t.solved === null && t.taken
      : view === 'erledigt' ? t.solved !== null : true)
    && (!cat || (t.category ?? 'netz') === cat)
    && (!needle || [t.id, t.name, t.text, t.reporter, t.target].some((x) => String(x ?? '').toLowerCase().includes(needle)));
  const open = (t) => (t.solved === null ? 0 : 1);
  return tickets.filter(keep).sort((a, b) => open(a) - open(b)
    || (a.solved === null ? (a.prio ?? 3) - (b.prio ?? 3) || a.opened - b.opened : b.solved - a.solved)
    || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
}

/** Zaehler je Ansicht (fuer die Knoepfe) */
export function ticketCounts(tickets) {
  return Object.fromEntries(Object.keys(VIEWS).map((v) => [v, ticketList(tickets, { view: v }).length]));
}

/**
 * Ticketsystem-Ansicht. state(): Kern-Zustand; send(intent) -> Promise<Antwort>; flash(text, ms, kind).
 * Rueckgabe: Element mit render() (wird bei jeder Kern-Aenderung aufgerufen; Entwurf und Auswahl bleiben erhalten).
 */
export function ticketView({ state, send, flash }) {
  const ui = { view: 'eingang', cat: '', q: '', sel: null, draft: '' };
  const box = el('div', { class: 'ui-form wide tix' });
  const search = el('input', { type: 'search', placeholder: 'Suchen (Nummer, Name, Gerät)', oninput: () => { ui.q = search.value; box.render(); } });
  const cat = el('select', { onchange: () => { ui.cat = cat.value; box.render(); } },
    el('option', { value: '' }, 'Alle Kategorien'), ...Object.entries(CATEGORIES).map(([k, v]) => el('option', { value: k }, v)));
  const views = el('div', { class: 'tix-views' });
  const list = el('div', { class: 'tix-list', role: 'listbox', 'aria-label': 'Tickets' });
  const detail = el('div', { class: 'tix-detail' });
  const note = el('textarea', { rows: 3, maxlength: TICKET_NOTE_MAX, placeholder: 'Notiz / Lösungsweg: Was hast du geprüft, was war die Ursache?', oninput: () => { ui.draft = note.value; } });
  box.append(el('div', { class: 'tix-bar' }, views, el('span', { class: 'sp' }), cat, search), el('div', { class: 'tix-main' }, list, detail));

  const act = async (intent, ok) => {
    const r = await send(intent);
    if (r?.type === 'reject') { flash(r.reason, 3000, 'err'); return null; }
    if (ok) flash(ok, 2400, 'ok');
    return r;
  };
  const age = (t, b) => (t.solved !== null ? `gelöst · +CHF ${t.bonus}` : b ? `offen seit ${Math.max(0, b.ticks - t.opened)} Takten` : 'offen');
  const prio = (t) => el('span', { class: `prio p${t.prio ?? 3}`, title: PRIO_TEXT[t.prio ?? 3] }, `P${t.prio ?? 3}`);

  const renderDetail = (t, st) => {
    if (!t) {
      detail.replaceChildren(el('div', { class: 'lead' }, (st.tickets ?? []).length
        ? 'Ticket links auswählen. Ursache finden und beheben – das Ticket schliesst sich, sobald es wieder funktioniert. Schneller gelöst = mehr Prämie.'
        : 'Noch keine Tickets. Störungen und Meldungen der Mitarbeitenden erscheinen hier.'));
      return;
    }
    const open = t.solved === null;
    const meta = [['Priorität', PRIO_TEXT[t.prio ?? 3]], ['Kategorie', CATEGORIES[t.category] ?? '–'], ['Gemeldet von', t.reporter ?? 'Monitoring'],
      ['Gerät', String(t.target ?? '–').toUpperCase()], ['Status', open ? (t.taken ? 'in Arbeit' : 'neu') : `gelöst${t.how ? ` (${t.how})` : ''}`],
      ['Zeit', age(t, st.betrieb)]];
    const log = (t.notes ?? []).map((n) => el('li', { class: `n-${n.kind}` }, el('small', {}, `Takt ${n.at} · ${n.kind === 'take' ? 'Übernommen' : n.kind === 'answer' ? 'Antwort auf Rückfrage' : 'Notiz'}`),
      n.kind === 'take' ? '' : el('div', {}, n.text)));
    const buttons = [];
    if (open && !t.taken) buttons.push(el('button', { class: 'primary', onclick: () => act({ action: 'ticket_take', ticket: t.id }, `${t.id} übernommen`) }, 'Übernehmen'));
    if (open && !(t.asks > 0)) {
      buttons.push(el('button', { title: `Die meldende Person bzw. das Monitoring gibt einen Hinweis. Kostet CHF ${ASK_COST} von der Prämie.`,
        onclick: () => act({ action: 'ticket_ask', ticket: t.id }) }, `Rückfrage stellen (−CHF ${ASK_COST})`));
    }
    note.value = ui.draft;
    const save = el('button', { onclick: async () => {
      if (await act({ action: 'ticket_note', ticket: t.id, text: note.value }, 'Notiz gespeichert')) { ui.draft = ''; note.value = ''; }
    } }, 'Notiz speichern');
    detail.replaceChildren(
      el('div', { class: 'tix-h' }, prio(t), el('b', {}, `${t.id} · ${t.name}`)),
      el('p', { class: 'tix-text' }, t.text ?? ''),
      el('dl', { class: 'tix-meta' }, ...meta.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
      buttons.length ? el('div', { class: 'row' }, ...buttons) : '',
      el('h4', {}, 'Verlauf'),
      log.length ? el('ol', { class: 'tix-log' }, ...log) : el('div', { class: 'lead' }, 'Noch keine Einträge.'),
      el('div', { class: 'tix-note' }, note, el('div', { class: 'row' }, save)));
  };

  box.render = () => {
    const st = state() ?? {};
    const all = st.tickets ?? [];
    const counts = ticketCounts(all);
    views.replaceChildren(...Object.entries(VIEWS).map(([k, v]) => el('button', { class: ui.view === k ? 'on' : '', onclick: () => { ui.view = k; box.render(); } },
      v, counts[k] ? el('span', { class: 'n' }, String(counts[k])) : '')));
    const rows = ticketList(all, ui);
    if (ui.sel && !all.some((t) => t.id === ui.sel)) ui.sel = null;
    list.replaceChildren(...(rows.length ? rows.map((t) => el('button', {
      class: `tix-row ${t.solved === null ? 'open' : 'done'} ${t.id === ui.sel ? 'on' : ''}`, role: 'option', 'aria-selected': String(t.id === ui.sel),
      onclick: () => { if (ui.sel !== t.id) ui.draft = ''; ui.sel = t.id; box.render(); },
    }, prio(t), el('span', { class: 'id' }, t.id), el('span', { class: 'nm' }, t.name, el('small', {}, t.reporter ?? String(t.target ?? '').toUpperCase())),
    el('span', { class: 'age' }, t.solved === null ? (t.taken ? 'in Arbeit' : 'neu') : '✓'))) : [el('div', { class: 'lead' }, 'Keine Tickets in dieser Ansicht.')]));
    renderDetail(all.find((t) => t.id === ui.sel) ?? null, st);
  };
  box.render();
  return box;
}
