// Team (Plan v6): bis 4 Personen bauen im selben Rechenzentrum. Der Server fuehrt ein gemeinsames Protokoll der Absichten in
// fester Reihenfolge (server/app.cjs, /api/team/*). Jedes Spiel schickt seine Absichten dorthin und wendet ALLE Absichten in der
// Reihenfolge des Servers auf seinen eigenen Kern an - gleicher Kern + gleiche Reihenfolge = gleiches Rechenzentrum. Wer zuerst
// einen Port belegt, hat ihn; die zweite Absicht bekommt vom Kern die uebliche Ablehnung. Nur lesende Absichten bleiben lokal.
const READ_ONLY = new Set(['device_info', 'console_complete', 'wifi_aps', 'handy_move', 'nms_status', 'host_cmd', 'leyoos_stand', 'leyoos_anmelden', 'leyoos_ziel']); // host_cmd: nur Abfragen (doh/dot/nslookup) // Plan v14 C6b: Handy-Standort je Spieler lokal
const POLL_MS = 300;
const KEY = 'leyonet-dc.team';

export const TEAM_ERRORS = {
  teamUnknown: 'Diesen Team-Code gibt es nicht (mehr).', teamFull: 'Das Team ist voll (4 Personen).', teamGone: 'Du bist nicht mehr im Team.',
  teamsOff: 'Die Lehrperson hat Teams für die Klasse ausgeschaltet.', teamOtherClass: 'Dieses Team gehört zu einer Klasse – zuerst mit dem Klassencode beitreten.',
  levelLocked: 'Dieses Level ist für deine Klasse noch nicht offen.', notAllowed: 'Die Lehrperson hat das Spielen gerade angehalten.',
  tooMany: 'Zu viele Versuche – kurz warten.', chatOff: 'Die Lehrperson hat den Team-Chat ausgeschaltet.', notHost: 'Herausfordern kann nur die Person, die das Team führt.',
  otherLevel: 'Das andere Team spielt ein anderes Level.', raceFull: 'Dieser Wettkampf ist voll (8 Teams).', offline: 'Der Server ist nicht erreichbar.', busy: 'Der Server ist gerade ausgelastet.',
};
export const teamError = (e) => TEAM_ERRORS[e] ?? `Fehler (${e})`;

export class Team {
  /** token(): Klassen-Token oder null; onChange(): Anzeige; onPose(): eigene Position { x, y, z, yaw, pitch, crouch };
   *  onAct(memberId, intent): eine andere Person hat etwas getan (Plan v16) */
  constructor({ base = './api/', token = () => null, onChange = () => {}, onPose = () => null, onAct = () => {}, onChat = () => {},
    onProgress = () => null, fetchFn = (...a) => fetch(...a) }) {
    Object.assign(this, { base, token, onChange, onPose, onAct, onChat, onProgress, fetchFn });
    this.chat = []; // Plan v16 T2: Nachrichten im Team { n, by, name, color, text, ping? }
    this.chatN = 0;
    this.chatOn = true;
    this.outbox = []; // eigene Nachrichten, die noch zum Server muessen
    this.race = null; // Plan v16 T3: Wettkampf { level, start, teacher, teams: [{ code, names, done, total, ms, verified, me }] }
    this.me = null; // { member, code, level, ready }
    this.members = [];
    this.host = false;
    this.seq = 0; // so viele Eintraege des Protokolls sind im eigenen Kern angewendet
    this.queue = [];
    this.busy = null;
    this.timer = null;
    this.apply = null;
  }

  get active() { return !!this.me; }

