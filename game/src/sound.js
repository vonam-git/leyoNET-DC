// Klang (2026-12-08): alles mit der Web Audio API erzeugt - keine Tondateien (keine Lizenzfragen, nichts zu laden).
// Raum: Rauschen der Luefter, lauter und heller mit Last und Temperatur, abhaengig vom Abstand zum naechsten Rack.
// Ereignisse: Stecker einrasten / abziehen, Stolpern, Alarm (Ueberhitzung, Brand), Zutritt (Badge ok / abgelehnt), Tuer.
// Der Browser erlaubt Ton erst nach einer Eingabe: ensure() beim ersten Klick/Tastendruck.

const RAMP = 0.25; // s, weiche Uebergaenge der Luefter

export class Sound {
  constructor(volume = 0.6) {
    this.volume = volume;
    this.ctx = null;
    this._alarmAt = 0;
  }

  /** nach der ersten Eingabe aufrufen (Autoplay-Regel der Browser) */
  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') { this.ctx?.state === 'suspended' && this.ctx.resume(); return; }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(ctx.destination);
    // Luefter: braunes Rauschen -> Tiefpass -> Pegel
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    this.noiseBuf = buf;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.fanFilter = ctx.createBiquadFilter();
    this.fanFilter.type = 'lowpass';
    this.fanFilter.frequency.value = 400;
    this.fanGain = ctx.createGain();
    this.fanGain.gain.value = 0;
    // leises Summen der Netzteile (100 Hz) gehoert dazu
    const hum = ctx.createOscillator();
    hum.frequency.value = 100;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    src.connect(this.fanFilter).connect(this.fanGain).connect(this.master);
    hum.connect(this.humGain).connect(this.master);
    src.start();
    hum.start();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /** jeden Frame (gedrosselt): load 0..1 (Anteil eingeschalteter Geraete), heat 0..1 (Zuluft ueber Soll), dist m zum naechsten Rack */
  ambient({ load = 0, heat = 0, dist = 5 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const near = 1 / (1 + Math.max(0, dist - 0.5) * 0.8);
    const level = load > 0 ? (0.05 + 0.25 * load + 0.2 * heat) * near : 0;
    this.fanGain.gain.setTargetAtTime(level, t, RAMP);
    this.fanFilter.frequency.setTargetAtTime(300 + 900 * load + 1600 * heat, t, RAMP);
    this.humGain.gain.setTargetAtTime(load > 0 ? 0.012 * near : 0, t, RAMP);
  }

  _tone(freq, dur, { type = 'sine', gain = 0.2, at = 0, slide = null } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _noise(dur, { freq = 2000, q = 1, gain = 0.3, at = 0, type = 'bandpass' } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }

  /** Stecker rastet ein (RJ45-Klick) */
  plug() { this._noise(0.03, { freq: 3800, q: 4, gain: 0.9 }); this._noise(0.025, { freq: 2600, q: 5, gain: 0.6, at: 0.045 }); }
  /** Stecker abziehen: Rastnase druecken + herausziehen */
  unplug() { this._noise(0.02, { freq: 3200, q: 4, gain: 0.6 }); this._noise(0.09, { freq: 900, q: 1, gain: 0.4, at: 0.03 }); }
  /** Geraet gleitet auf den Schienen ins Rack */
  slide() { this._noise(0.35, { freq: 1400, q: 0.7, gain: 0.25 }); this._noise(0.05, { freq: 500, q: 2, gain: 0.7, at: 0.34 }); }
  /** ueber ein Kabel gestolpert */
  stumble() { this._tone(140, 0.18, { gain: 0.5, slide: 60 }); this._noise(0.2, { freq: 700, q: 0.8, gain: 0.35, at: 0.02 }); }
  /** Badge am Leser: ok (zwei Toene hoch) oder abgelehnt (tiefes Brummen) */
  access(ok) {
    if (ok) { this._tone(1320, 0.09, { type: 'square', gain: 0.08 }); this._tone(1760, 0.12, { type: 'square', gain: 0.08, at: 0.1 }); }
    else this._tone(220, 0.45, { type: 'sawtooth', gain: 0.07 });
  }
  /** Plan v16 T2: neue Nachricht im Team-Chat (zwei leise Toene) */
  chat() { this._tone(880, 0.07, { gain: 0.05 }); this._tone(1175, 0.09, { gain: 0.05, at: 0.08 }); }
  /** Schloss/Tuer geht auf */
  door() { this._noise(0.05, { freq: 1800, q: 3, gain: 0.5 }); this._noise(0.4, { freq: 600, q: 0.6, gain: 0.15, at: 0.05, type: 'lowpass' }); }
  /** Alarm (Ueberhitzung, Rauch): hoechstens alle 1.2 s ein Doppelpiep */
  alarm() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._alarmAt < 1.2) return;
    this._alarmAt = now;
    this._tone(2900, 0.12, { type: 'square', gain: 0.05 });
    this._tone(2900, 0.12, { type: 'square', gain: 0.05, at: 0.2 });
  }
}
