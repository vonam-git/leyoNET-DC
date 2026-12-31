import * as THREE from 'three';
import { bildWieBlender } from './bild.js'; // zuerst: aendert Shader-Bausteine von three
import { Umgebungsverdeckung } from './ssao.js'; // HD: GTAO (User 2026-12-24)
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
// Figur vorerst AUS (User-Entscheid 2026-11-19): reine Ego-Perspektive. Code bleibt, CHARACTER = true
// (mit lokaler assets/out/character.glb) bringt Third-Person (V), Mixamo-Figur und Aktionen 1/2/3 zurueck. Abweichung von KONZEPT Kap. 1/4/5.
const CHARACTER = false;
// Plan v3: leerer Raum v3 + Bausatz (Geraete werden gekauft und zur Laufzeit eingebaut)
import roomUrl from '../../assets/out/room_v3.glb?url';
import kitUrl from '../../assets/out/kit.glb?url';
import envUrl from '../../assets/out/room_v3_env.hdr?url';
import himmelUrl from '../../assets/out/himmel.jpg?url'; // Plan v17 A: HDRI-Himmel (Poly Haven, CC0)
import naturUrl from '../../assets/out/aussen_natur.glb?url'; // Plan v17 A: Baeume, Buesche, Weg
import kabelUrl from '../../assets/out/kabel.glb?url'; // G07: Stecker, Binder, Mantel-Materialien
import figurUrl from '../../assets/out/figur.glb?url'; // Plan v16 T1: Gliederpuppe der Mitspieler (erst im Team geladen)
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import officeUrl from '../../assets/out/office_v1.glb?url';
import officeExtUrl from '../../assets/out/office_ext.glb?url'; // Plan v14 C3: Ostfluegel
import kitJson from '../../assets/out/kit.kit.json';
import { CharacterAnimator } from './character.js';
import { prepareRoom, resolveCollisions } from './room.js';
import { batchRoom } from './batch.js';
import { addGraffiti } from './graffiti.js';
import { setOwnEnv, setOwnEnvMap } from './unify.js';
import { PortInteraction } from './interact.js';
import { CableManager, deviceHulls, rackWalls, roomObstacles } from './cables.js';
import { kabelteile } from './kabelteile.js';
import { HARDWARE, KIT_ENV, kitEnvLevel, Placement } from './placement.js';
import { addPortLabels, cableFlags, deviceLabels, disposeDeviceLabels } from './labels.js';
import * as leyonet from '@leyonet/core'; // Simulationskern (vendor/leyonet, AGPL-3.0-or-later)
import { CASH_CHF, RoomManifest, defaultCableLabel, defaultLabel, reduceState } from './kern.js';
import { ATTACKS, EmbeddedKern, FAULTS } from './embedded-kern.js';
import { BUERO_OFFEN, DESKTOP, apiBase, apiFetch, hasWebGL2, versionBlock } from './desktop.js'; // Plan v14 C8
import { Papierkorb } from './papierkorb.js'; // Easteregg
import { Wandschrank } from './wandschrank.js'; // Glastuer des Wandschranks (STATUS 2026-12-16)
import { Baustelle } from './baustelle.js'; // Hausplan: Leiter + offene Deckenplatte beim Elektriker
import { FAULT_FEATURE, FEATURE_BY_ID, effective, levelMissing } from './features.js'; // Plan v14 C2 // leyoNET-Simulationskern (vendor/leyonet)
import { verbundLevel } from './verbund.js';
import { kannUeben, uebungLevel } from './uebung.js';
import { LEVELS, levelById, readyScenario, setCustomLevels } from './levels.js';
import { awardsFor } from './awards.js';
import { assetUrl, HD_BYTES, hdWanted, sharpen } from './hd.js';
import { AutoAufloesung, depthPrepass } from './leistung.js';
import { hinweise, kaufliste, schrittStand } from './anleitung.js';
import { cableGrade } from './ordnung.js';
import { loadLocal, profileOf, recordRun } from './profile.js';
import { chatLine, GameUI, toast } from './ui.js';
import { drawPlan, drawRoomMap, drawWall, fitView, planModel, roomMapScale, setWallLogo, THEME } from './netplan.js';
import { LOGO_URL } from './logo.js';
import { SpeedTimer } from './timer.js';
import { Classroom, errorText } from './classroom.js';
import { initTouch } from './touch.js';
import { initOffline } from './offline.js';
import { CoolingView } from './cooling.js';
const coolingView = new CoolingView(); // Plan v10 B1
import { initGamepad } from './gamepad.js';
import { Incidents } from './incidents.js';
import { Team, teamError } from './team.js';
import { Avatars, TEAM_COLORS } from './avatars.js';
import { VERSION } from './info.js';
import { ACTIONS, normCode, pixelRatio, QUALITY, Settings } from './settings.js';
import { buildSave, checkSave, compareMark, MAX_FILE, parseSave, saveName, saveSize, sizeText } from './saves.js';
import { Unlock } from './freischaltung.js';
import { openDownload, openHelp, openSaves, openSettings, openUnlock, openWelcome } from './menus.js';
import { Sound } from './sound.js';
import { ZutrittView } from './zutritt.js';
import { Boden, LIFT_REACH } from './boden.js';
import { VR, IN_APP_WEBVIEW } from './vr.js';
import { Gang, DOOR_REACH } from './gang.js';
import { bauzaun } from './bauzaun.js';
import { ladeanzeige } from './ladeanzeige.js';
import { Office, areaAt, officeWalls } from './office.js';
import { doseOfNode, siteManifest, officeManifest } from './site.js';
import { Coverage } from './coverage.js'; // Plan v14 C6
import { Aussen } from './aussen.js';
import { Licht, zonesFrom, zoneOfSwitch } from './licht.js';
import { Kontakt } from './kontakt.js';
import './style.css'; // Designsystem
// Raum-Manifest (E1): liegt beim Kern; LocalKern laedt es hier stellvertretend
import roomManifest from '../../assets/out/room_v3.manifest.json';
// Plan v14 C3: Buero-Manifest = office_v1 + Ostfluegel (site.js)
const SITE = siteManifest(roomManifest, officeManifest); // Plan v13 B3: Serverraum + Buerotrakt (Plaetze fuer den Kern)

// Level / Szenarien: game/src/levels.js (spaeter YAML im Kern - docs/SCENARIO_API.md Kap. 5)
let currentLevel = null;

const log = import.meta.env.DEV ? console.log.bind(console) : () => {}; // Diagnose nur im Dev-Server

// ---------- Konstanten ----------
const SPEED = { walk: 1.5, run: 4.0, crouch: 0.9 }; // m/s
const HEAD_H = 1.62; // Kopfhoehe Ego-Modus
const HEAD_H_CROUCH = 1.0;
const HEAD_H_SIT = 1.17; // Augenhoehe sitzend (Stuhl 0.47 m)
const THIRD_DIST = 2.6;
const CAM_MARGIN = 0.2; // Abstand der Third-Person-Kamera zu Waenden
const PLAYER_R = 0.25; // Kollisionsradius der Figur
const THIRD_H = 1.7;
const CAM_LERP = 8; // 1/s, Glaettung camPos.lerp
const TURN_LERP = 12; // 1/s, Figur dreht sich in Laufrichtung
const MOUSE_SENS = 0.0022;

// ---------- Einstellungen + Zugangscode ----------
const settings = new Settings(undefined, () => applySettings());
// Klang: der Browser erlaubt ihn erst nach einer Eingabe
const sound = new Sound(settings.volume);
for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, () => sound.ensure(), { passive: true });
const unlock = new Unlock();

// ---------- Renderer / Szene ----------
// Plan v14 C8: ohne WebGL2 (alte Grafiktreiber, v. a. in der WebView der Desktop-App) laeuft die 3D-Ansicht nicht
if (!hasWebGL2()) {
  document.body.replaceChildren(Object.assign(document.createElement('div'), { className: 'nogl', role: 'alert',
    innerHTML: '<h1>3D-Grafik nicht verfügbar</h1><p>Dieses Gerät bietet kein WebGL2. Bitte den Grafiktreiber aktualisieren'
      + (DESKTOP ? ' (Windows Update bzw. Hersteller der Grafikkarte) oder leyoNET DC im Browser öffnen: <b>dc.leyonet.ch</b>.' : ' oder einen aktuellen Browser verwenden.') + '</p>' }));
  throw new Error('kein WebGL2');
}
const aaNow = QUALITY[settings.quality].aa; // nur beim Erzeugen waehlbar
const hdNow = hdWanted(settings.quality); // Plan v15: HD-Satz wird beim Start gewaehlt, Wechsel = neu laden
const renderer = new THREE.WebGLRenderer({ antialias: aaNow, powerPreference: 'high-performance' });
if (!import.meta.env.DEV) renderer.debug.checkShaderErrors = false; // Protokoll lesen haelt das erste Bild je Shader ~60 ms an
// Gefundene Stufe je Grafikstufe merken (Plan v17: die Umschaltung kostet in HD ~90 ms - einmal beim Laden statt beim Gehen)
const autoRes = new AutoAufloesung({
  get: () => { try { return localStorage.getItem(`leyonet-dc.aufloesung.${settings.quality}`); } catch { return null; } },
  set: (s) => { try { localStorage.setItem(`leyonet-dc.aufloesung.${settings.quality}`, String(s)); } catch { /* gesperrt */ } },
});
const applyRatio = () => !renderer.xr.isPresenting && renderer.setPixelRatio(pixelRatio(settings.quality, window.devicePixelRatio) * (settings.autoRes ? autoRes.scale : 1));
applyRatio();
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
bildWieBlender(renderer); // AgX wie Blender (F2, bild.js)
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1d22);
scene.fog = new THREE.Fog(0x1b1d22, 25, 60);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 200);
const ao = new Umgebungsverdeckung(renderer, scene, camera); // nur HD-Stufe, abschaltbar (Einstellungen -> Grafik)
let aoPaused = false, aoSlow = 0; // zu langsam -> fuer diese Sitzung aus (trackFps)
const aoOn = () => hdNow && settings.ssao && !aoPaused; // hdNow: HD-Satz geladen (Stufe HD bzw. im Dev-Server ?hd=1)

// Plan v18: VR-Brille (WebXR). Alle Treffer-Abfragen zielen ueber vr.aim (ohne VR = Fadenkreuz der Spielkamera).
let vrMove = null; // Stick-Eingabe in VR (statt Tastatur/Gamepad), pro Bild aus vr.update
let vrWasFirst = true;
const vr = new VR({ renderer, scene, camera, on: {
  player: () => player,
  yaw: () => yaw,
  moveBy: (dx, dz) => { // physisch gehen: in Teilschritten mit Kollision wie beim Laufen
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
    for (let k = 0; k < n; k++) {
      player.position.x += dx / n;
      player.position.z += dz / n;
      if (room) resolveCollisions(player.position, PLAYER_R, room.colliders);
    }
  },
  use: () => { if (ui && !ui.open && !classroom.blocked) useTarget(); },
  cancel: () => cancelCable(),
  hotbar: (step) => {
    if (!ui || !hotbarItems.length) return;
    const k = hotbarItems.indexOf(room.cables.selected ?? null);
    selectSlot((k + step + hotbarItems.length) % hotbarItems.length);
  },
  menu: () => ui && openMenu(),
  panel: () => ui?.overlay?.querySelector('.ui-win') ?? null, // offenes Fenster -> Tafel in der Brille
  closeUi: () => ui?.close(),
  blocked: () => classroom.blocked,
  flash: (t, ms, kind) => flash(t, ms, kind),
  started: () => {
    if (document.pointerLockElement) document.exitPointerLock();
    vrWasFirst = firstPerson;
    firstPerson = true;
    if (player) player.visible = false;
    zoomHeld = false;
  },
  ended: () => {
    vrMove = null;
    firstPerson = vrWasFirst;
    if (player) player.visible = !firstPerson;
    snapCamera = true;
  },
} });

// Reflexionen (Metall!) ueber PMREM. F1 (2026-12-22): Umgebung aus dem echten Raum, Panorama aus Blender
// (blender/tasks/env_v3.py, linear). Bis es geladen ist: RoomEnvironment (darum andere Staerke, ENV).
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const ENV = { an: 0.35, aus: 0.12 }; // Staerke bei Licht an/aus; nach dem Laden des Panoramas: ENV_RAUM
const ENV_RAUM = { an: 0.6, aus: 0.2 }; // Boden wie Blender (Grauwert 122 zu 120), Licht aus im selben Verhaeltnis wie vorher
scene.environmentIntensity = ENV.an;
assetUrl('room_v3_env', envUrl, hdNow && !!HD_BYTES.umgebung, 'hdr').then((u) => new RGBELoader().loadAsync(u.url)).then((t) => {
  t.mapping = THREE.EquirectangularReflectionMapping;
  const alt = scene.environment;
  scene.environment = pmrem.fromEquirectangular(t).texture;
  t.dispose();
  alt.dispose();
  setOwnEnvMap(scene.environment, scene.environmentRotation);
  const an = scene.environmentIntensity === ENV.an;
  Object.assign(ENV, ENV_RAUM);
  KIT_ENV.f = KIT_ENV.raum;
  scene.environmentIntensity = an ? ENV.an : ENV.aus;
  setOwnEnv(kitEnvLevel(scene));
}).catch((e) => log('[umgebung] Panorama nicht geladen, bleibt bei RoomEnvironment', e?.message ?? e));
// Lightmaps tragen das diffuse Licht im Raum; Hemi nur als Grundlicht (Figur, Rack ohne Bake).
const hemi = new THREE.HemisphereLight(0xdfe6ff, 0x3a3530, 1.4);
scene.add(hemi);
// Aufheller von unten ausserhalb des Serverraums (2026-12-31): Geraete haben als Umgebung das Panorama des Serverraums, nach unten
// sieht es dort den dunklen Doppelboden. Der AP an der Buerodecke wirkte darum grau (Grauwert 102) statt weiss wie die gebackenen
// Rauchmelder aus demselben Kunststoff daneben (176-212). Nur Licht von unten (Himmel schwarz), warm wie Tische, Boden und Waende;
// gebackene Flaechen nimmt bild.js aus. Immer in der Szene (Intensitaet 0), damit beim Zonenwechsel kein Shader neu kompiliert.
const FILL = 2.0;
const fill = new THREE.HemisphereLight(0x000000, 0xffe8d0, 0);
scene.add(fill);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(4, 8, 3);
scene.add(sun);

// Boden (Platzhalter bis der Raum-GLB geladen wird)
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x5b5f66, roughness: 0.85, metalness: 0.0 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const grid = new THREE.GridHelper(60, 100, 0x30343a, 0x464a52); // 0.6 m = Raised-Floor-Raster
grid.position.y = 0.002;
scene.add(grid);

// Blob-Schatten unter der Figur (keine Echtzeit-Schatten, KONZEPT Kap. 3)
const blob = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.9),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.005;
  m.renderOrder = 1;
  scene.add(m);
  return m;
})();

// ---------- Loader (Draco + KTX2 fuer die Raum-/Geraete-GLBs) ----------
const draco = new DRACOLoader().setDecoderPath('./decoders/draco/');
const ktx2 = new KTX2Loader().setTranscoderPath('./decoders/basis/').detectSupport(renderer);
// Desktop-GPU (BC7 da): kein ASTC. WebKitGTK (Linux-App) meldet ASTC, zeigt diese Texturen aber schwarz oder weiss (2026-12-16, Intel/Mesa).
if (ktx2.workerConfig.bptcSupported) ktx2.workerConfig.astcSupported = false;
{ const img = new Image(); img.onload = () => setWallLogo(img); img.src = LOGO_URL; } // Original-Logo im Wand-Netzplan
const loader = new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2);

// ---------- Input ----------
const keys = new Set();
let yaw = 0;
let pitch = -0.15;
let firstPerson = !CHARACTER;
let crouched = false;

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (classroom.blocked) { e.preventDefault(); return; }
  if (e.altKey && e.shiftKey && e.code === 'KeyG') { e.preventDefault(); addCash(); return; } // G wie Geld
  if (ui?.open) {
    if (e.code === 'Escape') { if (performance.now() - menuAt > 300) ui.close(); return; } // derselbe Tastendruck, der das Menue geoeffnet hat
    // dieselbe Taste schliesst ihr Fenster wieder (Shop B, Inventar I, Netzplan N ...), ausser beim Tippen in ein Feld
    const act = settings.actionOf(e.code);
    if (act && act === ui.openedBy && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.closest?.('input, textarea, select')) { e.preventDefault(); ui.close(); }
    return; // Fenster offen: keine Bewegung, kein E
  }
  if (e.code === 'Escape') { if (ui && !document.pointerLockElement) openMenu(); return; } // Maus ist schon frei: Esc oeffnet das Menue
  if (e.ctrlKey || e.altKey || e.metaKey) return; // Browser-Befehle (Strg+R usw.) sind keine Spieltasten
  const act = settings.actionOf(e.code);
  if (act) e.preventDefault(); // Zeichen nicht ins neu fokussierte Eingabefeld tippen, Leertaste/Pfeile nicht scrollen
  if (!ui || !room?.bereit) return; // Raum oder Geraete laden noch
  if (act && WINDOW_ACTIONS[act]) { WINDOW_ACTIONS[act](); if (ui.open) ui.openedBy = act; return; }
  lockPointer(); // nach Esc gibt der Browser die Maus erst beim naechsten Tastendruck wieder her
  keys.add(normCode(e.code));
  if (e.code === 'KeyV' && CHARACTER) togglePerspective();
  if (act === 'crouch') toggleCrouch();
  if (act === 'jump') jump();
  if (CHARACTER && e.code === 'Digit1') triggerAction('push');
  if (CHARACTER && e.code === 'Digit2') triggerAction('pickup');
  if (CHARACTER && e.code === 'Digit3') triggerAction('grab');
  if (!CHARACTER && /^Digit[1-9]$/.test(e.code)) selectSlot(Number(e.code.slice(5)) - 1);
  if (act === 'use') useTarget();
  if (act === 'cancel') cancelCable();
  if (act === 'remove') removeSfp();
});
let menuAt = -1e9; // Zeitpunkt, zu dem Esc (Maus frei) das Menue geoeffnet hat
/** Maus einfangen; der Browser darf ablehnen (kurz nach Esc, ohne Klick/Taste) */
function lockPointer() {
  if (touch.active || document.pointerLockElement || vr.active) return; // in VR bleibt die Maus frei
  try { renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } catch { /* abgelehnt */ }
}
addEventListener('keyup', (e) => keys.delete(normCode(e.code)));
const down = (action) => keys.has(settings.keys[action]);
const needLevel = (fn) => () => openUi(() => (currentLevel ? fn() : ui.openLevels()));
const WINDOW_ACTIONS = {
  shop: needLevel(() => ui.openShop('Shop')),
  inventory: needLevel(() => ui.openShop('Inventar')),
  levels: () => openUi(() => ui.openLevels()),
  plan: needLevel(() => ui.openPlan()),
  tickets: needLevel(() => ui.openTickets()), // Plan v14 C1
  hausplan: needLevel(() => (featureOn('infra.hausplan') ? ui.openHausplan() : flash('Hausinstallation ist im Funktionsprofil aus.', 2200))), // Plan v14 C3b
  wlan: needLevel(() => toggleCoverage()), // Plan v14 C6
  handy: needLevel(() => (currentLevel?.scenario?.buero ? openUi(() => ui.openHandy()) : flash('Das Handy gibt es im Bürotrakt (Levels mit Büro).', 2200))), // Plan v14 C6b
  verbund: () => openVerbund(),
  map: () => nextMap(),
  timer: () => { timer.toggle(); flash(timer.enabled ? 'Speedrun-Timer ein' : 'Speedrun-Timer aus', 1400); },
  guide: needLevel(() => ui.openGuide()),
  help: () => openUi(() => openHelp(ui, settings)),
  clue: () => askClue(),
  chat: () => (team.active ? openUi(() => ui.openChat(chatApi)) : flash(`Der Chat ist fürs Team: im Menü unter «Team» eines öffnen oder beitreten (${settings.key('chat')} öffnet ihn dann).`, 3200)), // Plan v16 T2
  hints: () => { settings.set('hints', !settings.hints); flash(settings.hints ? 'Tastenhinweise ein' : `Tastenhinweise aus – ${settings.key('hints')} blendet sie wieder ein`, 2200); },
};
addEventListener('wheel', (e) => {
  if (ui?.open || !hotbarItems.length || !room?.bereit) return;
  const k = hotbarItems.indexOf(room.cables.selected ?? null);
  selectSlot((k + (e.deltaY > 0 ? 1 : -1) + hotbarItems.length) % hotbarItems.length);
}, { passive: true });

// ---------- Inventar-Leiste: welches Kabel/Modul als naechstes verwendet wird ----------
const hotbarEl = document.getElementById('hotbar');
let hotbarItems = []; // [null (= Auto), item, ...]
function selectSlot(k) {
  if (!room?.cables || k >= hotbarItems.length) return;
  selectItem(hotbarItems[k]);
}
/** Artikel in die Hand nehmen (null = Auto) - Hotbar, Mausrad und Inventar-Fenster */
function selectItem(item) {
  if (!room?.cables) return;
  room.cables.selected = item;
  room.cables._routes?.clear?.();
  renderHotbar(room.kernState);
}
// Hotbar anklickbar, solange die Maus frei ist (Fenster offen / kein Pointer-Lock)
hotbarEl.addEventListener('mousedown', (e) => {
  const s = e.target.closest('.slot');
  if (!s) return;
  e.preventDefault();
  e.stopPropagation();
  selectSlot(Number(s.dataset.k));
  ui?.refresh();
});
function renderHotbar(st) {
  if (!st || st.modus !== 'katalog') { hotbarEl.innerHTML = ''; hotbarItems = []; return; }
  const have = currentLevel.scenario.hardware_katalog.filter((c) => (st.inventory?.[c.item] ?? 0) > 0);
  if (room.cables.selected && !have.some((c) => c.item === room.cables.selected)) room.cables.selected = null;
  hotbarItems = [null, ...have.slice(0, 8).map((c) => c.item)];
  const sel = room.cables.selected ?? null;
  const slot = (k, item, body) => `<div class="slot ${item === sel ? 'on' : ''}" data-k="${k}"><kbd>${k + 1}</kbd>${body}</div>`;
  hotbarEl.innerHTML = slot(0, null, '<span class="sw auto"></span><span class="nm">Auto</span>')
    + have.slice(0, 8).map((c, i) => slot(i + 1, c.item, `<span class="sw" style="background:${c.farbe}"></span>`
      + `<span class="nm">${esc(c.kurz ?? (c.typ === 'sfp' ? c.modul : c.typ === 'stromkabel' ? `Strom ${c.laenge} m` : `${c.laenge} m`))}</span>`
      + `<b>×${st.inventory[c.item]}</b>`)).join('');
}
addEventListener('blur', () => keys.clear());

