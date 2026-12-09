// Hausplan: Baustelle - Leiter beim ersten Ziel jedes offenen Auftrags (Dose: 0.7 m vor der Wand, AP: darunter).
import { ladderSpot, openSites } from '../src/baustelle.js';

let ok = true;
const check = (name: string, cond: boolean, extra: any = '') => { ok &&= !!cond; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const rooms = { B: { x0: 0, x1: 5.2, z0: 2.4, z1: 8.4 } };
const dose = ladderSpot([0.05, 0.3, 5.0], rooms);
check('Dose an der Wand x0: Leiter 0.7 m im Raum', Math.abs(dose.x - 0.7) < 1e-9 && dose.z === 5.0, JSON.stringify(dose));
const ap = ladderSpot([2.6, 2.68, 5.4], rooms);
check('AP-Punkt an der Decke: Leiter direkt darunter', ap.x === 2.6 && ap.z === 5.4);
const rueck = ladderSpot([2.0, 0.3, 8.38], rooms);
check('Dose an der Rueckwand: 0.7 m davor', Math.abs(rueck.z - 7.7) < 1e-9, JSON.stringify(rueck));
const haus = {
  ziele: [{ ziel: 'B-01', pos: [0.05, 0.3, 3] }, { ziel: 'AP-B', pos: [2.6, 2.68, 5.4] }],
  panels: [{ id: 'pp2', pos: [9, 1, -1] }],
  auftraege: [
    { id: 'A1', typ: 'neu', status: 'abgenommen', lines: [{ ziel: 'B-01' }] },
    { id: 'A2', typ: 'neu', status: 'offen', lines: [{ ziel: 'AP-B' }, { ziel: 'B-01' }] },
    { id: 'A3', typ: 'neu', status: 'offen', lines: [{ ziel: 'LWL-PP1-PP2', panel2: 'pp2' }] },
    { id: 'A4', typ: 'reklamation', status: 'offen', ziel: 'B-01' },
  ],
};
const s = openSites(haus);
check('nur offene Auftraege, erstes Ziel, Steigleitung am Panel, Reklamation an der Dose',
  s.length === 3 && s[0].pos[0] === 2.6 && s[1].pos[0] === 9 && s[2].pos[2] === 3, JSON.stringify(s));
check('ohne Hausplan: keine Baustelle', openSites(null).length === 0);
console.log(ok ? 'ALLE OK' : 'FEHLER');
process.exit(ok ? 0 : 1);
