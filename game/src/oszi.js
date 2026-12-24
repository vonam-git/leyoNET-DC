/**
 * Plan v17 K6: Oszilloskop - Messkurve an einem Port aus der leyoNET-Leitungskodierung (wire/signal) und der
 * Analog-Nachbildung (wire/analog: Daempfung, Flanken, Jitter, Reflexion, Rauschen). Die Leitung kommt aus dem Kern
 * (Intent «scope»: Laenge, Link, Port-Defekte an beiden Enden). Didaktisch vereinfacht wie leyoNET selbst:
 * 100BASE-TX nutzt MLT-3, 10BASE-T Manchester; Gigabit (PAM-5 auf 4 Paaren) bildet leyoNET nicht ab.
 */
import { signalOfBytes } from '../../vendor/leyonet/src/core/wire/signal.ts';
import { analogTrace, analogFromLength } from '../../vendor/leyonet/src/core/wire/analog.ts';

export const CODES = { mlt3: '100BASE-TX (MLT-3)', manchester: '10BASE-T (Manchester)', nrz: 'NRZ (Vergleich)' };
// Praeambel + SFD + Anfang eines ARP-Broadcasts (Ziel ff…, Typ 0x0806): das, was beim Verbindungsaufbau oft auf der Leitung liegt
export const FRAME = [0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0xd5, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02, 0x00, 0x00, 0x00, 0x0d, 0x01, 0x08, 0x06];
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

/**
 * Messung aus dem Zustand der Leitung. sc = Antwort von «scope»; Rueckgabe { state, samples, spu, unitsPerBit, low, high,
 * levels (ideal je Teilschritt), opening (Augenoeffnung 0..1 oder null), notes }.
 */
export function scopeTrace(sc, { code = 'mlt3', seed = 7 } = {}) {
  const wave = signalOfBytes(FRAME, code);
  const notes = [];
  const flat = (amp) => {
    const spu = 16, n = wave.levels.length * spu;
    let s = seed >>> 0 || 1;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
    return Array.from({ length: n }, () => (rnd() * 2 - 1) * amp);
  };
  const base = { spu: 16, unitsPerBit: wave.unitsPerBit, low: wave.low, high: wave.high, levels: wave.levels, code };
  if (!sc?.cable) {
    notes.push(sc?.why === 'power' ? 'Das ist ein Stromanschluss – hier gibt es kein Datensignal.' : 'Kein Kabel an diesem Port: Der Tastkopf misst nur Rauschen.');
    return { ...base, state: 'nocable', samples: flat(0.02), opening: null, notes };
  }
  const faults = [sc.near?.fault, sc.far?.fault].filter(Boolean);
  if (!sc.near?.powered || !sc.far?.powered) {
    notes.push(`${(!sc.near?.powered ? sc.near : sc.far)?.device?.toUpperCase() ?? 'Die Gegenstelle'} ist aus: Niemand sendet, die Leitung ist ruhig.`);
    return { ...base, state: 'nolink', samples: flat(0.025), opening: null, notes };
  }
  if (!sc.up && !faults.includes('flap')) {
    notes.push('Kabel steckt, aber kein Link (Port shutdown, falsches Medium oder Gegenstelle ohne Verbindung): nur Link-Pulse, keine Daten.');
    return { ...base, state: 'nolink', samples: flat(0.03).map((v, i) => (i % 256 < 3 ? 0.8 : v)), opening: null, notes };
  }
  const m = Number(sc.metres) || 0;
  // leyoNET setzt die Grenze «stark gedaempft» bei 100 m; ein Link innerhalb der Norm (<= 100 m) bleibt lesbar: Vorgabe
  // bei 100 m wie bei 55 m der Kern-Kurve (Auge deutlich kleiner, aber offen), erst ein Defekt schliesst es
  const opt = { ...analogFromLength(Math.max(m, 2) * 0.55, 'tp'), seed };
  if (faults.includes('crc')) { // beschaedigtes Paar / schlechter Stecker: Echo und Stoerungen
    opt.noise = clamp((opt.noise ?? 0) + 0.34);
    opt.reflection = clamp((opt.reflection ?? 0) + 0.55);
    opt.jitter = clamp((opt.jitter ?? 0) + 0.35);
    notes.push('Starke Reflexion und Rauschen: Das Auge ist fast zu – typisch für ein beschädigtes Kabel oder einen schlecht aufgelegten Stecker (CRC/FCS-Fehler).');
  }
  const tr = analogTrace(wave, opt);
  let samples = tr.samples;
  if (faults.includes('flap')) { // Wackelkontakt: Signal bricht immer wieder ab
    const n = samples.length;
    samples = samples.map((v, i) => ((i / n > 0.32 && i / n < 0.55) || i / n > 0.86 ? v * 0.04 : v));
    notes.push('Das Signal bricht immer wieder ab: Wackelkontakt – der Link geht ständig auf und ab (Link-Flaps).');
  }
  if (faults.includes('duplex')) notes.push('Das Signal selbst ist sauber. Ein Duplex-Konflikt ist kein Leitungsfehler – er zeigt sich in den Zählern (Late Collisions), nicht am Oszilloskop.');
  notes.push(`Leitung ${m ? `${m} m` : 'kurz'}: ${m >= 90 ? 'nahe an der Grenze von 100 m – Pegel deutlich gedämpft, Flanken verschliffen.' : m >= 50 ? 'Pegel spürbar gedämpft.' : 'Pegel kaum gedämpft.'}`);
  return { ...base, state: faults.includes('flap') ? 'flap' : 'ok', samples, spu: tr.samplesPerUnit, opening: faults.includes('flap') ? null : eyeOpening(wave, samples, tr.samplesPerUnit), notes };
}

