// Plan v9: Level «Fremdes Rechenzentrum» - zufaellige Fehler aus einem Startwert (seed) und gestufte Hinweise.
// Laeuft im EmbeddedKern (k): dieselbe Absicht { action: 'puzzle', seed } ergibt im Spiel und beim Nachspielen auf dem
// Server dieselben Fehler. Ohne DOM.
import * as core from '../../vendor/leyonet/src/core/index.ts';
import { DATA_CABLE, defaultCableLabel, flagOk, isFrame, labelOk } from './kern.js';

/** Kleiner, deterministischer Zufall (mulberry32) */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const shuffle = (r, list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const up = (x) => String(x).toUpperCase();
const devOf = (ref) => ref.split('/')[0];
/** Port der Geraete-Front -> Name an der Konsole: 07 -> port7, 25 -> sfp1 (Switches haben 24 Kupferports) */
const ifName = (ref) => { const n = Number(ref.split('/')[1]); return n > 24 ? `sfp${n - 24}` : `port${n}`; };

/** Fehler-Arten: Dokumentation (Etiketten, Fahnen) und Netz. Jede: Kandidaten finden, anwenden, behoben?, zwei Hinweise. */
const KINDS = {
  // ---------- Dokumentation ----------
  swap: {
    doc: true,
    targets: (k) => {
      const ps = k.placed.filter((p) => p.ids?.length && !p.fixed && !isFrame(p) && k.labels[p.node]);
      const out = [];
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) out.push({ a: ps[i].node, b: ps[j].node });
      return out;
    },
    apply: (k, t) => { [k.labels[t.a], k.labels[t.b]] = [k.labels[t.b], k.labels[t.a]]; },
    fixed: (k, t) => [t.a, t.b].every((n) => { const p = k.placed.find((x) => x.node === n); return !p || labelOk(k, p); }),
    hints: (k, t) => ['Zwei Geräte-Etiketten sind vertauscht. Vergleiche jedes Etikett mit dem Netzplan an der Wand oder mit der KVM (Gerätename).',
      `Schau dir die Etiketten von ${name(k, t.a)} und ${name(k, t.b)} an – sie gehören umgekehrt.`],
  },
  flag: {
    doc: true,
    targets: (k) => k.links.filter((l) => isData(k, l)).map((l) => ({ link: l.id })),
    apply: (k, t, r) => {
      const l = k.links.find((x) => x.id === t.link);
      const ids = k.placed.flatMap((p) => p.ids ?? []).filter((x) => /^(sw|srv|kvm|nb|pp)\d/.test(x) && x !== devOf(l.a) && x !== devOf(l.b));
      const wrong = pick(r, ids);
      const keepA = r() < 0.5;
      const text = keepA ? `${up(l.a)}-${up(wrong)}/${l.b.split('/')[1]}` : `${up(wrong)}/${l.a.split('/')[1]}-${up(l.b)}`;
      k.cableLabels[l.id] = text.slice(0, 20);
      t.port = keepA ? l.b : l.a;
    },
    fixed: (k, t) => { const l = k.links.find((x) => x.id === t.link); return !l || flagOk(k, l); },
    hints: (k, t) => ['Eine Kabelfahne nennt ein falsches Gerät. Ziele auf die Ports und vergleiche: Wohin führt das Kabel wirklich?',
      `Es ist das Kabel an ${up(t.port)}.`],
  },
  // ---------- Netz ----------
  loop: {
    targets: (k) => {
      const sws = k.placed.filter((p) => p.ids?.some((x) => /^sw\d/.test(x))).map((p) => p.ids.find((x) => /^sw\d/.test(x)));
      if (sws.length < 2) return [];
      const free = (d) => ['23', '22', '21', '20'].find((n) => !k.linkAt(`${d}/${n}`));
      const a = free(sws[0]), b = free(sws[1]);
      return a && b ? [{ a: `${sws[0]}/${a}`, b: `${sws[1]}/${b}` }] : [];
    },
    apply: (k, t) => {
      const c = k.catalog.get('patch-cat6-0.25-blau') ?? {};
      const link = { id: `L${k.nextId++}`, a: t.a, b: t.b, length: c.laenge ?? 0.25, color: c.farbe ?? null, item: c.item ?? null };
      if (k._applyLink(link)) return false;
      k.links.push(link);
      k.cableLabels[link.id] = `Uplink ${up(devOf(t.b))}-SW9`;
      t.link = link.id;
      return { add: [link] };
    },
    fixed: (k, t) => !k.links.some((l) => l.id === t.link) || [devOf(t.a), devOf(t.b)].every((d) => { const x = k._dev(d); return x?.stp; }),
    hints: (k, t) => ['Wenn gar nichts mehr geht, kreisen oft Broadcasts im Netz (Broadcast-Sturm). Wo gibt es zwei Wege zwischen denselben Switches?',
      `Zwischen ${up(devOf(t.a))} und ${up(devOf(t.b))} stecken zwei Kabel und kein Spanning Tree. Das an ${up(t.a)} abziehen (oder Spanning Tree einschalten).`],
  },
  ip: {
    targets: (k) => ['srv1', 'nb1'].filter((id) => k.coreId.has(id) && hostIp(k, id)).map((id) => ({ device: id })),
    apply: (k, t, r) => {
      const h = hostIf(k, t.device);
      t.ip = h.ip;
      const [a, b, c, d] = h.ip.split('.').map(Number);
      const wrong = `${a}.${b}.${(c + 10 + Math.floor(r() * 40)) % 250}.${d}`; // falsches Netz, Rest gleich
      const dev = core.getDevice(k.t, k.coreId.get(t.device));
      k.t = must(core.configureHost(k.t, dev.id, { ip: wrong, mask: h.mask ?? '255.255.255.0', gateway: dev.gateway ?? '', dns: dev.dns ?? '' }));
    },
    fixed: (k, t) => hostIp(k, t.device) === t.ip,
    hints: (k, t) => ['Ein Gerät ist im falschen IP-Netz. Prüfe die Adressen (Notebook: Netzwerk, Server: E auf den Server → Netzwerk, Netzplan).',
      `${up(t.device)} hat ${hostIp(k, t.device)} – richtig wäre ${t.ip}.`],
  },
  shutdown: {
    targets: (k) => k.faultCandidates().filter((c) => c.kind === 'shutdown').map((c) => ({ port: c.target })),
    apply: (k, t) => { k._applyFault('shutdown', t.port); },
    fixed: (k, t) => { const e = k._endpoint(t.port); return !core.getDevice(k.t, e.device)?.interfaces[e.iface]?.shutdown; },
    hints: (k, t) => ['Kabel und Strom sind in Ordnung, aber ein Switch-Port leitet nichts weiter (Link-LED aus). Jemand hat ihn abgeschaltet.',
      `Port ${up(t.port)}: über die KVM einschalten (enable, configure terminal, interface ${ifName(t.port)}, no shutdown).`],
  },
  web: {
    targets: (k) => k.faultCandidates().filter((c) => c.kind === 'webOff').map((c) => ({ device: c.target })),
    apply: (k, t) => { k._applyFault('webOff', t.device); },
    fixed: (k, t) => !!core.getDevice(k.t, k.coreId.get(t.device))?.webServer,
    hints: (k, t) => ['Ein Server antwortet auf Ping, liefert aber keine Webseite.', `Der Webserver auf ${up(t.device)} ist ausgeschaltet (E auf den Server → Webserver).`],
  },
  cable: {
    targets: (k) => k.faultCandidates().filter((c) => c.kind === 'cable').map((c) => ({ link: c.target })),
    apply: (k, t) => { const x = k._applyFault('cable', t.link); t.ports = x.ports; },
    fixed: (k, t) => !k.links.some((l) => l.id === t.link),
    hints: (k, t) => ['Ein Patchkabel ist defekt: Es steckt, aber die Link-LED bleibt dunkel.', `Das Kabel ${up(t.ports[0])} – ${up(t.ports[1])}: abziehen und durch ein neues ersetzen (Shop).`],
  },
  // ---------- Plan v17 K1: Port-Defekte (nur, wenn die Lehrperson die Gruppe «Hardware» waehlt: alte Verteilung bleibt gleich) ----------
  ...Object.fromEntries([['port_crc', 'Ein Switch-Port verwirft alle Rahmen (CRC-Fehler), obwohl die Link-LED leuchtet.'],
    ['port_duplex', 'Eine Verbindung verliert etwa die Hälfte der Pakete: Ping geht nur manchmal.'],
    ['port_flap', 'Eine Link-LED blinkt orange: Der Link geht alle paar Sekunden auf und ab.']].map(([kind, first]) => [kind, {
    optIn: true,
    targets: (k) => k.faultCandidates().filter((c) => c.kind === kind).map((c) => ({ port: c.target })),
    apply: (k, t) => { const x = k._applyFault(kind, t.port); t.far = x.far; },
    fixed: (k, t) => k._portFaultFixed({ target: t.port, far: t.far }),
    hints: (k, t) => [first, kind === 'port_duplex'
      ? `Port ${up(t.port)}: «show interfaces counters errors» zeigt FCS-Fehler und späte Kollisionen. An der KVM: interface ${ifName(t.port)}, duplex auto.`
      : `Port ${up(t.port)} ist defekt («show interfaces counters errors»). Das Kabel auf einen freien Port desselben Switches umstecken und den Port gleich konfigurieren wie den alten.`],
  }])),
  power: {
    targets: (k) => k.faultCandidates().filter((c) => c.kind === 'power' && /^(sw|srv|rt|fw|cs)/.test(c.target)).map((c) => ({ device: c.target })),
    apply: (k, t) => { k._applyFault('power', t.device); },
    fixed: (k, t) => k.powered.has(t.device),
    hints: (k, t) => ['Ein Gerät ist ganz dunkel – keine einzige LED.', `${up(t.device)} hat kein Stromkabel mehr: von der PDU (hinten im Rack) an das Netzteil (PSU).`],
  },
};

