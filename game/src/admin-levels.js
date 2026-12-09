// Plan v10 E1-E3: Level-Editor im Admin-Board. Eigene Levels anlegen (leer oder aus einem eingebauten), Katalog, Budget,
// Startzustand (im 3D-Spiel gebaut), Ziele je Art, Stoerungen; pruefen (Form sofort hier, Kern auf dem Server), speichern,
// testen (Probelauf im Spiel auf diesem Geraet), als Datei exportieren/importieren. Freigabe je Klasse: in der Klassen-Ansicht.
import { KATALOG, LEVELS, readyScenario } from './levels.js';
import { GOAL_TYPES, LIMITS, levelFrom, newLevelId, planFrom, validateLevel } from './levelcheck.js';
import { DOSEN } from './site.js';

const FORMAT = 'leyonet-dc-level';
const START_KEY = 'leyonet-dc.startzustand';
const PROBE_KEY = 'leyonet-dc.probe';
const ERR = { levelUnknown: 'Dieses Level gibt es nicht (mehr).', 'invalid:level': 'Das Level ist ungültig.', 'invalid:limit': 'Höchstens 50 eigene Levels.', exists: 'Diese ID gehört einer anderen Lehrperson.' };
const BUILTIN = LEVELS.filter((l) => !l.sandbox && !l.custom && l.scenario.modus === 'katalog' && !l.scenario.verbund);
const DIENSTE = LEVELS.find((l) => l.scenario.betrieb?.dienste)?.scenario.betrieb.dienste ?? [];

/** h: { el, button, sure, msg, show, errText, get, post, frame, save, faults } */
export async function levelsView(h) {
  const { el, button, sure, msg, show, get, post, frame } = h;
  const err = (e) => ERR[e.message] ?? h.errText(e);
  const m = msg();
  const root = frame(el('div', {}, el('h1', {}, 'Eigene Levels'), el('p', { class: 'muted' }, 'Wird geladen …')));
  let list;
  try { list = (await get('levels')).levels; } catch (e) { root.replaceChildren(el('h1', {}, 'Eigene Levels'), el('p', {}, err(e))); return; }
  const base = el('select', { 'aria-label': 'Grundlage' }, el('option', { value: '' }, 'Grundlage: leer'),
    BUILTIN.map((l) => el('option', { value: l.id }, `Grundlage: ${l.title}`)));
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      const def = j?.format === FORMAT ? j.level : j;
      if (!def || typeof def !== 'object' || !def.scenario) throw new Error('kein Level');
      // fremde oder schon vorhandene ID: neue nehmen (Austausch zwischen Lehrpersonen, nie fremde Levels ueberschreiben)
      const mine = list.some((x) => x.id === def.id);
      editor(h, { ...structuredClone(def), id: mine ? def.id : newLevelId(), custom: true }, false);
    } catch { show(m, 'Die Datei ist kein leyoNET-DC-Level (JSON).'); }
  } });
  const rows = list.map((x) => el('tr', {},
    el('td', {}, el('b', {}, x.title), el('div', { class: 'muted' }, x.id)), el('td', {}, String(x.goals)),
    el('td', {}, x.classes.length ? x.classes.join(', ') : el('span', { class: 'muted' }, 'nicht freigegeben')),
    el('td', {}, new Date(x.updated).toLocaleDateString('de-CH')), h.me.role === 'admin' ? el('td', {}, x.owner) : null,
    el('td', {}, el('div', { class: 'row' }, button('Bearbeiten', async () => { try { editor(h, (await get(`levels/${x.id}`)).level, true); } catch (e) { show(m, err(e)); } }, 'secondary'),
      button('Datei', async () => { try { exportLevel(h, (await get(`levels/${x.id}`)).level); } catch (e) { show(m, err(e)); } }, 'secondary'),
      sure('Löschen', 'Wirklich löschen?', async () => { try { await post(`levels/${x.id}/delete`); levelsView(h); } catch (e) { show(m, err(e)); } })))));
  root.replaceChildren(el('h1', {}, 'Eigene Levels'),
    el('p', { class: 'muted' }, 'Eigene Levels für deine Klassen: Grundlage wählen, anpassen, prüfen und speichern. Freigeben in der Klasse unter Einstellungen. '
      + 'Austausch mit anderen Lehrpersonen nur als Datei.'),
    el('div', { class: 'row' }, base, button('Neues Level', () => editor(h, levelFrom(BUILTIN.find((l) => l.id === base.value) ?? null), false)),
      button('Datei importieren', () => file.click(), 'secondary'), file), m,
    list.length ? el('table', { class: 'adm-table' }, el('thead', {}, el('tr', {}, ['Level', 'Ziele', 'Klassen', 'Geändert', h.me.role === 'admin' ? 'Lehrperson' : null, ''].filter((t) => t !== null).map((t) => el('th', {}, t)))),
      el('tbody', {}, rows)) : el('p', { class: 'muted' }, 'Noch keine eigenen Levels.'));
}