/** Vertikale Augenoeffnung in der Mitte der Teilschritte: kleinster Abstand benachbarter Pegel, relativ zum Soll (0..1) */
export function eyeOpening(wave, samples, spu) {
  const by = new Map();
  wave.levels.forEach((L, k) => { if (k < 2) return; const v = samples[k * spu + (spu >> 1)]; if (v !== undefined) (by.get(L) ?? by.set(L, []).get(L)).push(v); });
  const lv = [...by.keys()].sort((a, b) => a - b);
  let open = 1;
  for (let i = 1; i < lv.length; i++) {
    const gap = Math.min(...by.get(lv[i])) - Math.max(...by.get(lv[i - 1]));
    open = Math.min(open, gap / (lv[i] - lv[i - 1]));
  }
  return lv.length > 1 ? clamp(+open.toFixed(2)) : null;
}

/** Zeichnen: Zeitverlauf (oben) und Augendiagramm (unten) auf einen Canvas im Stil eines Scope-Displays */
export function drawScope(canvas, t, { title = '' } = {}) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.fillStyle = '#071410'; g.fillRect(0, 0, W, H);
  const grid = (y0, h) => {
    g.strokeStyle = 'rgba(120,200,160,0.16)'; g.lineWidth = 1;
    for (let i = 0; i <= 10; i++) { const x = (W * i) / 10; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + h); g.stroke(); }
    for (let i = 0; i <= 4; i++) { const y = y0 + (h * i) / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  };
  const hTop = Math.round(H * 0.55), hEye = H - hTop - 8;
  grid(0, hTop); grid(hTop + 8, hEye);
  const span = Math.max(1.2, t.high - t.low + 0.6), mid = (t.high + t.low) / 2;
  const yOf = (v, y0, h) => y0 + h / 2 - ((v - mid) / span) * h;
  // Zeitverlauf: die ersten 48 Teilschritte
  const n = Math.min(t.samples.length, 48 * t.spu);
  g.strokeStyle = '#ffd34a'; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * W, y = yOf(t.samples[i], 0, hTop); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.stroke();
  // Augendiagramm: alle Abschnitte ueber 2 Bitzeiten uebereinander
  const per = 2 * t.unitsPerBit * t.spu;
  g.strokeStyle = 'rgba(80,220,255,0.22)'; g.lineWidth = 1.2;
  for (let s = per; s + per <= t.samples.length; s += t.unitsPerBit * t.spu) {
    g.beginPath();
    for (let i = 0; i <= per; i++) { const x = (i / per) * W, y = yOf(t.samples[s + i] ?? 0, hTop + 8, hEye); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  }
  g.fillStyle = '#9fe6c4'; g.font = "16px 'Courier New', 'Liberation Mono', monospace";
  g.fillText(`${title}  ${CODES[t.code] ?? t.code}`, 10, 20);
  g.fillText('Auge (2 Bitzeiten)', 10, hTop + 26);
  if (t.opening !== null && t.opening !== undefined) { g.fillStyle = t.opening >= 0.5 ? '#7dffa8' : t.opening >= 0.2 ? '#ffd34a' : '#ff7070'; g.fillText(`Öffnung ${Math.round(t.opening * 100)} %`, W - 170, hTop + 26); }
}
