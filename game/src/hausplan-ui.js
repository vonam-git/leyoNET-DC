// Plan v14 C3b: Hausinstallationsplan als Oberflaeche - Grundriss von oben (Serverraum, Gang, Buerotrakt, Ostfluegel),
// Datendosen und AP-Montagepunkte anklicken -> Leitung auf einen Panel-Port planen, Offerte, Elektriker beauftragen,
// Messprotokoll, Reklamation, Abnahme, Drucken. Der Kern rechnet (install_* Intents); hier wird nur gezeichnet.
import { el } from './dom.js';
import { MAX_LWL, MAX_M, isAp, isSteig, steigZiel } from './hausplan.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of kids) e.append(c);
  return e;
};
const chf = (x) => `CHF ${Number(x).toFixed(2)}`;
const STATUS = { frei: 'frei', geplant: 'geplant', bestellt: 'beim Elektriker', verkabelt: 'verkabelt', fehler: 'Mangel' };
const AUFTRAG = { offen: 'in Ausführung', ausgefuehrt: 'ausgeführt – Abnahme offen', abgenommen: 'abgenommen', erledigt: 'erledigt' };

/** Raeume fuer den Grundriss: [{ key, name, x0, x1, z0, z1 }] (Serverraum, Gang, Buero-Raeume) */
export function planRooms({ corridor, office }) {
  const out = [{ key: 'raum', name: 'Serverraum', x0: 0, x1: 8, z0: -6, z1: 0 }];
  if (corridor) out.push({ key: 'gang', name: 'Gang', x0: corridor.x0, x1: corridor.x1, z0: corridor.z0, z1: corridor.z1 });
  for (const [key, r] of Object.entries(office?.rooms ?? {})) out.push({ key, name: r.name, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 });
  return out;
}

/** Naechster freier Port eines Panels (Entwurf mitgezaehlt), sonst null */
export function nextPort(panel, entwurf) {
  const used = new Set([...Object.keys(panel.belegt).map(Number), ...entwurf.filter((l) => l.panel === panel.id).map((l) => l.port)]);
  for (let p = 1; p <= panel.ports; p++) if (!used.has(p)) return p;
  return null;
}

/**
 * Ansicht. state(): Kern-Zustand (haus), send(intent) -> Promise, flash(text, ms, kind), geo: { corridor, office }.
 * Rueckgabe: Element mit render() (bei jeder Kern-Aenderung).
 */
