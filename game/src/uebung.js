// Fehlersuche allein ueben (User 2026-12-15): ein geschafftes Level beginnt nochmals fertig gebaut, aber mit zufaelligen Fehlern.
// Nur lokal: keine Bestzeit, keine Abzeichen, kein Ergebnis fuer die Klasse. Ohne DOM (scripts/check-anleitung.ts).
import { FEHLER_GELD, FEHLER_ZIEL } from './verbund.js';

export const UEBUNG_ANZAHL = 3;
/** Geht das mit diesem Level? Nicht im Betrieb (dort kommen eigene Stoerungen) und nicht, wo es schon Fehler gibt. */
export const kannUeben = (level) => !!level?.scenario?.ziele?.length && !level.verbund && !level.probe && !level.uebung && !level.scenario.betrieb && !level.scenario.fehlersuche;

/** Level fuer die Uebung; dazu gehoert das Protokoll des geschafften Laufs als Anfang */
export function uebungLevel(level, anzahl = UEBUNG_ANZAHL) {
  const sc = level.scenario;
  const inventar = { ...(sc.inventar ?? {}) };
  for (const item of ['etikett-kabel', 'etikett-geraet']) if (sc.hardware_katalog?.some((c) => c.item === item)) inventar[item] = Math.max(1, inventar[item] ?? 0);
  return { ...level, uebung: true, scenario: { ...sc, inventar, budget: sc.budget === null || sc.budget === undefined ? sc.budget : sc.budget + FEHLER_GELD,
    fehlersuche: { anzahl }, ziele: [...sc.ziele, FEHLER_ZIEL] } };
}
