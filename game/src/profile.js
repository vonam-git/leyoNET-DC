// Plan v8: eigene Ergebnisse mit Abzeichen. Allein: in diesem Browser (localStorage «leyonet-dc.awards»);
// in einer Klasse zaehlt, was der Server nachgespielt hat (classroom.info.results). Ohne DOM (testbar).
import { BADGE_XP, levelXp, mergeBadges, rankFor, verbundXp, xpFrom } from './awards.js';

const KEY = 'leyonet-dc.awards';
const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/** { 'L4': { count, badges: [...] }, ... } aus diesem Browser */
export function loadLocal(storage = store()) {
  try {
    const r = JSON.parse(storage?.getItem(KEY) ?? '{}');
    return r && typeof r === 'object' && !Array.isArray(r) ? r : {};
  } catch { return {}; }
}

/**
 * Geschafften Lauf festhalten -> { fresh: neue Abzeichen, xp: neu verdiente XP, first: zum ersten Mal geschafft }
 * results: bisheriger Stand (fuer die XP-Rechnung); speichert in storage, wenn gegeben.
 */
export function recordRun(results, key, badges, storage = store()) {
  const old = results[key];
  const had = new Set(old?.badges ?? []);
  const fresh = badges.filter((b) => !had.has(b));
  const first = !(old?.count > 0);
  const next = { ...results, [key]: { count: (old?.count ?? 0) + 1, badges: mergeBadges(old?.badges, badges) } };
  if (storage) { try { storage.setItem(KEY, JSON.stringify(next)); } catch { /* privat */ } }
  return { fresh, first, xp: (first ? levelXp(key) : 0) + fresh.length * BADGE_XP, results: next };
}

/** Profil-Zusammenfassung: { xp, rank, results, verbund } (verbund: Ergebnisse der Verbundaufgaben, nur in der Klasse) */
export function profileOf(results, verbund = {}) {
  const xp = xpFrom(results) + verbundXp(verbund);
  return { xp, rank: rankFor(xp), results, verbund };
}