function exportLevel(h, def) {
  const a = h.el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ format: FORMAT, version: 1, level: def }, null, 1)], { type: 'application/json' })),
    download: `${def.title.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 40)}.level.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Wert eines Ziel-Feldes als Text / zurueck */
const toText = (v) => (Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''));
function fromText(v, like) {
  if (Array.isArray(like)) return v.split(/[\s,;]+/).filter(Boolean);
  if (typeof like === 'number') return Number(v);
  if (like && typeof like === 'object') return JSON.parse(v);
  return v;
}

function editor(h, def, saved) {
  const { el, button, msg, show, post, frame } = h;
  const err = (e) => ERR[e.message] ?? h.errText(e);
  def = structuredClone(def);
  def.scenario.ziele ??= [];
  let dirty = !saved;
  const m = msg();
  const check = el('div', { class: 'adm-lvcheck' });
  const stop = (i) => { i.addEventListener('keydown', (e) => e.stopPropagation()); return i; };
  const changed = () => { dirty = true; local(); };
  const local = () => {
    const r = validateLevel(def);
    check.replaceChildren(...(r.errors.length ? [el('div', { class: 'ui-msg err' }, `Noch nicht speicherbar: ${r.errors.join(' ')}`)] : []),
      ...r.warnings.map((w) => el('div', { class: 'ui-msg' }, `Hinweis: ${w}`)));
    return r;
  };

  // --- Allgemein ---
  const title = stop(el('input', { value: def.title, maxlength: String(LIMITS.title), oninput: () => { def.title = title.value; changed(); } }));
  const text = stop(el('textarea', { rows: '5', maxlength: String(LIMITS.text), oninput: () => { def.text = text.value; changed(); } }));
  text.value = def.text;
  const budget = stop(el('input', { type: 'number', min: '0', step: '10', value: String(def.scenario.budget ?? 0), oninput: () => { def.scenario.budget = Number(budget.value); changed(); } }));

  // --- Katalog ---
  const inCat = new Set(def.scenario.hardware_katalog.map((c) => c.item));
  const allCat = [...new Map([...KATALOG, ...def.scenario.hardware_katalog].map((c) => [c.item, c])).values()];
  const catBox = el('div', { class: 'adm-lvcat' }, allCat.map((c) => {
    const i = el('input', { type: 'checkbox', checked: inCat.has(c.item), onchange: () => {
      if (i.checked) inCat.add(c.item); else inCat.delete(c.item);
      def.scenario.hardware_katalog = allCat.filter((x) => inCat.has(x.item));
      changed();
    } });
    return el('label', { class: 'adm-check', title: c.item }, i, `${c.kurz ?? c.name} (CHF ${c.preis ?? 0})`);
  }));

  // --- Startzustand ---
  const startInfo = el('div', { class: 'muted' });
  const drawStart = () => {
    const s = def.scenario;
    const n = (s.aufbau ?? []).length;
    startInfo.textContent = `Vorgegeben: ${n} Geräte, ${(s.kabel ?? []).length} Kabel, ${(s.konfig ?? []).length} Konfigurationsschritte`
      + `${s.start?.length ? `, dazu ${s.start.length} Schritte aus dem Spiel` : ''}.`;
  };
  const takeStart = () => {
    let st = null;
    try { st = JSON.parse(localStorage.getItem(START_KEY) ?? 'null'); } catch { /* gesperrt */ }
    if (!st?.intents?.length) { show(m, 'Kein Aufbau gemerkt. Im Spiel: Menü → Admin-Board → «Aufbau als Startzustand merken».'); return; }
    const lv = LEVELS.find((l) => l.id === st.level);
    if (!lv || lv.custom) { show(m, 'Der gemerkte Aufbau stammt aus einem Level, das hier nicht als Grundlage geht.'); return; }
    // Der Startzustand gilt auf dem Szenario, in dem er gebaut wurde - Ziele, Texte, Budget und Katalog bleiben
    const sc = structuredClone(st.ready ? readyScenario(lv) : lv.scenario);
    const keep = def.scenario;
    def.scenario = { ...sc, id: keep.id, budget: keep.budget, hardware_katalog: [...new Map([...keep.hardware_katalog, ...sc.hardware_katalog].map((c) => [c.item, c])).values()],
      ziele: keep.ziele, ...(keep.betrieb ?? sc.betrieb ? { betrieb: keep.betrieb ?? sc.betrieb } : {}), start: st.intents };
    for (const c of def.scenario.hardware_katalog) inCat.add(c.item);
    show(m, `Startzustand übernommen: ${st.intents.length} Schritte aus «${lv.title}». Katalog ergänzt um alles, was dafür gekauft wurde.`, true);
    drawStart();
    changed();
    draw();
  };

  // --- Bauplan «fertig aufgebaut» (2026-12-08): Kaeufe und Einbauten aus einem Probelauf dieses Levels ---
  const planInfo = el('div', { class: 'muted' });
  const drawPlan = () => {
    const p = def.bauplan;
    if (!p) { planInfo.textContent = 'Kein Bauplan: Die Lernenden bauen immer selbst auf.'; return; }
    const buys = p.start.filter((i) => i.action === 'buy').reduce((n, i) => n + Math.max(1, Math.floor(i.qty ?? 1)), 0);
    planInfo.textContent = `Bauplan: ${buys} Artikel gekauft, ${p.start.filter((i) => i.action === 'install').length} eingebaut, CHF ${p.preis} – geht bei «Fertig aufgebaut» vom Budget ab. Die Lernenden wählen beim Start.`;
  };
  const takePlan = () => {
    let st = null;
    try { st = JSON.parse(localStorage.getItem(START_KEY) ?? 'null'); } catch { /* gesperrt */ }
    if (!st?.intents?.length) { show(m, 'Kein Aufbau gemerkt. Erst «Testen», im Probelauf «Selbst aufbauen», Geräte kaufen und einbauen, dann Menü → Admin-Board → «Aufbau … merken».'); return; }
    if (st.level !== def.id) { show(m, `Der gemerkte Aufbau stammt nicht aus einem Probelauf dieses Levels (${def.id}), sondern aus «${st.title ?? st.level}».`); return; }
    if (st.ready) { show(m, 'Der gemerkte Probelauf startete schon «fertig aufgebaut» – bitte mit «Selbst aufbauen» testen.'); return; }
    const plan = planFrom(st.intents, def.scenario.hardware_katalog);
    if (!plan.start.length) { show(m, 'Im gemerkten Probelauf wurde nichts gekauft oder eingebaut.'); return; }
    def.bauplan = plan;
    show(m, `Bauplan übernommen: ${plan.start.length} Schritte (nur kaufen und einbauen; Kabel stecken die Lernenden selbst).`, true);
    changed();
    draw();
  };

  // --- Sterne-Zeiten (2026-12-08): Minuten fuer 3, 2 und 1 Stern ---
  const starIn = [0, 1, 2].map((k) => stop(el('input', { type: 'number', min: '0.5', step: '0.5', class: 'mono short', style: 'width:80px', placeholder: ['5', '10', '20'][k],
    value: def.sterne ? String(def.sterne[k] / 60) : '', oninput: () => {
      const v = starIn.map((i) => Math.round(Number(i.value) * 60));
      if (starIn.every((i) => !i.value)) delete def.sterne; else def.sterne = v;
      changed();
    } })));

  // --- Vorschau (Server): Startzustand bzw. fertig aufgebaut ---
  const previewBox = el('div', { class: 'adm-preview' });
  const itemName = (item) => def.scenario.hardware_katalog.find((c) => c.item === item)?.kurz ?? def.scenario.hardware_katalog.find((c) => c.item === item)?.name ?? item ?? '';
  const drawPreview = (info) => {
    const one = (label, pv) => {
      if (!pv) return null;
      const racks = pv.placed.filter((p) => !p.rack && /rack|bench/.test(p.vorlage));
      const loose = pv.placed.filter((p) => !p.rack && !/rack|bench/.test(p.vorlage) && p.ids.length);
      const col = (r) => {
        const devs = pv.placed.filter((p) => p.rack === r.node).sort((a, b) => b.u - a.u);
        return el('div', { class: 'adm-rack' }, el('b', {}, `${r.node.replace('rack_', 'Rack ').replace('bench_', 'Pult ')}${r.ids.length ? ` (${r.ids.join(', ').toUpperCase()})` : ''}`),
          ...(devs.length ? devs.map((d) => el('div', { class: 'adm-u' }, el('span', { class: 'mono' }, `HE ${d.u}${d.he > 1 ? `–${d.u + d.he - 1}` : ''}`), ` ${d.ids.map((x) => x.toUpperCase()).join(', ')} `, el('span', { class: 'muted' }, itemName(d.item))))
            : [el('div', { class: 'muted' }, 'leer')]));
      };
      const inv = Object.entries(pv.inventory ?? {}).filter(([, n]) => n > 0);
      return el('div', {}, el('h3', {}, label),
        el('div', { class: 'adm-racks' }, ...(racks.length ? racks.map(col) : [el('div', { class: 'muted' }, 'Kein Rack.')])),
        loose.length ? el('p', {}, `Am Platz: ${loose.map((p) => p.ids.map((x) => x.toUpperCase()).join(', ')).join(', ')}`) : '',
        el('p', { class: 'muted' }, `${pv.links.length} Kabel gesteckt · Inventar: ${inv.length ? inv.map(([k, n]) => `${n}× ${itemName(k)}`).join(', ') : 'leer'} · Budget: ${pv.budget === null ? '∞' : `CHF ${pv.budget}`}`));
    };
    previewBox.replaceChildren(...(info?.preview ? [one('Start «Selbst aufbauen»', info.preview), one('Start «Fertig aufgebaut»', info.ready)].filter(Boolean)
      : [el('p', { class: 'muted' }, '«Prüfen» zeigt hier, was beim Start im Rechenzentrum steht.')]));
  };

  // --- Stoerungen ---
  const faults = h.faults.filter(([k]) => k !== 'any');
  const betrieb = () => def.scenario.betrieb;
  const faultBox = el('div');
  const drawFaults = () => {
    const b = betrieb();
    const on = el('input', { type: 'checkbox', checked: !!b?.stoerung_alle, onchange: () => {
      if (on.checked) def.scenario.betrieb = { takt_s: 15, max_offen: 2, arten: ['cable', 'power'], dienste: DIENSTE, ...(b ?? {}), stoerung_alle: b?.stoerung_alle || 4 };
      else if (b) def.scenario.betrieb = { ...b, stoerung_alle: 0 };
      changed();
      drawFaults();
    } });
    const kids = [el('label', { class: 'adm-check' }, on, 'Störungen im Betrieb (Tickets)')];
    if (b?.stoerung_alle) {
      const every = stop(el('input', { type: 'number', min: '1', max: '40', value: String(b.stoerung_alle), oninput: () => { b.stoerung_alle = Math.max(1, Number(every.value) || 1); changed(); } }));
      kids.push(el('label', { class: 'adm-check' }, 'alle ', every, ` Takte (je ${b.takt_s ?? 15} s)`),
        ...faults.map(([k, t]) => { const i = el('input', { type: 'checkbox', checked: (b.arten ?? []).includes(k), onchange: () => { b.arten = i.checked ? [...new Set([...(b.arten ?? []), k])] : (b.arten ?? []).filter((x) => x !== k); changed(); } }); return el('label', { class: 'adm-check' }, i, t); }));
    }
    faultBox.replaceChildren(el('div', { class: 'row' }, ...kids));
  };

  // --- Plan v13 B3: Buerotrakt und Gebaeudeverkabelung (Dose -> Port des Gebaeude-Panels im Serverraum) ---
  const bueroBox = el('div');
  const drawBuero = () => {
    const s = def.scenario;
    const on = el('input', { type: 'checkbox', checked: !!s.buero, onchange: () => {
      if (on.checked) s.buero = true; else { delete s.buero; delete s.gebaeude; }
      changed(); drawBuero();
    } });
    const kids = [el('label', { class: 'adm-check' }, on, 'Bürotrakt nutzen (Arbeitsplätze, Datendosen, Docks)')];
    if (s.buero) {
      const wired = el('input', { type: 'checkbox', checked: !!s.gebaeude, onchange: () => {
        if (wired.checked) s.gebaeude = { panel: 'pp1', dosen: Object.fromEntries(DOSEN.slice(0, 24).map((d, i) => [d, i + 1])) }; else delete s.gebaeude;
        changed(); drawBuero();
      } });
      const elek = el('input', { type: 'checkbox', checked: !!s.elektriker, onchange: () => {
        if (elek.checked) s.elektriker = true; else delete s.elektriker;
        changed();
      } });
      kids.push(el('label', { class: 'adm-check' }, elek, 'Elektriker erlaubt: Lernende planen Dosen, AP-Punkte und Steigleitungen selbst (Hausinstallationsplan, Taste P)'));
      kids.push(el('label', { class: 'adm-check' }, wired, 'Gebäudeverkabelung: Dosen fest auf ein Patchpanel im Serverraum'));
      const g = s.gebaeude;
      if (g) {
        const panel = stop(el('input', { value: g.panel ?? '', class: 'mono short', style: 'width:80px', placeholder: 'pp1', oninput: () => { g.panel = panel.value.trim().toLowerCase(); changed(); } }));
        const cells = DOSEN.map((d) => {
          const i = stop(el('input', { type: 'number', min: '1', max: '24', class: 'mono short', style: 'width:56px', value: g.dosen?.[d] ? String(g.dosen[d]) : '', placeholder: '–', oninput: () => {
            g.dosen ??= {};
            if (i.value) g.dosen[d] = Number(i.value); else delete g.dosen[d];
            changed();
          } }));
          return el('label', { class: 'field inline' }, el('span', { class: 'mono' }, d), i);
        });
        kids.push(el('label', { class: 'field inline' }, el('span', {}, 'Gebäude-Panel'), panel),
          button('Der Reihe nach (Büros, Servicedesk, Besprechung)', () => { g.dosen = Object.fromEntries(DOSEN.slice(0, 24).map((d, i) => [d, i + 1])); changed(); drawBuero(); }, 'secondary'),
          el('div', { class: 'row adm-dosen' }, ...cells),
          el('p', { class: 'muted' }, 'Port leer = Dose nicht angeschlossen (z. B. für die Fehlersuche). Das Panel muss im Startzustand eingebaut sein; am besten mit dem Etikett «Gebäude».'));
      }
    }
    bueroBox.replaceChildren(el('div', {}, ...kids));
  };

  // --- Ziele ---
  const goalsBox = el('div', { class: 'adm-goals' });
  const drawGoals = () => {
    goalsBox.replaceChildren(...def.scenario.ziele.map((g, k) => {
      const tpl = GOAL_TYPES[g.typ]?.vorlage ?? {};
      const type = el('select', { onchange: () => { def.scenario.ziele[k] = { id: g.id, text: g.text, ...structuredClone(GOAL_TYPES[type.value].vorlage) }; changed(); drawGoals(); } },
        ...(GOAL_TYPES[g.typ] ? [] : [el('option', { value: g.typ, selected: true }, g.typ)]),
        Object.entries(GOAL_TYPES).map(([t, x]) => el('option', { value: t, selected: g.typ === t }, x.label)));
      const gt = stop(el('input', { value: g.text ?? '', placeholder: 'Text für die Lernenden', maxlength: String(LIMITS.goalText), oninput: () => { g.text = gt.value; changed(); } }));
      const keys = [...new Set([...Object.keys(tpl), ...Object.keys(g)])].filter((x) => !['id', 'typ', 'text'].includes(x));
      const params = keys.map((key) => {
        const like = g[key] ?? tpl[key];
        const i = stop(el('input', { value: toText(g[key]), placeholder: toText(tpl[key]), class: like && typeof like === 'object' && !Array.isArray(like) ? 'mono wide' : 'mono', oninput: () => {
          try { g[key] = fromText(i.value, like); i.classList.remove('bad'); changed(); } catch { i.classList.add('bad'); }
        } }));
        return el('label', { class: 'field' }, el('span', {}, key), i);
      });
      return el('div', { class: 'adm-goal' }, el('div', { class: 'row' }, el('b', {}, `Ziel ${k + 1}`), type, gt,
        button('Entfernen', () => { def.scenario.ziele.splice(k, 1); changed(); drawGoals(); }, 'secondary')), el('div', { class: 'row' }, ...params));
    }), button('Ziel hinzufügen', () => {
      if (def.scenario.ziele.length >= LIMITS.goals) return;
      let n = def.scenario.ziele.length + 1;
      while (def.scenario.ziele.some((x) => x.id === `g${n}`)) n++;
      def.scenario.ziele.push({ id: `g${n}`, text: '', ...structuredClone(GOAL_TYPES.power.vorlage) });
      changed();
      drawGoals();
    }, 'secondary'));
  };

  // --- Pruefen, speichern, testen ---
  const report = el('div');
  const serverCheck = async (save) => {
    if (local().errors.length) { show(m, 'Erst die markierten Punkte beheben.'); return; }
    show(m, save ? 'Wird geprüft und gespeichert …' : 'Der Server baut das Level im Kern auf und prüft es …', true);
    try {
      const r = await post('levels', { level: def, save });
      const info = r.info ? [r.info.devices.length ? `Geräte beim Start: ${r.info.devices.map((d) => d.toUpperCase()).join(', ')}.` : 'Beim Start steht noch kein Gerät.',
        Object.keys(r.info.buy ?? {}).length ? `Für die Ziele zu kaufen: ${Object.entries(r.info.buy).map(([k, n]) => `${n}× ${k}`).join(', ')}.` : '',
        r.info.done?.length ? `Schon erfüllt beim Start: ${r.info.done.join(', ')}.` : ''].filter(Boolean) : [];
      drawPreview(r.info);
      report.replaceChildren(...r.errors.map((t) => el('div', { class: 'ui-msg err' }, t)), ...r.warnings.map((t) => el('div', { class: 'ui-msg' }, `Hinweis: ${t}`)),
        ...info.map((t) => el('p', { class: 'muted' }, t)));
      if (r.saved) { dirty = false; show(m, 'Gespeichert. Freigeben: Klasse öffnen → Einstellungen → Eigene Levels.', true); }
      else show(m, r.errors.length ? 'Der Kern meldet Fehler – siehe unten.' : 'Geprüft: lösbar aufgebaut.', !r.errors.length);
    } catch (e) { show(m, err(e)); }
  };
  const probe = () => {
    if (local().errors.length) { show(m, 'Erst die markierten Punkte beheben.'); return; }
    try { localStorage.setItem(PROBE_KEY, JSON.stringify(def)); } catch { show(m, 'Der Browser lässt den Probelauf nicht zu (Speicher gesperrt).'); return; }
    window.open(`./?probe=1&level=${def.id}`, '_blank', 'noopener');
    show(m, 'Probelauf im neuen Tab – zählt nirgends, nur auf diesem Gerät.', true);
  };

  const draw = () => {
    frame(el('div', { class: 'adm-editor' },
      el('div', { class: 'row' }, button('← Eigene Levels', () => { if (!dirty || confirm('Ungespeicherte Änderungen verwerfen?')) levelsView(h); }, 'adm-back'),
        el('h1', {}, saved ? 'Level bearbeiten' : 'Neues Level'), el('span', { class: 'muted' }, def.id)),
      el('div', { class: 'row adm-actions' }, button('Prüfen', () => serverCheck(false), 'secondary'), button('Speichern', () => serverCheck(true)),
        button('Testen', probe, 'secondary'), button('Als Datei', () => exportLevel(h, def), 'secondary')),
      m, check, report,
      el('h2', {}, 'Auftrag'), el('label', { class: 'field' }, el('span', {}, 'Titel'), title), el('label', { class: 'field' }, el('span', {}, 'Text für die Lernenden'), text),
      el('label', { class: 'field' }, el('span', {}, 'Budget (CHF)'), budget),
      el('h2', {}, 'Ziele'), goalsBox,
      el('h2', {}, 'Startzustand'), startInfo, el('div', { class: 'row' }, button('Startzustand aus dem Spiel übernehmen', takeStart, 'secondary'),
        def.scenario.start?.length ? button('Schritte aus dem Spiel entfernen', () => { delete def.scenario.start; changed(); draw(); }, 'secondary') : null),
      el('p', { class: 'muted' }, 'So geht es: im Spiel ein Level (oder das freie Bauen) starten, aufbauen, verkabeln und einrichten, dann Menü → Admin-Board → «Aufbau als Startzustand merken». Hier übernehmen – die Lernenden beginnen mit genau diesem Aufbau.'),
      el('h2', {}, 'Fertig aufgebaut (Bauplan)'), planInfo, el('div', { class: 'row' }, button('Bauplan aus dem Probelauf übernehmen', takePlan, 'secondary'),
        def.bauplan ? button('Bauplan entfernen', () => { delete def.bauplan; changed(); draw(); }, 'secondary') : null),
      el('p', { class: 'muted' }, 'So geht es: «Testen», im Probelauf «Selbst aufbauen», Racks und Geräte kaufen und einbauen (Kabel dürfen mitgekauft werden), dann Menü → Admin-Board → «Aufbau als Startzustand merken» und hier übernehmen. Gesteckte Kabel und Einstellungen gehören nicht zum Bauplan.'),
      el('h2', {}, 'Sterne-Zeiten'), el('div', { class: 'row' }, ...['★★★ bis', '★★ bis', '★ bis'].flatMap((t, k) => [el('label', { class: 'field inline' }, el('span', {}, t), starIn[k], el('span', { class: 'muted' }, 'min')) ])),
      el('p', { class: 'muted' }, 'Leer lassen: keine Sterne. Gemessen wird die Zeit bis «Level geschafft».'),
      el('h2', {}, 'Vorschau'), previewBox,
      el('h2', {}, 'Störungen'), faultBox,
      el('h2', {}, 'Bürotrakt'), bueroBox,
      el('details', { class: 'adm-set' }, el('summary', {}, `Katalog (${inCat.size} Artikel)`), catBox)));
    drawStart();
    drawPlan();
    drawPreview(null);
    drawFaults();
    drawBuero();
    drawGoals();
    local();
  };
  draw();
}