  async _call(path, body) {
    const t = this.token();
    let r;
    try {
      r = await this.fetchFn(this.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
        body: JSON.stringify(body ?? {}), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    } catch { throw new Error('offline'); }
    const j = await r.json().catch(() => null);
    if (!j) throw new Error('offline');
    if (!r.ok) throw new Error(j.error ?? 'offline');
    return j;
  }

  /** Team fuer das aktuelle Level oeffnen -> { code, log: [] } */
  async open(level, ready, intents = []) { return this._enter(await this._call('team/open', { level, ready: !!ready, intents })); }
  /** Mit Code beitreten -> { level, ready, log: [{ seq, by, intent }] } (das Spiel startet das Level und spielt das Protokoll nach) */
  async join(code) { return this._enter(await this._call('team/join', { code })); }
  /** Klasse: offene Teams */
  async list() { return (await this._call('team/list', {})).teams; }

  _enter(r) {
    this.me = { member: r.member, code: r.code, level: r.level, ready: r.ready };
    Object.assign(this, { chat: [], chatN: 0, outbox: [], race: null, chatOn: true });
    this._view(r);
    this.seq = r.log.length;
    try { sessionStorage.setItem(KEY, JSON.stringify(this.me)); } catch { /* privat */ }
    this.onChange();
    return r;
  }

  _view(r) {
    this.members = r.members ?? this.members;
    this.host = !!r.host;
  }

  /**
   * Mit dem Kern verbinden: apply(intent) wendet eine Absicht lokal an (der von classroom.record umhuellte send),
   * kern.send geht ab jetzt ueber den Server. Rueckgabe: Funktion zum Loesen.
   */
  attach(kern) {
    const orig = kern.send;
    const local = orig.bind(kern);
    this.apply = local;
    kern.send = (i) => (READ_ONLY.has(i.action) ? local(i) : new Promise((res) => { this.queue.push({ intent: i, res }); this._kick(); }));
    clearInterval(this.timer);
    this.timer = setInterval(() => { if (!this.busy) this._kick(); }, POLL_MS);
    return () => { kern.send = orig; clearInterval(this.timer); this.timer = null; };
  }

  _kick() {
    if (this.busy || !this.me) return;
    this.busy = (async () => {
      do {
        const batch = this.queue.splice(0, 20);
        const out = this.outbox.shift();
        const progress = this.host ? this.onProgress() : null;
        let r;
        try {
          r = await this._call('team/sync', { member: this.me.member, since: this.seq, chatSince: this.chatN, pose: this.onPose() ?? undefined,
            ...(batch.length ? { intents: batch.map((b) => b.intent) } : {}),
            ...(out ? { ...(out.text ? { say: out.text } : {}), ...(out.ping ? { ping: out.ping } : {}) } : {}),
            ...(progress ? { progress } : {}) });
        } catch (e) {
          for (const b of batch) b.res({ type: 'reject', code: 'team', reason: teamError(e.message) });
          if (out && e.message !== 'teamGone') this.outbox.unshift(out); // spaeter nochmals
          if (e.message === 'teamGone') this._lost();
          return;
        }
        this._view(r);
        this._chat(r, out);
        // in der Reihenfolge des Servers anwenden; eigene Eintraege kommen in der Reihenfolge, in der sie geschickt wurden
        for (const entry of r.log) {
          const seq = this.seq + 1;
          this.seq = seq;
          const res = await this.apply(entry.intent);
          if (entry.by === this.mine() && batch.length) batch.shift().res(res);
          else if (entry.by !== this.mine()) this.onAct(entry.by, entry.intent); // Plan v16 T1: Figur greift
        }
        for (const b of batch) b.res({ type: 'reject', code: 'team', reason: 'Der Team-Server hat die Aktion nicht bestätigt.' });
        this.onChange();
      } while (this.queue.length);
    })().finally(() => { this.busy = null; });
  }

  _chat(r, out) {
    this.chatOn = r.chatOn !== false;
    this.race = r.race ?? null;
    if (out && r.chatError) this.onChat([], teamError(r.chatError));
    const fresh = (r.chat ?? []).filter((c) => c.n > this.chatN);
    if (!fresh.length) return;
    this.chatN = fresh.at(-1).n;
    this.chat.push(...fresh);
    if (this.chat.length > 50) this.chat.splice(0, this.chat.length - 50);
    this.onChat(fresh, null);
  }

  /** Plan v16 T2: Nachricht ans Team (Text bis 200 Zeichen, ping = { x, y, z } fuer «Hier!») */
  say(text, ping = null) {
    if (!this.me) return false;
    const t = String(text ?? '').trim().slice(0, 200);
    if (!t && !ping) return false;
    this.outbox.push({ text: t, ping });
    if (this.outbox.length > 5) this.outbox.shift();
    this._kick();
    return true;
  }

  /** Plan v16 T3: ein anderes Team (gleiches Level) zum Wettkampf herausfordern -> null oder Fehlertext */
  async versus(code) {
    if (!this.me) return teamError('teamGone');
    try { this.race = (await this._call('team/versus', { member: this.me.member, code: String(code ?? '').trim() })).race; } catch (e) { return teamError(e.message); }
    this.onChange();
    return null;
  }

  mine() { return this.members.find((m) => m.me)?.id ?? null; }

  _lost() {
    this.stop();
    this.onLost?.();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.me = null;
    this.members = [];
    this.queue = [];
    this.outbox = [];
    this.race = null;
    try { sessionStorage.removeItem(KEY); } catch { /* privat */ }
    this.onChange();
  }

  async leave() {
    const m = this.me?.member;
    this.stop();
    if (m) { try { await this._call('team/leave', { member: m }); } catch { /* offline: verfaellt */ } }
  }
}
