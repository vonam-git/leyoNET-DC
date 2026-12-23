// Plan v18 VR-Fenster (User 2026-12-23): Terminal, Shop, Menue ... direkt in der Brille statt VR zu pausieren.
// Die Fenster bleiben HTML (am Bildschirm sichtbar und bedienbar wie immer). Fuer die Brille wird das offene Fenster
// (.ui-win) als Bild gezeichnet: Klon mit allen Stilregeln -> SVG foreignObject -> Canvas -> Textur einer Tafel vor dem
// Spieler. Chromium (Chrome, Edge, Quest-Browser) sperrt die Leinwand dabei nicht (Test 2026-12-23).
// Bedienen: Der Zielstrahl trifft die Tafel, der Punkt wird auf das echte Fenster umgerechnet (elementsFromPoint) und
// bekommt nachgestellte Maus-Ereignisse - so laufen alle bestehenden Klick-Handler unveraendert.
// Tippen: Ist ein Textfeld im Fenster aktiv, erscheint darunter eine Tastatur (Quest ohne Tastatur); Enter, Tab und
// Pfeile gehen als keydown an das Feld wie bei den Touch-Tasten des Terminals. Eine echte Tastatur am PC geht weiter.
import * as THREE from 'three';

const PX = 2; // Bildpunkte je CSS-Pixel (Schaerfe)
const M_PER_PX = 1.5 / 980; // normales Fenster = 1.5 m breit
const MAX_W = 2.0;
const DIST = 1.25; // m vor dem Kopf
const DIRTY_MS = 150; // fruehestens so oft neu zeichnen
const BEAT_MS = 1000; // sonst einmal je Sekunde (Leinwaende, Uhr)
const KBD_W = 1.0;
const CLICKABLE = 'button, a[href], label, select, input, textarea, summary, [role=button], [onclick], [tabindex]';

const KEYS = {
  abc: ['1234567890', 'qwertzuiop', 'asdfghjkl-', 'yxcvbnm./:'],
  sym: ['!"#$%&/()=', '@?_+*\'<>|\\', '[]{};,~^`§', 'äöüéàè€£,;'],
};
const BOTTOM = [['⇧', 1.2, 'shift'], ['?123', 1.2, 'sym'], ['', 3, ' '], ['⌫', 1.2, 'Backspace'], ['Tab', 1, 'Tab'], ['↑', 0.8, 'ArrowUp'], ['↓', 0.8, 'ArrowDown'], ['⏎', 0.8, 'Enter']];
const KW = 120, KH = 100, KPAD = 10; // Tastatur-Canvas 1200 x 520

const isText = (t) => !!t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|reset|file|color)$/.test(t.type)));

let css = null, cssN = -1;
/** Alle Stilregeln der Seite als Text; :root/html/body zeigen auf die Huelle im Bild */
function pageCss() {
  if (css && cssN === document.styleSheets.length) return css;
  let t = '';
  for (const s of document.styleSheets) {
    try { for (const r of s.cssRules) t += `${r.cssText}\n`; } catch { /* fremde Herkunft: gibt es im Spiel nicht */ }
  }
  t = t.replace(/(^|[\s,{}>+~(])(:root|html|body)(?![\w-])/g, (m, a, b) => a + (b === 'body' ? '.vrx-body' : '.vrx-root'));
  const vars = [...new Set(t.match(/--[\w-]+(?=\s*:)/g) ?? [])];
  css = { text: t, vars };
  cssN = document.styleSheets.length;
  return css;
}

const imgCache = new Map(); // src -> data-URL (Bilder muessen im SVG eingebettet sein)
function dataUrl(src, onReady) {
  if (!src || src.startsWith('data:')) return src;
  if (imgCache.has(src)) return imgCache.get(src);
  imgCache.set(src, '');
  fetch(src).then((r) => r.blob()).then((b) => new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }))
    .then((u) => { imgCache.set(src, u); onReady(); }).catch(() => {});
  return '';
}

