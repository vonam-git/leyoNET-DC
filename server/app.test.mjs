// Tests des Servers (node --test): Klassen, Pseudonyme, geprüfte Ergebnisse, Anmeldung mit TOTP, Rechte, Löschfristen, Datenschutz.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { after, test } from 'node:test';

const require = createRequire(import.meta.url);
const { createApp, hotp, base32, totpStep } = require('./app.cjs');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-server-'));
const INVITE = 'erste-einladung-0123456789';
let clock = Date.parse('2026-11-23T08:00:00Z');
const make = (extra = {}) => createApp({ dataDir: DIR, now: () => clock, env: { DC_ADMIN_INVITE: INVITE, ...extra } });
let app = make();
let base;
const listen = () => new Promise((r) => app.server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${app.server.address().port}`; r(); }));
await listen();
after(() => { app.server.close(); app.server.closeAllConnections(); fs.rmSync(DIR, { recursive: true, force: true }); });

let ip = 1;
async function call(method, p, body, token, addr = `10.0.0.${ip}`) {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': addr, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* CSV */ }
  return { status: r.status, json, text, headers: r.headers };
}
const post = (p, b, t, a) => call('POST', p, b, t, a);
const get = (p, t, a) => call('GET', p, undefined, t, a);
const unb32 = (t) => { let bits = 0, v = 0; const o = []; for (const c of t) { v = (v << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c); bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; v &= 255; } } return Buffer.from(o); };
const totp = (secret) => hotp(unb32(secret), Math.floor(clock / 30_000));
const L1 = [{ action: 'buy', item: 'patch-cat6-1.0-gelb', qty: 1 }, ...['nb1', 'nb2'].flatMap((n) => [{ action: 'power', device: n, on: true },
  { action: 'set_ip', device: n, ip: `10.0.0.${n[2]}`, mask: '255.255.255.0' }]), { action: 'link', from: 'nb1/01', to: 'nb2/01', cable: { item: 'patch-cat6-1.0-gelb' } },
  { action: 'host_ping', device: 'nb1', target: 'nb2' }]; // Plan v5: Ping-Ziele zaehlen erst nach einem echten Ping
const ctx = {};

test('RFC-Testwerte: HOTP (RFC 4226) und Base32', () => {
  const s = Buffer.from('12345678901234567890');
  assert.deepEqual([0, 1, 2, 9].map((c) => hotp(s, c)), ['755224', '287082', '359152', '520489']);
  assert.equal(base32(s), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(totpStep(s, hotp(s, 100), 100, 100 * 30_000), null, 'jeder Schritt nur einmal');
});

test('Status ohne Anmeldung, Admin gesperrt', async () => {
  assert.equal((await get('/api/status')).json.app, 'leyonet-dc');
  for (const p of ['me', 'classes', 'accounts', 'audit']) assert.equal((await get(`/api/admin/${p}`)).status, 401);
  assert.equal((await get('/nirgends')).status, 404);
  assert.equal((await post('/api/join', [])).status, 400);
});

test('Desktop-App (Plan v14 C8): CORS nur fuer die App-Urspruenge und nie fuer /api/admin', async () => {
  const pre = (p, origin) => fetch(base + p, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type', 'X-Forwarded-For': '10.9.9.9' } });
  let r = await pre('/api/join', 'tauri://localhost');
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('access-control-allow-origin'), 'tauri://localhost');
  assert.match(r.headers.get('access-control-allow-headers'), /Authorization/);
  r = await fetch(`${base}/api/status`, { headers: { Origin: 'http://tauri.localhost', 'X-Forwarded-For': '10.9.9.9' } });
  assert.equal(r.headers.get('access-control-allow-origin'), 'http://tauri.localhost');
  assert.equal(r.headers.get('access-control-allow-credentials'), null);
  r = await fetch(`${base}/api/status`, { headers: { Origin: 'https://boese.example', 'X-Forwarded-For': '10.9.9.9' } });
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  r = await pre('/api/admin/me', 'tauri://localhost');
  assert.equal(r.headers.get('access-control-allow-origin'), null);
});

test('erster Admin: Einladung, Passwort, TOTP-Pflicht', async () => {
  assert.equal((await post('/api/admin/activate', { invite: 'falsch-falsch-falsch', password: 'x'.repeat(14) })).status, 403);
  assert.equal((await post('/api/admin/activate', { invite: INVITE, password: 'kurz' })).status, 400);
  const a = (await post('/api/admin/activate', { invite: INVITE, password: 'ein langes Passwort' })).json;
  assert.match(a.uri, /^otpauth:\/\/totp\//);
  assert.equal((await post('/api/admin/confirm', { pending: a.pending, code: '000000' })).status, 403);
  const c = (await post('/api/admin/confirm', { pending: a.pending, code: totp(a.secret) })).json;
  assert.equal(c.role, 'admin');
  assert.equal(c.recovery.length, 8);
  Object.assign(ctx, { admin: c.token, adminSecret: a.secret, recovery: c.recovery });
  assert.equal((await post('/api/admin/activate', { invite: INVITE, password: 'ein langes Passwort' })).status, 403, 'Einladung gilt nur einmal');
  clock += 31_000;
  assert.equal((await post('/api/admin/login', { user: 'admin', password: 'ein langes Passwort', code: '123456' })).status, 403);
  const code = totp(a.secret);
  assert.equal((await post('/api/admin/login', { user: 'admin', password: 'ein langes Passwort', code })).status, 200);
  assert.equal((await post('/api/admin/login', { user: 'admin', password: 'ein langes Passwort', code })).status, 403, 'Code nur einmal');
  ip++;
  assert.equal((await post('/api/admin/login', { user: 'admin', password: 'ein langes Passwort', code: ctx.recovery[0] })).status, 200);
  assert.equal((await post('/api/admin/login', { user: 'admin', password: 'ein langes Passwort', code: ctx.recovery[0] })).status, 403, 'Wiederherstellungscode nur einmal');
});

test('Anmeldung: nach 5 Fehlversuchen gesperrt, andere Adresse nicht', async () => {
  ip = 20;
  for (let i = 0; i < 5; i++) assert.equal((await post('/api/admin/login', { user: 'admin', password: 'falsch', code: '1' })).json.error, 'loginWrong');
  assert.equal((await post('/api/admin/login', { user: 'admin', password: 'falsch', code: '1' })).json.error, 'locked');
  assert.equal((await post('/api/admin/login', { user: 'admin', password: 'falsch', code: '1' }, null, '10.9.9.9')).json.error, 'loginWrong');
  assert.equal((await post('/api/admin/login', { user: 'gibtsnicht', password: 'falsch', code: '1' }, null, '10.9.9.8')).json.error, 'loginWrong', 'gleiche Antwort');
  ip = 30;
});

test('Lehrperson: Konto, Einladung, Rechte', async () => {
  assert.equal((await post('/api/admin/accounts', { user: 'Anna Muster' }, ctx.admin)).status, 400);
  const inv = (await post('/api/admin/accounts', { user: 'lp1' }, ctx.admin)).json.invite;
  const inv2 = (await post('/api/admin/accounts', { user: 'lp2' }, ctx.admin)).json.invite;
  for (const [k, i] of [['lp1', inv], ['lp2', inv2]]) {
    const a = (await post('/api/admin/activate', { invite: i, password: 'noch ein Passwort' })).json;
    assert.equal(a.user, k);
    ctx[k] = (await post('/api/admin/confirm', { pending: a.pending, code: totp(a.secret) })).json.token;
  }
  assert.equal((await get('/api/admin/accounts', ctx.lp1)).status, 403);
  assert.equal((await post('/api/admin/classes', { label: 'INF22a', until: '2026-02-01' }, ctx.lp1)).status, 400, 'Vergangenheit');
  const c = await post('/api/admin/classes', { label: 'INF22a', until: '2027-01-31' }, ctx.lp1);
  assert.equal(c.status, 200);
  ctx.cls = c.json;
  assert.equal((await get(`/api/admin/classes/${c.json.id}`, ctx.lp2)).status, 404, 'fremde Klasse unsichtbar');
  assert.equal((await post(`/api/admin/classes/${c.json.id}/delete`, {}, ctx.lp2)).status, 404);
  assert.equal((await get('/api/admin/classes', ctx.admin)).json.classes.length, 1);
});

test('Beitreten: Pseudonym vom Server, anderes Gerät mit eigenem Code', async () => {
  assert.equal((await post('/api/join', { code: 'ZZZZZZ' })).status, 404);
  const names = new Set();
  for (let i = 0; i < 12; i++) {
    const j = (await post('/api/join', { code: ctx.cls.code.toLowerCase(), name: 'Anna Muster' })).json;
    assert.match(j.name, /^[A-Za-zäöü]+-[A-Za-zäöü]+$/);
    names.add(j.name);
    if (!i) ctx.p = j;
    if (i === 1) ctx.q = j;
  }
  assert.equal(names.size, 12);
  const r = (await post('/api/resume', { code: ctx.p.code })).json;
  assert.equal(r.name, ctx.p.name);
  assert.equal((await get('/api/me', ctx.p.token)).status, 401, 'altes Gerät gilt nicht mehr');
  ctx.p.token = r.token;
});

test('Ergebnis zählt nur, wenn das Protokoll das Level löst; Zeit misst der Server', async () => {
  const run = (await post('/api/run', { level: 'L1', ready: true }, ctx.p.token)).json.run;
  clock += 1_000;
  assert.equal((await post('/api/finish', { run, intents: L1 }, ctx.p.token)).json.error, 'tooFast');
  clock += 41_000;
  assert.equal((await post('/api/finish', { run, intents: L1.slice(0, -1), ms: 1 }, ctx.p.token)).json.error, 'notSolved');
  const [x, y] = await Promise.all([1, 2].map(() => post('/api/finish', { run, intents: L1, ms: 1 }, ctx.p.token)));
  assert.deepEqual([x.status, y.status].sort(), [200, 409], 'ein Lauf zählt einmal');
  const ok = x.status === 200 ? x.json : y.json;
  assert.equal(ok.ms, 42_000);
  assert.equal(ok.record, true);
  // Plan v8: Abzeichen aus dem Nachspiel (1 Kabel gekauft und gesteckt, nichts abgelehnt, 42 s; Stolperfalle nie gemeldet)
  assert.deepEqual(ok.awards, ['sparfuchs', 'fehlerfrei', 'schnell']);
  assert.deepEqual(ok.fresh, ['sparfuchs', 'fehlerfrei', 'schnell']);
  assert.deepEqual((await get('/api/me', ctx.p.token)).json.results['L1+'].badges, ['sparfuchs', 'fehlerfrei', 'schnell']);
  const r2 = (await post('/api/run', { level: 'L1', ready: true }, ctx.p.token)).json.run;
  clock += 60_000;
  const again = (await post('/api/finish', { run: r2, intents: [...L1, { action: '__proto__' }, null, { action: 'link' }] }, ctx.p.token)).json;
  assert.deepEqual([again.record, again.best], [false, 42_000]);
  assert.ok(!again.awards.includes('fehlerfrei'), 'abgelehnte Schritte -> kein «Ohne Fehlgriff»');
  assert.deepEqual(again.fresh, [], 'nichts Neues');
  assert.deepEqual((await get('/api/me', ctx.p.token)).json.results['L1+'].badges, ['sparfuchs', 'fehlerfrei', 'schnell'], 'einmal erreicht bleibt');
  assert.deepEqual((await get('/api/me', ctx.p.token)).json.verbundResults, {}, 'Plan v9: Verbund-Ergebnisse fuer Profil/Rang (noch keine)');
  assert.equal((await post('/api/run', { level: 'L1"; DROP', ready: true }, ctx.p.token)).status, 400);
});

test('Spielstände: speichern, öffnen, weiterspielen ohne Bestzeit, löschen', async () => {
  const t = ctx.p.token;
  const save = { game: '0.0.13', level: 'L1', ready: true, ms: 5000, player: [1, 0, -2, 0.5], mark: { devices: 2, links: 0, budget: 10 }, intents: L1.slice(0, 3), name: 'Anna Muster' };
  assert.equal((await post('/api/saves', { save })).status, 401, 'nur mit Pseudonym');
  const run = (await post('/api/run', { level: 'L1', ready: true }, t)).json.run;
  clock += 30_000;
  const s = (await post('/api/saves', { save, run }, t)).json.saves[0];
  assert.deepEqual([s.steps, s.elapsed, s.name, s.intents], [3, 30_000, undefined, undefined], 'kein freier Name, Liste ohne Schritte');
  assert.equal((await post(`/api/saves/${s.id}/open`, {}, ctx.q.token)).status, 404, 'fremder Spielstand unsichtbar');
  for (const bad of [{ level: 'ZZ9' }, { level: '../x' }, { ready: 1 }, { intents: 'x' }, { intents: [null] }, { game: '<b>' }]) assert.equal((await post('/api/saves', { save: { ...save, ...bad } }, t)).status, 400, JSON.stringify(bad));
  clock += 61_000;
  const big = { ...save, intents: Array.from({ length: 1500 }, () => ({ action: 'console', session: 'S1', line: 'x'.repeat(60) })) };
  assert.equal((await post('/api/saves', { save: big }, t)).status, 413, 'zu gross');
  // Ohne Lauf gespeichert (aus Datei): öffnen geht, zählt aber nie
  const s2 = (await post('/api/saves', { save, run: 'fremd' }, t)).json.saves[0];
  assert.equal(s2.elapsed, null);
  assert.equal((await post(`/api/saves/${s2.id}/open`, {}, t)).json.run, null);
  const o = (await post(`/api/saves/${s.id}/open`, {}, t)).json;
  assert.deepEqual(o.save.intents, save.intents);
  clock += 3_000;
  const fin = (await post('/api/finish', { run: o.run, intents: L1 }, t)).json;
  assert.deepEqual([fin.ok, fin.ms, fin.record, fin.best, fin.resumed], [true, 33_000, false, 42_000, true], 'geschafft, aber keine Bestzeit');
  assert.equal((await post('/api/saves/0000000000000000/delete', {}, t)).status, 404);
  assert.equal((await post(`/api/saves/${s.id}/delete`, {}, t)).json.saves.length, 1);
  clock += 61_000;
  for (let i = 0; i < 4; i++) assert.equal((await post('/api/saves', { save }, t)).status, 200);
  assert.equal((await post('/api/saves', { save }, t)).json.error, 'savesFull');
  assert.ok(fs.readdirSync(path.join(DIR, 'saves')).length === 1);
  // Löschen mit dem Pseudonym
  const j = (await post('/api/join', { code: ctx.cls.code })).json;
  await post('/api/saves', { save }, j.token);
  assert.equal(fs.readdirSync(path.join(DIR, 'saves')).length, 2);
  await post('/api/leave', {}, j.token);
  assert.equal(fs.readdirSync(path.join(DIR, 'saves')).length, 1, 'Klasse verlassen löscht Spielstände');
});

test('Klassensteuerung: Zwischenstopp, Sperren, Levels, Schluss', async () => {
  const id = ctx.cls.id;
  const me = (await get(`/api/admin/classes/${id}`, ctx.lp1)).json;
  const pid = me.table.find((t) => t.name === ctx.p.name).id;
  assert.equal(me.table.find((t) => t.id === pid).results['L1+'].count, 3);
  await post(`/api/admin/classes/${id}/preset`, { preset: 'stopp' }, ctx.lp1);
  assert.equal((await post('/api/beat', { level: 'L1', done: 1, total: 3, hints: 2, goal: 'g2' }, ctx.p.token)).json.paused, true);
  for (const bad of [{ hints: -1 }, { hints: 'x' }, { goal: '<b>' }, { goal: 7 }]) assert.equal((await post('/api/beat', bad, ctx.p.token)).status, 400, JSON.stringify(bad));
  assert.equal((await post('/api/run', { level: 'L1', ready: false }, ctx.p.token)).status, 403);
  await post(`/api/admin/classes/${id}/preset`, { preset: 'start' }, ctx.lp1);
  await post(`/api/admin/classes/${id}/settings`, { levels: ['L1', 'L2'], timer: 'ein', leaderboard: true }, ctx.lp1);
  assert.equal((await post('/api/run', { level: 'L3', ready: false }, ctx.p.token)).json.error, 'levelLocked');
  assert.equal((await get('/api/me', ctx.p.token)).json.settings.stolperfalle, 'frei', 'Plan v7: Stolperfallen ohne Vorgabe frei');
  await post(`/api/admin/classes/${id}/settings`, { stolperfalle: 'aus' }, ctx.lp1);
  assert.equal((await get('/api/me', ctx.p.token)).json.settings.stolperfalle, 'aus');
  assert.equal((await post(`/api/admin/classes/${id}/settings`, { stolperfalle: 'vielleicht' }, ctx.lp1)).status, 400);
  // Plan v14 C2: Funktionsprofil der Klasse - Vorgabe sichtbar, «fest» sperrt Levels mit ausgeschalteten Funktionen auch auf dem Server
  await post(`/api/admin/classes/${id}/settings`, { levels: ['L1', 'L2', 'L4'], features: { profile: 1 } }, ctx.lp1);
  assert.deepEqual((await get('/api/me', ctx.p.token)).json.settings.features, { profile: 1 });
  assert.notEqual((await post('/api/run', { level: 'L4', ready: false }, ctx.p.token)).json.error, 'levelLocked', 'nur Vorgabe: Lernende duerfen selbst waehlen');
  await post(`/api/admin/classes/${id}/settings`, { features: { profile: 1, fest: true } }, ctx.lp1);
  assert.equal((await post('/api/run', { level: 'L4', ready: false }, ctx.p.token)).json.error, 'levelLocked', 'L4 braucht Routing (Stufe 2)');
  assert.notEqual((await post('/api/run', { level: 'L1', ready: false }, ctx.p.token)).json.error, 'levelLocked');
  await post(`/api/admin/classes/${id}/settings`, { features: { profile: 'eigene', custom: { 'net.routing': true, 'net.ssh': true, 'gibt.es.nicht': true }, fest: true } }, ctx.lp1);
  const fs = (await get('/api/me', ctx.p.token)).json.settings.features;
  assert.equal(fs.custom['gibt.es.nicht'], undefined, 'unbekannte Funktion faellt weg');
  assert.notEqual((await post('/api/run', { level: 'L4', ready: false }, ctx.p.token)).json.error, 'levelLocked');
  for (const bad of [{ profile: 9 }, { profile: 'alles' }, [], 'x', { profile: 'eigene', custom: [] }]) assert.equal((await post(`/api/admin/classes/${id}/settings`, { features: bad }, ctx.lp1)).status, 400, JSON.stringify(bad));
  await post(`/api/admin/classes/${id}/settings`, { levels: ['L1', 'L2'], features: null }, ctx.lp1);
  assert.equal((await get('/api/me', ctx.p.token)).json.settings.features, null);
  assert.equal((await get('/api/me', ctx.p.token)).json.leaderboard['L1+'][0].name, ctx.p.name);
  await post(`/api/admin/classes/${id}/players/${pid}`, { action: 'lock' }, ctx.lp1);
  assert.equal((await post('/api/beat', {}, ctx.p.token)).json.locked, true);
  assert.equal((await post('/api/beat', {}, ctx.q.token)).json.locked, false);
  await post(`/api/admin/classes/${id}/players/${pid}`, { action: 'unlock' }, ctx.lp1);
  for (const bad of ['__proto__', 'constructor', 'toString']) assert.equal((await post(`/api/admin/classes/${id}/players/${bad}`, { action: 'lock' }, ctx.lp1)).status, 404);
  assert.equal({}.locked, undefined);
  ctx.pid = pid;
});

test('Eigene Levels (Plan v10 E1-E3): prüfen, speichern, je Klasse freigeben, Szenario vom Server, löschen', async () => {
  const { customFrom } = require('./kern.cjs');
  const id = ctx.cls.id;
  const def = customFrom('L1', 'XTEST1');
  def.text = 'Zwei Notebooks verbinden.';
  const lv = (p, t = ctx.lp1) => post('/api/admin/levels', p, t);
  let r = (await lv({ level: def, save: false })).json;
  assert.deepEqual([r.saved, r.errors], [false, []], JSON.stringify(r));
  assert.deepEqual((await get('/api/admin/levels', ctx.lp1)).json.levels, [], 'nur geprüft, nicht gespeichert');
  r = (await lv({ level: { ...def, scenario: { ...def.scenario, ziele: [] } }, save: true })).json;
  assert.equal(r.saved, false);
  assert.ok(r.errors.length);
  r = (await lv({ level: { ...def, scenario: { ...def.scenario, budget: 0, start: [] } }, save: false })).json;
  assert.ok(r.errors.some((e) => /Budget/.test(e)), 'Budget reicht nicht fuer die Notebooks');
  assert.equal((await lv({ level: { ...def, id: 'L1' }, save: true })).status, 400);
  r = (await lv({ level: def, save: true })).json;
  assert.equal(r.saved, true, JSON.stringify(r));
  assert.equal((await get('/api/admin/levels/XTEST1', ctx.lp2)).status, 404, 'fremdes Level unsichtbar');
  assert.equal((await lv({ level: def, save: true }, ctx.lp2)).json.error, 'exists', 'fremdes Level nicht überschreiben');
  assert.equal((await get('/api/admin/levels/XTEST1', ctx.lp1)).json.level.title, def.title);
  // Freigabe je Klasse
  assert.equal((await post('/api/run', { level: 'XTEST1', ready: false }, ctx.p.token)).json.error, 'levelLocked');
  assert.equal((await post(`/api/admin/classes/${id}/settings`, { custom: ['XTEST1'] }, ctx.lp2)).status, 404);
  assert.equal((await post(`/api/admin/classes/${id}/settings`, { custom: ['XNOPE1'] }, ctx.lp1)).status, 404);
  assert.equal((await post(`/api/admin/classes/${id}/settings`, { custom: ['XTEST1'] }, ctx.lp1)).status, 200);
  const me = (await get('/api/me', ctx.p.token)).json;
  assert.deepEqual(me.custom.map((x) => x.id), ['XTEST1']);
  assert.deepEqual((await get('/api/admin/levels', ctx.lp1)).json.levels[0].classes, ['INF22a']);
  // Spielen: das Szenario (mit Startzustand) kommt vom Server
  assert.equal((await post('/api/run', { level: 'XTEST1', ready: true }, ctx.p.token)).status, 400, 'kein Bauplan');
  const run = (await post('/api/run', { level: 'XTEST1', ready: false }, ctx.p.token)).json.run;
  clock += 60_000;
  const fin = await post('/api/finish', { run, intents: L1 }, ctx.p.token);
  assert.equal(fin.status, 200, JSON.stringify(fin.json));
  assert.ok((await get('/api/me', ctx.p.token)).json.results.XTEST1.best);
  // Sterne-Zeiten und Bauplan («fertig aufgebaut»): Kaeufe und Einbauten, Preis geht vom Budget ab, Vorschau vom Server
  const { planFrom } = require('./kern.cjs');
  const plan = planFrom(def.scenario.start, def.scenario.hardware_katalog);
  const def2 = { ...def, sterne: [60, 120, 300], bauplan: plan, scenario: { ...def.scenario, start: [] } };
  r = (await lv({ level: { ...def2, sterne: [300, 120, 60] }, save: false })).json;
  assert.ok(r.errors.some((e) => /Sterne/.test(e)), 'Sterne absteigend abgelehnt');
  r = (await lv({ level: { ...def2, bauplan: { start: [{ action: 'link', a: 'nb1/01', b: 'nb2/01' }], preis: 0 } }, save: false })).json;
  assert.ok(r.errors.some((e) => /Bauplan/.test(e)), 'nur kaufen/einbauen');
  r = (await lv({ level: def2, save: true })).json;
  assert.equal(r.saved, true, JSON.stringify(r));
  assert.equal(r.info.preview.placed.filter((x) => x.vorlage === 'kit_notebook').length, 0, 'ohne Bauplan: keine Notebooks');
  assert.equal(r.info.ready.placed.filter((x) => x.vorlage === 'kit_notebook').length, 2, JSON.stringify(r.info.ready));
  assert.equal(r.info.ready.budget, def.scenario.budget - plan.preis);
  const run2 = (await post('/api/run', { level: 'XTEST1', ready: true }, ctx.p.token)).json.run;
  assert.ok(run2, 'mit Bauplan: fertig aufgebaut spielbar');
  clock += 60_000;
  const fin2 = await post('/api/finish', { run: run2, intents: L1 }, ctx.p.token);
  assert.equal(fin2.status, 200, JSON.stringify(fin2.json));
  assert.ok((await get('/api/me', ctx.p.token)).json.custom[0].sterne, 'Sterne-Zeiten gehen an die Klasse');
  // Loeschen: Freigabe weg, Lauf nicht mehr moeglich
  assert.equal((await post('/api/admin/levels/XTEST1/delete', {}, ctx.lp2)).status, 404);
  assert.equal((await post('/api/admin/levels/XTEST1/delete', {}, ctx.lp1)).status, 200);
  assert.deepEqual((await get('/api/me', ctx.p.token)).json.custom, []);
  assert.equal((await post('/api/run', { level: 'XTEST1', ready: false }, ctx.p.token)).json.error, 'levelLocked');
});

test('Live-Beobachtung nur auf Anfrage und nur im Speicher', async () => {
  const u = `/api/admin/classes/${ctx.cls.id}/players/${ctx.pid}`;
  assert.equal((await post('/api/beat', { plan: { devices: ['geheim'] } }, ctx.p.token)).json.observe, false);
  assert.equal((await post(u, { action: 'observe' }, ctx.lp1)).json.plan, null, 'ohne Beobachtung wird nichts behalten');
  assert.equal((await post('/api/beat', { plan: { devices: ['x'] } }, ctx.p.token)).json.observe, true);
  assert.deepEqual((await post(u, { action: 'observe' }, ctx.lp1)).json.plan, { devices: ['x'] });
  assert.equal((await post(u, { action: 'observe' }, ctx.lp2)).status, 404);
  clock += 30_000;
  assert.equal((await post('/api/beat', {}, ctx.p.token)).json.observe, false);
});

test('Angriffe (Plan v5 G): an einen oder alle schicken, Zustand im Board, Einstellung auto/lehrperson/aus', async () => {
  const id = ctx.cls.id;
  const u = `/api/admin/classes/${id}/players/${ctx.pid}`;
  const beat = (b = {}, t = ctx.p.token) => post('/api/beat', b, t);
  assert.equal((await beat()).json.settings.angriffe, 'auto', 'Standard: automatisch');
  assert.equal((await beat()).json.attack, null);
  assert.equal((await post(u, { action: 'attack', kind: 'rm -rf' }, ctx.lp1)).status, 400);
  assert.equal((await post(u, { action: 'attack', kind: 'synFlood' }, ctx.lp2)).status, 404, 'fremde Klasse');
  assert.equal((await post(u, { action: 'attack', kind: 'synFlood' }, ctx.lp1)).status, 200);
  const a = (await beat()).json.attack;
  assert.equal(a.kind, 'synFlood');
  assert.equal((await beat({ attack: { kind: 'synFlood', effect: 'effective' } })).status, 200);
  assert.equal((await beat({ attack: { kind: 'synFlood', effect: 'kaputt' } })).status, 400);
  let row = (await get(`/api/admin/classes/${id}`, ctx.lp1)).json.table.find((t) => t.id === ctx.pid);
  assert.deepEqual([row.attack, row.attackState.effect], ['synFlood', 'effective']);
  // an alle online: q schlaegt auch, p bekommt einen neuen Angriff (neue id)
  await beat({}, ctx.q.token);
  const all = (await post(`/api/admin/classes/${id}/attack`, { kind: 'arpSpoof' }, ctx.lp1)).json;
  assert.equal(all.count, 2);
  const b = (await beat()).json.attack;
  assert.equal(b.kind, 'arpSpoof');
  assert.notEqual(b.id, a.id);
  await post(`/api/admin/classes/${id}/settings`, { angriffe: 'aus' }, ctx.lp1);
  assert.equal((await beat()).json.attack, null, 'aus: kein Angriff mehr');
  assert.equal((await post(u, { action: 'attack', kind: 'synFlood' }, ctx.lp1)).json.error, 'attacksOff');
  await post(`/api/admin/classes/${id}/settings`, { angriffe: 'lehrperson' }, ctx.lp1);
  assert.equal((await beat()).json.settings.angriffe, 'lehrperson');
  assert.equal((await post(`/api/admin/classes/${id}/attack`, { kind: null }, ctx.lp1)).json.count, 2);
  assert.equal((await beat({ attack: null })).json.attack, null);
  row = (await get(`/api/admin/classes/${id}`, ctx.lp1)).json.table.find((t) => t.id === ctx.pid);
  assert.deepEqual([row.attack, row.attackState], [null, null]);
  assert.equal((await post(`/api/admin/classes/${id}/settings`, { angriffe: 'immer' }, ctx.lp1)).status, 400);
  await post(`/api/admin/classes/${id}/settings`, { angriffe: 'auto' }, ctx.lp1);
  // Plan v5 I: Stoerung schicken (das Spiel waehlt das Ziel)
  assert.equal((await post(u, { action: 'fault', kind: 'meteorit' }, ctx.lp1)).status, 400);
  await post(u, { action: 'fault', kind: 'cable' }, ctx.lp1);
  const f = (await beat()).json.fault;
  assert.equal(f.kind, 'cable');
  assert.equal((await post(`/api/admin/classes/${id}/fault`, {}, ctx.lp1)).json.count, 2);
  const g = (await beat()).json.fault;
  assert.deepEqual([g.kind, g.id > f.id], ['any', true]);
});

test('Team (Plan v6): oeffnen, beitreten, gemeinsames Protokoll in fester Reihenfolge, Positionen, bis 4, Klasse', async () => {
  // ohne Klasse mit Code
  const a = (await post('/api/team/open', { level: 'L1', ready: false })).json;
  assert.match(a.code, /^[A-Z2-9]{6}$/);
  assert.equal(a.host, true);
  const b = (await post('/api/team/join', { code: a.code.toLowerCase() })).json;
  assert.deepEqual([b.level, b.members.length, b.host, b.members.find((m) => m.me).name], ['L1', 2, false, 'Gast 2']);
  assert.equal((await post('/api/team/join', { code: 'ZZZZZZ' })).status, 404);
  // Absichten beider landen in einer Reihenfolge, jede mit Absender
  await post('/api/team/sync', { member: a.member, since: 0, intents: [{ action: 'buy', item: 'x', qty: 1 }], pose: { x: 1, y: 0, z: -2, yaw: 0.5, pitch: 0 } });
  const r = (await post('/api/team/sync', { member: b.member, since: 0, intents: [{ action: 'power', device: 'nb1', on: true }] })).json;
  assert.deepEqual(r.log.map((e) => [e.seq, e.intent.action]), [[1, 'buy'], [2, 'power']]);
  assert.deepEqual(r.members.find((m) => m.host).pose, { x: 1, y: 0, z: -2, yaw: 0.5, pitch: 0, crouch: false });
  assert.equal((await post('/api/team/sync', { member: a.member, since: 1 })).json.log.length, 1, 'nur Neues ab since');
  for (const bad of [[{ action: 'hello' }], [{ action: 'Rm -rf' }], [null], 'x']) assert.equal((await post('/api/team/sync', { member: a.member, intents: bad })).status, 400);
  assert.equal((await post('/api/team/sync', { member: 'x'.repeat(30) })).status, 401);
  // voll bei 4
  const c = (await post('/api/team/join', { code: a.code })).json;
  await post('/api/team/join', { code: a.code });
  assert.equal((await post('/api/team/join', { code: a.code })).json.error, 'teamFull');
  // Host geht -> naechste Person fuehrt
  await post('/api/team/leave', { member: a.member });
  const after = (await post('/api/team/sync', { member: b.member })).json;
  assert.equal(after.host, true);
  assert.equal(after.members.length, 3);
  assert.equal((await post('/api/team/sync', { member: a.member })).status, 401);
  await post('/api/team/leave', { member: c.member });
  // in der Klasse: Liste offener Teams, fremde Klasse darf nicht, Lehrperson kann Teams sperren
  const k = (await post('/api/team/open', { level: 'L1', ready: true }, ctx.p.token)).json;
  assert.equal(k.members[0].name, ctx.p.name);
  const list = (await post('/api/team/list', {}, ctx.q.token)).json.teams;
  assert.ok(list.some((t) => t.code === k.code && t.names.includes(ctx.p.name)));
  assert.equal((await post('/api/team/join', { code: k.code })).json.error, 'teamOtherClass', 'ohne Klasse nicht in ein Klassen-Team');
  assert.equal((await post('/api/team/join', { code: k.code }, ctx.q.token)).status, 200);
  await post(`/api/admin/classes/${ctx.cls.id}/settings`, { teams: false }, ctx.lp1);
  assert.equal((await post('/api/team/open', { level: 'L1', ready: false }, ctx.p.token)).json.error, 'teamsOff');
  assert.equal((await post('/api/beat', {}, ctx.p.token)).json.settings.teams, false);
  await post(`/api/admin/classes/${ctx.cls.id}/settings`, { teams: true }, ctx.lp1);
});

test('Team (Plan v16): Textchat und Markierung, Lehrperson sperrt den Chat', async () => {
  clock += 61_000; // neues Fenster fuer die Begrenzung «team» (20 je Minute und Adresse)
  const a = (await post('/api/team/open', { level: 'L1', ready: false })).json;
  const b = (await post('/api/team/join', { code: a.code })).json;
  await post('/api/team/sync', { member: a.member, say: '  Hallo\u202e zusammen\n ' });
  await post('/api/team/sync', { member: a.member, say: 'hier', ping: { x: 1.234, y: 0, z: -2 } });
  const r = (await post('/api/team/sync', { member: b.member, chatSince: 0 })).json;
  assert.deepEqual(r.chat.map((c) => [c.n, c.text, c.name, c.ping ?? null]), [[1, 'Hallo zusammen', 'Gast 1', null], [2, 'hier', 'Gast 1', { x: 1.23, y: 0, z: -2 }]]);
  assert.equal((await post('/api/team/sync', { member: b.member, chatSince: 2 })).json.chat.length, 0, 'nur Neues');
  assert.equal((await post('/api/team/sync', { member: b.member, say: 'x'.repeat(500) })).status, 200);
  assert.equal((await post('/api/team/sync', { member: b.member, chatSince: 2 })).json.chat[0].text.length, 200);
  for (const bad of [{ say: '   ' }, { say: 5 }, { ping: { x: 'a', y: 0, z: 0 } }, { ping: null }]) assert.equal((await post('/api/team/sync', { member: b.member, ...bad })).status, 400, JSON.stringify(bad));
  let last;
  for (let i = 0; i < 8; i++) last = await post('/api/team/sync', { member: a.member, say: `n${i}` });
  assert.equal(last.json.chatError, 'tooMany', 'zu viele Nachrichten');
  await post('/api/team/leave', { member: a.member });
  await post('/api/team/leave', { member: b.member });
  // Klasse: Lehrperson sperrt den Chat
  const k = (await post('/api/team/open', { level: 'L1', ready: false }, ctx.p.token)).json;
  await post(`/api/admin/classes/${ctx.cls.id}/settings`, { chat: false }, ctx.lp1);
  const off = (await post('/api/team/sync', { member: k.member, say: 'hallo', intents: [{ action: 'buy', item: 'x', qty: 1 }] })).json;
  assert.deepEqual([off.chatError, off.chatOn, off.chat.length, off.log.length], ['chatOff', false, 0, 1], 'Absicht gilt trotzdem');
  assert.equal((await post('/api/beat', {}, ctx.p.token)).json.settings.chat, false);
  await post(`/api/admin/classes/${ctx.cls.id}/settings`, { chat: true }, ctx.lp1);
  assert.equal((await post('/api/team/sync', { member: k.member, say: 'hallo' })).status, 200);
  await post('/api/team/leave', { member: k.member });
});

test('Team gegen Team (Plan v16): herausfordern, Fortschritt, Rangliste, Wettkampf der Klasse', async () => {
  clock += 61_000; // neues Fenster fuer die Begrenzung «team» (20 je Minute und Adresse)
  const a = (await post('/api/team/open', { level: 'L1', ready: false })).json;
  const a2 = (await post('/api/team/join', { code: a.code })).json;
  const b = (await post('/api/team/open', { level: 'L1', ready: false })).json;
  const c = (await post('/api/team/open', { level: 'L2', ready: false })).json;
  assert.equal((await post('/api/team/versus', { member: a2.member, code: b.code })).json.error, 'notHost');
  assert.equal((await post('/api/team/versus', { member: a.member, code: c.code })).json.error, 'otherLevel');
  assert.equal((await post('/api/team/versus', { member: a.member, code: 'ZZZZZZ' })).status, 404);
  const v = (await post('/api/team/versus', { member: a.member, code: b.code })).json.race;
  assert.deepEqual(v.teams.map((t) => t.code).sort(), [a.code, b.code].sort());
  // nur wer fuehrt, meldet Fortschritt
  await post('/api/team/sync', { member: a2.member, progress: { done: 3, total: 3 } });
  await post('/api/team/sync', { member: b.member, progress: { done: 1, total: 3 } });
  let r = (await post('/api/team/sync', { member: a.member, progress: { done: 2, total: 3 } })).json.race;
  assert.deepEqual(r.teams.map((t) => [t.code, t.done, t.ms === null, t.me]), [[a.code, 2, true, true], [b.code, 1, true, false]]);
  await post('/api/team/sync', { member: b.member, progress: { done: 3, total: 3 } });
  r = (await post('/api/team/sync', { member: a.member })).json.race;
  assert.deepEqual(r.teams.map((t) => [t.code, t.done, t.ms !== null]), [[b.code, 3, true], [a.code, 2, false]], 'geloest zuerst');
  for (const m of [a, a2, b, c]) await post('/api/team/leave', { member: m.member });
  clock += 61_000;
  // Klasse: Lehrperson startet einen Wettkampf; bestehende und neue Teams auf dem Level sind dabei
  const k1 = (await post('/api/team/open', { level: 'L1', ready: false }, ctx.p.token)).json;
  assert.equal((await post(`/api/admin/classes/${ctx.cls.id}/race`, { action: 'start', level: 'L1' }, ctx.p.token)).status, 401);
  const st = (await post(`/api/admin/classes/${ctx.cls.id}/race`, { action: 'start', level: 'L1', ready: false }, ctx.lp1)).json.race;
  assert.deepEqual([st.level, st.teacher, st.teams.map((t) => t.code)], ['L1', true, [k1.code]]);
  const k2 = (await post('/api/team/open', { level: 'L1', ready: false }, ctx.q.token)).json;
  assert.equal((await post('/api/team/sync', { member: k2.member })).json.race.teams.length, 2);
  assert.equal((await post(`/api/admin/classes/${ctx.cls.id}/race`, { action: 'status' }, ctx.lp1)).json.race.teams.length, 2);
  assert.equal((await post(`/api/admin/classes/${ctx.cls.id}/race`, { action: 'stop' }, ctx.lp1)).json.race, null);
  const k3 = (await post('/api/team/open', { level: 'L1', ready: false }, ctx.p.token)).json;
  assert.equal((await post('/api/team/sync', { member: k3.member })).json.race, null, 'nach dem Ende nicht mehr dabei');
  for (const m of [k1, k2, k3]) await post('/api/team/leave', { member: m.member });
});

test('Statistik: nur Zahlen, Rechte, Summen und Tageswerte', async () => {
  assert.equal((await get('/api/admin/stats')).status, 401);
  assert.equal((await get('/api/admin/stats', ctx.p.token)).status, 401, 'Spieler sehen nichts');
  const before = (await get('/api/admin/stats', ctx.admin)).json;
  assert.equal(before.role, 'admin');
  assert.equal(before.server.total.joins, before.players.now + 1, 'insgesamt zählt auch das gelöschte Pseudonym');
  assert.equal(before.server.days.length, 30);
  const today = before.server.days.at(-1);
  assert.equal(today.levels, before.server.total.levels);
  assert.deepEqual([before.server.total.levels, before.levels.find((l) => l.id === 'L1').count, before.levels.find((l) => l.id === 'L1').players], [5, 3, 1]); // 3x L1 + 2x eigenes Level (selbst + fertig aufgebaut)
  assert.equal(before.levels.find((l) => l.id === 'L1').ready.best, 42_000);
  await get('/api/status');
  await get('/api/status');
  const after2 = (await get('/api/admin/stats', ctx.admin)).json;
  assert.equal(after2.server.total.starts, before.server.total.starts + 2);
  const lp = (await get('/api/admin/stats', ctx.lp1)).json;
  assert.equal(lp.server, undefined, 'Lehrperson: keine Summen des Servers');
  assert.equal(lp.byClass.length, 1);
  const other = (await get('/api/admin/stats', ctx.lp2)).json;
  assert.deepEqual([other.byClass.length, other.players.now, other.levels.find((l) => l.id === 'L1').count], [0, 0, 0], 'fremde Klassen zählen nicht');
  const text = JSON.stringify(after2);
  for (const bad of [ctx.p.name, ctx.p.token, ctx.cls.code, '10.0.0.']) assert.ok(!text.includes(bad), `gefunden: ${bad}`);
  app._test.flushStats();
  assert.equal(JSON.parse(fs.readFileSync(path.join(DIR, 'stats.json'), 'utf8')).total.starts, after2.server.total.starts);
});

test('CSV, neuer Code, Löschen auf Wunsch', async () => {
  const csv = await get(`/api/admin/classes/${ctx.cls.id}/csv`, ctx.lp1);
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.ok(csv.text.includes(`${ctx.p.name};2026-11-23`) && csv.text.includes('42.0;3'));
  assert.ok(csv.text.includes('L1+ Abzeichen') && csv.text.includes('42.0;3;sparfuchs fehlerfrei schnell'), 'Plan v8: Abzeichen je Level in der CSV');
  const n = (await post(`/api/admin/classes/${ctx.cls.id}/players/${ctx.pid}`, { action: 'code' }, ctx.lp1)).json.code;
  assert.equal((await get('/api/me', ctx.p.token)).status, 401);
  ctx.p.token = (await post('/api/resume', { code: n })).json.token;
  assert.equal((await post('/api/leave', {}, ctx.q.token)).status, 200);
  assert.equal((await get('/api/me', ctx.q.token)).status, 401);
});

test('Neustart: Daten bleiben, Anmeldungen enden', async () => {
  app.server.close();
  app.server.closeAllConnections();
  app = make();
  await listen();
  assert.equal((await get('/api/admin/me', ctx.lp1)).status, 401);
  assert.equal((await get('/api/me', ctx.p.token)).json.name, ctx.p.name);
});

test('Statistik wird nie überschrieben: Abschlüsse je Level bleiben, beschädigte Datei wird aufbewahrt, Sicherung übernimmt', async () => {
  const before = structuredClone(app._test.stats());
  assert.ok(before.total.levels >= 1 && before.byLevel['L1+'] >= 1, JSON.stringify(before.byLevel)); // L1+ = fertig aufgebaut
  app._test.flushStats(); // schreibt stats.json, bisherige Fassung -> stats.prev.json
  app._test.flushStats();
  assert.ok(fs.existsSync(path.join(DIR, 'stats.prev.json')));
  // Datei beschaedigt (z. B. Stromausfall beim Schreiben) -> Neustart
  fs.writeFileSync(path.join(DIR, 'stats.json'), '{"total":{"lev');
  app.server.close();
  app.server.closeAllConnections();
  app = make();
  await listen();
  const after = app._test.stats();
  assert.deepEqual([after.total, after.byLevel, after.since], [before.total, before.byLevel, before.since], 'Summen aus der Sicherung');
  const kept = fs.readdirSync(DIR).filter((f) => f.startsWith('stats.json.defekt-'));
  assert.equal(kept.length, 1, 'beschädigte Datei aufbewahrt, nicht überschrieben');
  assert.ok(app.warnings.some((w) => /beschädigt/.test(w)));
  // die Statistik kennt alle eingebauten Levels (Liste aus dem Kern), auch die neuesten
  const { LEVEL_LIST } = require('./kern.cjs');
  assert.ok(LEVEL_LIST.some((l) => l.id === 'L49') && LEVEL_LIST.filter((l) => /^L\d+$/.test(l.id)).length === 49, 'Level 1-49 in der Statistik');
});

test('Datenschutz: keine Adresse, kein Klartext-Geheimnis, kein Protokoll auf der Platte', () => {
  const all = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else all.push([p, fs.readFileSync(p, 'latin1')]); } };
  walk(DIR);
  const text = all.map(([, t]) => t).join('\n');
  for (const bad of ['10.0.0.', '10.9.9.', 'ein langes Passwort', 'Anna', ctx.adminSecret, ctx.p.token, ctx.p.code.replace('-', ''), 'set_ip', 'patch-cat6', 'geheim', ctx.recovery[1]]) assert.ok(!text.includes(bad), `gefunden: ${bad} in ${all.filter(([, t]) => t.includes(bad)).map(([p]) => path.basename(p)).join(', ')}`);
  for (const [p] of all) if (!p.endsWith('.htaccess')) assert.equal(fs.statSync(p).mode & 0o077, 0, `Rechte ${p}`);
});

test('Löschfristen: nach dem Semester zu, nach 3 Monaten weg; Audit 2 Jahre', async () => {
  clock = Date.parse('2027-02-02T08:00:00Z');
  assert.equal((await post('/api/beat', {}, ctx.p.token)).json.closed, true);
  assert.equal((await post('/api/join', { code: ctx.cls.code })).json.error, 'classClosed');
  app.cleanup();
  assert.equal(app._test.classes.size, 1);
  clock = Date.parse('2027-05-05T08:00:00Z');
  app.cleanup();
  assert.equal(app._test.classes.size, 0);
  assert.equal((await get('/api/me', ctx.p.token)).status, 401);
  assert.ok(fs.existsSync(path.join(DIR, 'audit', '2026-11.jsonl')));
  clock = Date.parse('2028-12-05T08:00:00Z');
  app.cleanup();
  assert.ok(!fs.existsSync(path.join(DIR, 'audit', '2026-11.jsonl')));
});

test('Admin zurücksetzen', async () => {
  app.server.close();
  app.server.closeAllConnections();
  app = make({ DC_ADMIN_RESET: '1' });
  await listen();
  assert.ok(!app._test.accounts().some((a) => a.role === 'admin'));
  assert.equal((await post('/api/admin/activate', { invite: INVITE, password: 'ein neues Passwort' }, null, '10.7.7.7')).status, 200);
});

test('Grenzen: Grösse, Zahl der Absichten, Codes raten', async () => {
  assert.equal((await post('/api/beat', { x: 'y'.repeat(70_000) }, 'a'.repeat(40), '10.6.6.1')).status, 413);
  let last;
  for (let i = 0; i < 32; i++) last = await post('/api/join', { code: `AAAAA${i}` }, null, '10.6.6.2');
  assert.equal(last.status, 429);
});