// Rechte Maustaste halten = zoomen (Plan v4)
const FOV = 65;
const FOV_ZOOM = 24;
let zoomHeld = false;
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mouseup', (e) => { if (e.button === 2) zoomHeld = false; });
// Linksklick = E (benutzen), sobald die Maus gefangen ist; der erste Klick faengt nur die Maus ein
renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 2) { zoomHeld = !ui?.open; return; }
  if (e.button !== 0 || ui?.open) return;
  if (document.pointerLockElement === renderer.domElement) useTarget();
  else renderer.domElement.requestPointerLock();
});

// ---------- Oberflaeche (Notebook, Shop, Level) ----------
let ui = null;
function openUi(fn) {
  keys.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  fn();
}
// Esc (Plan v4): Der Browser gibt mit Esc die Maus frei -> ohne offenes Fenster das Hauptmenue zeigen
document.addEventListener('pointerlockchange', () => {
  // Maus wird erst nach dem Oeffnen eines Fensters gefangen (schliessen + sofort wieder oeffnen): freigeben
  if (classroom.blocked) { if (document.pointerLockElement) document.exitPointerLock(); return; }
  if (document.pointerLockElement && ui?.open) { document.exitPointerLock(); return; }
  if (document.pointerLockElement || !ui || ui.open || touch.active || vr.active) return; // VR gibt die Maus frei, das ist kein Esc
  menuAt = performance.now();
  openMenu();
});
/** Plan v8: eigenes Profil - in der Klasse vom Server bestaetigt, sonst aus diesem Browser */
function myProfile() {
  if (classroom.joined) return { ...profileOf(classroom.info.results ?? {}, classroom.info.verbundResults ?? {}), source: `Klasse «${classroom.me.label}» als ${classroom.me.name}, vom Server bestätigt` };
  return { ...profileOf(loadLocal()), source: 'Gespeichert in diesem Browser (ohne Klasse)' };
}

function openMenu() {
  openUi(() => ui.openMenu({
    resume: () => {},
    levels: () => ui.openLevels(),
    plan: () => (currentLevel ? ui.openPlan() : ui.openLevels()),
    saves: () => showSaves(() => openMenu()),
    saveHint: classroom.canSave ? 'auf dem Server oder als Datei' : 'als Datei herunterladen',
    settings: () => showSettings(() => openMenu()),
    help: () => openHelp(ui, settings, { onBack: () => openMenu() }),
    timer,
    classroom,
    profile: () => myProfile(),
    certificate: (key) => {
      const lv = levelById(key.replace('+', ''));
      const result = myProfile().results[key];
      if (lv && result) ui.openCertificate({ level: lv, ready: key.endsWith('+'), result, name: classroom.joined ? classroom.me.name : null, confirmed: classroom.joined });
    },
    restart: currentLevel ? () => (currentLevel.verbund ? openVerbund(true) : startSession(currentLevel.id, currentReady)) : null,
    verbund: () => verbundInfo(),
    openVerbund: () => openVerbund(),
    team: { team, open: openTeam, join: joinTeam, leave: leaveTeam, list: () => team.list(), canList: () => classroom.joined, level: () => currentLevel },
    // Plan v10 E1: Aufbau dieses Laufs fuer den Level-Editor merken (nur auf diesem Geraet, das Admin-Board liest ihn)
    quit: IN_APP_WEBVIEW ? () => quitGame() : null, // nur in der Desktop-App (im Browser schliesst man den Tab)
    startzustand: currentLevel && !currentLevel.verbund && !currentLevel.uebung ? () => {
      const intents = classroom.log.filter((i) => i.action !== 'hello');
      try { localStorage.setItem('leyonet-dc.startzustand', JSON.stringify({ level: currentLevel.id, ready: currentReady, title: currentLevel.title, intents, at: Date.now() })); } catch { return 'Konnte nicht gemerkt werden (Speicher voll oder gesperrt).'; }
      return `Gemerkt: ${intents.length} Schritte aus «${currentLevel.title.replace(/^Level \d+ - /, '')}». Im Admin-Board unter Levels «Startzustand aus dem Spiel» wählen.`;
    } : null,
  }));
}
document.getElementById('source')?.prepend(`v${VERSION} · `);
// Touch (Plan v4 J)
// Controller (Plan v5 B): pollt pro Frame, gleiche Aktionen wie Tastatur/Touch
const gamepad = initGamepad({
  look: (dyaw, dpitch) => {
    const f = camera.fov / FOV;
    yaw += dyaw * f;
    pitch = THREE.MathUtils.clamp(pitch + dpitch * f, -1.3, firstPerson ? 1.3 : 0.6);
  },
  use: () => { if (ui && !ui.open && !classroom.blocked) useTarget(); },
  cancel: () => cancelCable(),
  remove: () => removeSfp(),
  zoom: (on) => { zoomHeld = on; },
  crouch: () => toggleCrouch(),
  jump: () => jump(),
  menu: () => ui && openMenu(),
  shop: () => ui && WINDOW_ACTIONS.shop(),
  inventory: () => ui && WINDOW_ACTIONS.inventory(),
  plan: () => ui && WINDOW_ACTIONS.plan(),
  map: () => ui && WINDOW_ACTIONS.map(),
  hotbar: (step) => {
    if (!ui || !hotbarItems.length) return;
    const k = hotbarItems.indexOf(room.cables.selected ?? null);
    selectSlot((k + step + hotbarItems.length) % hotbarItems.length);
  },
  uiOpen: () => !!ui?.open || !!classroom.blocked,
  uiRoot: () => ui?.overlay ?? null,
  uiClose: () => ui?.close(),
});

initOffline((...a) => flash(...a));
const touch = initTouch(renderer.domElement, {
  look: (dx, dy) => {
    const sens = MOUSE_SENS * 1.9 * (camera.fov / FOV);
    yaw -= dx * sens;
    pitch = THREE.MathUtils.clamp(pitch - dy * sens, -1.3, firstPerson ? 1.3 : 0.6);
  },
  use: () => { if (ui && !ui.open) useTarget(); },
  cancel: () => cancelCable(),
  remove: () => removeSfp(),
  zoom: (on) => { zoomHeld = on; },
  crouch: () => toggleCrouch(),
  jump: () => jump(),
  menu: () => ui && openMenu(),
  shop: () => ui && WINDOW_ACTIONS.shop(),
  inventory: () => ui && WINDOW_ACTIONS.inventory(),
  plan: () => ui && WINDOW_ACTIONS.plan(),
  help: () => ui && WINDOW_ACTIONS.help(),
  clue: () => ui && WINDOW_ACTIONS.clue(),
  can: {
    cancel: () => !ui?.open && !!(room?.trunkFrom || room?.cables?.pending),
    clue: () => !!currentLevel?.scenario.ziele?.length && featureOn('game.hinweise'),
  },
});

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = (id) => `<kbd>${esc(settings.key(id))}</kbd>`;
let lastPrompt = null;
// ---------- Willkommen, Einstellungen, Spielstaende, Zugangscode ----------
let lastQuality = `${settings.quality}${settings.autoRes}`;
function applySettings() {
  if (lastQuality !== `${settings.quality}${settings.autoRes}`) { lastQuality = `${settings.quality}${settings.autoRes}`; autoRes.reset(); }
  applyRatio();
  if (!aoOn()) ao.dispose(); // HD-Verdeckung aus: Zwischenbilder freigeben
  sound?.setVolume(settings.volume);
  if (room?.aussen) { room.aussen.dayMinutes = settings.dayMinutes; room.aussen.setQuality(settings.quality); }
  document.getElementById('hud').hidden = !settings.hints;
  const f = document.getElementById('fps');
  f.hidden = !settings.fps;
  document.getElementById('hud-keys').innerHTML = `<span>${['forward', 'left', 'back', 'right'].map(cap).join('')} gehen</span><span>${cap('run')} rennen</span><span class="extra">${cap('crouch')} ducken</span>`
    + `<span><kbd>RMT</kbd> zoomen</span><span>${cap('use')}/<kbd>Klick</kbd> benutzen</span><span><kbd>1–9</kbd> Hand</span><span class="extra">${cap('cancel')} abbrechen</span><span>${cap('remove')} ausbauen</span>`
    + `${ACTIONS.filter((a) => a.hint).map((a) => `<span${['map', 'timer', 'verbund', 'levels', 'inventory', 'hints'].includes(a.id) ? ' class="extra"' : ''}>${cap(a.id)} ${a.hint}</span>`).join('')}<span><kbd>Esc</kbd> Menü</span>`;
  lastPrompt = null; // Prompt mit neuen Tasten zeichnen
  if (room?.kernState && currentLevel) renderGoals(room.kernState);
  if (ui) { ui.drawScreens(); verbundChanged(); }
  // Plan v7: Kabelphysik und Stolperfallen wirken sofort (Physik: Kabel neu ablegen)
  if (room?.cables) { room.cables.setPhysics(physicsWanted()); showTrips(); }
}
/** Plan v7: Kabelphysik ist Standard (Einstellung); ?physik=0/1 in der Adresse geht vor (Tests, Vergleich) */
function physicsWanted() {
  const want = new URLSearchParams(location.search).get('physik');
  if (want === '1' || want === '0') return want === '1';
  // Klasse gibt Stolperfallen vor -> Physik an (ohne Physik liegt kein Kabel am Boden, die Busse waere umgehbar)
  if (!featureOn('game.physik')) return false; // Plan v14 C2
  return classTrip() === 'ein' || settings.physics;
}
navigator.keyboard?.getLayoutMap?.().then((m) => { settings.layout = m; applySettings(); }, () => {});
const showWelcome = () => openUi(() => openWelcome(ui, { settings, levels: () => ui.openLevels(), open: () => showSaves(showWelcome), openSettings: () => showSettings(showWelcome), openHelp: () => openHelp(ui, settings, { onBack: showWelcome }) }));
function showSettings(onBack) {
  const st = classTrip();
  openSettings(ui, settings, { onBack, aaNow, vr, hdNow, timer, features: { get: features, classSet: () => (classroom.joined ? classroom.info.settings?.features ?? null : null) }, tripForce: st === 'ein' ? true : st === 'aus' ? false : null, stats: () => ({ fps: live.fps, ms: live.ms, width: renderer.domElement.width, height: renderer.domElement.height, calls: renderer.info.render.calls }) });
}
function askCode(level, onOk, onBack) { openUnlock(ui, { unlock, title: level.title, onOk, onBack }); }

const levelIds = () => LEVELS.map((l) => l.id);
// Desktop-App «Spiel beenden» (STATUS 2026-12-16): Rueckfrage, wenn seit dem letzten Speichern/Laden Schritte dazukamen
const AUTO = new Set(['hello', 'trip']); // schickt das Spiel selbst (trip: Stolperfallen-Abgleich), kein Schritt des Spielers
const steps = () => classroom.log.filter((i) => !AUTO.has(i.action)).length;
let saved = { log: null, n: 0 };
function markSaved() { saved = { log: classroom.log, n: steps() }; }
const unsaved = () => !!(currentLevel && !currentLevel.verbund && !currentLevel.uebung && room?.kernState
  && (classroom.log !== saved.log || steps() > saved.n));
function quitGame() {
  const quit = () => window.__TAURI_INTERNALS__?.invoke('beenden').catch((e) => flash(`Beenden ging nicht: ${e}`, 4000, 'err'));
  if (!unsaved()) { quit(); return; }
  openUi(() => ui.openQuit({ steps: steps() - (classroom.log === saved.log ? saved.n : 0), save: () => showSaves(() => openMenu()), quit, back: () => openMenu() }));
}
function makeSave() {
  const p = player?.position;
  return buildSave({ version: VERSION, level: currentLevel.id, ready: currentReady, intents: classroom.log, state: room.kernState, ms: timer.ms, player: p ? [p.x, p.z, yaw, pitch].map((v) => +v.toFixed(3)) : null });
}
function downloadSave(save) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(save)], { type: 'application/json' }));
  a.download = saveName(save);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return a.download;
}
/** Speichern: mit Klasse auf dem Server; zu gross / voll / nicht erreichbar / ohne Klasse -> Datei */
async function storeSave() {
  if (currentLevel.uebung) return { text: 'Die Übung lässt sich nicht speichern – der Stand des Levels davor bleibt, wie er ist.' };
  const save = makeSave();
  const size = saveSize(save);
  const asFile = (why) => { const t = `${why}Als Datei gespeichert: ${downloadSave(save)} (${sizeText(size)}).`; markSaved(); return { text: t }; };
  if (!classroom.canSave) return asFile('');
  if (size > classroom.saveMax - 512) return asFile(`Der Spielstand ist zu gross für den Server (${sizeText(size)}, möglich sind ${sizeText(classroom.saveMax)}). `);
  try {
    const r = await classroom.storeSave(save);
    markSaved();
    return { text: `Auf dem Server gespeichert (${sizeText(size)}).`, saves: r.saves, max: r.max };
  } catch (e) { return asFile(`${errorText(e.message)} `); }
}
const saveLevelError = (id) => (!classroom.levelOpen(id) ? 'Dieses Level ist für deine Klasse noch nicht offen.' : null);
async function loadSave(save, run = null) {
  if (room.loading) return; // Doppelklick
  const level = levelById(save.level);
  if (versionBlock(level)) { flash(versionBlock(level), 5000, 'err'); return; }
  if (!unlock.open(level)) { askCode(level, () => loadSave(save, run), () => showSaves()); return; }
  room.loading = true;
  ui.close();
  try {
    await startSession(save.level, save.ready, null, { save, run });
    if (!room.bereit) return; // Geraete nicht geladen
    const b = room.bounds;
    if (save.player && player) {
      const [x, z, y, p] = save.player;
      const where = areaAt(x, z, { bounds: b, corridor: roomManifest.corridor, office: officeManifest.office });
      if (where && where !== 'raum' && where !== 'gang') await ensureOffice().catch(() => null);
      if (where) {
        player.position.set(x, 0, z);
        resolveCollisions(player.position, PLAYER_R, room.colliders);
        yaw = y;
        pitch = THREE.MathUtils.clamp(p, -1.3, 1.3);
        snapCamera = true;
      }
    }
    const diff = compareMark(save, room.kernState);
    flash(diff ?? 'Spielstand geladen', diff ? 7000 : 2600, diff ? 'err' : 'ok');
    if (!run && classroom.joined && currentLevel.scenario.ziele?.length) flash('Dieser Spielstand zählt nicht für die Klasse.', 5000);
  } finally { room.loading = false; }
}
function showSaves(onBack = null) {
  const lv = currentLevel;
  const text = async (p) => { try { return await p; } catch (e) { throw new Error(errorText(e.message)); } };
  const full = classroom.log.length >= 20_000;
  openUi(() => openSaves(ui, {
    current: lv && !lv.verbund && room.kernState && !full ? { title: `${lv.title}${currentReady ? ' (fertig aufgebaut)' : ''}`, steps: classroom.log.length } : null,
    why: !lv ? 'Es läuft noch kein Level.' : lv.verbund ? 'Verbundaufgaben liegen laufend auf dem Server, du musst nichts speichern.' : 'Dieser Stand hat zu viele Schritte und lässt sich nicht mehr speichern.',
    canServer: classroom.canSave,
    title: (s) => `${LEVELS.find((l) => l.id === s.level)?.title ?? s.level}${s.ready ? ' (fertig aufgebaut)' : ''}`,
    list: () => text(classroom.listSaves()),
    store: () => storeSave(),
    download: () => { const t = `Als Datei gespeichert: ${downloadSave(makeSave())}.`; markSaved(); return t; },
    remove: (id) => text(classroom.deleteSave(id)),
    openServer: async (id) => {
      const r = await text(classroom.openSave(id));
      const c = checkSave(r.save, levelIds());
      if (c.error) throw new Error(c.error);
      await loadSave(c.save, r.run);
    },
    openFile: async (f) => {
      if (f.size > MAX_FILE) throw new Error('Die Datei ist zu gross für einen Spielstand.');
      const c = parseSave(await f.text(), levelIds());
      const err = c.error ?? saveLevelError(c.save.level);
      if (err) throw new Error(err);
      await loadSave(c.save);
    },
    onBack,
  }));
}

// Speedrun-Timer (Taste T, Menue): laeuft ab Levelstart, stoppt beim letzten Ziel
const timer = new SpeedTimer(document.getElementById('timer'));

// ---------- Klasse (Plan v4 F) ----------
const lockEl = document.getElementById('classlock');
const classroom = new Classroom({
  base: apiBase(), fetchFn: apiFetch, // Plan v14 C8: in der Desktop-App die eingetragene Server-Adresse
  getState: () => ({ level: currentLevel?.id ?? null, goals: room?.kernState?.goals ?? [], kern: room?.kernState, hints: hintCount,
    attack: liveAttack ? { kind: liveAttack.kind, effect: attackStatus?.effect ?? 'noTarget', auto: liveAttack.auto } : null }),
  onChange: () => {
    // Plan v10 E2: freigegebene eigene Levels der Klasse (Probelauf der Lehrperson bleibt)
    const probe = LEVELS.filter((l) => l.probe);
    if (!probe.length) setCustomLevels(classroom.joined ? classroom.info?.custom ?? [] : []);
    const text = classroom.blocked;
    if (text && lockEl.hidden) { keys.clear(); touch.reset(); zoomHeld = false; if (document.pointerLockElement) document.exitPointerLock(); }
    lockEl.hidden = !text;
    lockEl.querySelector('p').textContent = text ?? '';
    document.getElementById('observed').hidden = !classroom.observed;
    const t = classroom.joined ? classroom.info.settings?.timer : 'frei';
    timer.setForce(t === 'ein' ? true : t === 'aus' ? false : null);
    // Plan v7: Klasse kann Stolperfallen vorgeben (und damit die Kabelphysik)
    if (room?.cables) room.cables.setPhysics(physicsWanted());
    showTrips();
    teacherAttack();
    teacherFault();
    verbundChanged();
  },
});

// ---------- Team (Plan v6): bis 4 Personen im selben Rechenzentrum ----------
const avatars = new Avatars(scene);
let teamDetach = null;
const team = new Team({
  base: apiBase(), fetchFn: apiFetch,
  token: () => classroom.me?.token ?? null,
  onChange: () => { loadFigur(); avatars.update(team.members); if (room?.kernState && currentLevel) renderGoals(room.kernState); },
  onAct: (by) => avatars.act(by),
  onChat: (fresh, error) => chatIn(fresh, error),
  onProgress: () => (room?.kernState?.goals?.length && currentLevel ? { done: room.kernState.goals.filter(Boolean).length, total: room.kernState.goals.length } : null),
  onPose: () => (player ? { x: +player.position.x.toFixed(3), y: +hop.y.toFixed(3), z: +player.position.z.toFixed(3), yaw: +yaw.toFixed(3), pitch: +pitch.toFixed(3), crouch: crouched } : null),
});
// ---------- Team-Chat (Plan v16 T2): Nachrichten unten links, Markierung «Hier!» im Raum ----------
const chatFeed = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'chatfeed' }));
const CHAT_SHOW_MS = 12_000;
function chatIn(fresh, error) {
  if (error) flash(error, 3500, 'err');
  for (const m of fresh) {
    const line = chatLine(m, TEAM_COLORS);
    chatFeed.append(line);
    setTimeout(() => line.classList.add('alt'), CHAT_SHOW_MS);
    setTimeout(() => line.remove(), CHAT_SHOW_MS + 1500);
    while (chatFeed.children.length > 6) chatFeed.firstChild.remove();
    if (m.ping) avatars.ping(m.ping, TEAM_COLORS[m.color % TEAM_COLORS.length], m.name);
    const mine = team.members.find((x) => x.id === m.by)?.me;
    if (!mine) { sound.chat?.(); vr.note(`${m.name}: ${m.ping ? '📍 ' : ''}${m.text || 'Hier!'}`, 4000); }
  }
  ui?.chatRefresh?.();
}
/** Stelle, auf die man schaut (erster Treffer im Raum, sonst 6 m voraus) */
function aimPoint() {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const rc = new THREE.Raycaster(camera.getWorldPosition(new THREE.Vector3()), dir, 0, 25);
  const hit = room ? rc.intersectObjects(occluders(), false)[0] : null;
  const p = hit ? hit.point : rc.ray.at(6, new THREE.Vector3());
  return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) };
}
const chatApi = {
  team, colors: TEAM_COLORS,
  send: (text) => (!team.chatOn ? teamError('chatOff') : team.say(text) ? null : 'Leere Nachricht.'),
  here: () => (!team.chatOn ? teamError('chatOff') : team.say('', aimPoint()) ? null : 'Geht gerade nicht.'),
};