/** Klon des Fensters mit Eingabewerten, Scroll-Stand, Leinwaenden als Bild, Fokus und Zeiger-Markierung */
function cloneWin(win, hover, onImg) {
  const c = win.cloneNode(true);
  const a = [win, ...win.querySelectorAll('*')], b = [c, ...c.querySelectorAll('*')];
  const focus = document.activeElement;
  const hot = hover?.closest?.(CLICKABLE);
  for (let i = 0; i < a.length; i++) {
    const o = a[i], k = b[i];
    if (o.tagName === 'INPUT') {
      if (o.type === 'checkbox' || o.type === 'radio') { if (o.checked) k.setAttribute('checked', ''); else k.removeAttribute('checked'); } else k.setAttribute('value', o.value);
    } else if (o.tagName === 'TEXTAREA') k.textContent = o.value;
    else if (o.tagName === 'SELECT') [...o.options].forEach((op, j) => { if (op.selected) k.options[j]?.setAttribute('selected', ''); else k.options[j]?.removeAttribute('selected'); });
    else if (o.tagName === 'CANVAS') {
      const img = document.createElement('img');
      for (const at of o.attributes) img.setAttribute(at.name, at.value);
      try { img.src = o.toDataURL(); } catch { /* gesperrt */ }
      img.style.width = `${o.offsetWidth}px`;
      img.style.height = `${o.offsetHeight}px`;
      k.replaceWith(img);
      continue;
    } else if (o.tagName === 'IMG') k.setAttribute('src', dataUrl(o.currentSrc || o.src, onImg));
    if (o.scrollTop || o.scrollLeft) { // Scroll-Stand: Inhalt verschieben (im Bild gibt es kein Scrollen)
      const sh = `${-o.scrollLeft}px ${-o.scrollTop}px`;
      if ([...k.childNodes].every((n) => n.nodeType === 1 || !n.textContent.trim())) for (const ch of k.children) ch.style.translate = sh;
      else { const w = document.createElement('div'); w.style.translate = sh; w.append(...k.childNodes); k.append(w); }
    }
    if (o === focus) k.style.outline = '3px solid #f59e0b';
    else if (o === hot) { k.style.outline = '3px solid #7fd3ff'; k.style.outlineOffset = '-2px'; }
  }
  return c;
}

function plane(w, h, order) {
  const canvas = document.createElement('canvas');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  mesh.scale.set(w, h, 1);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  return { canvas, ctx: canvas.getContext('2d'), tex, mesh };
}

