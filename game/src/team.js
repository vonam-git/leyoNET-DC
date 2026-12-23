// Team (Plan v6): bis 4 Personen bauen im selben Rechenzentrum. Der Server fuehrt ein gemeinsames Protokoll der Absichten in
// fester Reihenfolge (server/app.cjs, /api/team/*). Jedes Spiel schickt seine Absichten dorthin und wendet ALLE Absichten in der
// Reihenfolge des Servers auf seinen eigenen Kern an - gleicher Kern + gleiche Reihenfolge = gleiches Rechenzentrum. Wer zuerst
// einen Port belegt, hat ihn; die zweite Absicht bekommt vom Kern die uebliche Ablehnung. Nur lesende Absichten bleiben lokal.
const READ_ONLY = new Set(['device_info', 'console_complete', 'wifi_aps', 'handy_move']); // Plan v14 C6b: Handy-Standort je Spieler lokal
const POLL_MS = 300;
const KEY = 'leyonet-dc.team';

export const TEAM_ERRORS = {
  teamUnknown: 'Diesen Team-Code gibt es nicht (mehr).', teamFull: 'Das Team ist voll (4 Personen).', teamGone: 'Du bist nicht mehr im Team.',
  teamsOff: 'Die Lehrperson hat Teams für die Klasse ausgeschaltet.', teamOtherClass: 'Dieses Team gehört zu einer Klasse – zuerst mit dem Klassencode beitreten.',
  levelLocked: 'Dieses Level ist für deine Klasse noch nicht offen.', notAllowed: 'Die Lehrperson hat das Spielen gerade angehalten.',
  tooMany: 'Zu viele Versuche – kurz warten.', offline: 'Der Server ist nicht erreichbar.', busy: 'Der Server ist gerade ausgelastet.',
};
export const teamError = (e) => TEAM_ERRORS[e] ?? `Fehler (${e})`;

export class Team {
  /** token(): Klassen-Token oder null; onChange(): Anzeige; onPose(): eigene Position { x, y, z, yaw, pitch, crouch };
   *  onAct(memberId, intent): eine andere Person hat etwas getan (Plan v16) */
  constructor({ base = './api/', token = () => null, onChange = () => {}, onPose = () => null, onAct = () => {}, fetchFn = (...a) => fetch(...a) }) {
    Object.assign(this, { base, token, onChange, onPose, onAct, fetchFn });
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
        let r;
        try {
          r = await this._call('team/sync', { member: this.me.member, since: this.seq, pose: this.onPose() ?? undefined,
            ...(batch.length ? { intents: batch.map((b) => b.intent) } : {}) });
        } catch (e) {
          for (const b of batch) b.res({ type: 'reject', code: 'team', reason: teamError(e.message) });
          if (e.message === 'teamGone') this._lost();
          return;
        }
        this._view(r);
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
    try { sessionStorage.removeItem(KEY); } catch { /* privat */ }
    this.onChange();
  }

  async leave() {
    const m = this.me?.member;
    this.stop();
    if (m) { try { await this._call('team/leave', { member: m }); } catch { /* offline: verfaellt */ } }
  }
}