/** Plan v16 T1: Gliederpuppe erst laden, wenn jemand im Team ist (0.7 MB, nicht im Ladebudget des Spielstarts) */
let figurLoad = null;
function loadFigur() {
  if (figurLoad || !team.active) return;
  figurLoad = loader.loadAsync(figurUrl).then((g) => avatars.setFigur(g.scene)).catch((e) => console.warn('[team] Figur fehlt, Kapseln bleiben', e));
}
team.onLost = () => { teamDetach?.(); teamDetach = null; avatars.clear(); flash('Die Team-Verbindung ist weg – du spielst allein weiter.', 5000, 'err'); };
function teamHtml() {
  if (!team.active) return '';
  const dots = team.members.map((m) => `<span class="tm ${m.online ? '' : 'off'}" style="--c:${TEAM_COLORS[m.color % 4]}" title="${esc(m.name)}${m.host ? ' (führt)' : ''}">${esc(m.name)}${m.me ? ' (du)' : ''}</span>`).join('');
  const race = team.race?.teams?.length > 1 ? `<div class="hud-race"><b>Wettkampf</b>${team.race.teams.map((r, k) => `<span class="${r.me ? 'me' : ''}">${k + 1}. ${esc(r.code)}${r.me ? ' (ihr)' : ''} · ${r.ms !== null ? '✓' : `${r.done}/${r.total || '?'}`}</span>`).join('')}</div>` : '';
  return `<div class="hud-team"><b>Team ${esc(team.me.code)}</b>${dots}<span class="tm-chat">${esc(settings.key('chat'))} Chat</span></div>${race}`;
}
/** Team fuer das laufende Level oeffnen: der bisherige Stand geht mit */
async function openTeam() {
  if (!currentLevel || currentLevel.verbund || currentLevel.uebung) return 'Teams gibt es in den Levels, nicht in Verbundaufgaben und Übungen.';
  try { await team.open(currentLevel.id, currentReady, [...classroom.log]); } catch (e) { return teamError(e.message); }
  teamDetach = team.attach(room.kern);
  if (classroom.joined && currentLevel.scenario.ziele?.length && !currentLevel.probe) classroom.startRun(currentLevel.id, currentReady, true);
  return null;
}
/** Mit Code beitreten: Level des Teams starten und das Protokoll nachspielen */
async function joinTeam(code) {
  if (team.active) await leaveTeam();
  let r;
  try { r = await team.join(code); } catch (e) { return teamError(e.message); }
  const lv = levelById(r.level);
  if (!lv || lv.id !== r.level) { await team.leave(); return 'Dieses Level kennt dein Spiel nicht (andere Version?).'; }
  if (versionBlock(lv)) { await team.leave(); return versionBlock(lv); }
  await startSession(r.level, r.ready, null, null, { team: r.log.map((e) => e.intent) });
  return null;
}
async function leaveTeam() {
  teamDetach?.();
  teamDetach = null;
  avatars.clear();
  await team.leave();
}

// ---------- Minikarte + Wandbildschirm (Plan v4 C + I) ----------
const mapEl = document.getElementById('minimap');
const mapCanvas = mapEl.querySelector('canvas');
const mapArrow = mapEl.querySelector('i');
const darkMode = matchMedia('(prefers-color-scheme: dark)');
const MAPS = ['raum', 'plan', 'aus'];
let mapMode = 'raum';
let mapView = null; // Abbildung Welt -> Karte fuer den Pfeil (nur im Modus Raum)
const mapLast = { x: NaN, z: NaN, yaw: NaN };
function nextMap() {
  mapMode = MAPS[(MAPS.indexOf(mapMode) + 1) % MAPS.length];
  mapEl.classList.toggle('off', mapMode === 'aus');
  drawMap();
}
mapEl.addEventListener('click', () => nextMap());
darkMode.addEventListener('change', () => drawMap());
/** Hintergrund der Karte: nur bei Aenderungen (Zustand, Modus, Groesse) - nie pro Frame. */
let mapArea = 'raum'; // Plan v13 B2: Kartenausschnitt (Serverraum allein oder ganzer Komplex)
function drawMap() {
  mapView = null;
  mapArrow.hidden = mapMode !== 'raum';
  if (!room?.plan || mapMode === 'aus') return;
  const w = mapEl.clientWidth, h = mapEl.clientHeight;
  const dpr = Math.min(devicePixelRatio, 2);
  mapCanvas.width = Math.round(w * dpr);
  mapCanvas.height = Math.round(h * dpr);
  const g = mapCanvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const theme = darkMode.matches ? THEME.dark : THEME.light;
  if (mapMode === 'plan') drawPlan(g, room.plan, fitView(room.plan, w, h, { max: 1, pad: 46 }), { w, h, theme, small: true, empty: 'Netzplan: noch leer' });
  else {
    const big = mapArea && mapArea !== 'raum' && room.office;
    const areas = big ? [{ ...roomManifest.corridor, name: 'Gang' }, ...room.office.mapRects()] : [];
    const bounds = big ? areas.reduce((b, r) => b.union(new THREE.Box3(new THREE.Vector3(r.x0, 0, r.z0), new THREE.Vector3(r.x1, 0, r.z1))), room.bounds.clone()) : room.bounds;
    drawRoomMap(g, { w, h, theme, bounds, room: room.bounds, areas, racks: room.placement.rackColliders(), desks: big ? [...room.supports, ...room.office.supports] : room.supports });
    mapView = roomMapScale({ w, h, bounds });
    mapLast.x = NaN;
  }
}
/** Pfeil jedes Frame verschieben (Compositor, kein Zeichnen, kein Layout). */
function moveMapArrow() {
  if (!mapView || !player) return;
  const { x, z } = player.position;
  if (x === mapLast.x && z === mapLast.z && yaw === mapLast.yaw) return;
  Object.assign(mapLast, { x, z, yaw });
  mapArrow.style.transform = `translate(${mapView.X(x).toFixed(2)}px, ${mapView.Y(z).toFixed(2)}px) rotate(${(-yaw).toFixed(4)}rad)`;
}
/** Bildschirm an der Wand: eigene Flaeche knapp vor dem Display-Modell, Canvas-Textur mit dem Netzplan. */
function makeWall(root) {
  const o = root.getObjectByName('wall_display_screen');
  if (!o) return null;
  const bb = new THREE.Box3().setFromObject(o);
  const size = bb.getSize(new THREE.Vector3());
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = Math.round((1600 * size.y) / size.z);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size.z, size.y), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  mesh.material.color.setScalar(0.86); // Panel-Helligkeit: nicht heller als das Tageslicht draussen
  mesh.name = 'wall_plan';
  mesh.position.set(bb.min.x - 0.002, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2); // rechte Wand, Blick -x
  mesh.rotation.y = -Math.PI / 2;
  scene.add(mesh);
  return { mesh, canvas, tex };
}
function updatePlan(st) {
  room.plan = planModel(st);
  drawWallNow();
  if (room.wall) scheduleNms();
  drawMap();
}
// Plan v17 K3: Ueberwachung auf dem Wandbildschirm - nach Aenderungen etwas verzoegert holen (rechnet eine kurze Simulation)
let wallNms = null, nmsTimer = 0;
function drawWallNow() {
  if (!room?.wall || !room.plan) return;
  const { canvas, tex } = room.wall;
  drawWall(canvas.getContext('2d'), room.plan, { w: canvas.width, h: canvas.height, title: currentLevel?.title ?? '', nms: wallNms });
  tex.needsUpdate = true;
}
function scheduleNms() {
  clearTimeout(nmsTimer);
  nmsTimer = setTimeout(async () => {
    const r = await room?.kern?.send?.({ action: 'nms_status' }).catch(() => null);
    const next = r?.type === 'ack' ? r.nms : null;
    if (JSON.stringify(next) === JSON.stringify(wallNms)) return;
    wallNms = next;
    drawWallNow();
  }, 700);
}
/** Plan v14 C1: Ticket-Bildschirm an der Servicedesk-Wand */
function ticketScreenHover() {
  const h = room?.interact?.lastHit;
  return !!(h && h.distance <= 3.5 && /^ticket_display/.test(h.name ?? ''));
}
function wallHover() {
  const h = room?.interact?.lastHit;
  return !!(h && h.distance <= 3.5 && /^wall_display/.test(h.name ?? ''));
}

addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  const sens = MOUSE_SENS * (camera.fov / FOV); // gezoomt: feiner zielen
  yaw -= e.movementX * sens;
  pitch -= e.movementY * sens;
  pitch = THREE.MathUtils.clamp(pitch, -1.3, firstPerson ? 1.3 : 0.6);
});

// ---------- Raum ----------
let room = null; // { colliders, cameraBlockers, spawn, ... }
let snapCamera = true; // erster Frame (und nach Spawn): Kamera direkt aufs Ziel, nicht lerpen

// eslint-disable-next-line no-undef -- vite.config.js (define)
const startBytes = { ...__GLB_BYTES__, ...(hdNow ? HD_BYTES : {}) }; // eslint-disable-line no-undef
const laden = ladeanzeige({ raum: startBytes.raum });
// Web-Start (User 2026-12-15): Raum und Startmenue erscheinen nach der halben Datenmenge. Der Bausatz (alle Geraete) kommt dahinter;
// nur der Levelstart wartet auf ihn. Solange room.bereit fehlt, zeichnet das Spiel nur und nimmt im Raum keine Bedienung an.
let kitShare = 0;
let kitFile = null; // Promise des geladenen kit.glb
let kitDone = null; // Promise: Bausatz aufgebaut
function loadKit() {
  kitFile ??= assetUrl('kit', kitUrl, hdNow).then(async (k) => {
    const gltf = await loader.loadAsync(k.url, (e) => { kitShare = Math.min(1, e.loaded / startBytes.bausatz); });
    if (k.hd) sharpen(gltf.scene, renderer.capabilities.getMaxAnisotropy());
    room.kitHd = k.hd;
    return gltf;
  });
  kitFile.catch(() => {}); // Meldung in kitReady
  return kitFile;
}
/** Bausatz fertig aufgebaut; nach einem Abbruch (Netz weg) laedt der naechste Aufruf neu */
function kitReady() {
  kitDone ??= buildKit().catch((e) => { kitFile = null; kitDone = null; kitShare = 0; throw e; });
  return kitDone;
}
async function buildKit() {
  const kitGltf = await loadKit();
  const { doorBox } = room;
  room.kitScene = kitGltf.scene; // nur fuer warmShaders
  room.placement = new Placement({ scene, kitScene: kitGltf.scene, kit: kitJson, slots: SITE.slots, trays: roomManifest.trays ?? null, underfloor: roomManifest.underfloor ?? null });
  if (room.kabelTeile) room.placement.setTeile(room.kabelTeile); // G07: kabel.glb kam vor dem Bausatz
  room.zutritt = new ZutrittView({ scene, placement: room.placement, doorBox, bounds: room.bounds });
  room.wandschrank = new Wandschrank();
  // Plan v5 H: physische Vorfaelle im Raum (Stick, Loescher, Brand)
  room.incidents = new Incidents({ scene, placement: room.placement, nodeOf: (id) => room.cables?.manifest?.byId.get(id)?.node,
    tableSlot: (roomManifest.slots ?? []).find((x) => x.node === 'slot_nb_1') ?? { pos: [5.5, 0.74, -4.67] },
    send: (i) => room.kern.send(i), flash });
  // Easteregg: Papierkorb und Papierkugeln im Grossraumbuero (nur lokal)
  room.papier = room.office ? new Papierkorb({ scene, placement: room.placement, rooms: officeManifest.office.rooms, flash }) : null;
  room.baustelle = room.office ? new Baustelle({ scene, placement: room.placement, rooms: officeManifest.office.rooms }) : null;
  rebuildDevices([]);
  await warmShaders(true);
  room.bereit = true;
  snapCamera = true;
}
/** Levelstart: auf den Bausatz warten und zeigen, wie weit er ist. false = nicht geladen */
async function waitForKit() {
  if (room.bereit) return true;
  const show = () => flash(kitShare < 1 ? `Geräte werden geladen … ${Math.round(kitShare * 100)} %` : 'Geräte werden vorbereitet …', 1500);
  show();
  const t = setInterval(show, 400);
  try { await kitReady(); return true; } catch (e) {
    console.error('[kit] Laden fehlgeschlagen', e);
    flash('Die Geräte konnten nicht geladen werden. Prüfe die Verbindung und starte das Level nochmals.', 8000, 'err');
    return false;
  } finally { clearInterval(t); }
}

async function loadRoom() {
  const raum = await assetUrl('room_v3', roomUrl, hdNow);
  const on = laden.on('raum');
  // Bausatz anfordern, sobald der Raum uebertragen ist: Waehrend der Raum entpackt wird, soll die Leitung nicht stillstehen
  const gltf = await loader.loadAsync(raum.url, (e) => { on(e); if (e.loaded >= (e.total || startBytes.raum)) loadKit(); });
  laden.prepare();
  loadKit();
  scene.add(gltf.scene);
  room = prepareRoom(gltf.scene); // Kollider / Kamera-Blocker VOR dem Buendeln (Originale)
  room.baseColliders = room.colliders;
  const physics = physicsWanted();
  room.cableFixed = roomObstacles(gltf.scene); // Plan v7 Ebene 1, vor dem Buendeln (billig, auch fuer spaeteres Einschalten)
  // Sitzpunkt: Empty chair_1_sit verwirft gltf-transform (leerer Node) -> aus der Sitzflaeche (Oberkante, Mitte)
  const seat = gltf.scene.getObjectByName('chair_1_seat');
  if (seat) {
    const bb = new THREE.Box3().setFromObject(seat);
    room.chair = { pos: new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2),
      // Blick zum Tisch (Stuhl steht vor der Tischplatte)
      facing: room.supports[0] ? room.supports[0].getCenter(new THREE.Vector3()) : null };
  } else room.chair = null;
  // Kollision 1: Stuhl als Hindernis auf einer Schiene am Pult (Kreis um die Mitte des ganzen Stuhls). Im Raum-GLB liegen die Teile
  // (chair_1_base/_back/_seat) lose in der Szene -> in eine Gruppe chair_1 haengen (Weltlage bleibt), die bewegt wird.
  let chairObj = gltf.scene.getObjectByName('chair_1');
  const parts = ['base', 'back', 'seat'].map((x) => gltf.scene.getObjectByName(`chair_1_${x}`)).filter(Boolean);
  if (!chairObj && parts.length) {
    chairObj = new THREE.Group();
    chairObj.name = 'chair_1';
    gltf.scene.add(chairObj);
    gltf.scene.updateMatrixWorld(true);
    for (const o of parts) chairObj.attach(o);
  }
  if (room.chair && chairObj) {
    const bb = new THREE.Box3().setFromObject(chairObj);
    room.chair.obj = chairObj;
    room.chair.center = bb.getCenter(new THREE.Vector3()).setY(0);
    room.chair.r = Math.min(0.34, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2);
    room.chair.meshes = [];
    chairObj.traverse((o) => o.isMesh && room.chair.meshes.push(o));
  }
  room.wall = makeWall(gltf.scene);
  addGraffiti(gltf.scene, renderer.capabilities.getMaxAnisotropy());
  const doorObj = gltf.scene.getObjectByName('door');
  const doorBox = doorObj ? new THREE.Box3().setFromObject(doorObj) : null; // vor dem Buendeln (danach leer)
  // Plan v12: Tuer zum Gang beweglich (vor dem Buendeln herausloesen); Vorderwand mit Oeffnung + Gangwaende als Kollider
  room.gang = roomManifest.corridor ? new Gang({ scene, root: gltf.scene, corridor: roomManifest.corridor }) : null;
  if (room.gang) room.baseColliders = [...room.baseColliders.filter((_, i) => i !== 3), ...room.gang.walls]; // 3 = Vorderwand (room.js)
  // Plan v13 B2: Buerokomplex - Waende sofort (Manifest), das GLB laedt nach dem Levelstart bzw. beim Oeffnen einer Tuer
  if (room.gang && !BUERO_OFFEN) room.bauzaun = bauzaun(scene, roomManifest.corridor.doors);
  if (room.gang && officeManifest.office && BUERO_OFFEN) {
    // Plan v17: Bueros auch in HD (fehlt der HD-Satz, die Web-Fassung)
    const bueroUrl = await Promise.all([assetUrl('office_v1', officeUrl, hdNow && !!HD_BYTES.buero), assetUrl('office_ext', officeExtUrl, hdNow && !!HD_BYTES.ostfluegel)]);
    room.office = new Office({ scene, manifest: officeManifest, url: bueroUrl.map((u) => u.url), loader });
    room.baseColliders.push(...officeWalls(officeManifest.office, roomManifest.corridor));
    room.coverage = new Coverage(scene, officeManifest.office.rooms); // Plan v14 C6
  }
  // Plan v11: Aussenwelt (Tageslauf) und Doppelboden (Saugheber, lose Platte) vor dem Buendeln herausloesen
  const himmel = await assetUrl('himmel', himmelUrl, hdNow && !!HD_BYTES.himmel, 'jpg');
  room.aussen = new Aussen({ scene, root: gltf.scene, uf: roomManifest.underfloor, himmel: himmel.url, gras: hdNow ? 40000 : 20000,
    quality: settings.quality });
  // erst nach dem Bausatz: Raum + Bausatz zuerst durch die Leitung, die Landschaft kommt danach (Ladebudget, Plan v17)
  loadKit().catch(() => null).then(() => assetUrl('aussen_natur', naturUrl, hdNow && !!HD_BYTES.natur)).then((u) => loader.loadAsync(u.url))
    .then((g) => room.aussen.setNatur(g.scene, { fern: settings.quality === 'niedrig' ? 90 : 260 }))
    .catch((e) => console.warn('[aussen] Natur fehlt', e));
  room.aussen.dayMinutes = settings.dayMinutes;
  room.boden = roomManifest.underfloor ? new Boden({ scene, uf: roomManifest.underfloor, root: gltf.scene }) : null;
  if (raum.hd) sharpen(gltf.scene, renderer.capabilities.getMaxAnisotropy());
  room.hd = raum.hd;
  room.static = batchRoom(gltf.scene); // Raum: statisch, einmal gebuendelt
  room.boden?.patch(room.static.merged.map((m) => m.material));
  // Plan v17 Q4: Licht je Raum (Zonen aus den Manifesten), Schalter schalten nur ihre Zone
  room.licht = new Licht(zonesFrom({ bounds: room.bounds, corridor: roomManifest.corridor, office: officeManifest.office }));
  room.licht.patch(room.static.merged.map((m) => m.material));
  const tueren = [];
  scene.traverse((o) => o.isMesh && /^corridor_/.test(o.name) && !room.static.merged.includes(o) && tueren.push(o));
  // Plan v17 Q3: Tuerblaetter schwenken und ihre Bueroseite war beim Raum-Bake dunkel (Bueros nicht im Bake) -> schwarz.
  // Wie bewegliche Teile: ohne Lightmap, Licht aus Umgebung und Grundlicht.
  const ohneLm = new Map();
  for (const o of tueren) {
    if (!o.material?.lightMap) continue;
    if (!ohneLm.has(o.material)) { const m = o.material.clone(); m.lightMap = null; m.needsUpdate = true; ohneLm.set(o.material, m); }
    o.material = ohneLm.get(o.material);
  }
  room.vorab = depthPrepass([...room.static.merged, ...tueren]);
  room.boden?.patch(room.vorab.holed); // offene Bodenplatten auch dort aussparen
  scene.remove(ground, grid);
  scene.fog = null;
  room.aussen.attach(scene);
  hemi.intensity = 0.6;
  sun.intensity = 0;
  log(`[room] ${room.colliders.length} Kollider, Lightmaps ${room.stats.lightmapped} Materialien,`,
    `${roomManifest.slots?.length ?? 0} Slots`, JSON.stringify(room.static.stats));
  room.doorBox = doorBox;
  room.cables = new CableManager({ scene, batch: room.static, getHand, hulls: [], supports: room.supports,
    physics, fixed: room.cableFixed });
  room.cables.setFine(hdNow); // Plan v15: runde Kabel, echte Stecker
  // G07: Teile nachladen (1 MB Web); bis dahin und ohne Datei die alten Stecker
  assetUrl('kabel', kabelUrl, hdNow && !!HD_BYTES.kabel).then(async (u) => {
    const teile = kabelteile((await loader.loadAsync(u.url)).scene);
    if (!teile) throw new Error('Vorlagen fehlen');
    // HD: ferne Stecker mit den Web-Teilen (Detailstufe, 1.1 MB); 228 HD-RJ45 kosteten in der Gangreihe ~3 % Bildzeit
    const grob = u.hd ? kabelteile((await loader.loadAsync(kabelUrl)).scene) : null;
    room.kabelTeile = teile;
    room.cables.setTeile(teile, grob);
    room.placement?.setTeile(teile); // sonst setzt sie buildKit
  }).catch((e) => console.warn('[kabel] Teile fehlen', e));
  ui = new GameUI({
    kern: () => room.kern, state: () => room.kernState, level: () => currentLevel, levels: LEVELS, flash: (t, ms, k) => flash(t, ms, k),
    // jedes Fenster gibt die Maus frei (Pointer-Lock leitet sonst Klicks an die 3D-Flaeche) und stoppt Bewegung
    onOpen: () => { keys.clear(); touch.reset(); if (document.pointerLockElement) document.exitPointerLock(); },
    onClose: () => lockPointer(),
    onLevel: (id, ready) => startSession(id, ready),
    selected: () => room.cables?.selected ?? null,
    onSelectItem: (item) => selectItem(item),
    levelOpen: (id) => classroom.levelOpen(id),
    featureBlock: (level) => featureBlock(level),
    versionBlock,
    onVersionBlock: () => openDownload(ui, { onBack: () => ui.openLevels() }),
    featureOn: (id) => featureOn(id), // Plan v14 C3b
    codeOpen: (level) => unlock.open(level),
    onHome: () => showWelcome(),
    guide: () => guideState(),
    onLocked: (level) => askCode(level, () => ui.chooseStart(level), () => ui.openLevels()),
    settings,
  });
  applySettings();
  classroom.init();
  // Level-Start erst, wenn Kabel, Oberflaeche und Interaktion stehen (?level=L1 ueberspringt das Menue)
  const params = new URLSearchParams(location.search);
  let want = params.get('level');
  // Plan v10 E3: Probelauf aus dem Admin-Board (Level liegt in localStorage, nur auf diesem Geraet)
  if (params.has('probe')) {
    let def = null;
    try { def = JSON.parse(localStorage.getItem('leyonet-dc.probe') ?? 'null'); } catch { /* gesperrt */ }
    if (def) { setCustomLevels([{ ...def, probe: true, title: `Probelauf: ${def.title}` }]); want = def.id; }
  }
  if (want && versionBlock(levelById(want))) { flash(versionBlock(levelById(want)), 6000, 'err'); want = null; }
  if (!want) showWelcome();
  else if (unlock.open(levelById(want))) startSession(want, params.get('start') === 'fertig');
  else openUi(() => ui.onLocked(levelById(want)));
}