/** Gruppen, aus denen die Lehrperson waehlt (User 2026-12-15) */
export const FEHLER_ARTEN = [
  { id: 'kabel', name: 'Kabel und Strom', kinds: ['cable', 'power', 'loop'] },
  { id: 'konfig', name: 'Konfiguration', kinds: ['ip', 'shutdown', 'web'] },
  { id: 'doku', name: 'Beschriftung', kinds: ['swap', 'flag'] },
  { id: 'hardware', name: 'Port-Defekte', kinds: ['port_crc', 'port_duplex', 'port_flap'], optIn: true }, // Plan v17 K1: nur auf Wunsch (nicht im Standard)
];
export const FEHLER_MAX = 6;
const kindsOf = (arten) => FEHLER_ARTEN.filter((g) => arten.includes(g.id)).flatMap((g) => g.kinds);

function isData(k, l) { return DATA_CABLE.has(k.catalog.get(l.item)?.typ ?? 'patchkabel') && !l.defekt; }
function name(k, node) { return up(k.placed.find((p) => p.node === node)?.ids?.[0] ?? node); }
function hostIf(k, id) { return core.getDevice(k.t, k.coreId.get(id))?.interfaces?.[0] ?? null; }
function hostIp(k, id) { return hostIf(k, id)?.ip ?? ''; }
function must(r) { if (!r.ok) throw new Error(`fehlersuche: ${r.error?.code}`); return r.value; }

