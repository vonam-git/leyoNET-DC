// Plan v14 C2: Funktionsprofile - Stufen, eigene Auswahl, Klasse vor eigener Wahl, Level-Sperren, Datei, Einstellungen.
import { DEFAULT_PROFILE, FEATURES, FEATURE_BY_ID, FAULT_FEATURE, cleanProfile, effective, enabledSet, fromFile, levelFeatures, levelMissing, toFile } from '../src/features.js';
import { LEVELS } from '../src/levels.js';
import { FAULTS } from '../src/embedded-kern.js';
import { Settings } from '../src/settings.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const lv = (id: string) => LEVELS.find((l: any) => l.id === id);

check('Funktions-IDs eindeutig, Stufe 1-5', new Set(FEATURES.map((x: any) => x.id)).size === FEATURES.length && FEATURES.every((x: any) => x.level >= 1 && x.level <= 5));
check('Standard = Stufe 5 = alles an', DEFAULT_PROFILE === 5 && enabledSet().size === FEATURES.length && enabledSet({ profile: 5 }).size === FEATURES.length);
const sizes = [1, 2, 3, 4, 5].map((n) => enabledSet({ profile: n }).size);
check('Stufen schalten aufsteigend frei', sizes.every((n, i) => i === 0 || n >= sizes[i - 1]) && sizes[0] < sizes[4], sizes.join(' '));
check('Eigene Auswahl: nur genannte aus, Rest an', (() => { const s = enabledSet({ profile: 'eigene', custom: { 'net.vlan': false } }); return !s.has('net.vlan') && s.size === FEATURES.length - 1; })());
check('Stoerungsarten zeigen auf echte Funktionen', Object.entries(FAULT_FEATURE).every(([k, v]) => k in FAULTS && FEATURE_BY_ID.has(v)));

// Levels: Einstieg (Stufe 1) = L1-L3 offen, L4 (Router) zu; Sandbox/Demo immer offen; mit allem ist jedes Level spielbar
const on1 = enabledSet({ profile: 1 });
check('Stufe 1: L1-L3 spielbar, L4 gesperrt (Routing)', ['L1', 'L2', 'L3'].every((id) => !levelMissing(lv(id), on1).length) && levelMissing(lv('L4'), on1).includes('net.routing'), JSON.stringify(levelMissing(lv('L4'), on1)));
check('Sandbox und Demo nie gesperrt', LEVELS.filter((l: any) => l.sandbox || l.demo).every((l: any) => !levelMissing(l, new Set()).length));
check('Stufe 5: alle Levels spielbar', LEVELS.every((l: any) => !levelMissing(l, enabledSet()).length));
check('Buero-Levels brauchen den Buerotrakt', ['L28', 'L29', 'L30'].every((id) => levelFeatures(lv(id)).includes('infra.buero')));
const unmapped = [...new Set(LEVELS.flatMap((l: any) => l.tags ?? []))];
console.log(`     Tags ohne Funktion (Grundlagen, immer an): ${unmapped.filter((t) => !FEATURES.some((x: any) => x.tags.includes(t))).join(', ')}`);

// Klasse vor eigener Wahl
check('ohne Klasse: eigene Wahl', effective({ profile: 2 }, null).on.size === enabledSet({ profile: 2 }).size && !effective({ profile: 2 }, null).fixed);
check('Klasse nur Vorgabe: eigene Wahl gilt', effective({ profile: 5 }, { profile: 1 }).on.size === FEATURES.length);
check('Klasse Vorgabe ohne eigene Wahl: Vorgabe gilt', effective(null, { profile: 1 }).on.size === on1.size);
check('Klasse fest: geht vor', (() => { const e = effective({ profile: 5 }, { profile: 1, fest: true }); return e.fixed && e.on.size === on1.size; })());

// Pruefen, Datei
let bad = 0;
for (const x of [null, [], 'x', { profile: 0 }, { profile: 'alles' }, { profile: 'eigene', custom: [] }]) { try { cleanProfile(x); } catch { bad++; } }
check('ungueltige Profile abgelehnt', bad === 6);
check('unbekannte Funktion faellt weg', !('x.y' in (cleanProfile({ profile: 'eigene', custom: { 'x.y': true, 'net.vlan': false } }).custom as any)));
const back = fromFile(toFile({ profile: 'eigene', custom: { 'net.vlan': false } }));
check('Datei hin und zurueck', back.profile === 'eigene' && !enabledSet(back).has('net.vlan') && enabledSet(back).size === FEATURES.length - 1);
check('fremde Datei abgelehnt', (() => { try { fromFile('{"format":"netzwerk-simulator-features"}'); return false; } catch { return true; } })());

// Einstellungen speichern das eigene Profil
const mem = new Map<string, string>();
const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
const s1: any = new Settings(store);
check('Einstellungen: ohne Profil = null', s1.features === null);
s1.set('features', { profile: 2 });
check('Einstellungen: Profil bleibt gespeichert', new (Settings as any)(store).features.profile === 2);
mem.set('leyonet-dc.settings', JSON.stringify({ features: { profile: 'kaputt' } }));
check('Einstellungen: kaputtes Profil -> Standard', new (Settings as any)(store).features === null);

console.log(ok ? 'check-features: alles OK' : 'check-features: FEHLER');
process.exit(ok ? 0 : 1);
