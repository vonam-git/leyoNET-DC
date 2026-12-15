// Ladeschirm: Prozent, MB und geschaetzte Restzeit. Zwei Abschnitte: Dateien laden (Bytes), dann Raum vorbereiten (Entpacken,
// Shader) - wie lange das Vorbereiten auf diesem Geraet dauert, merkt sich der Browser vom letzten Start.
const KEY = 'leyonet-dc.ladezeit';
const PREP_MS = 4000; // erster Start: Annahme fuer das Vorbereiten

/** Restzeit in Worten; null = noch nicht bekannt */
export function restText(ms) {
  if (ms === null || !Number.isFinite(ms)) return 'Restzeit wird berechnet …';
  const s = Math.ceil(ms / 1000);
  if (s <= 1) return 'gleich fertig';
  return s < 90 ? `noch etwa ${s} s` : `noch etwa ${Math.round(s / 60)} min`;
}

/** Reine Rechnung (testbar): sizes = { name: Bytes }, prepMs = geschaetztes Vorbereiten */
export class Ladestand {
  constructor(sizes, prepMs = PREP_MS, now = () => performance.now()) {
    Object.assign(this, { sizes, prepMs, now });
    this.loaded = Object.fromEntries(Object.keys(sizes).map((k) => [k, 0]));
    this.start = now();
    this.prepAt = null;
  }
  progress(name, bytes) { this.loaded[name] = Math.min(this.sizes[name], Math.max(this.loaded[name], bytes)); }
  /** alle Dateien da: ab jetzt laeuft das Vorbereiten */
  prepare() { for (const k of Object.keys(this.sizes)) this.loaded[k] = this.sizes[k]; this.prepAt ??= this.now(); }
  get total() { return Object.values(this.sizes).reduce((a, b) => a + b, 0); }
  get bytes() { return Object.values(this.loaded).reduce((a, b) => a + b, 0); }
  view() {
    const t = this.now();
    if (this.prepAt !== null) {
      const left = this.prepMs - (t - this.prepAt);
      return { phase: 'vorbereiten', share: Math.min(0.99, 0.85 + 0.15 * (1 - Math.max(0, left) / this.prepMs)), rest: Math.max(0, left) };
    }
    const ms = t - this.start;
    const speed = ms > 400 && this.bytes > 0 ? this.bytes / ms : null; // Bytes je ms, Mittel seit Beginn
    return { phase: 'laden', share: 0.85 * (this.bytes / this.total), rest: speed ? (this.total - this.bytes) / speed + this.prepMs : null };
  }
}

export function ladeanzeige(sizes) {
  const box = document.getElementById('loading');
  const bar = box?.querySelector('.bar');
  const hint = box?.querySelector('.hint');
  let prepMs = PREP_MS;
  try { const v = Number(localStorage.getItem(KEY)); if (v > 200 && v < 60_000) prepMs = v; } catch { /* privat */ }
  const s = new Ladestand(sizes, prepMs);
  const mb = (b) => (b / 1e6).toFixed(1).replace('.', ',');
  const draw = () => {
    if (!bar || !hint) return;
    const v = s.view();
    bar.classList.add('messbar');
    bar.firstElementChild.style.width = `${(v.share * 100).toFixed(1)}%`;
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuenow', Math.round(v.share * 100));
    hint.textContent = `${Math.round(v.share * 100)} % · ${v.phase === 'laden' ? `${mb(s.bytes)} von ${mb(s.total)} MB` : 'Raum wird vorbereitet'} · ${restText(v.rest)}`;
  };
  const timer = setInterval(draw, 200);
  draw();
  return {
    on: (name) => (e) => s.progress(name, e.loaded),
    prepare: () => { s.prepare(); draw(); },
    done: () => {
      clearInterval(timer);
      if (s.prepAt !== null) try { localStorage.setItem(KEY, String(Math.round(s.now() - s.prepAt))); } catch { /* privat */ }
      box?.remove();
    },
    fail: (text) => { clearInterval(timer); if (box) box.textContent = text; },
  };
}