/**
 * Fehler verteilen: n Stueck (1–2 Dokumentation, Rest Netz), jede Art hoechstens einmal, nie zweimal dasselbe Geraet/Kabel.
 * arten (Gruppen aus FEHLER_ARTEN): nur diese Fehler, dann darf eine Art mehrmals vorkommen. Ohne Angabe bleibt die Verteilung
 * genau wie frueher, sonst spielen alte Protokolle und Spielstaende anders nach.
 * Rueckgabe { faults: [{ kind, t }], add: [neue Links] }.
 */
export function rollPuzzle(k, seed, n = 4, arten = null) {
  const r = rng(seed);
  const docN = Math.min(2, Math.max(1, 1 + Math.floor(r() * 2)));
  const docs = shuffle(r, Object.keys(KINDS).filter((x) => KINDS[x].doc));
  const nets = shuffle(r, Object.keys(KINDS).filter((x) => !KINDS[x].doc && !KINDS[x].optIn));
  const used = new Set();
  const touch = (t) => [t.a, t.b, t.link, t.device, t.port && devOf(t.port), t.port].filter(Boolean);
  const faults = [];
  const add = [];
  const tryKind = (kind, near = false) => { // near: anderes Kabel/anderer Port am selben Geraet ist erlaubt
    const cands = KINDS[kind].targets(k).filter((t) => !(near ? [t.link, t.port, t.device].filter(Boolean).filter((x) => faults.some((f) => [f.t.link, f.t.port, f.t.device].includes(x))) : touch(t).filter((x) => used.has(x))).length);
    if (!cands.length) return false;
    const t = pick(r, cands);
    const res = KINDS[kind].apply(k, t, r);
    if (res === false) return false;
    if (res?.add) add.push(...res.add);
    touch(t).forEach((x) => used.add(x));
    faults.push({ kind, t, shown: 0 });
    return true;
  };
  if (arten?.length) {
    const kinds = shuffle(r, kindsOf(arten));
    const late = (a, b) => (a === 'loop') - (b === 'loop');
    for (const kind of kinds.slice(0, n).sort(late)) tryKind(kind);
    for (let more = true; more && faults.length < n;) {
      more = false;
      for (const kind of kinds) if (faults.length < n && !(kind === 'loop' && faults.some((f) => f.kind === 'loop')) && tryKind(kind, true)) more = true;
    }
    // passt am Standort nichts davon (★ hat keine Switch-Ports mit Konfiguration): lieber ein anderer Fehler als ein unloesbares Ziel
    for (const kind of [...nets, ...docs]) if (!faults.length) tryKind(kind);
    return { faults, add };
  }
  // erst die Arten waehlen, dann anwenden: die Schleife zuletzt (sie braucht freie Ports, andere Fehler entfernen Kabel)
  const wantNet = nets.slice(0, n - docN).sort((a, b) => (a === 'loop') - (b === 'loop'));
  const spare = nets.slice(n - docN);
  for (const kind of docs.slice(0, docN)) tryKind(kind);
  for (const kind of wantNet) if (!tryKind(kind)) { while (spare.length && !tryKind(spare.shift())); }
  // kleine Standorte (Verbundaufgabe ★): nicht jede Art ist moeglich -> mit den uebrigen auffuellen
  for (const kind of [...nets, ...docs]) if (faults.length < n && !faults.some((f) => f.kind === kind)) tryKind(kind, true);
  return { faults, add };
}

export const puzzleFixed = (k, f) => KINDS[f.kind].fixed(k, f.t);

/** Naechster Hinweis: zum ersten offenen Fehler erst allgemein, dann genau; null = alles behoben */
export function nextHint(k, puzzle) {
  const open = puzzle.faults.filter((f) => !puzzleFixed(k, f));
  if (!open.length) return null;
  const f = open.find((x) => x.shown < 2) ?? open[0];
  const hs = KINDS[f.kind].hints(k, f.t);
  const text = hs[Math.min(f.shown, hs.length - 1)];
  f.shown = Math.min(f.shown + 1, hs.length);
  return text;
}