/** Plan v17 Q3: Kontaktschatten (kontakt.js) nach jedem Neuaufbau der Geraete und wenn die Bueros dazukommen */
function kontaktNeu() {
  if (!room?.placement) return;
  room.kontakt ??= new Kontakt(scene);
  room.kontakt.update(room.placement.devBoxes, [...(room.supports ?? []), ...(room.office?.ready ? room.office.supports : [])]);
}
/** Plan v3: Geraete-Gruppe aus der Kern-Liste `placed` neu aufbauen und alles daran haengen. */
function rebuildDevices(placed) {
  // Kollision 5: neu eingebaute Rack-Geraete gleiten auf den Schienen hinein (bleiben dafuer ungebuendelt)
  const before = room.placedKey ? new Set(JSON.parse(room.placedKey).map(([n]) => n)) : null;
  const fresh = before ? placed.filter((p) => !before.has(p.node) && p.rack) : [];
  const root = room.placement.buildDevices(placed);
  kontaktNeu(); // Plan v17 Q3: Kontaktschatten unter Geraeten auf Boden/Tisch
  room.placedKey = JSON.stringify(placed.map((p) => [p.node, p.vorlage]));
  const hulls = deviceHulls(root);
  room.labels?.removeFromParent();
  room.interact?.dispose();
  room.batch = batchRoom(root, new Set(fresh.map((p) => p.node)));
  if (room.kitHd && room.batch.ports) room.batch.ports.visible = false; // HD: echte Buchsen; die Klickflaeche (Raycast) bleibt
  for (const p of fresh) {
    const o = root.getObjectByName(p.node);
    if (!o) continue;
    slides.push({ o, z: o.position.z, t: 0 });
    o.position.z += SLIDE_M;
  }
  if (fresh.length) sound.slide();
  coolingView.bind(room.placement, root);
  room.zutritt?.bind(root);
  room.wandschrank?.bind(root);
  room.labels = addPortLabels(scene, room.batch);
  room.deviceLabelKey = null; // Etiketten an die neuen Geraete-Plaetze
  room.cables.rebind(room.batch, hulls, rackWalls(room.placement.rackFrames()), room.placement.rackFrames());
  // Plan v7 Stolperfalle: Gehbereich = Boden ohne Rack-Grundrisse (+5 cm) und ohne Tischbereich (+5 cm)
  const pad = (r, d) => ({ x0: r.x0 - d, x1: r.x1 + d, z0: r.z0 - d, z1: r.z1 + d });
  room.cables.tripZones = { bounds: room.bounds, keepOut: [...room.placement.rackColliders().map((r) => pad(r, 0.05)),
    ...room.supports.map((t) => pad({ x0: t.min.x, x1: t.max.x, z0: t.min.z, z1: t.max.z }, 0.05))] };
  updateColliders();
  room.interact = new PortInteraction({
    scene, camera: vr.aim, batch: room.batch, occluders: occluders(),
    getHead: () => (vr.active ? camera.getWorldPosition(headPos) : headPos.set(player?.position.x ?? 0, eyeHeight(), player?.position.z ?? 0)),
    onUse: (hover) => {
      if (room.cables.catalog.find((c) => c.item === room.cables.selected)?.typ === 'messgeraet') { // Plan v17 K6: Oszilloskop
        const ref = room.cables.manifest.portRef(room.cables.port(hover.index).name);
        if (ref) openUi(() => ui.openScope(ref));
        return { action: 'scope' };
      }
      const ev = room.cables.use(hover);
      if (!ev) return null;
      room.interact.mark(room.cables.pending?.index ?? null);
      if (ev.action === 'invalid') {
        flash(ev.text, 2600, 'err');
        return ev;
      }
      if (ev.action !== 'intent') {
        log('[cable]', ev.action, ev.port ?? '');
        return ev;
      }
      // Intent an den Kern; Kabel/LEDs erscheinen erst mit dem Zustand (onMessage)
      room.kern.send(ev.intent).then((res) => {
        const it = ev.intent;
        log('[kern]', res.type, it.action, it.from ?? it.port, it.to ?? '', res.reason ?? `rev ${res.rev}`);
        room.cables.resolve(res); // K11: Vorschau erst jetzt weg
        room.interact.mark(room.cables.pending?.index ?? null);
        if (res.type === 'reject') flash(res.reason, 3200, 'err');
      });
      return ev;
    },
  });
  ui.screens.clear();
  ui.attachScreens(room.batch.screens, (node) => room.cables.manifest?.byNode.get(node)?.id ?? null);
  log('[devices]', placed.length, 'eingebaut', JSON.stringify(room.batch.stats));
}

// ---------- Figur ----------
let player = null; // THREE.Group (gltf.scene)
let anim = null;
const stateEl = document.getElementById('state');

function togglePerspective() {
  firstPerson = !firstPerson;
  if (player) player.visible = !firstPerson; // Ego: Figur unsichtbar
}

function toggleCrouch() {
  if (anim?.busy) return;
  crouched = !crouched;
  if (!anim) return; // Ego ohne Figur: nur die Augenhoehe wechselt
  if (crouched) anim.trigger('crouch_enter', 'crouch_idle');
  else anim.trigger('crouch_exit', 'idle');
}

const headPos = new THREE.Vector3();
const promptEl = document.getElementById('prompt');
const crosshairEl = document.getElementById('crosshair');

const handPos = new THREE.Vector3();

/** Hand / Kabelende ohne Zielport: Treffer vor dem Fadenkreuz in Reichweite, sonst 0.5 m vor dem Kopf. */
function getHand() {
  const head = headPos.set(player?.position.x ?? 0, eyeHeight(), player?.position.z ?? 0);
  return handPos.copy(head).addScaledVector(lookDir, 0.5);
}

const goalsEl = document.getElementById('goals');

// ---------- Hinweise und Kaufliste (User 2026-12-15) ----------
const NUDGE_MS = 4 * 60_000; // so lange kein neues Ziel -> auf die Hinweise aufmerksam machen
let hintCount = 0; // Hinweise in diesem Level (die Lehrperson sieht die Zahl)
let clue = { key: null, n: 0 }; // gezeigte Hinweise zum aktuellen Ziel
let progress = { done: 0, at: 0, nudged: null };
const guideOpts = () => ({ bought: room?.kern?.bought ?? {}, ready: currentReady });
/** aktueller Hinweis-Stand { ziel, texte, n } oder null (alles geschafft bzw. keine Ziele) */
function clueNow() {
  const h = currentLevel && room?.kernState ? hinweise(currentLevel, room.kernState, guideOpts()) : null;
  if (h && h.key !== clue.key) clue = { key: h.key, n: 0 };
  return h && { ...h, n: Math.min(clue.n, h.texte.length) };
}
function moreClue() {
  const h = clueNow();
  if (!h) return null;
  if (clue.n < h.texte.length) hintCount++;
  clue.n = Math.min(clue.n + 1, h.texte.length);
  renderGoals(room.kernState);
  return clueNow();
}
function guideState() {
  return { schritte: schrittStand(currentLevel, room.kernState), kauf: kaufliste(currentLevel, guideOpts()), hinweis: clueNow(), hinweiseAn: featureOn('game.hinweise'), mehr: moreClue };
}
setInterval(() => {
  if (!currentLevel || !room?.kernState || ui?.open || !featureOn('game.hinweise')) return;
  const done = (room.kernState.goals ?? []).filter((g) => g.done).length;
  if (done !== progress.done) progress = { done, at: performance.now(), nudged: null };
  const h = clueNow();
  if (!h || clue.n > 0 || progress.nudged === h.ziel.id || performance.now() - progress.at < NUDGE_MS) return;
  progress.nudged = h.ziel.id;
  flash(`Kommst du nicht weiter? ${settings.key('clue')} gibt einen Hinweis, ${settings.key('guide')} zeigt die Anleitung.`, 7000);
}, 5000);

/** Alt+Shift+G: Geld dazu. Nur allein - in Klasse und Team gilt das Budget des Levels */
function addCash() {
  if (!currentLevel || !room?.kern) return;
  if (classroom.joined || team.active || currentLevel.verbund) { flash('In der Klasse und im Team gilt das Budget des Levels.', 2600, 'err'); return; }
  room.kern.send({ action: 'cash' }).then((r) => {
    if (r.type === 'ack') timer.counts = false;
    flash(r.type === 'ack' ? `CHF ${CASH_CHF} dazu – dieses Level zählt jetzt ohne Abzeichen und Bestzeit.` : r.reason, 3200, r.type === 'ack' ? 'ok' : 'err');
  });
}

/** Hinweis anfordern (Taste G): Fehlersuche = naechster Fehler, sonst naechstes offenes Ziel */
function askClue() {
  if (!featureOn('game.hinweise')) { flash('Hinweise sind im Funktionsprofil ausgeschaltet.', 2200); return; }
  if (!currentLevel || !room?.kernState) return;
  if (!room.kernState.puzzle?.open) {
    const h = moreClue();
    flash(h ? `Hinweis ${h.n} von ${h.texte.length}: ${settings.fill(h.texte[h.n - 1])}` : currentLevel.scenario.ziele?.length ? 'Alle Ziele sind erreicht.' : 'Freies Bauen: hier gibt es keine Ziele.', h ? 12_000 : 2600);
    return;
  }
  room.kern.send({ action: 'hint' }).then((r) => { if (r.type === 'ack') hintCount++; return r; }).then((r) => flash(r.type === 'ack' ? `Hinweis: ${r.hint}` : r.reason, r.type === 'ack' ? 9000 : 3000, r.type === 'ack' ? '' : 'ok'));
}

/** Plan v9: Fehlersuche im Ziel-Panel - offene Fehler, bisherige Hinweise, Taste G */
function puzzleHtml(st) {
  const p = st.puzzle;
  if (!p) return '';
  const hints = p.hints.map((h, i) => `<div class="goal"><span class="tick hint">${i + 1}</span><span><small>${esc(h)}</small></span></div>`).join('');
  return `<div class="hud-sub">Fehler: noch ${p.open} von ${p.count} offen · <kbd>${esc(settings.key('clue'))}</kbd> Hinweis${p.hints.length ? ` (${p.hints.length} genutzt)` : ''}</div>${hints}`;
}

function renderGoals(st) {
  const goals = st.goals ?? [];
  const done = goals.filter((g) => g.done).length;
  const num = currentLevel.verbund ? '★'.repeat(currentLevel.sterne) : currentLevel.id.replace(/^L/, '');
  const title = currentLevel.title.replace(/^Level \d+ - |^Verbund ★+ /, '');
  // Verbund: viele Ziele -> nur die naechsten offenen
  const shown = currentLevel.verbund ? [...goals.filter((g) => !g.done).slice(0, 6)] : goals;
  const rest = currentLevel.verbund ? goals.filter((g) => !g.done).length - shown.length : 0;
  const cl = clueNow();
  const rows = shown.map((g) => `<div class="goal ${g.done ? 'done' : g.ready ? 'ready' : ''}"><span class="tick"></span><span>${esc(g.text)}`
    + `${g.ready && g.hint ? `<small>${esc(g.hint)}</small>` : ''}${g.progress && !g.done ? `<small>${esc(g.progress)}</small>` : ''}${cl?.n && cl.ziel.id === g.id ? `<small class="clue">${esc(settings.fill(cl.texte[cl.n - 1]))}</small>` : ''}</span></div>`).join('');
  let chips = '';
  if (st.modus === 'katalog') {
    const have = currentLevel.scenario.hardware_katalog.filter((c) => (st.inventory?.[c.item] ?? 0) > 0)
      .map((c) => `<span class="chip"><span class="dot" style="background:${c.farbe}"></span>${esc(c.name)} <b>×${st.inventory[c.item]}</b></span>`);
    chips = `<div class="hud-chips"><span class="chip">Budget <b>${st.unlimited ? '∞' : `CHF ${(st.budget ?? 0).toFixed(2)}`}</b></span>${have.join('')
      || `<span class="chip">Inventar leer – <kbd>${esc(settings.key('shop'))}</kbd> Shop</span>`}</div>`;
  }
  noteTickets(st);
  goalsEl.innerHTML = teamHtml() + attackHtml() + opsHtml(st) + `<div class="hud-level"><div class="hud-badge">${num}</div><div><div class="hud-title">${esc(title)}</div>`
    + `<div class="hud-sub">${done} von ${goals.length} Zielen · ${currentLevel.verbund ? `<kbd>${esc(settings.key('verbund'))}</kbd> Auftrag` : `<kbd>${esc(settings.key('levels'))}</kbd> Level`}</div></div></div>`
    + `<div class="hud-progress"><i style="width:${goals.length ? (100 * done) / goals.length : 0}%"></i></div>${rows}${puzzleHtml(st)}${rest > 0 ? `<div class="hud-sub">… und ${rest} weitere</div>` : ''}${chips}`;
  // alle Ziele erfuellt -> einmal pro Sitzung feiern
  if (goals.length && done === goals.length && !room.celebrated) {
    room.celebrated = true;
    if (currentLevel.verbund) { flash('Alle Ziele erfüllt – bereit für die Abnahme!', 5000, 'ok'); return; }
    if (currentLevel.uebung) {
      const n = room.kernState.puzzle?.count ?? 0, h = hintCount, again = uebungBase;
      setTimeout(() => openUi(() => ui.showUebungDone(currentLevel, n, h, () => startUebung(again))), 600);
      return;
    }
    const run = timer.stop();
    // Plan v8: Abzeichen aus dem Kern-Endzustand; in der Klasse zaehlt das Nachspiel des Servers
    const kern = room.kern;
    const badges = typeof kern?.rejects === 'number' ? awardsFor(kern, { ms: run?.ms ?? null, resumed: !timer.counts, team: team.active }) : [];
    const local = loadLocal();
    const rec = recordRun(local, levelKey(currentLevel.id, currentReady), badges);
    const classBefore = classroom.joined ? profileOf(classroom.info.results ?? {}) : null;
    const verdict = classroom.joined ? classroom.finish().then((r) => (r && !r.error ? { ...r, profile: async () => {
      await classroom.refresh();
      const after = profileOf(classroom.info.results ?? {});
      return { before: classBefore, after, xp: after.xp - classBefore.xp };
    } } : r)) : null; // Server spielt das Protokoll nach
    const awards = classroom.joined || !featureOn('game.abzeichen') ? null : { badges, fresh: rec.fresh, xp: rec.xp, before: profileOf(local), after: profileOf(rec.results) };
    const next = LEVELS.slice(LEVELS.indexOf(currentLevel) + 1).find((l) => !versionBlock(l)); // im Web: Buero-Levels ueberspringen
    const bonus = autoAttack(run); // Plan v5 G: schnell fertig -> das Rechenzentrum wird angegriffen
    const base = { level: currentLevel, ready: currentReady, intents: classroom.log.filter((i) => i.action !== 'hello') };
    const ueben = kannUeben(currentLevel) && !team.active && featureOn('ops.fehlersuche') ? () => startUebung(base) : null;
    const grade = typeof kern?.rejects === 'number' ? cableGrade(kern) : null; // Plan v10 B3
    setTimeout(() => openUi(() => ui.showDone(currentLevel, next, timer.enabled ? run : null, verdict, bonus, awards, grade, ueben)), 600);
  }
}

// ---------- Fehlersuche allein ueben ----------
let uebungBase = null; // { level, ready, intents } des geschafften Laufs
async function startUebung(base) {
  uebungBase = base;
  ui.close();
  await startSession(uebungLevel(base.level), base.ready, null, null, { uebung: base.intents });
  if (!room.kernState?.puzzle?.count) { flash('In diesem Aufbau gibt es keine passende Stelle für Fehler. Nimm ein grösseres Level.', 6000, 'err'); await startSession(base.level.id, base.ready); return; }
  flash('Alles steht wie eben gebaut – aber jetzt stecken Fehler darin. Finde sie!', 6000);
}

// ---------- Angriffe (Plan v5 F/G) ----------
// Live-Angriff auf das eigene Rechenzentrum: von der Lehrperson (Klasse) oder automatisch nach schnellem Abschluss.
// Er laeuft nur in der Simulation des Spiels (Browser, Waechter-Warnungen) und zaehlt nicht fuer die Ziele.
const FAST_MS = 10 * 60_000;
let liveAttack = null; // { kind, auto, id }
let attackStatus = null; // EmbeddedKern.attackStatus()
let attackTimer = null;
let teacherAttackId = null;
let blockedAt = 0;

function setLiveAttack(kind, { auto = false, id = null } = {}) {
  liveAttack = kind ? { kind, auto, id } : null;
  attackStatus = null;
  blockedAt = 0;
  room?.kern?.setAttack?.(kind);
  refreshAttack();
}
/** Wirkt der Angriff (noch)? Nach jeder Aenderung am Netz, gebuendelt (jede Pruefung rechnet eigene Simulationen) */
function refreshAttack() {
  clearTimeout(attackTimer);
  attackTimer = setTimeout(() => {
    const before = attackStatus?.effect;
    attackStatus = liveAttack ? room?.kern?.attackStatus?.() ?? null : null;
    if (liveAttack && attackStatus?.effect === 'blocked' && before === 'effective') {
      flash(`Angriff abgewehrt: ${attackStatus.name}`, 5000, 'ok');
      blockedAt = performance.now();
      if (liveAttack.auto) setTimeout(() => { if (liveAttack?.auto && attackStatus?.effect === 'blocked') setLiveAttack(null); }, 8000);
    }
    if (room?.kernState && currentLevel) renderGoals(room.kernState);
  }, 500);
}
function attackHtml() {
  if (!liveAttack) return '';
  const a = attackStatus ?? { ...ATTACKS[liveAttack.kind], effect: null };
  const by = liveAttack.auto ? 'Bonus-Angriff' : 'Angriff der Lehrperson';
  const state = a.effect === 'effective' ? 'wirkt!' : a.effect === 'blocked' ? 'abgewehrt' : a.effect === 'noTarget' ? 'findet kein Ziel' : 'wird geprüft …';
  return `<div class="hud-attack ${a.effect ?? ''}"><b>${esc(by)}: ${esc(a.name)} <span class="stride">${esc(a.stride)}</span> – ${state}</b>`
    + `${a.effect === 'effective' ? `<small>Abwehr: ${esc(a.defense)}</small>` : ''}</div>`;
}
/** Klasse: Angriff vom Server (neue id = neuer Angriff, null = beendet) */
function teacherAttack() {
  const a = classroom.joined ? classroom.info.attack ?? null : null;
  if ((a?.id ?? null) === teacherAttackId) return;
  teacherAttackId = a?.id ?? null;
  if (a && ATTACKS[a.kind]) {
    setLiveAttack(a.kind, { id: a.id });
    flash(`Achtung: Die Lehrperson greift dein Rechenzentrum an – ${ATTACKS[a.kind].name}`, 6000, 'err');
  } else if (liveAttack && !liveAttack.auto) {
    setLiveAttack(null);
    flash('Die Lehrperson hat den Angriff beendet.', 3000);
  }
}
/** Schnell fertig (unter 10 Minuten) und Klasse erlaubt es: ein Angriff, der in diesem Netz wirkt -> { kind, name } */
function autoAttack(run) {
  const mode = classroom.joined ? classroom.info.settings?.angriffe ?? 'auto' : 'auto';
  if (!featureOn('sec.angriffe')) return null; // Plan v14 C2
  if (mode !== 'auto' || liveAttack || currentLevel.sandbox || !run || run.ms > FAST_MS) return null;
  const kind = room.kern.effectiveAttack?.();
  if (!kind) return null;
  setLiveAttack(kind, { auto: true });
  return { kind, ...ATTACKS[kind] };
}

// ---------- Stoerungen als Tickets (Plan v5 I) + Betrieb (J) ----------
// Tickets kommen vom Betrieb (Level mit scenario.betrieb) oder von der Lehrperson. Die Stoerung ist eine Absicht im Protokoll
// (der Server spielt sie nach), das Spiel waehlt nur, welche. Einnahmen: Absicht betrieb_tick im Takt, der Kern rechnet.
let seenTickets = new Map(); // id -> geloest?
let teacherFaultId; // undefined = noch kein Stand vom Server
let opsTimer = null;

