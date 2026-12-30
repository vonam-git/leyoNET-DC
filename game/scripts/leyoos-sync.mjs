// leyoOS-Oberflaeche ins Spiel uebernehmen (User 2026-12-29: darf ins oeffentliche Repo).
// Quelle: das leyoOS-Repo daneben (LEYOOS_REPO, Standard ../../leyoos), immer der COMMITTETE Stand (git show HEAD:...),
// nie Arbeitsdateien einer laufenden Sitzung. Ziel: game/public/leyoos/ (Vite liefert es aus, im Spiel im <iframe>).
// leyoOS selbst wird nicht veraendert: Das Spiel setzt nur einbettung.js davor (Anfragen an /api/* gehen ans Spiel,
// game/src/leyoos-adapter.js beantwortet sie aus dem Simulationskern).
// Aufruf: node scripts/leyoos-sync.mjs [--check]   (--check: nur pruefen, ob die Kopie zum Commit passt)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(process.env.LEYOOS_REPO ?? join(GAME, '..', '..', 'leyoos'));
const ZIEL = join(GAME, 'public', 'leyoos');
const DATEIEN = ['index.html', 'app.js', 'app.css', 'farben.css', 'tokens.css', 'logo.svg'];
const check = process.argv.includes('--check');

const git = (...a) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
if (!existsSync(join(REPO, '.git'))) {
  if (check) { console.log(`leyoOS-Repo fehlt (${REPO}) - Pruefung uebersprungen`); process.exit(0); }
  throw new Error(`leyoOS-Repo nicht gefunden: ${REPO} (LEYOOS_REPO setzen)`);
}
const commit = git('rev-parse', 'HEAD').trim();
const datum = git('show', '-s', '--format=%cI', 'HEAD').trim();
const version = JSON.parse(git('show', 'HEAD:package.json')).version;

/** Absolute Pfade der Oberflaeche relativ machen (im Spiel liegt sie unter /leyoos/) und die Bruecke davor setzen */
function html(s) {
  const n = s.replace(/(href|src)="\/(logo\.svg|farben\.css|tokens\.css|app\.css|app\.js)"/g, '$1="$2"');
  if (!n.includes('src="app.js"')) throw new Error('index.html: Einstiegsskript app.js nicht gefunden (leyoOS geaendert?)');
  return n.replace('<script type="module" src="app.js"></script>',
    '<script src="einbettung.js"></script>\n    <script type="module" src="app.js"></script>');
}

// Texte wie src/server.ts texte(): Kern-Feldtexte (.kern/texte, von `npm run kern` erzeugt) + eigene, eigene gewinnen
function texte(sprache) {
  const eigen = JSON.parse(git('show', `HEAD:src/texte/${sprache}.json`));
  const kernPfad = join(REPO, '.kern', 'texte', `${sprache}.json`);
  const kern = existsSync(kernPfad) ? JSON.parse(readFileSync(kernPfad, 'utf8')) : {};
  return JSON.stringify({ ...kern, ...eigen });
}

const soll = new Map(DATEIEN.map((d) => [d, d === 'index.html' ? html(git('show', `HEAD:public/${d}`)) : git('show', `HEAD:public/${d}`)]));
soll.set('texte-de.json', texte('de'));
soll.set('texte-en.json', texte('en'));
let kern = {};
try { kern = JSON.parse(readFileSync(join(REPO, '.kern', 'stand.json'), 'utf8')); } catch { /* ohne npm run kern */ }
soll.set('stand.json', `${JSON.stringify({ leyoos: version, commit, datum, kern }, null, 2)}\n`);

if (check) {
  const alt = DATEIEN.filter((d) => !existsSync(join(ZIEL, d)) || readFileSync(join(ZIEL, d), 'utf8') !== soll.get(d));
  console.log(alt.length ? `leyoOS-Kopie weicht vom Commit ${commit.slice(0, 7)} ab: ${alt.join(', ')} (node scripts/leyoos-sync.mjs)` : `leyoOS-Kopie = ${commit.slice(0, 7)}`);
  process.exit(0); // nur Hinweis: das Spiel darf hinter leyoOS zuruecksein
}
mkdirSync(ZIEL, { recursive: true });
for (const [d, s] of soll) writeFileSync(join(ZIEL, d), s);
console.log(`leyoOS ${version} (${commit.slice(0, 7)}, ${datum}) nach public/leyoos/ uebernommen`);