export function hausplanView({ state, send, flash, geo }) {
  const ui = { panel: null, sel: null, tool: null }; // tool 'dose': Klick auf eine Kanalwand setzt eine neue Doppeldose
  const rooms = planRooms(geo);
  const box = el('div', { class: 'ui-form wide ops haus' });
  const post = async (intent, okText) => {
    const r = await send(intent);
    if (r?.type === 'reject') flash?.(r.reason, 3200, 'err');
    else if (okText) flash?.(typeof okText === 'function' ? okText(r) : okText, 2400, 'ok');
    return r;
  };
  const setPlan = (lines) => post({ action: 'install_plan', lines: lines.map(({ ziel, panel, port, panel2, fasern }) => (isSteig(ziel)
    ? { typ: 'steig', ziel, panel, panel2, fasern } : { ziel, panel, port })) });
  const kupfer = (h) => h.panels.filter((p) => !p.lwl);
  const lwl = (h) => h.panels.filter((p) => p.lwl);

  const toggle = (h, z) => {
    if (!h.erlaubt) { flash?.('In diesem Level ist die Gebäudeverkabelung vorgegeben – der Plan ist nur zum Ansehen.', 3000); return; }
    const cur = h.entwurf;
    if (cur.some((l) => l.ziel === z.ziel)) { setPlan(cur.filter((l) => l.ziel !== z.ziel)); return; }
    if (z.status !== 'frei') { ui.sel = z.ziel; box.render(); return; }
    const pp = kupfer(h).find((p) => p.id === ui.panel) ?? kupfer(h)[0];
    if (!pp) { flash?.('Zuerst ein Patchpanel (Kupfer) in ein Rack einbauen – dort enden die Leitungen.', 3200, 'err'); return; }
    const port = nextPort(pp, cur);
    if (!port) { flash?.(`${pp.id.toUpperCase()} ist voll – anderes Patchpanel wählen.`, 3000, 'err'); return; }
    setPlan([...cur, { ziel: z.ziel, panel: pp.id, port }]);
  };

  const floor = (h) => {
    const xs = rooms.flatMap((r) => [r.x0, r.x1]);
    const zs = rooms.flatMap((r) => [r.z0, r.z1]);
    const [X0, X1, Z0, Z1] = [Math.min(...xs) - 0.6, Math.max(...xs) + 0.6, Math.min(...zs) - 0.6, Math.max(...zs) + 0.6];
    const planned = new Map(h.entwurf.map((l) => [l.ziel, l]));
    const setzen = ui.tool === 'dose' && h.erlaubt;
    const g = svg('svg', { viewBox: `${X0} ${Z0} ${X1 - X0} ${Z1 - Z0}`, class: `haus-svg ${setzen ? 'setzen' : ''}`, role: 'img', 'aria-label': 'Grundriss mit Datendosen und Montagepunkten' });
    for (const r of rooms) {
      g.append(svg('rect', { x: r.x0, y: r.z0, width: r.x1 - r.x0, height: r.z1 - r.z0, class: `room ${r.key === 'raum' ? 'srv' : ''}`,
        ...(setzen ? { onclick: (ev) => setzeDose(g, r, ev) } : {}) }));
      g.append(svg('text', { x: r.x0 + 0.15, y: r.z0 + 0.42, class: 'rl' }, r.name));
    }
    // Bruestungskanaele (dort lassen sich neue Doppeldosen setzen)
    for (const k of h.kanal ?? []) {
      const [x1, y1, x2, y2] = k.langs === 'z' ? [k.c, k.lo, k.c, k.hi] : [k.lo, k.c, k.hi, k.c];
      g.append(svg('line', { x1, y1, x2, y2, class: `kanal ${setzen ? 'on' : ''}` }));
    }
    // neue Doppeldosen: Rahmen (gestrichelt, solange nur geplant)
    for (const f of h.neu ?? []) {
      const [w, d] = f.langs === 'z' ? [0.16, 0.5] : [0.5, 0.16];
      g.append(svg('rect', { x: f.mitte[0] - w / 2, y: f.mitte[2] - d / 2, width: w, height: d, rx: 0.05, class: `rahmen ${f.status}` },
        svg('title', {}, `Neue Doppeldose ${f.ids.join('/')} – ${f.status === 'plan' ? 'geplant' : f.status === 'bestellt' ? 'beim Elektriker' : 'gesetzt'}`)));
    }
    // Glasfaser-Steigleitungen zwischen den LWL-Panels (geplant gestrichelt)
    const pos = new Map(h.panels.map((p) => [p.id, p.pos]));
    const steig = [...h.entwurf.filter((l) => isSteig(l.ziel)).map((l) => ({ a: l.panel, b: l.panel2, status: 'plan' })), ...(h.steig ?? []).map((x) => ({ ...x }))];
    for (const x of steig) {
      const [a, b] = [pos.get(x.a), pos.get(x.b)];
      if (a && b) g.append(svg('polyline', { points: `${a[0]},${a[2]} ${a[0]},${b[2]} ${b[0]},${b[2]}`, class: `run lwl ${x.status}` }));
    }
    for (const p of h.panels) {
      g.append(svg('rect', { x: p.pos[0] - 0.3, y: p.pos[2] - 0.3, width: 0.6, height: 0.6, class: `pp ${p.lwl ? 'lwl' : ''} ${p.id === (ui.panel ?? kupfer(h)[0]?.id) ? 'on' : ''}` }));
      g.append(svg('text', { x: p.pos[0], y: p.pos[2] + 0.75, class: 'pl' }, `${p.id.toUpperCase()}${p.lwl ? ' LWL' : ''}`));
    }
    // Leitungen (geplant und gezogen) als duenne Linien zum Panel
    for (const z of h.ziele) {
      const l = planned.get(z.ziel) ?? (z.panel ? z : null);
      const pp = l && h.panels.find((p) => p.id === l.panel);
      if (pp) g.append(svg('polyline', { points: `${z.pos[0]},${z.pos[2]} ${z.pos[0]},${pp.pos[2]} ${pp.pos[0]},${pp.pos[2]}`, class: `run ${planned.has(z.ziel) ? 'plan' : z.status}` }));
    }
    for (const z of h.ziele) {
      const st = planned.has(z.ziel) ? 'geplant' : z.status;
      const title = svg('title', {}, `${z.ziel} – ${STATUS[st]}${z.panel ? ` (${z.panel.toUpperCase()} Port ${z.port})` : ''}`);
      const attrs = { class: `pt ${st} ${ui.sel === z.ziel ? 'sel' : ''}`, onclick: () => toggle(h, z) };
      g.append(isAp(z.ziel)
        ? svg('rect', { ...attrs, x: z.pos[0] - 0.22, y: z.pos[2] - 0.22, width: 0.44, height: 0.44, rx: 0.08 }, title)
        : svg('circle', { ...attrs, cx: z.pos[0], cy: z.pos[2], r: z.neu ? 0.12 : 0.17 }, title));
    }
    return g;
  };

  /** Klick in einen Raum (Werkzeug «Dose setzen»): der Kern rastet auf die naechste Kanalwand ein */
  const setzeDose = (g, r, ev) => {
    const m = g.getScreenCTM?.();
    if (!m) return;
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
    post({ action: 'install_dose', room: r.key, x: +p.x.toFixed(2), z: +p.y.toFixed(2) }, (x) => `Neue Doppeldose ${x.ids.join('/')} geplant – jetzt die Buchsen auf Ports planen.`);
  };

  const draft = (h) => {
    if (!h.erlaubt) return el('div', { class: 'lead' }, 'Die Gebäudeverkabelung ist in diesem Level vorgegeben. Selbst planen und den Elektriker beauftragen kannst du in der «Sandbox – Büro und Hausinstallation» und in Levels mit Elektriker.');
    const pp = el('select', { onchange: () => { ui.panel = pp.value; box.render(); } },
      ...kupfer(h).map((p) => el('option', { value: p.id, ...(p.id === (ui.panel ?? kupfer(h)[0]?.id) ? { selected: '' } : {}) },
        `${p.id.toUpperCase()} (${p.ports - Object.keys(p.belegt).length} frei)`)));
    const rows = h.entwurf.map((l) => {
      if (isSteig(l.ziel)) {
        return el('tr', {}, el('td', { class: 'mono' }, l.ziel), el('td', {}, `${l.panel.toUpperCase()} ↔ ${l.panel2.toUpperCase()}`), el('td', {}, `${l.fasern} Fasern`),
          el('td', { class: l.m > MAX_LWL ? 'neg' : '' }, `${l.m} m`),
          el('td', {}, el('button', { class: 'btn secondary small', onclick: () => setPlan(h.entwurf.filter((x) => x.ziel !== l.ziel)) }, '✕')));
      }
      const port = el('input', { type: 'number', min: 1, max: 48, value: l.port, class: 'port',
        onchange: () => setPlan(h.entwurf.map((x) => (x.ziel === l.ziel ? { ...x, port: Number(port.value) } : x))) });
      return el('tr', {}, el('td', { class: 'mono' }, l.ziel), el('td', {}, l.panel.toUpperCase()), el('td', {}, port),
        el('td', { class: l.m > MAX_M ? 'neg' : '' }, `${l.m} m`),
        el('td', {}, el('button', { class: 'btn secondary small', onclick: () => setPlan(h.entwurf.filter((x) => x.ziel !== l.ziel)) }, '✕')));
    });
    const of = h.offerte;
    const neu = h.neu ?? [];
    const st = { plan: 'geplant', bestellt: 'beim Elektriker', gesetzt: 'gesetzt' };
    return el('div', { class: 'haus-draft' },
      el('div', { class: 'tix-bar' }, el('label', {}, 'Leitungen enden auf ', pp)),
      el('div', { class: 'tix-bar' },
        el('button', { class: `btn ${ui.tool === 'dose' ? '' : 'secondary'} small`, 'aria-pressed': String(ui.tool === 'dose'),
          onclick: () => { ui.tool = ui.tool === 'dose' ? null : 'dose'; box.render(); } }, ui.tool === 'dose' ? 'Dose setzen: fertig' : 'Dose setzen'),
        el('small', {}, ui.tool === 'dose' ? 'In einen Raum klicken – die Doppeldose rastet am nächsten Brüstungskanal ein (blau).' : `Neue Doppeldose im Brüstungskanal (CHF ${h.preise.rahmen} je Dose).`)),
      neu.length ? el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Neue Dose', 'Raum', 'Status', ''].map((x) => el('th', {}, x)))),
        el('tbody', {}, ...neu.map((f) => el('tr', {}, el('td', { class: 'mono' }, f.ids.join(' / ')), el('td', {}, f.room), el('td', {}, st[f.status]),
          el('td', {}, f.status === 'plan' ? el('button', { class: 'btn secondary small', 'aria-label': `${f.ids.join('/')} entfernen`,
            onclick: () => post({ action: 'install_dose_remove', dose: f.id }) }, '✕') : ''))))) : '',
      kupfer(h).length ? '' : el('div', { class: 'lead neg' }, 'Noch kein Patchpanel im Rack – zuerst einbauen.'),
      riser(h),
      el('h4', {}, `Entwurf (${h.entwurf.length})`),
      h.entwurf.length ? el('table', { class: 'mon' }, el('thead', {}, el('tr', {}, ...['Ziel', 'Panel', 'Port', 'Länge', ''].map((x) => el('th', {}, x)))), el('tbody', {}, ...rows))
        : el('div', { class: 'lead' }, 'Im Grundriss eine freie Dose (Kreis) oder einen Montagepunkt (Quadrat) anklicken.'),
      of.total ? el('div', { class: 'haus-offerte' }, el('h4', {}, 'Offerte Elektriker'),
        el('table', { class: 'mon' }, el('tbody', {}, ...of.posten.map((p) => el('tr', {}, el('td', {}, p.text), el('td', { class: 'num' }, chf(p.chf)))),
          el('tr', { class: 'sum' }, el('td', {}, 'Total'), el('td', { class: 'num' }, chf(of.total))))),
        el('button', { class: 'btn', onclick: () => post({ action: 'install_order' }, (r) => `Auftrag ${r.order} erteilt – der Elektriker legt los.`) }, 'Elektriker beauftragen')) : '');
  };

  /** Glasfaser-Steigleitung zwischen zwei LWL-Panels an verschiedenen Standorten planen (Serverraum <-> Etagenverteiler) */
  const riser = (h) => {
    const ps = lwl(h);
    if (ps.length < 2) return el('div', { class: 'lead' }, 'Steigleitung (Glasfaser): je ein LWL-Panel im Serverraum-Rack und im Wandschrank einbauen – dann hier planen.');
    const opt = (sel) => ps.map((p) => el('option', { value: p.id, ...(p.id === sel ? { selected: '' } : {}) }, p.id.toUpperCase()));
    const a = el('select', { 'aria-label': 'LWL-Panel A' }, ...opt(ps[0].id));
    const b = el('select', { 'aria-label': 'LWL-Panel B' }, ...opt(ps.find((p) => p.rack !== ps[0].rack)?.id ?? ps[1].id));
    const n = el('input', { type: 'number', min: 1, max: 12, value: 4, class: 'port', 'aria-label': 'Fasern' });
    const add = () => {
      const z = steigZiel(a.value, b.value);
      if (h.entwurf.some((l) => l.ziel === z)) { flash?.(`${z} steht schon im Entwurf.`, 2400, 'err'); return; }
      setPlan([...h.entwurf, { ziel: z, panel: a.value, panel2: b.value, fasern: Number(n.value) }]);
    };
    return el('div', { class: 'tix-bar' }, el('b', {}, 'Steigleitung'), a, el('span', {}, '↔'), b, n, el('span', {}, 'Fasern'),
      el('button', { class: 'btn secondary small', onclick: add }, 'Planen'));
  };

  const orders = (h) => {
    const list = [...h.auftraege].reverse();
    if (!list.length) return '';
    return el('div', { class: 'haus-orders' }, el('h4', {}, 'Aufträge'), ...list.map((a) => {
      const head = el('div', { class: 'tix-h' }, el('b', { class: 'mono' }, a.id),
        el('span', {}, a.typ === 'neu' ? `${a.lines.length} Leitungen` : `Reklamation ${a.ziel} (zu ${a.von})`),
        el('span', { class: `pill ${a.status === 'offen' ? '' : a.status === 'ausgefuehrt' ? 'warn' : 'up'}` }, AUFTRAG[a.status]),
        el('span', { class: 'sp' }), a.chf ? el('small', {}, chf(a.chf)) : '');
      const kids = [head];
      if (a.befund) kids.push(el('div', { class: 'lead' }, `Befund: ${a.befund}`));
      if (a.protokoll) {
        const claimOpen = h.auftraege.some((x) => x.typ === 'reklamation' && x.status === 'offen' && x.von === a.id);
        kids.push(el('table', { class: 'mon' },
          el('thead', {}, el('tr', {}, ...['Leitung', 'Ziel', 'Panel/Port', 'Länge', 'Durchgang', ''].map((x) => el('th', {}, x)))),
          el('tbody', {}, ...a.protokoll.map((m) => el('tr', {},
            el('td', { class: 'mono' }, m.id), el('td', { class: 'mono' }, m.ziel), el('td', {}, m.panel2 ? `${m.panel.toUpperCase()} ↔ ${m.panel2.toUpperCase()} · ${m.fasern} Fasern` : `${m.panel.toUpperCase()}/${String(m.port).padStart(2, '0')}`),
            el('td', { class: m.laenge ? '' : 'neg' }, `${m.m} m`),
            el('td', {}, el('span', { class: `pill ${m.durchgang ? 'up' : 'down'}` }, m.durchgang ? 'ok' : 'kein Durchgang')),
            el('td', {}, a.status === 'ausgefuehrt' && !claimOpen ? el('button', { class: 'btn secondary small',
              onclick: () => post({ action: 'install_claim', line: m.id }, 'Reklamation an den Elektriker geschickt.') }, 'Reklamieren') : ''))))));
        if (a.status === 'ausgefuehrt') {
          kids.push(el('div', { class: 'tix-bar' },
            el('button', { class: 'btn', onclick: () => post({ action: 'install_accept', order: a.id }, `Auftrag ${a.id} abgenommen.`) }, 'Abnehmen'),
            el('small', {}, 'Vor der Abnahme prüfen: Messprotokoll und ob jede Dose am richtigen Port ankommt. Eine unberechtigte Reklamation kostet die Anfahrt.')));
        }
      }
      return el('div', { class: 'haus-order' }, ...kids);
    }));
  };

  const legend = () => el('div', { class: 'haus-legend' }, ...['frei', 'geplant', 'bestellt', 'verkabelt', 'fehler'].map((k) =>
    el('span', {}, el('i', { class: `dot ${k}` }), STATUS[k])), el('span', {}, el('i', { class: 'dot ap' }), 'AP-Montagepunkt'), el('span', {}, el('i', { class: 'dot pp' }), 'Patchpanel'), el('span', {}, el('i', { class: 'dot lwl' }), 'LWL-Panel / Steigleitung'));

  /** Druckansicht: Grundriss + Leitungsliste in einem neuen Fenster */
  const print = (h) => {
    const w = window.open('', '_blank');
    if (!w) { flash?.('Drucken: Pop-up wurde blockiert.', 2600, 'err'); return; }
    const rows = h.ziele.filter((z) => z.panel).sort((a, b) => a.ziel.localeCompare(b.ziel, undefined, { numeric: true }))
      .map((z) => `<tr><td>${z.ziel}</td><td>${z.room}</td><td>${z.panel.toUpperCase()}/${String(z.port).padStart(2, '0')}</td><td>${STATUS[z.status]}</td></tr>`).join('');
    const css = 'body{font:13px system-ui;margin:24px}svg{width:100%;max-height:60vh;border:1px solid #999}.room{fill:#fafafa;stroke:#333;stroke-width:.05}.srv{fill:#eef}'
      + '.rl,.pl{font-size:.32px}.pt{stroke:#000;stroke-width:.03}.frei{fill:#fff}.verkabelt{fill:#2a2}.bestellt,.geplant{fill:#fc3}.fehler{fill:#d22}.pp{fill:#555}'
      + '.run{fill:none;stroke:#2a2;stroke-width:.04}.run.plan,.run.bestellt{stroke:#c90;stroke-dasharray:.15 .1}table{border-collapse:collapse;margin-top:12px}td,th{border:1px solid #999;padding:2px 8px}';
    w.document.write(`<!doctype html><title>Installationsplan</title><style>${css}</style><h1>Hausinstallationsplan – Datenverkabelung</h1>`
      + `${floor(h).outerHTML}<table><tr><th>Dose / Punkt</th><th>Raum</th><th>Panel/Port</th><th>Status</th></tr>${rows}</table>`);
    w.document.close();
    w.focus();
    w.print();
  };

  box.render = () => {
    const h = state()?.haus;
    if (!h) { box.replaceChildren(el('div', { class: 'lead' }, 'Kein Bürotrakt in diesem Level – hier gibt es keine Hausinstallation.')); return; }
    if (ui.panel && !h.panels.some((p) => p.id === ui.panel)) ui.panel = null;
    const sel = ui.sel && h.ziele.find((z) => z.ziel === ui.sel);
    box.replaceChildren(
      el('div', { class: 'haus-main' },
        el('div', { class: 'haus-left' }, floor(h), legend(),
          sel ? el('div', { class: 'lead' }, `${sel.ziel}: ${STATUS[sel.status]}${sel.panel ? ` auf ${sel.panel.toUpperCase()} Port ${sel.port}` : ''}`) : '',
          el('div', { class: 'tix-bar' }, el('button', { class: 'btn secondary small', onclick: () => print(h) }, 'Drucken / PDF'))),
        el('div', { class: 'haus-right' }, draft(h), orders(h))));
  };
  box.render();
  return box;
}