function noteTickets(st) {
  for (const t of st.tickets ?? []) {
    const was = seenTickets.get(t.id);
    if (was === undefined && t.solved === null) flash(`Neues Ticket ${t.id}: ${t.text} (Ticketsystem am ${currentLevel?.scenario?.buero ? 'Servicedesk, PC oder Notebook' : 'Notebook'})`, 7000, 'err');
    if (was === false && t.solved !== null) flash(`Ticket ${t.id} gelöst – Prämie CHF ${t.bonus}`, 4000, 'ok');
    seenTickets.set(t.id, t.solved !== null);
  }
}
function opsHtml(st) {
  const open = (st.tickets ?? []).filter((t) => t.solved === null).length;
  const b = st.betrieb;
  if (!b && !open) return '';
  const svc = b ? b.services.map((x) => `<span class="ops-svc ${x.up === null ? '' : x.up ? 'up' : 'down'}">${esc(x.name)}</span>`).join('') : '';
  const rate = b ? b.services.reduce((n, x) => n + (x.up ? x.chf : x.down > 2 ? -Math.round(x.chf / 2) : 0), 0) : 0;
  return `<div class="hud-ops">${svc}${b && b.ticks ? `<span class="ops-rate ${rate < 0 ? 'neg' : ''}">${rate >= 0 ? '+' : '−'}CHF ${Math.abs(rate)} / ${b.takt_s} s</span>` : ''}`
    + `${open ? `<span class="ops-tickets">${open} Ticket${open > 1 ? 's' : ''} offen</span>` : ''}</div>`;
}
/** Eine Stoerung im aktuellen Aufbau ausloesen (kind 'any' = zufaellig) */
async function raiseFault(kind = 'any', { auto = false, target = null } = {}) {
  let all = room.kern?.faultCandidates?.() ?? [];
  const cfg = currentLevel?.scenario?.betrieb;
  if (auto && cfg?.arten) all = all.filter((c) => cfg.arten.includes(c.kind));
  if (auto && !target) all = all.filter((c) => featureOn(FAULT_FEATURE[c.kind] ?? 'ops.tickets')); // Plan v14 C2: Zufallsstoerungen nur, was im Profil an ist
  if (target) { // Plan v13 B4: Ziel = Port/Link-ID oder ein betroffenes Geraet (z. B. 'pc1': Kabel am Arbeitsplatz)
    const t = all.filter((c) => c.kind === kind && c.target === target);
    const near = all.filter((c) => c.kind === kind && c.about.includes(target));
    if (t.length || near.length) all = t.length ? t : near;
  }
  // automatisch im Betrieb: nie das Notebook, von dem aus gemessen wird (sonst waeren alle Dienste scheinbar aus)
  const probes = new Set((currentLevel?.scenario?.betrieb?.dienste ?? []).map((d) => d.from));
  if (auto) all = all.filter((c) => !c.about.some((d) => probes.has(d)));
  let list = kind === 'any' ? all : all.filter((c) => c.kind === kind);
  if (!list.length) list = all;
  if (!list.length) return false;
  const c = list[Math.floor(Math.random() * list.length)];
  const r = await room.kern.send({ action: 'fault', kind: c.kind, target: c.target });
  return r.type === 'ack';
}
function teacherFault() {
  const f = classroom.joined ? classroom.info.fault ?? null : null;
  const id = f?.id ?? null;
  if (teacherFaultId === undefined || id === teacherFaultId) { teacherFaultId = id; return; } // erster Stand: alte Stoerung nicht nochmals
  teacherFaultId = id;
  if (!f) return;
  if (!room?.kernState || currentLevel?.verbund) { flash('Die Lehrperson hat eine Störung geschickt – starte ein Level, dann kommt die nächste.', 4000); return; }
  raiseFault(f.kind).then((ok) => { if (!ok) flash('Die Lehrperson hat eine Störung geschickt – in deinem Aufbau gibt es dafür noch nichts.', 4000); });
}
/** Betrieb: jede Sekunde pruefen; im Takt Einnahmen verbuchen, alle paar Takte eine Stoerung (hoechstens max_offen offen) */
function startOps() {
  clearInterval(opsTimer);
  const cfg = currentLevel?.scenario?.betrieb;
  if (!cfg) return;
  let acc = 0;
  opsTimer = setInterval(async () => {
    if (document.hidden || classroom.blocked || room.celebrated || !room.kernState) return;
    if (team.active && !team.host) return; // im Team fuehrt eine Person Takt und Stoerungen
    if (++acc < cfg.takt_s) return;
    acc = 0;
    await room.kern.send({ action: 'betrieb_tick' });
    const st = room.kernState;
    const open = (st.tickets ?? []).filter((t) => t.solved === null).length;
    const n = st.betrieb.ticks;
    // Plan v5 H: geplante Vorfaelle (Level 14) und Wiederholung, solange das Ziel dieser Art noch offen ist
    for (const v of cfg.vorfaelle ?? []) if (v.tick === n) await raiseFault(v.kind, { target: v.target ?? null });
    for (const kind of cfg.nochmal ?? []) {
      const goal = st.goals.find((g) => currentLevel.scenario.ziele.find((z) => z.id === g.id)?.kind === kind);
      const busy = (st.tickets ?? []).some((t) => t.kind === kind && t.solved === null);
      if (goal && !goal.done && !busy && n > Math.max(...(cfg.vorfaelle ?? []).map((v) => v.tick)) && n % 4 === 0) await raiseFault(kind);
    }
    if (cfg.stoerung_alle && n >= 2 && n % cfg.stoerung_alle === 0 && open < (cfg.max_offen ?? 2)) raiseFault('any', { auto: true });
  }, 1000);
}

const levelKey = (id, ready) => `${id}${ready ? '+' : ''}`; // Bestzeiten getrennt: L2 = selbst aufgebaut, L2+ = fertig aufgebaut
let currentReady = false;

// ---------- Verbundsaufgabe (Klasse): freigegeben von der Lehrperson, Standort bauen, Abnahme ----------
const vbEl = document.getElementById('verbund');
const verbundInfo = () => (classroom.joined && classroom.info.verbund) || null;
vbEl.addEventListener('click', () => openVerbund());
let vbSeen = null; // zuletzt gezeigte Freigabe / Abnahme
let vbResult = null;
function verbundChanged() {
  const v = verbundInfo();
  const here = !!(v && currentLevel?.verbund && classroom.vb && currentLevel.id === v.task);
  vbEl.hidden = !v || here || !v.open;
  if (v && !vbEl.hidden) vbEl.innerHTML = `<b>${'★'.repeat(v.sterne)}</b> Verbundaufgabe «${esc(v.titel)}» – <kbd>${esc(settings.key('verbund'))}</kbd> ${v.running ? 'weiterbauen' : 'beginnen'}`;
  if (v?.open && vbSeen !== v.round && !here) { vbSeen = v.round; flash(`Neue Verbundaufgabe: ${v.titel}`, 4000, 'ok'); }
  if (here) room.kern?.setPartner?.(v.partner ?? null);
  if (here && !v.open && vbSeen !== `zu${v.round}`) { vbSeen = `zu${v.round}`; flash('Die Lehrperson hat die Verbundaufgabe geschlossen – neue Schritte zählen nicht mehr.', 5000, 'err'); }
  if (v?.result && vbResult !== v.result.at) {
    const first = vbResult === null && !here;
    vbResult = v.result.at;
    if (!first && ui) openUi(() => ui.showAbnahme(v, currentLevel?.verbund ? currentLevel : null));
  }
}
classroom.onVerbundLost = () => flash(`Diese Aufgabe läuft auf einem anderen Gerät oder wurde neu gestartet – mit ${settings.key('verbund')} weiterbauen.`, 6000, 'err');
function openVerbund(askAgain = false) {
  const v = verbundInfo();
  if (!v) { flash('Keine Verbundaufgabe freigegeben (Menü → Klasse).', 2400); return; }
  if (currentLevel?.verbund && classroom.vb && !askAgain) {
    openUi(() => ui.openAuftrag(currentLevel, { check: () => classroom.checkVerbund(), result: v.result ?? null, partner: v.partner }));
    return;
  }
  if (!v.open) { flash('Die Verbundaufgabe ist geschlossen.', 2400, 'err'); return; }
  openUi(() => ui.openVerbundStart(v, async (fresh) => {
    let r;
    try { r = await classroom.startVerbund(fresh); } catch (e) { return errorText(e.message); }
    ui.close();
    await startSession(verbundLevel(r.task, r.seat, r.modus, r.fehler ?? null), false, r);
    if (!room.bereit) return null;
    openUi(() => ui.openAuftrag(currentLevel, { check: () => classroom.checkVerbund(), result: verbundInfo()?.result ?? null, partner: r.partner }));
    classroom.refresh();
    return null;
  }));
}

let startWish = null;
/** Sitzung mit dem Kern: hello -> Manifest pruefen (E1) -> Zustand + Deltas rendern (E3). */
// verbund: { intents, partner } vom Server; load: { save, run } Spielstand (run = Lauf des Servers oder null)
async function startSession(levelId, ready = false, verbund = null, load = null, opts = {}) {
  if (!room.bereit) {
    const mine = (startWish = {}); // waehrend des Wartens ein anderes Level gewaehlt: nur das letzte starten
    if (!(await waitForKit())) { if (mine === startWish) showWelcome(); return; }
    if (mine !== startWish) return;
  }
  // Plan v6: anderes Level als das Team -> Team verlassen; Beitritt bringt das Protokoll des Teams mit
  if (!opts.team && team.active) await leaveTeam();
  teamDetach?.();
  teamDetach = null;
  const intents = opts.team ?? opts.uebung ?? verbund?.intents ?? load?.save.intents ?? [];
  room.kern?.stopGoals?.();
  room.boden?.reset(); // offene Bodenplatten schliessen, Saugheber zurueck an die Wand
  room.gang?.reset();
  if (room.placement) updateColliders();
  if (!verbund) classroom.leaveVerbund();
  currentLevel = verbund || opts.uebung ? levelId : levelById(levelId);
  currentReady = !!ready;
  const scenario = ready ? readyScenario(currentLevel) : currentLevel.scenario; // Plan v4 E
  room.kern = new EmbeddedKern({ manifest: SITE, scenario, kit: kitJson });
  room.placement.buero = !!scenario.buero; // Plan v13 B3: Arbeitsplaetze im Buerotrakt nehmen PCs/Notebooks an
  seenTickets = new Map();
  clearInterval(opsTimer);
  if (liveAttack?.auto) setLiveAttack(null); // Bonus-Angriff gilt nur im geschafften Level, der der Lehrperson laeuft weiter
  else if (liveAttack) room.kern.setAttack(liveAttack.kind);
  if (verbund) { room.kern.partner = verbund.partner ?? null; room.kern.deferGoals(); }
  classroom.setRun(load?.run ?? null); // der Lauf des verlassenen Levels gilt nicht mehr
  classroom.record(room.kern, intents);
  markSaved(); // eingespielter Stand (Level-Start, Spielstand) gilt als gespeichert
  standUp();
  room.kernState = null;
  room.celebrated = false;
  clue = { key: null, n: 0 };
  hintCount = 0;
  progress = { done: 0, at: performance.now(), nudged: null };
  timer.reset();
  room.incidents?.reset();
  room.cables.reset(); // Kabel/Vorschau des vorigen Levels weg, neuer Kern-Zustand ab rev 0
  room.interact?.mark(null);
  const early = []; // Nachrichten vor Abschluss von hello puffern (Manifest noch nicht gesetzt)
  const handle = (msg) => {
    if (!room.cables.manifest) {
      early.push(msg);
      return;
    }
    const next = reduceState(room.kernState, msg);
    if (next === room.kernState) return;
    room.kernState = next;
    room.baustelle?.update(next.haus);
    // Plan v3: Ein-/Ausbau -> voller Zustand mit neuer Geraeteliste: Manifest + Geraete-Gruppe neu
    if (msg.type === 'state' && msg.placed) {
      const key = JSON.stringify(msg.placed.map((p) => [p.node, p.vorlage]));
      room.cables.manifest = new RoomManifest({ ...SITE, devices: msg.devices ?? [] });
      const neu = JSON.stringify(next.haus?.neu ?? []);
      if (neu !== room.dosenKey) { room.dosenKey = neu; room.placement.setDosenNeu(next.haus?.neu); room.placedKey = null; } // freie Dosen: Slots + Rahmen
      if (key !== room.placedKey) rebuildDevices(msg.placed);
    }
    const relaid = room.cables.applyState(next);
    if (relaid) showTrips(true);
    syncCableFlags(next, relaid);
    const tk = JSON.stringify(next.trunks ?? []);
    if (tk !== room.trunkKey || msg.type === 'state') {
      room.trunkKey = tk;
      room.placement.drawTrunks((next.trunks ?? []).filter((t) => !t.building), (id) => room.cables.manifest?.byId.get(id)?.node); // Gebaeude: in der Wand
    }
    syncDeviceLabels(next);
    updatePlan(next);
    room.incidents?.sync(next);
    if (room.incidents?.takeChanged?.()) room.interact?.setOccluders(occluders()); // Plan v17 K7: Pult-Telefone
    coolingView.update(next, next.placed ?? []);
    const wasOn = room.zutritt?.enabled;
    room.zutritt?.sync(next, !!currentLevel?.scenario?.zutritt);
    if (room.zutritt && wasOn !== room.zutritt.enabled && room.interact) room.interact.setOccluders(occluders());
    if (liveAttack) refreshAttack();
    renderGoals(next);
    renderHotbar(next);
    electrician(next);
    ui.refresh();
    // Klang: Stecker rastet ein / wird abgezogen
    if (msg.type === 'delta') {
      if (msg.links_add?.length) sound.plug();
      else if (msg.links_remove?.length) sound.unplug();
    }
    // E3: vom Kern entfernte Kabel mit Grund anzeigen (nicht bei eigenem Abziehen)
    const foreign = (msg.links_remove ?? []).filter((r) => r.by !== 'player');
    if (foreign.length) flash(foreign.map((r) => r.reason).join(' · '), 4000);
  };
  room.kern.onMessage(handle);
  const res = await room.kern.send({ action: 'hello', scenario: currentLevel.scenario.id, client: { version: 1 } });
  if (intents.length) { early.length = 0; await room.kern.resume(intents); }
  if (load) { const g = room.kern.goals(); room.celebrated = g.length > 0 && g.every((x) => x.done); } // schon geschafft: nicht nochmals feiern
  const manifest = new RoomManifest(res.manifest);
  room.cables.setSession({ manifest, modus: res.modus, catalog: res.catalog });
  for (const m of early.splice(0)) handle(m);
  if (intents.length) handle(room.kern.state());
  if (opts.team) { // ab jetzt geht jede Aenderung ueber den Team-Server
    teamDetach = team.attach(room.kern);
    const g = room.kern.goals();
    room.celebrated = g.length > 0 && g.every((x) => x.done);
  }
  const missing = room.cables.manifest.validate(room.batch.ports.userData.names);
  if (missing.length) console.error('[kern] Manifest passt nicht zu den Geraeten, fehlende Port-Nodes:', missing);
  flash(currentLevel.title, 3000);
  for (const t of room.kernState?.tickets ?? []) seenTickets.set(t.id, t.solved !== null); // aus dem Spielstand: nicht neu melden
  startOps();
  // Plan v9: Fehlersuche - Fehler einmal zufaellig verteilen (Startwert steht im Protokoll; aus Spielstand/Team schon da)
  if (currentLevel.scenario.fehlersuche && !room.kernState?.puzzle && (!team.active || team.host)) {
    await room.kern.send({ action: 'puzzle', seed: crypto.getRandomValues(new Uint32Array(1))[0] });
  }
  // Plan v13 B2: Buerotrakt im Hintergrund nachladen (Levelstart zuerst, dann ~5 MB)
  setTimeout(() => warmLate(), 300); // Plan v17: Level-Objekte vorkompilieren (HD-Ruckler)
  setTimeout(() => ensureOffice().then(() => warmLate()).catch((e) => log('[office] laden fehlgeschlagen', e)), 4000);
  if (currentLevel.scenario.ziele?.length && classroom.joined && !verbund && !load && !currentLevel.probe && !currentLevel.uebung) classroom.startRun(currentLevel.id, !!ready, !!opts.team).then((e) => e && flash(e, 5000, 'err'));
  if (currentLevel.scenario.ziele?.length && !verbund && !currentLevel.uebung) timer.start(levelKey(currentLevel.id, ready), load ? { ms: load.save.ms, counts: false } : {});
  log(`[kern] hello ok (${currentLevel.id}): ${res.manifest.devices.length} Geraete, Modus ${res.modus}, `
    + `${missing.length ? `${missing.length} FEHLENDE Nodes` : 'Manifest ok'}`);
}

// ---------- Plan v7: Stolperfalle (Kabel im Gehbereich auf dem Boden) ----------
/** eingeschaltet? Klasse gibt vor (ein/aus), sonst die eigene Einstellung */
function classTrip() {
  if (!featureOn('game.stolperfalle')) return 'aus'; // Plan v14 C2: im Profil ausgeschaltet
  return classroom.joined ? classroom.info.settings?.stolperfalle ?? 'frei' : 'frei';
}
/** Plan v14 C2: Funktionsprofil - die Lehrperson (Klasse, «fest») geht vor der eigenen Wahl */
function features() { return effective(settings.features, classroom.joined ? classroom.info.settings?.features ?? null : null); }
function featureOn(id) { return features().on.has(id); }

/**
 * Plan v14 C3b: Der Elektriker arbeitet in Echtzeit - ein offener Auftrag ist nach ELECTRICIAN_MS erledigt
 * (install_done geht wie jede Aktion ins Protokoll; beim Fortsetzen ist ein alter Auftrag gleich fertig).
 */
const ELECTRICIAN_MS = 12_000;
const electricianJobs = new Map(); // Kern-Instanz -> Set(Auftrag)
function electrician(st) {
  const k = room?.kern;
  if (!k || !st?.haus?.erlaubt) return;
  if (!electricianJobs.has(k)) electricianJobs.set(k, new Set());
  const jobs = electricianJobs.get(k);
  for (const a of st.haus.auftraege) {
    if (a.status !== 'offen' || jobs.has(a.id)) continue;
    jobs.add(a.id);
    flash(a.typ === 'neu' ? `Elektriker unterwegs: Auftrag ${a.id} (${[a.lines.length && `${a.lines.length} Leitungen`, a.rahmen?.length && `${a.rahmen.length} neue Doppeldose${a.rahmen.length > 1 ? 'n' : ''}`].filter(Boolean).join(', ')})` : `Elektriker prüft die Reklamation ${a.ziel}`, 2600);
    setTimeout(async () => {
      if (room?.kern !== k) return;
      const r = await k.send({ action: 'install_done', order: a.id });
      if (r?.type === 'ack') flash(a.typ === 'neu' ? `Auftrag ${a.id} ausgeführt – Messprotokoll im Hausinstallationsplan (P) prüfen.` : `Reklamation ${a.ziel} erledigt.`, 3600, 'ok');
    }, ELECTRICIAN_MS);
  }
}
/** Grund, warum ein Level im Profil gesperrt ist (null = spielbar) */
function featureBlock(level) {
  const miss = levelMissing(level, features().on);
  return miss.length ? `Im Funktionsprofil ausgeschaltet: ${miss.map((id) => FEATURE_BY_ID.get(id).name).join(', ')}` : null;
}
function tripOn() {
  const t = classTrip();
  return t === 'ein' ? true : t === 'aus' ? false : settings.trip;
}
/** Markierungen neu setzen; announce: neue Stolperfallen melden (nach einer Aenderung am Kern-Zustand) */
function showTrips(announce = false) {
  if (!room?.cables) return; // kann vor dem Raum kommen (Klassen-Meldung)
  if (!room.trip) {
    const marks = new THREE.Group();
    marks.name = 'trip_marks';
    scene.add(marks);
    room.trip = { marks, seen: new Set(), mat: new THREE.MeshBasicMaterial({ color: 0xf2c418, transparent: true, opacity: 0.85, depthWrite: false }),
      geo: new THREE.RingGeometry(0.06, 0.09, 24).rotateX(-Math.PI / 2) };
  }
  const T = room.trip;
  T.marks.clear();
  const trips = tripOn() ? room.cables.trips ?? [] : [];
  for (const t of trips) {
    const m = new THREE.Mesh(T.geo, T.mat);
    m.position.set(t.point.x, (room.bounds?.max.y ?? 0) + 0.004, t.point.z);
    m.renderOrder = 2;
    T.marks.add(m);
  }
  const now = new Set(trips.map((t) => t.cable.id ?? `${t.cable.a}|${t.cable.b}`));
  const fresh = [...now].filter((k) => !T.seen.has(k));
  T.seen = now;
  const say = (n, fine) => flash(`Stolperfalle: ${n === 1 ? 'ein Kabel liegt' : `${n} Kabel liegen`} im Gang auf dem Boden${fine ? ` – Busse CHF ${fine}` : ''}. Kürzeres Kabel nehmen – zwischen Racks über Patchpanel und Trunk-Kabel (Gitterrinne).`, 6000, 'warn');
  // Plan v7: dem Kern melden, er bucht die Busse (je Kabel einmal). Im Team meldet nur der Host.
  const reporter = !!room.kern && (!team.active || team.host);
  if (reporter) {
    const ids = [...now].filter((id) => typeof id === 'string').sort();
    // Plan v8: watch = Stolperfalle wirklich aktiv (an und mit Kabelphysik) -> Abzeichen «Ordentlich verkabelt»
    const watch = tripOn() && room.cables.physics;
    const key = `${watch}|${ids.join(',')}`;
    const kt = room.kernState?.trips;
    if (kt && key !== `${!!kt.watch}|${(kt.links ?? []).join(',')}` && key !== T.sent) {
      T.sent = key;
      room.kern.send({ action: 'trip', links: ids, watch }).then((r) => {
        T.sent = null;
        if (r?.type === 'ack' && r.fresh?.length) say(r.fresh.length, room.kernState?.unlimited ? 0 : r.fine);
      }, () => { T.sent = null; });
    }
  } else if (announce && fresh.length) say(fresh.length, 0);
}

function flash(text, ms = 2600, kind = '') {
  toast(settings.legacy(text), kind, ms);
  vr.note(settings.legacy(text), ms);
}

function usePort() {
  room?.interact?.use();
}