export class VRPanel {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'vr_fenster';
    this.group.visible = false;
    this.win = null; // offenes .ui-win
    this.view = plane(1, 1, 990);
    this.view.mesh.name = 'vr_fenster_bild';
    this.kbd = plane(KBD_W, KBD_W * 520 / 1200, 991);
    this.kbd.mesh.name = 'vr_tastatur';
    this.kbd.mesh.visible = false;
    this.kbd.canvas.width = 1200;
    this.kbd.canvas.height = 520;
    this.help = plane(0.9, 0.9 / 16, 991);
    this.help.canvas.width = 1024;
    this.help.canvas.height = 64;
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.008, 20), new THREE.MeshBasicMaterial({ color: 0x7fd3ff, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    this.dot.renderOrder = 995;
    this.dot.visible = false;
    this.group.add(this.view.mesh, this.kbd.mesh, this.help.mesh, this.dot);
    this.layer = 'abc';
    this.shift = false;
    this.keys = this._layout();
    this.hotKey = null;
    this.hover = null; // Element unter dem Zeiger (echtes Fenster)
    this.pt = null; // Bildschirmpunkt
    this.pressEl = null;
    this.drag = null; // Schieberegler
    this.dirty = true;
    this.busy = false;
    this.lastDraw = 0;
    this.drawMs = 0;
    this.renders = 0;
    this.ray = new THREE.Raycaster();
    this._v = new THREE.Vector3();
    this._d = new THREE.Vector3();
    this.obs = new MutationObserver(() => { this.dirty = true; });
    this._mark = () => { this.dirty = true; };
    this._drawHelp();
  }

  get open() { return !!this.win; }
  get kbdShown() { return this.kbd.mesh.visible; }

  /** Fenster zeigen (vor dem Kopf) bzw. wechseln */
  show(win, camera) {
    if (this.win === win) return;
    this.hide();
    this.win = win;
    this.obs.observe(win, { subtree: true, childList: true, attributes: true, characterData: true });
    for (const t of ['input', 'change', 'focusin', 'focusout']) win.addEventListener(t, this._mark);
    win.addEventListener('scroll', this._mark, true);
    this.dirty = true;
    this.place(camera);
    this.group.visible = true;
  }

  hide() {
    if (!this.win) return;
    this.obs.disconnect();
    for (const t of ['input', 'change', 'focusin', 'focusout']) this.win.removeEventListener(t, this._mark);
    this.win.removeEventListener('scroll', this._mark, true);
    this.win = null;
    this.hover = this.pressEl = this.drag = null;
    this.group.visible = false;
  }

  /** Tafel vor den Kopf stellen (beim Oeffnen und nach dem Drehen) */
  place(camera) {
    const head = camera.getWorldPosition(this._v);
    const d = camera.getWorldDirection(this._d);
    d.y = 0;
    if (d.lengthSq() < 1e-6) d.set(0, 0, -1);
    d.normalize();
    this.group.position.set(head.x + d.x * DIST, head.y - 0.15, head.z + d.z * DIST);
    this.group.lookAt(head.x, head.y - 0.15, head.z);
    this.group.updateMatrixWorld(true);
  }

  /** Pro Bild: Zielstrahl (aus `aim`), Abzug gedrueckt?, Scroll (-1..1), dt. Rueckgabe: Abstand des Treffers oder null */
  update(aim, trigger, scroll, dt) {
    if (!this.win) return null;
    if (!this.win.isConnected) { this.hide(); return null; }
    const focus = document.activeElement;
    const kb = isText(focus) && this.win.contains(focus);
    if (kb !== this.kbd.mesh.visible) { this.kbd.mesh.visible = kb; this._layoutMeshes(); this._drawKbd(); }
    const now = performance.now();
    if (!this.busy && ((this.dirty && now - this.lastDraw > DIRTY_MS) || now - this.lastDraw > BEAT_MS)) this._render();

    const o = this._v.setFromMatrixPosition(aim.matrixWorld);
    const d = this._d.set(0, 0, -1).transformDirection(aim.matrixWorld);
    this.ray.set(o, d);
    const hit = this.ray.intersectObjects(kb ? [this.view.mesh, this.kbd.mesh] : [this.view.mesh], false)[0];
    this.dot.visible = !!hit;
    let key = null;
    if (hit) {
      this.dot.position.copy(this.group.worldToLocal(hit.point.clone()));
      this.dot.quaternion.copy(hit.object.quaternion);
      this.dot.position.add(new THREE.Vector3(0, 0, 0.002).applyQuaternion(hit.object.quaternion));
      if (hit.object === this.kbd.mesh) key = this._keyAt(hit.uv);
      else this._pointer(hit.uv);
    }
    if (!hit || hit.object !== this.view.mesh) { if (this.hover) { this.hover = null; this.dirty = true; } }
    if (key !== this.hotKey) { this.hotKey = key; this._drawKbd(); }

    // Abzug: Flanken
    if (trigger && !this.wasTrigger) {
      if (key) this.pressKey(key);
      else if (hit?.object === this.view.mesh) this._down();
    } else if (!trigger && this.wasTrigger) this._up();
    else if (trigger && this.drag) this._range(this.drag, this.pt.x);
    this.wasTrigger = trigger;
    if (scroll && this.hover) this._scroll(this.hover, scroll * 900 * dt);
    return hit ? hit.distance : null;
  }

  // ---------- Fenster bedienen ----------
  _pointer(uv) {
    const r = this.win.getBoundingClientRect();
    const x = r.left + uv.x * r.width, y = r.top + (1 - uv.y) * r.height;
    const moved = !this.pt || Math.abs(this.pt.x - x) + Math.abs(this.pt.y - y) > 1;
    this.pt = { x, y };
    if (!moved) return;
    // elementsFromPoint: die Spiel-Leinwand kann waehrend VR obenauf liegen (z. B. im Emulator)
    const el = document.elementsFromPoint(x, y).find((t) => this.win.contains(t)) ?? null;
    if (el) this._fire(el, ['pointermove', 'mousemove'], this.drag || this.pressEl ? 1 : 0);
    if (el?.closest(CLICKABLE) !== this.hover?.closest?.(CLICKABLE)) this.dirty = true;
    this.hover = el;
  }

  _fire(el, types, buttons = 0) {
    const init = { bubbles: true, cancelable: true, composed: true, view: window, clientX: this.pt.x, clientY: this.pt.y, button: 0, buttons };
    for (const t of types) el.dispatchEvent(t.startsWith('pointer') ? new PointerEvent(t, { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true }) : new MouseEvent(t, init));
  }

  _down() {
    const el = this.hover;
    this.pressEl = el;
    if (!el) return;
    this._fire(el, ['pointerdown', 'mousedown'], 1);
    if (el.matches('input[type=range]')) { this.drag = el; this._range(el, this.pt.x); }
    this.dirty = true;
  }

  _up() {
    const el = this.hover, from = this.pressEl;
    this.pressEl = null;
    if (this.drag) { this.drag.dispatchEvent(new Event('change', { bubbles: true })); this.drag = null; return; }
    if (!el || !from) return;
    this._fire(el, ['pointerup', 'mouseup']);
    if (!(from === el || from.contains(el) || el.contains(from))) return;
    const f = el.closest('input, textarea, select, button, a[href], summary, [tabindex]');
    const sel = el.closest('select');
    if (sel) { // Auswahlliste: in der Brille gibt es kein Aufklappen - naechste Option
      sel.focus({ preventScroll: true });
      const n = sel.options.length;
      if (n) { sel.selectedIndex = (sel.selectedIndex + 1) % n; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); }
    } else {
      if (f) f.focus({ preventScroll: true });
      this._fire(el, ['click']);
    }
    this.dirty = true;
  }

  _range(el, x) {
    const r = el.getBoundingClientRect();
    const min = Number(el.min || 0), max = Number(el.max || 100), step = Number(el.step) || 1;
    const f = Math.min(1, Math.max(0, (x - r.left) / r.width));
    const v = Math.round((min + f * (max - min)) / step) * step;
    if (String(v) === el.value) return;
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  _scroll(el, dy) {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(s.overflowY)) { e.scrollTop += dy; this.dirty = true; return; }
    }
  }

  // ---------- Tastatur ----------
  _layout() {
    const out = [];
    for (const layer of ['abc', 'sym']) {
      KEYS[layer].forEach((row, r) => [...row].forEach((ch, i) => out.push({ layer, ch, x: KPAD + i * KW, y: KPAD + r * KH, w: KW, h: KH })));
      let x = KPAD;
      for (const [label, w, code] of BOTTOM) { out.push({ layer, label, code, x, y: KPAD + 4 * KH, w: w * KW, h: KH }); x += w * KW; }
    }
    return out;
  }

  _keyAt(uv) {
    const x = uv.x * 1200, y = (1 - uv.y) * 520;
    return this.keys.find((k) => k.layer === this.layer && x >= k.x && x < k.x + k.w && y >= k.y && y < k.y + k.h) ?? null;
  }

  /** Taste druecken (auch fuer Tests): Zeichen ins aktive Feld, Sondertasten als keydown */
  pressKey(k) {
    if (k.code === 'shift') { this.shift = !this.shift; this._drawKbd(); return; }
    if (k.code === 'sym') { this.layer = this.layer === 'abc' ? 'sym' : 'abc'; this.hotKey = null; this._drawKbd(); return; }
    const t = document.activeElement;
    if (!isText(t)) return;
    const ch = k.ch ? (this.shift ? k.ch.toUpperCase() : k.ch) : k.code === ' ' ? ' ' : null;
    const key = ch ?? k.code;
    const go = t.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    if (go && (ch || key === 'Backspace')) {
      let s = null, e = null;
      try { s = t.selectionStart; e = t.selectionEnd; } catch { /* Zahlenfeld */ }
      if (s === null) t.value = ch ? t.value + ch : t.value.slice(0, -1);
      else if (ch) t.setRangeText(ch, s, e, 'end');
      else if (s !== e) t.setRangeText('', s, e, 'end');
      else if (s > 0) t.setRangeText('', s - 1, s, 'end');
      t.dispatchEvent(new InputEvent('input', { bubbles: true, data: ch, inputType: ch ? 'insertText' : 'deleteContentBackward' }));
    }
    t.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    if (ch && this.shift) { this.shift = false; this._drawKbd(); }
    this.dirty = true;
  }

  /** Zeichenfolge tippen (Tests) */
  type(text) {
    for (const ch of text) {
      if (ch === '\n') { this.pressKey({ code: 'Enter' }); continue; }
      const low = ch.toLowerCase();
      const k = this.keys.find((q) => q.ch === low && (q.ch === ch || ch !== low)) ?? this.keys.find((q) => q.ch === ch);
      if (k) { this.shift = ch !== low; this.pressKey(k); } else if (ch === ' ') this.pressKey({ code: ' ' });
    }
  }

  _drawKbd() {
    if (!this.kbd.mesh.visible) return;
    const g = this.kbd.ctx;
    g.clearRect(0, 0, 1200, 520);
    g.fillStyle = 'rgba(16,20,28,0.92)';
    g.beginPath();
    g.roundRect(0, 0, 1200, 520, 24);
    g.fill();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const k of this.keys) {
      if (k.layer !== this.layer) continue;
      const on = k === this.hotKey || (k.code === 'shift' && this.shift) || (k.code === 'sym' && this.layer === 'sym');
      g.fillStyle = on ? '#7fd3ff' : k.ch ? '#2b3543' : '#1f2833';
      g.beginPath();
      g.roundRect(k.x + 5, k.y + 5, k.w - 10, k.h - 10, 12);
      g.fill();
      g.fillStyle = on ? '#0e131b' : '#eef2f7';
      const label = k.ch ? (this.shift ? k.ch.toUpperCase() : k.ch) : k.code === 'sym' ? (this.layer === 'abc' ? '?123' : 'abc') : k.label;
      g.font = `600 ${label.length > 2 ? 36 : 48}px system-ui, sans-serif`;
      g.fillText(label, k.x + k.w / 2, k.y + k.h / 2 + 2);
    }
    this.kbd.tex.needsUpdate = true;
  }

  _drawHelp() {
    const g = this.help.ctx;
    g.clearRect(0, 0, 1024, 64);
    g.fillStyle = 'rgba(16,20,28,0.8)';
    g.beginPath();
    g.roundRect(0, 0, 1024, 64, 20);
    g.fill();
    g.fillStyle = '#eef2f7';
    g.font = '600 30px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Abzug: klicken  ·  rechter Stick: scrollen  ·  Griff oder B: schliessen', 512, 33);
    this.help.tex.needsUpdate = true;
  }

  _layoutMeshes() {
    const h = this.view.mesh.scale.y;
    const up = this.kbd.mesh.visible ? 0.18 : 0; // mit Tastatur das Fenster anheben, sonst liegt sie zu tief im Blick
    this.view.mesh.position.set(0, up, 0);
    this.help.mesh.position.set(0, up + h / 2 + 0.05, 0);
    const kh = this.kbd.mesh.scale.y;
    // Tastatur unter dem Fenster, naeher und nach oben geneigt wie auf einem Pult
    this.kbd.mesh.rotation.set(-0.6, 0, 0);
    this.kbd.mesh.position.set(0, up - h / 2 - 0.06 - (kh / 2) * Math.cos(0.6), 0.3);
  }

  // ---------- Bild ----------
  async _render() {
    const win = this.win;
    this.busy = true;
    this.dirty = false;
    const t0 = performance.now();
    try {
      const r = win.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      const { text, vars } = pageCss();
      const cs = getComputedStyle(document.documentElement);
      const root = document.createElement('div');
      root.className = `vrx-root ${document.documentElement.className}`;
      root.style.cssText = `${vars.map((v) => `${v}:${cs.getPropertyValue(v)}`).join(';')};color-scheme:${cs.colorScheme};width:${w}px;height:${h}px;overflow:hidden;background:transparent`;
      const body = document.createElement('div');
      body.className = `vrx-body ${document.body.className}`;
      body.style.cssText = `width:${w}px;height:${h}px;overflow:hidden;background:transparent`;
      const ov = document.createElement('div');
      ov.className = 'ui-overlay';
      ov.style.cssText = 'position:static;display:block;background:transparent;inset:auto';
      const c = cloneWin(win, this.hover, this._mark);
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
      c.style.margin = '0';
      const st = document.createElement('style');
      st.textContent = text;
      ov.append(c);
      body.append(ov);
      root.append(st, body);
      const xml = new XMLSerializer().serializeToString(root);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * PX}" height="${h * PX}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${xml}</foreignObject></svg>`;
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      await img.decode();
      if (this.win !== win) return;
      const v = this.view;
      if (v.canvas.width !== w * PX || v.canvas.height !== h * PX) { // neue Groesse: Textur neu anlegen
        v.canvas.width = w * PX;
        v.canvas.height = h * PX;
        v.tex.dispose();
        const mw = Math.min(MAX_W, w * M_PER_PX);
        v.mesh.scale.set(mw, mw * h / w, 1);
        this._layoutMeshes();
      }
      v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
      v.ctx.drawImage(img, 0, 0, v.canvas.width, v.canvas.height);
      v.tex.needsUpdate = true;
      this.renders++;
    } catch (e) {
      this.error = String(e?.message ?? e);
    } finally {
      this.busy = false;
      this.lastDraw = performance.now();
      this.drawMs = this.lastDraw - t0;
    }
  }
}
