// Controller-Steuerung (Plan v5 B): Gamepad-API im Standard-Layout (Xbox, PlayStation, Switch Pro).
// Im Spiel: linker Stick laufen, rechter Stick umsehen, A benutzen, B abbrechen, X ausbauen, Y Inventar,
// LB/RB Hotbar, LT zoomen, RT benutzen, L3 ducken, R3 springen, Steuerkreuz hoch Shop / runter Karte, Ansicht Netzplan, Menu Menue.
// In Fenstern: Steuerkreuz oder linker Stick waehlt ein Bedienelement, A klickt, B schliesst, LB/RB wechselt den Reiter.
const DEAD = 0.18; // Totzone der Sticks
const LOOK_SPEED = 2.6; // rad/s bei vollem Ausschlag
const REPEAT_MS = 220; // Wiederholung beim Halten in Menues
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select, textarea, a[href], .card.pick, .level, [tabindex]:not([tabindex="-1"])';

const axis = (v) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

/**
 * on: { look(dyaw, dpitch), use(), cancel(), remove(), inventory(), shop(), map(), plan(), menu(), crouch(), zoom(on),
 *       hotbar(step), uiOpen() -> bool, uiRoot() -> Element|null, uiClose() }
 * Rueckgabe { move: { x, y }, active, poll(dt) } - poll() einmal pro Frame aufrufen.
 */
export function initGamepad(on) {
  const state = { move: { x: 0, y: 0 }, active: false, poll };
  let prev = [];
  let navAt = 0;
  let zoom = false;

  addEventListener('gamepadconnected', (e) => { if (e.gamepad.mapping === 'standard' || e.gamepad.buttons.length >= 16) state.active = true; });
  addEventListener('gamepaddisconnected', () => { state.active = [...(navigator.getGamepads?.() ?? [])].some(Boolean); release(); });

  function release() {
    state.move.x = state.move.y = 0;
    if (zoom) { zoom = false; on.zoom(false); }
  }

  function poll(dt) {
    if (!state.active) return;
    const pad = [...(navigator.getGamepads?.() ?? [])].find(Boolean);
    if (!pad) { release(); return; }
    const now = pad.buttons.map((b) => b.pressed || b.value > 0.5);
    const was = prev;
    const hit = (k) => now[k] && !was[k]; // gerade gedrueckt (Flanke)
    prev = now;
    if (on.uiOpen()) { release(); menu(pad, now, hit); return; }
    clearFocus();
    // ---------- im Raum ----------
    state.move.x = axis(pad.axes[0] ?? 0);
    state.move.y = -axis(pad.axes[1] ?? 0);
    const lx = axis(pad.axes[2] ?? 0), ly = axis(pad.axes[3] ?? 0);
    if (lx || ly) on.look(-lx * Math.abs(lx) * LOOK_SPEED * dt, -ly * Math.abs(ly) * LOOK_SPEED * dt);
    const z = (pad.buttons[B.LT]?.value ?? 0) > 0.4;
    if (z !== zoom) { zoom = z; on.zoom(z); }
    if (hit(B.A) || hit(B.RT)) on.use();
    if (hit(B.B)) on.cancel();
    if (hit(B.X)) on.remove();
    if (hit(B.Y)) on.inventory();
    if (hit(B.LB) || hit(B.LEFT)) on.hotbar(-1);
    if (hit(B.RB) || hit(B.RIGHT)) on.hotbar(1);
    if (hit(B.UP)) on.shop();
    if (hit(B.DOWN)) on.map();
    if (hit(B.VIEW)) on.plan();
    if (hit(B.MENU)) on.menu();
    if (hit(B.L3)) on.crouch();
    if (hit(B.R3)) on.jump?.();
  }

  // ---------- Fenster: raeumliche Navigation ----------
  function menu(pad, now, hit) {
    const root = on.uiRoot();
    if (!root) return;
    if (hit(B.B) || hit(B.MENU)) { on.uiClose(); return; }
    let cur = root.querySelector('.gp-focus');
    if (cur && !root.contains(cur)) cur = null;
    if (hit(B.A) && cur) {
      if (cur.matches('select, textarea, input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=file])')) cur.focus(); else cur.click();
      return;
    }
    if (hit(B.LB) || hit(B.RB)) { tab(root, hit(B.RB) ? 1 : -1); return; }
    const ax = axis(pad.axes[0] ?? 0), ay = axis(pad.axes[1] ?? 0);
    const dx = (now[B.RIGHT] ? 1 : 0) - (now[B.LEFT] ? 1 : 0) || (Math.abs(ax) > 0.5 ? Math.sign(ax) : 0);
    const dy = (now[B.DOWN] ? 1 : 0) - (now[B.UP] ? 1 : 0) || (Math.abs(ay) > 0.5 ? Math.sign(ay) : 0);
    // rechter Stick scrollt den Fensterinhalt
    const sy = axis(pad.axes[3] ?? 0);
    if (sy) root.querySelector('.ui-body')?.scrollBy(0, sy * 18);
    const t = performance.now();
    if (!dx && !dy) { navAt = 0; if (!cur) focus(first(root)); return; }
    if (navAt && t - navAt < REPEAT_MS) return;
    navAt = t;
    focus(cur ? neighbour(root, cur, dx, dy) ?? cur : first(root));
  }

  function items(root) {
    return [...root.querySelectorAll(FOCUSABLE)].filter((e) => e.offsetParent !== null && !e.closest('[hidden]'));
  }
  /** Startpunkt in einem Fenster: Hauptknopf, sonst erste Karte/Level, sonst erstes Element ausser Schliessen/Zurueck */
  function first(root) {
    const all = items(root).filter((e) => !e.classList.contains('ui-close') && !e.closest('.ui-tabs'));
    return all.find((e) => e.matches('.primary')) ?? all.find((e) => e.matches('.level, .card, .card.pick'))
      ?? all.find((e) => !/^\s*←/.test(e.textContent ?? '')) ?? all[0] ?? null;
  }
  /** naechstes Element in Richtung (dx, dy): Abstand der Mittelpunkte, quer zur Richtung doppelt gewichtet */
  function neighbour(root, cur, dx, dy) {
    const c = center(cur);
    let best = null, bestD = Infinity;
    for (const e of items(root)) {
      if (e === cur) continue;
      const p = center(e);
      const along = (p.x - c.x) * dx + (p.y - c.y) * dy;
      if (along <= 4) continue;
      const across = Math.abs((p.x - c.x) * dy) + Math.abs((p.y - c.y) * dx);
      const d = along + across * 2;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }
  function center(e) {
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function focus(e) {
    clearFocus();
    if (!e) return;
    e.classList.add('gp-focus');
    if (document.activeElement && document.activeElement !== e && document.activeElement.matches?.('input, textarea')) document.activeElement.blur();
    e.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  function clearFocus() {
    for (const e of document.querySelectorAll('.gp-focus')) e.classList.remove('gp-focus');
  }
  /** Reiter wechseln: Reiterknoepfe im Fensterkopf (.ui-tabs button) */
  function tab(root, step) {
    const tabs = [...root.querySelectorAll('.ui-tabs button, .tabs button')];
    if (!tabs.length) return;
    const k = Math.max(0, tabs.findIndex((b) => b.classList.contains('on')));
    tabs[(k + step + tabs.length) % tabs.length].click();
    clearFocus();
  }

  return state;
}