/** E: Port (Kabel) hat Vorrang, sonst Notebook-Display -> Notebook-Fenster. */
function useTarget() {
  if (!room?.bereit) return;
  if (!room?.interact) return;
  if (room.papier?.held) { room.papier.throw(vr.aim); return; } // Easteregg: Papierkugel werfen
  // Plan v3: Hardware in der Hand -> einbauen (Rack-Platz, HE im Rack, Tisch-Platz)
  const inHand = room.cables.catalog.find((c) => c.item === room.cables.selected);
  if (room.place && HARDWARE.has(inHand?.typ)) {
    if (!room.place.ok) { flash(room.place.text, 2200, 'err'); return; }
    const intent = room.place.intent;
    room.kern.send(intent).then((res) => {
      if (res.type === 'reject') flash(res.reason, 3200, 'err');
      else flash(`eingebaut: ${niceDevice(res.node)}${res.ids?.length ? ` (${res.ids.map((x) => x.toUpperCase()).join(', ')})` : ''}`, 2400);
    });
    return;
  }
  const hand = room.cables.catalog.find((c) => c.item === room.cables.selected);
  if (hand?.typ === 'trunk') { useTrunk(hand); return; }
  // Plan v9: Etikett bzw. Kabelfahne in der Hand -> anvisiertes Geraet / Kabel beschriften
  const lb = cableLabelHover() ?? labelHover();
  if (lb) { openUi(() => ui.openLabel(lb)); return; }
  // Plan v5 H: Brand loeschen, gefundenen Stick untersuchen
  const fire = fireHover();
  if (fire) {
    room.kern.send({ action: 'extinguish', device: fire }).then((r) => flash(r.type === 'ack' ? `Gelöscht: ${fire.toUpperCase()} ist gerettet. Der Löscher ist leer.` : r.reason, 4000, r.type === 'ack' ? 'ok' : 'err'));
    return;
  }
  if (stickHover()) { openUi(() => ui.openUsb()); return; }
  const ball = papierHover();
  if (ball) { room.papier.pickUp(ball); return; }
  if (readerHover()) { openAccess(); return; }
  if (gardenHover()) { toggleGarden(); return; }
  if (lifterHover()) { useLifter(); return; }
  if (gangDoorHover()) { room.gang.toggle(); sound?.slide?.(); return; }
  const office = officeHover();
  if (office) { useOfficeDoor(office); return; }
  const ft = !room.interact.hover && floorTileHover();
  if (ft) { useFloorTile(ft); return; }
  const dh = !room.interact.hover && doorHover();
  if (dh) { toggleDoor(dh); return; }
  const wd = !room.interact.hover && wallDoorHover();
  if (wd) { const open = room.wandschrank.toggle(wd); sound.door(); flash(open ? 'Wandschrank offen.' : 'Wandschrank zu – zum Patchen wieder öffnen.', 1600); return; }
  if (room.interact.hover) { usePort(); return; }
  if (outletHover()) { openUi(() => ui.openDeskOutlet(outletHover())); return; }
  if (!seated && chairHover()) { sitDown(); return; }
  { const z = switchHover(); if (z) { setLights(!room.licht.isOn(z), z); return; } }
  if (ticketScreenHover()) { openUi(() => ui.openTickets()); return; }
  if (wallHover()) { if (room.wall) room.wall.mesh.visible = true; openUi(() => ui.openPlan()); return; }
  const srv = serverHover();
  if (srv) { openUi(() => (srv.startsWith('wc') ? ui.openWlc(srv) : /^(rt|fw)/.test(srv) ? ui.openRouter(srv) : ui.openServer(srv))); return; } // leyoNET 1.23: Router-Fenster
  const ap = apHover();
  if (ap) { openUi(() => ui.openAp(ap)); return; } // Plan v14 C6
  const dp = dosePhoneHover();
  if (dp) { openUi(() => ui.openPhone(`dose:${dp.ref}`, dp.name)); return; } // Plan v17 K7
  const node = room.interact.screenHover;
  const id = node && room.cables.manifest?.byNode.get(node)?.id;
  if (id?.startsWith('kvm')) {
    const net = room.cables.manifest.json.devices.filter((d) => /^(cs|sw|rt|fw|wc)/.test(d.id)); // Plan v14 C6: WLAN-Controller
    openUi(() => ui.openKvm(id, net));
  } else if (id?.startsWith('ph')) openUi(() => ui.openPhone(id)); // Plan v14 C4
  else if (/^(pr|tb|dp|bs)\d/.test(id ?? '')) openUi(() => ui.openEndpoint(id)); // Plan v17 K5, BLE-Sensor
  else if (id) openUi(() => ui.openNotebook(id, id.toUpperCase()));
  else if (seated) standUp(); // im Sitzen: E ohne Ziel = aufstehen
}

/** R: SFP-Modul aus dem anvisierten Einschub zurueck ins Inventar */
function removeSfp() {
  if (!room?.bereit) return;
  const ev = room?.cables?.removeSfp(room.interact?.hover);
  if (ev) {
    room.kern.send(ev.intent).then((res) => flash(res.type === 'reject' ? res.reason : 'SFP-Modul entfernt'));
    return;
  }
  if (wallHover() && room.wall) { // Plan v12: Netzplan-Bildschirm aus/ein
    room.wall.mesh.visible = !room.wall.mesh.visible;
    flash(room.wall.mesh.visible ? 'Netzplan-Bildschirm an.' : 'Netzplan-Bildschirm aus.', 1600);
    return;
  }
  const dh = doorHover(); // Zutritt: R auf die Rack-Tuer = ab-/aufschliessen
  if (dh) { toggleLock(dh); return; }
  const td = outletHover(); // R auf der Tischdose: auf ein Patchpanel auflegen / loesen
  if (td) { openUi(() => ui.openDeskOutlet(td)); return; }
  // Plan v3: R auf ein eingebautes Geraet / Rack / Notebook = ausbauen (zurueck ins Inventar)
  const target = uninstallTarget();
  if (!target) return;
  room.kern.send({ action: 'uninstall', device: target.node }).then((res) => {
    flash(res.type === 'reject' ? res.reason : `ausgebaut: ${niceDevice(target.node)} – zurück im Inventar, Konfiguration bleibt`, 2600,
      res.type === 'reject' ? 'err' : '');
  });
}

/** Link nach unten: Patchpanel-ID vor dem Fadenkreuz (Port oder Frontplatte) */
function trunkTarget() {
  const name = room.interact.hover?.info.device ?? room.interact.lastHit?.name;
  const e = room.interact.lastHit && room.interact.lastHit.distance <= 2.2 ? room.placement.entryOf(name) : null;
  if (!e || e.vorlage !== 'kit_patchpanel') return null;
  return room.cables.manifest?.byNode.get(e.node)?.id ?? null;
}
function useTrunk(hand) {
  const pp = trunkTarget();
  if (!pp) return;
  const busy = (room.kernState?.trunks ?? []).some((t) => t.a === pp || t.b === pp);
  if (!room.trunkFrom && busy) {
    room.kern.send({ action: 'untrunk', device: pp }).then((r) => flash(r.type === 'reject' ? r.reason : `Trunk an ${pp.toUpperCase()} gelöst`, 2600, r.type === 'reject' ? 'err' : ''));
    return;
  }
  if (!room.trunkFrom) { room.trunkFrom = pp; flash(`Trunk beginnt an ${pp.toUpperCase()} – jetzt das Patchpanel im anderen Rack`, 2400); return; }
  const a = room.trunkFrom;
  room.trunkFrom = null;
  room.kern.send({ action: 'trunk', a, b: pp, item: hand.item }).then((r) => flash(r.type === 'reject' ? r.reason
    : `Trunk ${a.toUpperCase()} ↔ ${pp.toUpperCase()} verlegt – Port k ist mit Port k verbunden`, 3000, r.type === 'reject' ? 'err' : ''));
}

/** Eingebautes Objekt vor dem Fadenkreuz (<= 2.2 m), sonst null */
function uninstallTarget() {
  const h = room?.interact?.lastHit;
  if (!h) return null;
  const e = room.placement.entryOf(h.name);
  if (h.distance > (e?.vorlage === 'kit_ap' ? 3.2 : 2.2)) return null; // Plan v14 C6: AP an der Decke
  return e?.fixed ? null : e;
}

/** Plan v5 H: anvisiertes Geraet im Rack (Gehaeuse) -> Kern-ID, sonst null */
function deviceHover() {
  const h = room?.interact?.lastHit;
  if (!h || h.distance > 2.4 || room.interact.hover) return null;
  const e = room.placement.entryOf(h.name);
  return (e && room.cables.manifest?.byNode.get(e.node)?.id) ?? null;
}
const fireHover = () => { const id = deviceHover(); return id && room.incidents?.burning(id) ? id : null; };
/** Plan v9: Etikett in der Hand + Geraet anvisiert -> { device, node, current, fresh } */
function labelHover() {
  const hand = room?.cables?.catalog.find((c) => c.item === room.cables.selected);
  if (hand?.typ !== 'etikett') return null;
  const h = room.interact?.lastHit;
  if (!h || h.distance > 2.4) return null;
  const e = room.placement.entryOf(h.name);
  if (!e?.ids?.length || /^kit_(rack|bench)$/.test(e.vorlage)) return null;
  const current = room.kernState?.labels?.[e.node];
  return { device: e.ids[0], node: e.node, current: current ?? null, fresh: current === undefined, suggest: current ?? defaultLabel(e) };
}

/** Plan v9: Kabelfahnen nachfuehren (neue Texte oder neu verlegte Kabel) */
function syncCableFlags(st, relaid) {
  const key = JSON.stringify(st.cableLabels ?? {});
  if (!relaid && key === room.cableFlagKey) return;
  room.cableFlagKey = key;
  disposeDeviceLabels(room.cableFlags);
  room.cableFlags = cableFlags(room.cables.cables, st.cableLabels);
  scene.add(room.cableFlags);
}

/** Plan v9: Kabelfahne in der Hand + Port mit Kabel anvisiert -> { kind: 'cable', port, current, fresh, suggest } */
function cableLabelHover() {
  const hand = room?.cables?.catalog.find((c) => c.item === room.cables.selected);
  const h = room?.interact?.hover;
  if (hand?.typ !== 'kabeletikett' || !h) return null;
  const port = room.cables.manifest?.portRef(h.name);
  const link = port && room.kernState?.links.find((l) => l.a === port || l.b === port);
  if (!link) return null;
  const current = room.kernState.cableLabels?.[link.id];
  return { kind: 'cable', port, current: current ?? null, fresh: current === undefined, suggest: current ?? defaultCableLabel(link) };
}

/** Plan v9: Etiketten-Schilder nachfuehren (neue Texte oder neu aufgebaute Geraete) */
function syncDeviceLabels(st) {
  const key = JSON.stringify(st.labels ?? {});
  if (key === room.deviceLabelKey) return;
  room.deviceLabelKey = key;
  disposeDeviceLabels(room.deviceLabels);
  room.deviceLabels = deviceLabels(room.placement.labelSpots(), st.labels);
  scene.add(room.deviceLabels);
}
/** Easteregg: anvisierte Papierkugel (liegend, keine Hardware in der Hand) */
function papierHover() {
  if (!room?.papier?.on || room.cables?.selected && HARDWARE.has(room.cables.catalog.find((c) => c.item === room.cables.selected)?.typ)) return null;
  ray.setFromCamera(new THREE.Vector2(0, 0), vr.aim);
  return room.papier.hit(ray);
}

function stickHover() {
  if (!room?.incidents?.stick) return false;
  ray.setFromCamera(new THREE.Vector2(0, 0), vr.aim);
  return room.incidents.stickHit(ray);
}

/** Plan v5 D: anvisierter Server im Rack (Gehaeuse, nicht ein Port) -> Kern-ID 'srv1', sonst null */
function serverHover() {
  const h = room?.interact?.lastHit;
  if (!h || h.distance > 2.2 || room.interact.hover) return null;
  const e = room.placement.entryOf(h.name);
  const id = e && room.cables.manifest?.byNode.get(e.node)?.id;
  return /^(srv|wc|rt|fw)\d/.test(id ?? '') && room.kern?.coreId?.has(id) ? id : null;
}

/** Plan v14 C6: Access Point an der Decke vor dem Fadenkreuz (von unten, etwas weiter weg als ein Rack) */
function apHover() {
  const h = room?.interact?.lastHit;
  if (!h || h.distance > 3.2 || room.interact.hover) return null;
  const e = room.placement.entryOf(h.name);
  const id = e && room.cables.manifest?.byNode.get(e.node)?.id;
  return id?.startsWith('ap') ? id : null;
}

/** Tischdose vor dem Fadenkreuz (Gehaeuse oder Port) -> Kern-ID, sonst null */
function outletHover() {
  const h = room?.interact?.lastHit;
  if (!h || h.distance > 1.6 || !/^t1_outlet_1/.test(h.name ?? '')) return null;
  return room.cables.manifest?.byNode.get('t1_outlet_1')?.id ?? null;
}
/** "→ PP1 Port 11" fuer einen Port der Tischdose oder eines Patchpanels mit fester Leitung, sonst '' */
function fixedLineText(ref) {
  const far = ref && room.kern?._trunkFar?.(ref);
  if (!far) return '';
  const [d, p] = far.split('/');
  const dose = room.cables.manifest?.byId.get(d)?.dose; // Plan v13 B3: Gebaeudeverkabelung
  if (dose) return ` → Datendose ${dose} (Gebäude)`;
  if (ref.startsWith('wd')) return ` → Gebäude-Panel ${d.toUpperCase()} Port ${Number(p)}`;
  return ` → ${d.startsWith('td') ? 'Tischdose' : d.toUpperCase()} Port ${Number(p)}`;
}

// ---------- Licht (Plan v4, je Raum ab Plan v17 Q4): Schalter neben jeder Tuer ----------
/** Zone des Schalters unter dem Fadenkreuz (Serverraum, Gang, Bueroraum) oder null */
function switchHover() {
  const h = room?.interact?.lastHit;
  if (!h || h.distance > 1.8) return null;
  const z = zoneOfSwitch(h.name);
  return z && room.licht?.has(z) ? z : null;
}
/** Grundlicht/Umgebung fuer Ungebackenes (Figur, Geraete) folgt dem Licht der Zone, in der man steht. */
let lichtZone = null;
function lichtFolgen(force = false) {
  if (!room?.licht || !player) return;
  const z = areaAt(player.position.x, player.position.z, { bounds: room.bounds, corridor: roomManifest.corridor, office: officeManifest.office });
  if (!force && z === lichtZone) return;
  lichtZone = z;
  const on = room.licht.isOn(z);
  hemi.intensity = on ? 0.6 : 0.2;
  fill.intensity = z && z !== 'raum' ? (on ? FILL : FILL / 3) : 0;
  scene.environmentIntensity = room.licht.isOn('raum') ? ENV.an : ENV.aus; // Geraete stehen im Serverraum
  setOwnEnv(kitEnvLevel(scene));
}
/** Licht einer Zone schalten (zone null = alle, fuer Aufnahmen und Tests). Licht aus: Leuchten dunkel, gebackenes
 *  Licht auf den Tageslicht-Rest reduziert - nur in dieser Zone (Shader, licht.js). */
function setLights(on, zone = null) {
  if (!room?.licht) return;
  if (zone == null) room.licht.setAll(on); else room.licht.set(zone, on);
  lichtFolgen(true);
  flash(`${zone ? `${room.licht.name(zone)}: ` : ''}${on ? 'Licht an' : 'Licht aus'}`, 1400);
}

// ---------- Stuhl: hinsetzen / aufstehen ----------
let seated = false;
/** Kollision: Raum, Racks, Rack-Tueren, offene Bodenplatten (Plan v11) */
function updateColliders() {
  room.colliders = [...room.baseColliders, ...room.placement.rackColliders(), ...(room.zutritt?.rects ?? []), ...(room.boden?.rects ?? []), ...(room.gang?.rects ?? []), ...(room.office?.colliders ?? [])];
}
/** Raycast-Ziele fuer E/R (Raum, Geraete, Stuhl, Rack-Tueren, Saugheber) */
function occluders() {
  return [...room.static.merged, ...room.batch.merged, ...room.batch.kept, ...(room.chair?.meshes ?? []), ...(room.zutritt?.meshes() ?? []), ...(room.wandschrank?.meshes() ?? []), ...(room.boden?.meshes() ?? []), ...(room.gang?.meshes() ?? []), ...(room.office?.meshes() ?? []), ...(room.incidents?.phoneMeshes?.() ?? [])];
}

/** Plan v17 K7: Telefon hinter einer Wanddose, das auf dem Pult steht -> { ref, name } */
function dosePhoneHover() {
  const h = room?.interact?.lastHit;
  if (!h || h.distance > 2.2 || room.interact.hover || !h.name?.startsWith('dosephone:')) return null;
  const ref = h.name.slice(10);
  return { ref, name: room.incidents?.phones?.find((g) => g.name === h.name)?.userData.label ?? 'Telefon' };
}

// ---------- Doppelboden + Garten (Plan v11) ----------
function gardenHover() {
  const h = room?.interact?.lastHit;
  return !!(h && h.distance <= 1.8 && /^light_switch_garden/.test(h.name ?? ''));
}
function toggleGarden() {
  const on = !room.aussen.lightsOn;
  room.aussen.setStatueLights(on);
  sound.plug();
  const night = room.aussen.sunElevation < 0.05;
  flash(on ? (night ? 'Die Buchstaben draussen leuchten – schau durch die Glasfront hinaus.' : 'Buchstaben-Beleuchtung an – sie leuchtet, sobald es dunkel wird.') : 'Buchstaben-Beleuchtung aus.', 2600, on ? 'ok' : '');
}
function gangDoorHover() {
  const h = room?.interact?.lastHit;
  return !!(room?.gang && h && h.distance <= DOOR_REACH && room.gang.isDoor(h.name));
}
function officeHover() {
  const h = room?.interact?.lastHit;
  return room?.gang && h && h.distance <= DOOR_REACH ? room.gang.officeDoor(h.name) : null;
}
/** Plan v13 B2: Buero-GLB laden (einmal), danach Kollider, Raycast-Ziele und Kamera-Blocker ergaenzen */
function ensureOffice() {
  const o = room?.office;
  if (!o) return Promise.resolve(null);
  if (o.ready) return Promise.resolve(o);
  return o.load().then(() => {
    if (!o.wired) {
      o.wired = true;
      room.cameraBlockers.push(...o.cameraBlockers);
      if (room.cables) room.cables.supports = [...room.cables.supports, ...o.supports]; // Plan v13 B3: Kabel liegen auf den Bueroschreibtischen auf
      updateColliders();
      room.interact?.setOccluders(occluders());
      depthPrepass(o.batch.merged);
      room.licht?.patch(o.batch.merged.map((m) => m.material)); // Plan v17 Q4
      kontaktNeu(); // Geraete auf den Bueroschreibtischen
      log('[office]', o.colliders.length, 'Kollider, Lightmaps', JSON.stringify(o.stats), JSON.stringify(o.batch.stats));
    }
    return o;
  });
}
async function useOfficeDoor(d) {
  if (!BUERO_OFFEN) { openUi(() => openDownload(ui)); return; }
  if (!room.office?.ready) {
    flash(`${d.label}: Bürotrakt wird geladen …`, 2000);
    try { await ensureOffice(); } catch { flash('Der Bürotrakt konnte nicht geladen werden.', 3000, 'err'); return; }
  }
  room.gang.toggleOffice(d);
  sound?.slide?.();
}
/** Bereich unter dem Spieler (Serverraum, Gang, Bueroraum) */
const areaOf = (p) => areaAt(p.x, p.z, { bounds: room?.bounds, corridor: roomManifest.corridor, office: officeManifest.office });
/** Buero nur zeichnen, wenn man es sehen kann: ausserhalb des Serverraums oder bei offener Serverraum-Tuer + offener Buero-Tuer */
function updateOfficeVisibility() {
  const o = room?.office;
  if (!o || !player) return;
  const a = areaOf(player.position);
  if (a && a !== mapArea) { mapArea = a; drawMap(); }
  o.setVisible(a !== 'raum' || (room.gang.t > 0 && room.gang.officeOpen));
}
function lifterHover() {
  const h = room?.interact?.lastHit;
  if (!room?.boden || !h || h.distance > 2.2) return false;
  return /^lifter_holder/.test(h.name ?? '') || (room.boden.lifter?.visible && /^tile_lifter/.test(h.name ?? ''));
}
function useLifter() {
  if (room.boden.held) {
    room.boden.hang();
    room.interact.setOccluders(occluders());
    flash('Saugheber zurückgehängt.', 1600);
  } else {
    room.boden.take();
    room.interact.setOccluders(occluders());
    flash('Saugheber in der Hand – eine Bodenplatte anvisieren und E: anheben.', 2600, 'ok');
  }
}
/** Anvisierte ganze Bodenplatte { key, rect, open } (Saugheber in der Hand oder offene Stelle) oder null */
function floorTileHover() {
  const h = room?.interact?.lastHit;
  if (!room?.boden || !h?.point || h.distance > LIFT_REACH || h.point.y > 0.02) return null;
  if (!room.boden.held && !/^(floor_tiles|underfloor|subfloor)/.test(h.name ?? '')) return null;
  const cell = room.boden.cellAt(h.point.x, h.point.z);
  if (!cell) return null;
  const open = room.boden.holes.has(cell.key);
  if (!room.boden.held && !open) return null;
  return { ...cell, open };
}
function floorTilePrompt(c) {
  if (!room.boden.held) return 'Offene Bodenplatte — Saugheber holen (Wand neben der Tür), um sie wieder einzusetzen';
  if (c.open) return 'Offene Bodenplatte — E: Platte wieder einsetzen';
  const why = room.boden.blocked(c, room.colliders.filter((r) => !room.boden.rects.includes(r)), player?.position);
  return why ? `Bodenplatte — ${why}` : 'Bodenplatte — E: mit dem Saugheber anheben';
}
function useFloorTile(c) {
  if (!room.boden.held) { flash('Zuerst den Saugheber holen (Halterung an der Wand neben der Tür).', 2600, 'err'); return; }
  if (c.open) {
    room.boden.place(c);
    updateColliders();
    sound.slide();
    return;
  }
  const why = room.boden.blocked(c, [...room.baseColliders, ...room.placement.rackColliders(), ...(room.zutritt?.rects ?? [])], player.position);
  if (why) { flash(why, 2200, 'err'); return; }
  room.boden.lift(c, player.position);
  updateColliders();
  sound.slide();
  flash('Platte angehoben – darunter Stützen, Stromrinnen und die Zuleitungen der Racks.', 2800, 'ok');
}

/** Zutritt: anvisierte Rack-Tuer { rack, side } bzw. der Badge-Leser */
function doorHover() {
  const h = room?.interact?.lastHit;
  const m = h && h.distance <= 2.4 && room.zutritt?.enabled ? /^(rack_\d+)_door_(front|rear)/.exec(h.name ?? '') : null;
  return m ? { rack: m[1], side: m[2] } : null;
}
/** Glastuer des Wandschranks (Etagenverteiler) -> wallrack_<n> oder null */
function wallDoorHover() {
  const h = room?.interact?.lastHit;
  return h && h.distance <= 2.2 ? room.wandschrank?.hover(h.name) ?? null : null;
}
function readerHover() {
  const h = room?.interact?.lastHit;
  return !!(h && h.distance <= 2.2 && /^badge_reader/.test(h.name ?? ''));
}
function toggleDoor(d) {
  const s = room.kernState?.racksec?.[d.rack] ?? { front: true, rear: true };
  room.kern.send({ action: 'rack_door', rack: d.rack, side: d.side, open: !s[d.side] }).then((r) => {
    if (r.type === 'reject') { flash(r.reason, 2600, 'err'); sound.access(false); } else sound.door();
  });
}
function toggleLock(d) {
  const s = room.kernState?.racksec?.[d.rack] ?? {};
  room.kern.send({ action: 'rack_lock', rack: d.rack, locked: !s.locked }).then((r) => {
    if (r.type === 'reject') { flash(r.reason, 3000, 'err'); sound.access(false); return; }
    sound.access(true);
    flash(`${d.rack.replace('rack_', 'Rack ')} ${s.locked ? 'aufgeschlossen' : 'abgeschlossen'} (Badge B-001)`, 2400, 'ok');
  });
}
function openAccess() {
  if (!currentLevel?.scenario?.zutritt) { room.zutritt?.blink(false); sound.access(false); flash('Badge-Leser: In diesem Level ist das Zutrittssystem nicht eingerichtet.', 2600); return; }
  room.zutritt?.blink(true);
  sound.access(true);
  openUi(() => ui.openAccess());
}

function chairHover() {
  const h = room?.interact?.lastHit;
  return !!(room?.chair && h && h.distance <= 1.8 && /^chair_1/.test(h.name ?? ''));
}
function sitDown() {
  const p = room.chair.pos;
  seated = true;
  crouched = false;
  player.position.set(p.x, 0, p.z);
  const t = room.chair.facing ?? new THREE.Vector3(p.x, 0, p.z - 1);
  yaw = Math.atan2(-(t.x - p.x), -(t.z - p.z));
  pitch = -0.35;
  flash(`Du sitzt am Tisch – E/Klick oder ${settings.key('forward')}/${settings.key('back')}: aufstehen`, 2600);
}
function standUp() {
  if (!seated) return;
  seated = false;
  // einen halben Schritt hinter den Stuhl, damit man nicht im Tisch steht
  player.position.addScaledVector(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), room?.chair?.r ? room.chair.r + PLAYER_R + 0.03 : 0.55);
}
function eyeHeight() {
  const dip = stumble.t > 0 ? Math.sin(Math.PI * (1 - stumble.t / STUMBLE_S)) * 0.14 : 0;
  return (seated ? HEAD_H_SIT : crouched ? HEAD_H_CROUCH : HEAD_H) + hop.y - dip;
}

// Springen (Leertaste, Controller R3): einfacher Sprung mit Schwerkraft, etwa 45 cm hoch
const hop = { y: 0, vy: 0 };
const JUMP_V = 3.0; // m/s -> h = v^2 / 2g = 0.46 m
function jump() {
  if (seated || crouched || hop.y > 0 || anim?.busy) return;
  hop.vy = JUMP_V;
}
function updateHop(dt) {
  if (!hop.y && !hop.vy) return;
  hop.vy -= 9.81 * dt;
  hop.y += hop.vy * dt;
  if (hop.y <= 0) { hop.y = 0; hop.vy = 0; }
  if (player) player.position.y = hop.y;
}

function cancelCable() {
  if (room?.papier?.held) { room.papier.drop(); return; } // Easteregg
  if (room?.trunkFrom) { room.trunkFrom = null; flash('Trunk abgebrochen'); return; }
  if (!room?.cables?.pending || room.cables.awaiting) return; // laufende Anfrage nicht abbrechen
  room.cables.cancel();
  room.interact.mark(null);
  flash('Kabel abgebrochen');
}

const KIND = { switch: 'Switch', coreswitch: 'Core-Switch', patchpanel: 'Patchpanel', router: 'Router', firewall: 'Firewall',
  notebook: 'Notebook', kvm: 'KVM', server: 'Server', blank: 'Blindplatte', pdu: 'Stromleiste', ups: 'USV', isp: 'Übergabepunkt Provider (ONT)' };
/** "r1_switch_U41" -> "Switch U41", "t1_notebook_1" -> "Notebook NB1" */
function niceDevice(node) {
  const id = room?.cables?.manifest?.byNode.get(node)?.id;
  if (node === 'bench_1') return 'Pult-Gestell';
  if (/^ap_/.test(node ?? '')) return `Access Point${id ? ` ${id.toUpperCase()}` : ''} (Montagepunkt AP-${node.slice(3)})`; // Plan v14 C6
  if (node === 't1_outlet_1') return 'Tischdose';
  if (node === 't1_strip_1') return 'Steckdosenleiste am Pult';
  // Plan v13 B3: Buerotrakt - Datendose, Dock, Arbeitsplatz-Geraete (ws_B2_notebook, ws_B1_pc)
  const dose = doseOfNode(node);
  if (dose) return `Datendose ${dose}`;
  if (/^conf_[A-Z]_phone$/.test(node ?? '')) return `Konferenztelefon${id ? ` ${id.toUpperCase()}` : ''} (Besprechung)`; // Plan v14 C4
  const ws = /^ws_([A-Z])(\d+)_(pc|notebook|dock|phone)$/.exec(node ?? '');
  if (ws) {
    const what = { pc: 'Desktop-PC', notebook: 'Notebook', dock: 'Dockingstation', phone: 'Telefon' }[ws[3]];
    const rk0 = officeManifest.slots?.find((x) => x.node === `slot_ws_${ws[1]}${ws[2]}`)?.room ?? ws[1]; // Plan v14 C3: B7-B12 liegen im Grossraumbuero 2
    return `${what}${id && ws[3] !== 'dock' ? ` ${id.toUpperCase()}` : ''} (${officeManifest.office.rooms[rk0]?.name ?? rk0}, Platz ${ws[1]}${ws[2]})`;
  }
  const rk = /^rack_(\d+)$/.exec(node ?? '');
  if (rk) return `Rack ${rk[1]}`;
  if (/^cooler_\d+$/.test(node ?? '')) return id ? `Kühler ${id.toUpperCase()}` : 'Kühler'; // Plan v10 B1
  if (/^containment_\d+/.test(node ?? '')) return 'Kaltgang-Einhausung';
  const pdu = /_pdu_0u_([LR])$/.exec(node);
  if (pdu) { // Plan v10 B2: Last der PDU gleich mit anzeigen
    const pl = id && room?.kernState?.pduLoad?.[id];
    const side = `PDU ${pdu[1] === 'L' ? 'links' : 'rechts'}`;
    return pl ? `${side} (${id.toUpperCase()}) · ${pl.tripped ? 'Sicherung ausgelöst!' : `${pl.kw.toFixed(2)} von ${pl.limit} kW (${pl.pct} %)`}` : side;
  }
  const m = /_([a-z]+)_(U\d+|\d+)$/.exec(node);
  if (!m) return node;
  const kind = KIND[m[1]] ?? m[1];
  if (m[1] === 'notebook') return id ? `${kind} ${id.toUpperCase()}` : kind;
  const rack = /^r(\d+)_/.exec(node)?.[1];
  // Plan v3: Kern-ID (SW1, PP1 ...) + Einbauort, damit Ziele ("SW1 Port 07") auffindbar sind
  return `${kind}${id ? ` ${id.toUpperCase()}` : ''} (${rack ? `Rack ${rack} · ` : node.startsWith('b1_') ? 'Pult · ' : ''}${m[2].replace('U', 'HE ')})`;
}

/** Text -> Prompt-Pille; "E:", "Q:", "R:" und "{left}" werden zu Tastenkappen (aktuelle Belegung). */
const LETTER = { E: 'use', Q: 'cancel', R: 'remove', B: 'shop' };
let vrPrompt = ''; // Hinweiszeile fuer die VR-Tafel (Controller statt Tasten)
function setPrompt(text) {
  if (text === lastPrompt) return;
  lastPrompt = text;
  vrPrompt = text ? settings.legacy(text).replace(/\bE: ?/g, 'Abzug: ').replace(/\bQ: ?/g, 'Griff: ').replace(/\{(\w+)\}/g, '') : '';
  promptEl.innerHTML = text ? esc(settings.legacy(text)).replace(/\b([EQRB]): ?/g, (m, l) => `${cap(LETTER[l])} `).replace(/\{(\w+)\}/g, (m, id) => (id in settings.keys ? cap(id) : m)).replace(/^([^·—]+ · [^—]+) — /, '<span class="dev">$1</span>') : '';
}

function updatePrompt() {
  const it = room?.interact;
  if (!room?.placement) return;
  // Plan v3: Hardware in der Hand -> Einbau-Ziel (Geister-Vorschau) statt Ports
  const hand = room.cables.catalog.find((c) => c.item === room.cables.selected);
  room.place = null;
  if (hand && HARDWARE.has(hand.typ) && !seated) {
    room.place = room.placement.target(hand, vr.aim, headPos.set(player?.position.x ?? 0, eyeHeight(), player?.position.z ?? 0));
    it?.update();
    crosshairEl.classList.toggle('on', !!room.place?.ok);
    setPrompt(room.place?.text ?? `${hand.kurz ?? hand.name} in der Hand — Platz/Rack anvisieren · 1: Hand leeren`);
    return;
  }
  room.placement.hide();
  if (room.papier?.held) { setPrompt(`Papierkugel in der Hand — ${settings.key('use')}/Klick: werfen (Papierkorb anvisieren) · ${settings.key('cancel')}: fallen lassen`); return; }
  if (hand?.typ === 'trunk' && !seated) {
    it?.update();
    const pp = trunkTarget();
    const from = room.trunkFrom;
    crosshairEl.classList.toggle('on', !!pp);
    setPrompt(!pp ? (from ? `Trunk von ${from.toUpperCase()} → Patchpanel im anderen Rack anvisieren · Q: abbrechen`
      : 'Trunk in der Hand — Patchpanel anvisieren (Rack A)')
      : from ? `Trunk ${from.toUpperCase()} → ${pp.toUpperCase()} — E: über die Gitterrinne verlegen · Q: abbrechen`
        : (room.kernState?.trunks ?? []).some((t) => t.a === pp || t.b === pp) ? `${pp.toUpperCase()} hat einen Trunk — E: Trunk lösen`
          : `${pp.toUpperCase()} — E: Trunk hier beginnen`);
    return;
  }
  const h = it?.update();
  room?.cables?.update(h);
  room?.cables?.lod(camera.position);
  const pend = room?.cables?.pending;
  const a = pend ? room.cables.port(pend.index) : null;
  const head = a ? `Kabel von ${niceDevice(a.info.device)} ${a.info.id} → ` : '';
  crosshairEl.classList.toggle('on', !!(h || it?.screenHover));
  const cl = !a && cableLabelHover();
  if (cl) { setPrompt(`Kabel an ${cl.port.toUpperCase()} — E: ${cl.fresh ? 'Kabelfahne anbringen und beschriften' : `Kabelfahne «${cl.current}» umschreiben`}`); return; }
  const lb = !a && labelHover();
  if (lb) { setPrompt(`${niceDevice(lb.node)} — E: ${lb.fresh ? 'Etikett anbringen und beschriften' : `Etikett «${lb.current}» umschreiben`}`); return; }
  if (!h) {
    const node = it?.screenHover;
    const id = node && room.cables.manifest?.byNode.get(node)?.id;
    setPrompt(a ? `${head}Ziel-Port anvisieren · Q: abbrechen`
      : id?.startsWith('kvm') ? `Rack-Konsole ${id.toUpperCase()} — E: öffnen` : id ? `${niceDevice(node)} — E: ${id.startsWith('pc') ? 'PC' : id.startsWith('ph') ? 'Telefon' : 'Notebook'} benutzen · R: wegräumen`
      : seated ? 'Am Tisch — Bildschirm anvisieren: {use} benutzen · {left}{right} rollen · {forward}{back} oder E: aufstehen'
      : gardenHover() ? `Schalter «Garten» — E: Beleuchtung der Statue ${room.aussen?.lightsOn ? 'aus' : 'ein'}`
      : gangDoorHover() ? `Tür ${room.gang.open ? '' : 'zum Gang '}— E: ${room.gang.open ? 'schliessen' : 'öffnen'}`
      : officeHover() && !BUERO_OFFEN ? `${officeHover().label} – im Bau. E: Desktop-App ansehen`
      : officeHover() ? `Tür «${officeHover().label}» — E: ${officeHover().open ? 'schliessen' : 'öffnen'}`
      : lifterHover() ? (room.boden.held ? 'Halterung — E: Saugheber zurückhängen' : 'Saugheber für Bodenplatten — E: nehmen')
      : floorTileHover() ? floorTilePrompt(floorTileHover())
      : switchHover() ? `Lichtschalter «${room.licht.name(switchHover())}» — E: Licht ${room.licht.isOn(switchHover()) ? 'aus' : 'an'}`
      : ticketScreenHover() ? 'Ticket-Bildschirm — E: Ticketsystem öffnen'
      : wallHover() ? `Wandbildschirm — E: Netzplan öffnen · R: Bildschirm ${room.wall?.mesh.visible === false ? 'ein' : 'aus'}`
      : outletHover() ? 'Tischdose — E: auf ein Patchpanel auflegen'
      : chairHover() ? 'Bürostuhl — E: hinsetzen'
      : readerHover() ? 'Badge-Leser — E: Zutrittssystem (Badges, Protokoll)'
      : doorHover() ? (() => { const d = doorHover(); const s = room.kernState?.racksec?.[d.rack] ?? { front: true, rear: true }; const name = `${d.rack.replace('rack_', 'Rack ')}, Tür ${d.side === 'front' ? 'vorne' : 'hinten'}`;
        return s.locked ? `${name} (abgeschlossen) — R: aufschliessen` : `${name} — E: ${s[d.side] ? 'schliessen' : 'öffnen'}${!s.front && !s.rear ? ' · R: abschliessen' : ''}`; })()
      : wallDoorHover() ? `Wandschrank, Glastür — E: ${room.wandschrank.isOpen(wallDoorHover()) ? 'schliessen' : 'öffnen'}`
      : fireHover() ? `Brand an ${fireHover().toUpperCase()} — E: mit dem CO₂-Löscher löschen`
      : stickHover() ? 'USB-Stick, gefunden — E: untersuchen'
      : papierHover() ? 'Papierkugel — E: aufheben'
      : serverHover()?.startsWith('wc') ? `WLAN-Controller ${serverHover().toUpperCase()} — E: verwalten (WLANs, Access Points, Clients) · R: ausbauen`
      : /^(rt|fw)/.test(serverHover() ?? '') ? `${serverHover().startsWith('fw') ? 'Firewall' : 'Router'} ${serverHover().toUpperCase()} — E: Weboberfläche (Übersicht, VPN-Einwahl) · R: ausbauen`
      : serverHover() ? `Server ${serverHover().toUpperCase()} — E: verwalten (IP, Webserver, Load Balancer, Speicher) · R: ausbauen`
      : dosePhoneHover() ? `${dosePhoneHover().name} (hinter Dose ${dosePhoneHover().ref.split('/')[1]}) — E: Display (Anruf, Anmeldung, PoE)`
      : apHover() ? `Access Point ${apHover().toUpperCase()} — E: Status (Strom, Controller, Funknetze) · R: abmontieren`
      : uninstallTarget() ? `${niceDevice(uninstallTarget().node)} — R: ausbauen` : '');
    return;
  }
  const { device, id, kind } = h.info;
  const what = room.cables.preview_text(h);
  const ups = /_ups_U\d+$/.test(device);
  const portName = kind === 'power' ? (ups ? (id === 'psu' ? 'Eingang (C14)' : `Ausgang ${Number(id)}`)
    : id === 'psu' ? 'Netzteil (C14)' : id === 'psu2' ? 'Netzteil 2 (C14)' : `Steckdose ${Number(id)}`)
    : /^\d+$/.test(id) ? `Port ${Number(id)} ${kind}` : `${id} ${kind}`;
  const line = fixedLineText(room.cables.manifest?.portRef(h.name));
  const extra = device === 't1_outlet_1' && !a && !line ? ' · R: auf ein Patchpanel auflegen' : '';
  setPrompt(`${head}${niceDevice(device)} · ${portName}${line} — ${what.text}${extra}`);
}

function triggerAction(state) {
  if (!anim || crouched) return;
  anim.trigger(state, 'idle');
}

/**
 * Performance: Shader kompilieren, solange der Ladeschirm steht - sonst friert das erste Bild danach ein
 * (Levelstart: ~2.4 s im Software-Rendering). Mit KHR_parallel_shader_compile blockiert das nicht.
 * Bausatz-Vorlagen gleich mit (Licht/Umgebung der Szene), damit auch der erste Geraete-Einbau nicht ruckelt.
 */
/** kit: nur der nachgeladene Bausatz (der Raum ist schon warm) */
/** Leistung (HD-Ruckler, Plan v17): Was erst mit dem Level entsteht (Stolperfallen-Ringe, Vorschau-Kanten, Markierungen, Props),
 *  nachkompilieren, bevor es zum ersten Mal ins Bild kommt - sonst wartet ein Bild synchron auf den Shader (HD: 45-100 ms).
 *  Unsichtbare Hilfsobjekte kurz sichtbar und synchron im selben Takt (kein Bild dazwischen), den Rest parallel. */
async function warmLate() {
  if (!renderer || !scene || !camera) return;
  const t0 = performance.now();
  const lacks = (o) => [].concat(o.material ?? []).some((m) => m && !renderer.properties.get(m).currentProgram);
  let n = 0;
  try {
    const hidden = [];
    scene.traverse((o) => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && lacks(o)) { let p = o; while (p && p.visible) p = p.parent; if (p) hidden.push([o, p]); } });
    for (const [o, p] of hidden) {
      const chain = []; for (let x = o; x; x = x.parent) if (!x.visible) { chain.push(x); x.visible = true; }
      try { renderer.compile(o, camera, scene); n++; } finally { for (const x of chain) x.visible = false; }
      void p;
    }
    if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
    else renderer.compile(scene, camera);
    // Geometrie (beim Levelstart neu zusammengelegte Geraete) und Texturen kommen sonst erst beim ersten Blick auf die GPU:
    // einmal alles ohne Sichtfeld-Pruefung in 1 x 1 Bildpunkt zeichnen (gleiche Shader wie im Bild, fast keine Pixelkosten).
    // Das naechste Bild zeichnet den ganzen Schirm neu.
    const off = [];
    scene.traverse((o) => { if (o.frustumCulled && (o.isMesh || o.isLine || o.isPoints)) { off.push(o); o.frustumCulled = false; } });
    const vp = renderer.getViewport(new THREE.Vector4()), sc = renderer.getScissor(new THREE.Vector4()), st = renderer.getScissorTest();
    try {
      renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
      renderer.render(scene, camera);
    } finally {
      renderer.setViewport(vp); renderer.setScissor(sc); renderer.setScissorTest(st);
      for (const o of off) o.frustumCulled = true;
    }
  } catch (err) { console.warn('[shader] Nachkompilieren fehlgeschlagen', err); }
  // Texturen, die noch nie auf der GPU waren (Buero, Props): je eine pro Leerlauf hochladen statt alle beim ersten Blick
  const tex = new Set();
  scene.traverse((o) => { for (const m of [].concat(o.material ?? [])) for (const v of Object.values(m ?? {})) if (v?.isTexture && !renderer.properties.get(v).__webglInit) tex.add(v); });
  const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 200 }) : setTimeout(r, 16)));
  for (const t of tex) { await idle(); try { renderer.initTexture(t); } catch { /* naechstes Bild laedt sie */ } }
  log(`[shader] nachkompiliert (${n} versteckte Objekte), ${tex.size} Texturen, ${Math.round(performance.now() - t0)} ms`);
  // Betrieb: Dienst-Pruefungen des ersten Takts im Leerlauf vorrechnen (sonst ~50-120 ms Haenger beim ersten Takt)
  for (let k = 0; k < 20; k++) { await idle(); if (!room?.kern?.prewarmTick?.()) break; }
}

async function warmShaders(kit = false) {
  const t0 = performance.now();
  try {
    const roots = kit ? [[room.kitScene, camera, scene]] : [[scene, camera]];
    if (renderer.extensions.has('KHR_parallel_shader_compile')) {
      await Promise.race([
        Promise.all(roots.map((a) => renderer.compileAsync(...a))),
        new Promise((r) => setTimeout(r, 8000)), // nie am Ladeschirm haengen bleiben
      ]);
    } else roots.forEach((a) => renderer.compile(...a)); // ohne Erweiterung: synchron, aber noch hinter dem Ladeschirm
    // Texturen gleich mit auf die GPU (sonst beim ersten Bild: KTX2-Upload aller Raum-Texturen auf einmal)
    const seen = new Set();
    for (const root of kit ? [room.kitScene] : [scene]) {
      root?.traverse((o) => {
        for (const m of [].concat(o.material ?? [])) {
          for (const v of Object.values(m)) if (v?.isTexture && !seen.has(v)) { seen.add(v); renderer.initTexture(v); }
        }
      });
    }
  } catch (err) {
    console.warn('[shader] Vorkompilieren fehlgeschlagen', err);
  }
  log(`[shader] ${renderer.info.programs.length} Programme vorkompiliert in ${(performance.now() - t0).toFixed(0)} ms`);
}

/** Hinter dem Ladeschirm einmal rundum zeichnen: sonst ruckelt das erste Umdrehen (Geometrie und Shader kommen erst dann auf die GPU) */
function warmViews() {
  const t0 = performance.now();
  const { x, z } = room?.spawn ?? { x: 0, z: 0 };
  for (let k = 0; k < 6; k++) {
    camera.position.set(x, 1.6, z);
    camera.rotation.set(k % 2 ? -0.5 : 0.1, (k * Math.PI) / 3, 0, 'YXZ');
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
  }
  snapCamera = true;
  log(`[bilder] 6 Blickrichtungen in ${(performance.now() - t0).toFixed(0)} ms`);
}

async function loadCharacter() {
  if (!CHARACTER) {
    // Ego ohne Figur: unsichtbarer Koerper (Position/Kollision), Blick direkt auf das Rack
    player = new THREE.Object3D();
    player.name = 'player';
    scene.add(player);
    if (room) {
      player.position.copy(room.spawn);
      yaw = room.spawnYaw;
      pitch = -0.05;
      snapCamera = true;
    }
    await warmShaders();
    warmViews();
    laden.done();
    kitReady().catch((e) => console.error('[kit] Laden fehlgeschlagen', e));
    return;
  }
  // Figur liegt nur lokal (Mixamo: keine Weitergabe als Datei), der Build geht auch ohne sie
  const [load] = Object.values(import.meta.glob('../../assets/out/character.glb', { query: '?url', import: 'default' }));
  if (!load) throw new Error('assets/out/character.glb fehlt');
  const gltf = await loader.loadAsync(await load());
  player = gltf.scene;
  player.traverse((o) => {
    if (o.isMesh) o.frustumCulled = false; // Skinned Mesh: Bounds folgen der Animation nicht
  });
  scene.add(player);
  if (room) {
    player.position.copy(room.spawn);
    player.rotation.y = Math.PI; // Blick in den Raum (-Z)
    snapCamera = true;
  }
  anim = new CharacterAnimator(player, gltf.animations);
  anim.play('idle');

  const size = new THREE.Box3().setFromObject(player).getSize(new THREE.Vector3());
  log(
    `[character] ${gltf.animations.length} Clips, Hoehe ${size.y.toFixed(2)} m:`,
    gltf.animations.map((a) => a.name).join(', '),
  );
  await warmShaders();
  warmViews();
  laden.done();
  await kitReady();
}

// ---------- Update ----------
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const move = new THREE.Vector3();
const camPos = new THREE.Vector3(0, THIRD_H, THIRD_DIST);
const camTarget = new THREE.Vector3();
const lookAt = new THREE.Vector3();
const lookDir = new THREE.Vector3();
const pivot = new THREE.Vector3();
const back = new THREE.Vector3();
const ray = new THREE.Raycaster();

function updatePlayer(dt) {
  if (!player) return;

  // WASD relativ zur Blickrichtung (Yaw)
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  right.set(-forward.z, 0, forward.x);
  move.set(0, 0, 0);
  if (down('forward')) move.add(forward);
  if (down('back')) move.sub(forward);
  if (down('right')) move.add(right);
  if (down('left')) move.sub(right);
  const tm = vrMove ?? (gamepad.move.x || gamepad.move.y ? gamepad.move : touch.move);
  if (tm.x || tm.y) move.addScaledVector(forward, tm.y).addScaledVector(right, tm.x);
  // Plan v4: sitzend mit A/D am Pult entlangrollen, W/S = aufstehen
  if (seated && (down('forward') || down('back') || Math.abs(tm.y) > 0.7)) standUp();
  if (seated) {
    const side = (down('right') || tm.x > 0.3 ? 1 : 0) - (down('left') || tm.x < -0.3 ? 1 : 0);
    const desk = room?.supports?.[0];
    if (side && desk) {
      // entlang der langen Tischkante, Blick bleibt zum Tisch - der Stuhl rollt mit (Schiene am Pult)
      const along = desk.max.x - desk.min.x >= desk.max.z - desk.min.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      const r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); // rechts vom Blick (forward x up)
      const dir = Math.sign(along.dot(r)) || 1;
      const rail = chairRail();
      if (rail) {
        moveChairBy(side * dir * 0.9 * dt);
        player.position[rail.ax] = room.chair.pos[rail.ax];
      } else {
        player.position.addScaledVector(along, side * dir * 0.9 * dt);
        player.position.x = THREE.MathUtils.clamp(player.position.x, desk.min.x + 0.25, desk.max.x - 0.25);
        player.position.z = along.z ? THREE.MathUtils.clamp(player.position.z, desk.min.z + 0.25, desk.max.z - 0.25) : player.position.z;
      }
    }
    move.set(0, 0, 0);
  }

  const busy = anim?.busy ?? false;
  const moving = move.lengthSq() > 0 && !busy;
  const running = moving && !crouched && (down('run') || Math.hypot(tm.x, tm.y) > 0.95);

  if (moving) {
    move.normalize();
    const speed = (crouched ? SPEED.crouch : running ? SPEED.run : SPEED.walk) * (stumble.t > 0 ? 0.35 : 1);
    // in Teilschritten (hoechstens 8 cm): bei wenig fps und Rennen nicht durch duenne Waende/Einhausung tunneln
    const step = speed * dt;
    const n = Math.max(1, Math.ceil(step / 0.08));
    for (let k = 0; k < n; k++) {
      player.position.addScaledVector(move, step / n);
      if (room) resolveCollisions(player.position, PLAYER_R, room.colliders);
      pushFromAvatars(player.position);
      pushChair(player.position, move);
      if (!crouched) checkStumble(player.position);
    }
    // Figur (Mixamo-Forward = +Z) in Laufrichtung drehen, kuerzester Winkel
    const targetRot = Math.atan2(move.x, move.z);
    let d = targetRot - player.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    player.rotation.y += d * (1 - Math.exp(-TURN_LERP * dt));
  }

  if (anim && !busy) {
    if (crouched) anim.play(moving ? 'crouch_walk' : 'crouch_idle');
    else anim.play(running ? 'run' : moving ? 'walk' : 'idle');
  }
  anim?.update(dt);
  blob.position.x = player.position.x;
  blob.position.z = player.position.z;
  blob.visible = !firstPerson && CHARACTER;
  stateEl.textContent = anim ? `${firstPerson ? 'Ego' : 'Third'} · ${anim.current}`
    : `Ego${seated ? ' · sitzt' : crouched ? ' · geduckt' : ''}`;
}

const boxHit = new THREE.Vector3();
/** Klang im Raum: Luefter nach Last und Waerme, naechstes Rack; Alarm bei Hitze oder Brand */
let soundT = 0;
function updateSound(dt) {
  soundT -= dt;
  if (soundT > 0 || !sound.ctx) return;
  soundT = 0.25;
  const st = room?.kernState;
  if (!st || !player) { sound.ambient({ load: 0 }); return; }
  const pw = Object.values(st.power ?? {});
  const load = pw.length ? pw.filter((x) => x === 'on').length / Math.max(6, pw.length) : 0;
  const racks = Object.values(st.thermal?.racks ?? {});
  const tmax = racks.reduce((m, r) => Math.max(m, r.t), 0);
  const heat = THREE.MathUtils.clamp((tmax - 27) / 13, 0, 1);
  const p = player.position;
  let dist = 6;
  for (const b of room.placement?.rackBoxes() ?? []) dist = Math.min(dist, Math.hypot(Math.max(b.min.x - p.x, 0, p.x - b.max.x), Math.max(b.min.z - p.z, 0, p.z - b.max.z)));
  sound.ambient({ load, heat, dist });
  if (racks.some((r) => r.state === 'kritisch') || (st.tickets ?? []).some((t) => t.kind === 'fire' && t.solved === null)) sound.alarm();
}
// Kollision 5: Einschub-Animation (Rack-lokal: Front = +z)
const slides = [];
const SLIDE_M = 0.45, SLIDE_S = 0.45;
function updateSlides(dt) {
  for (let k = slides.length - 1; k >= 0; k--) {
    const s = slides[k];
    s.t = Math.min(1, s.t + dt / SLIDE_S);
    const e = 1 - (1 - s.t) ** 3; // ausrollen
    s.o.position.z = s.z + SLIDE_M * (1 - e);
    if (s.t >= 1) slides.splice(k, 1);
  }
}
/** Kollision 1: Der Stuhl laeuft auf einer Schiene entlang der langen Pultkante - er bleibt immer am Pult.
 *  Hineinlaufen: festes Hindernis; seitlich angeschoben rollt er hoechstens mit Schrittgeschwindigkeit an der Kante entlang.
 *  Im Sitzen: links/rechts rollt der Stuhl mit der Figur. Pult-Enden und Hindernisse (Rack, Wand) halten ihn an. */
function chairRail() {
  const c = room?.chair, desk = room?.supports?.[0];
  if (!c?.center || !desk) return null;
  const ax = desk.max.x - desk.min.x >= desk.max.z - desk.min.z ? 'x' : 'z';
  return { ax, lo: desk.min[ax] + 0.25, hi: desk.max[ax] - 0.25 };
}
const chairProbe = new THREE.Vector3();
/** Stuhl um d (m) entlang der Schiene rollen -> tatsaechlich gerollte Strecke */
function moveChairBy(d) {
  const c = room.chair, rail = chairRail();
  if (!rail || !d) return 0;
  const want = THREE.MathUtils.clamp(c.center[rail.ax] + d, rail.lo, rail.hi);
  let step = want - c.center[rail.ax];
  if (Math.abs(step) < 1e-5) return 0;
  // blockiert ein Hindernis die Richtung entlang der Schiene, bleibt der Stuhl stehen
  chairProbe.copy(c.center);
  chairProbe[rail.ax] += step;
  const before = chairProbe[rail.ax];
  resolveCollisions(chairProbe, c.r * 0.8, room.colliders);
  if (Math.sign(before - chairProbe[rail.ax]) === Math.sign(step) && Math.abs(before - chairProbe[rail.ax]) > 1e-3) return 0;
  c.center[rail.ax] += step;
  c.obj.position[rail.ax] += step;
  c.pos[rail.ax] += step;
  return step;
}
function pushChair(pos, dir) {
  const c = room?.chair;
  if (!c?.center || seated) return;
  const dx = c.center.x - pos.x, dz = c.center.z - pos.z;
  const d = Math.hypot(dx, dz), min = PLAYER_R + c.r;
  if (d >= min) return;
  const rail = chairRail();
  if (rail && Math.abs(dir[rail.ax]) > 0.35) {
    // nur der Anteil entlang der Pultkante, hoechstens 4 cm je Teilschritt (kein Wegspicken)
    const n = d > 1e-4 ? (rail.ax === 'x' ? dx : dz) / d : dir[rail.ax];
    if (Math.sign(n) === Math.sign(dir[rail.ax])) moveChairBy(THREE.MathUtils.clamp(n * (min - d), -0.04, 0.04));
  }
  // die Figur bleibt immer vor dem Stuhl
  const ex = pos.x - c.center.x, ez = pos.z - c.center.z, e = Math.hypot(ex, ez);
  if (e < min && e > 1e-4) { pos.x += (ex / e) * (min - e); pos.z += (ez / e) * (min - e); }
  else if (e <= 1e-4) { pos.x -= dir.x * min; pos.z -= dir.z * min; }
}
/** Kollision 2: ueber ein Kabel am Boden (Stolperfalle) laufen - kurz stolpern (Kamera knickt ein, langsamer) */
const stumble = { t: 0, last: 0 };
const STUMBLE_S = 0.55;
function checkStumble(pos) {
  if (stumble.t > 0 || !tripOn() || hop.y > 0) return;
  const now = performance.now();
  if (now - stumble.last < 1500) return;
  for (const t of room?.cables?.trips ?? []) {
    if (!(t.pts ?? []).some((p) => Math.hypot(p.x - pos.x, p.z - pos.z) < 0.16)) continue;
    stumble.t = STUMBLE_S;
    stumble.last = now;
    sound.stumble?.();
    flash(`Gestolpert! Ein Kabel liegt im Gang – geduckt gehen (${settings.key('crouch')}) oder das Kabel richtig verlegen.`, 3000, 'warn');
    return;
  }
}
/** Team: nicht durch die anderen Figuren laufen (Kreis gegen Kreis, nur man selbst weicht aus) */
function pushFromAvatars(pos) {
  for (const a of avatars?.byId?.values() ?? []) {
    const o = a.group.position;
    const dx = pos.x - o.x, dz = pos.z - o.z;
    const d = Math.hypot(dx, dz), min = PLAYER_R * 2;
    if (d >= min) continue;
    if (d < 1e-4) { pos.x += min; continue; }
    pos.x += (dx / d) * (min - d);
    pos.z += (dz / d) * (min - d);
  }
  if (room) resolveCollisions(pos, PLAYER_R, room.colliders); // nicht in eine Wand geschoben
}

function updateCamera(dt) {
  if (vr.active) return; // die Brille fuehrt die Kamera (Rig an der Spielerposition, vr.update)
  const fov = zoomHeld ? FOV_ZOOM : FOV;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-12 * dt));
    camera.updateProjectionMatrix();
  }
  const base = player ? player.position : camTarget.set(0, 0, 0);
  lookDir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

  if (firstPerson) {
    camTarget.set(base.x, eyeHeight(), base.z);
  } else {
    // hinter und ueber der Figur, Pitch kippt die Kamera um die Figur
    // Kamera-Kollision: vom Kopf nach hinten casten, vor Waenden/Rack verkuerzen
    let dist = THIRD_DIST;
    if (room) {
      pivot.set(base.x, THIRD_H, base.z);
      ray.set(pivot, back.copy(lookDir).negate());
      ray.far = THIRD_DIST + CAM_MARGIN;
      const hit = ray.intersectObjects(room.cameraBlockers, false)[0];
      if (hit) dist = Math.max(0.3, hit.distance - CAM_MARGIN);
      // gekaufte Racks und Kuehler (nicht in den Blockern des Raum-GLB): Strahl gegen ihre Boxen
      for (const b of room.placement?.rackBoxes() ?? []) {
        if (!ray.ray.intersectBox(b, boxHit)) continue;
        const d = boxHit.distanceTo(pivot);
        if (d < dist + CAM_MARGIN) dist = Math.max(0.3, d - CAM_MARGIN);
      }
    }
    camTarget.set(base.x, THIRD_H, base.z).addScaledVector(lookDir, -dist);
    camTarget.y = THREE.MathUtils.clamp(camTarget.y, 0.3, 2.8);
  }
  if (snapCamera) {
    camPos.copy(camTarget);
    snapCamera = false;
  } else camPos.lerp(camTarget, 1 - Math.exp(-CAM_LERP * dt));
  camera.position.copy(camPos);

  if (firstPerson) lookAt.copy(camPos).add(lookDir);
  else lookAt.set(base.x, THIRD_H - 0.25, base.z);
  camera.lookAt(lookAt);
}

// ---------- FPS-Mittel ueber 10 s (Echtzeit, NICHT das auf 0.1 s geklemmte dt) ----------
let fpsFrames = 0;
let fpsStart = performance.now();
let renderMs = 0;
const fpsEl = document.getElementById('fps');
const live = { fps: 0, ms: 0, frames: 0, t0: performance.now() }; // Anzeige: Mittel ueber eine halbe Sekunde
const second = { n: 0, t: performance.now(), busy: 0 }; // busy: ms im Prozessor (ganzer Bild-Durchlauf) in dieser Sekunde
function trackFps() {
  fpsFrames++;
  live.frames++;
  second.n++;
  const lt = performance.now() - live.t0;
  if (lt >= 500) {
    Object.assign(live, { fps: (live.frames * 1000) / lt, ms: lt / live.frames, frames: 0, t0: performance.now() });
    if (settings.fps) fpsEl.textContent = `${Math.round(live.fps)} FPS`;
  }
  if (performance.now() - second.t >= 1000) {
    const dt = performance.now() - second.t;
    // nur im Spiel und ohne Pause dazwischen (Tab im Hintergrund, Level-Aufbau)
    if (settings.autoRes && currentLevel && !document.hidden && dt < 1500 && autoRes.second((second.n * 1000) / dt, second.busy / dt)) { applyRatio(); log(`[aufloesung] ${autoRes.scale}`); }
    // HD-Verdeckung: 5 Sekunden am Stueck unter 40 FPS (Aufloesung schon ganz unten) -> fuer diese Sitzung aus
    if (aoOn() && currentLevel && !document.hidden && dt < 1500) {
      aoSlow = (second.n * 1000) / dt < 40 && (!settings.autoRes || autoRes.scale <= 0.7) ? aoSlow + 1 : 0;
      if (aoSlow >= 5) { aoPaused = true; ao.dispose(); log('[verdeckung] zu langsam - fuer diese Sitzung aus'); flash('Umgebungsverdeckung (HD) wegen zu wenig Bildern pro Sekunde ausgeschaltet.', 3000); }
    }
    second.n = 0;
    second.busy = 0;
    second.t = performance.now();
  }
  const t = performance.now() - fpsStart;
  if (t >= 10000) {
    log(`[fps] avg ${((fpsFrames * 1000) / t).toFixed(1)} (10 s, pixelRatio ${renderer.getPixelRatio()},`,
      `draw calls ${renderer.info.render.calls}, render() ${(renderMs / fpsFrames).toFixed(2)} ms CPU)`);
    fpsFrames = 0;
    renderMs = 0;
    fpsStart = performance.now();
  }
}

// ---------- Loop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const t0 = performance.now();
  frame();
  second.busy += performance.now() - t0;
});
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  const vin = vr.update(dt); // Plan v18: Brille, Controller, Zielstrahl (ohne VR: nur Zielkamera = Fadenkreuz)
  vrMove = vin?.move ?? null;
  if (vin) yaw = vin.yaw; // Laufen in Blickrichtung der Brille
  coolingView.tick(dt, player?.position);
  gamepad.poll(dt);
  if (room && !room.bereit) { // Bausatz laedt noch: nur das Bild
    room.aussen?.update(dt);
    updateCamera(dt);
    room.vorab?.setHoles(false);
    renderer.render(scene, camera);
    return;
  }
  room?.incidents?.tick(dt);
  room?.papier?.tick(dt, camera);
  avatars.tick(dt);
  updatePlayer(dt);
  updateHop(dt);
  updateSlides(dt);
  if (room?.zutritt?.tick(dt)) updateColliders();
  room?.wandschrank?.tick(dt);
  room?.aussen?.update(dt);
  lichtFolgen(); // Plan v17 Q4: Grundlicht der Zone, in der man steht
  if (room?.gang?.update(dt)) updateColliders();
  updateOfficeVisibility();
  trackHandy(); // Plan v14 C6b
  if (stumble.t > 0) stumble.t = Math.max(0, stumble.t - dt);
  updateSound(dt);
  updateCamera(dt);
  updatePrompt();
  moveMapArrow();
  if (vr.active) { vr.setRayEnd(room?.interact?.lastHit?.point ?? null); vr.hud(vrPrompt); }
  timer.tick();
  if (room?.boden) room.vorab?.setHoles(room.boden.uHoleN.value > 0);
  const t0 = performance.now();
  if (aoOn()) ao.render(dt); else renderer.render(scene, camera);
  renderMs += performance.now() - t0;
  trackFps();
}

addEventListener('resize', () => {
  if (vr.active) return; // in VR bestimmt die Brille Groesse und Bildausschnitt
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyRatio();
  renderer.setSize(window.innerWidth, window.innerHeight);
  drawMap();
});

// Raum zuerst (Spawn-Punkt), Figur danach; Raum-Fehler -> Platzhalter-Boden bleibt.
loadRoom()
  .catch((err) => console.error('[room] Laden fehlgeschlagen, Platzhalter-Boden aktiv', err))
  .then(loadCharacter)
  .catch((err) => {
    console.error('[character] Laden fehlgeschlagen', err);
    laden.fail('Figur konnte nicht geladen werden (siehe Konsole).');
  });

// Debug-Handle nur im Dev-Server (Playwright-Checks, Konsole)
if (import.meta.env.DEV) {
  window.__dc = {
    THREE, scene, camera, ray, renderer,
    get room() { return room; },
    get player() { return player; },
    get anim() { return anim; },
    avatars, team, openTeam: () => openTeam(), joinTeam: (c) => joinTeam(c), loadFigurNow: () => loader.loadAsync(figurUrl).then((g) => avatars.setFigur(g.scene)),
    usePort,
    useTarget,
    sitDown: () => sitDown(),
    get seated() { return seated; },
    get ui() { return ui; },
    startSession: (...a) => startSession(...a),
    cancelCable,
    get kern() { return room?.kern; },
    leyonet,
    get yaw() { return yaw; },
    setView(y, p = pitch) { yaw = y; pitch = p; },
    openMenu: () => openMenu(),
    setLights: (on, zone) => setLights(on, zone),
    licht: () => room?.licht,
    setHour: (h) => { room.aussen.hour = h; room.aussen.update(0); },
    get boden() { return room?.boden; },
    timer,
    settings,
    classroom,
    ao, // HD-Verdeckung (Bildvergleich in Tests)
    updateSlides: (dt) => updateSlides(dt), // Werbe-Aufnahme ohne Spielschleife: Einschub-Animation weiterlaufen lassen
    unlock,
    live,
    makeSave: () => makeSave(),
    loadSave: (save, run) => loadSave(save, run),
    ensureOffice: () => ensureOffice(),
    get gang() { return room?.gang; },
    get office() { return room?.office; },
    vr,
  };
}

// ---------- Plan v14 C6: WLAN-Abdeckung (Heatmap am Boden) ----------
let coverageTimer = null;
async function drawCoverage() {
  const r = await room.kern?.send({ action: 'wifi_aps' });
  if (r?.type === 'ack' && room.coverage) room.coverage.draw(r.aps);
}
function toggleCoverage() {
  if (!featureOn('infra.wlan')) { flash('WLAN ist im Funktionsprofil aus.', 2200); return; }
  if (!room.coverage || !currentLevel?.scenario?.buero) { flash('WLAN-Abdeckung gibt es im Bürotrakt (Levels mit Büro).', 2200); return; }
  room.coverage.visible = !room.coverage.visible;
  clearInterval(coverageTimer);
  if (room.coverage.visible) { drawCoverage(); coverageTimer = setInterval(drawCoverage, 1500); }
  flash(room.coverage.visible ? 'WLAN-Abdeckung: grün gut · gelb mittel · orange schwach · rot keins (V: aus)' : 'WLAN-Abdeckung aus', 2600);
}

// ---------- Plan v14 C6b: Handy unterwegs (Roaming) ----------
let handyAt = null, handyBusy = false;
function trackHandy() {
  if (!player || !room?.kern || handyBusy || !currentLevel?.scenario?.buero) return;
  const p = player.position;
  const a = areaOf(p);
  const rk = a === 'raum' ? 'R' : a ?? 'aussen';
  if (handyAt && handyAt.room === rk && Math.hypot(p.x - handyAt.x, p.z - handyAt.z) < 0.75) return;
  handyAt = { x: p.x, z: p.z, room: rk };
  handyBusy = true;
  room.kern.send({ action: 'handy_move', pos: [+p.x.toFixed(2), 1.3, +p.z.toFixed(2)], room: rk })
    .then((r) => { if (r?.roamed && r.wifi?.ap) flash(`Handy: Roaming zu ${r.wifi.ap.id.toUpperCase()} (${r.wifi.ap.signal} %)`, 1800); })
    .finally(() => { handyBusy = false; });
}

