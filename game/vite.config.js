import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// leyoNET-Simulationskern (Git-Submodul vendor/leyonet, AGPL-3.0-or-later): reines TypeScript ohne DOM
// Original-Logo von leyoNET fuer den Ladeschirm direkt ins HTML (sichtbar, bevor das Spiel-Skript geladen ist)
const LOGO = readFileSync(fileURLToPath(new URL('../vendor/leyonet/branding/leyoNET.svg', import.meta.url)), 'utf8')
  .replace(/\s(width|height)="\d+"/g, '').replace(/\saria-labelledby="[^"]*"/, ' aria-label="leyoNET"').replace(/<title[^>]*>[\s\S]*?<\/title>/, '');
const logoHtml = { name: 'leyonet-logo', transformIndexHtml: (html) => html.replace('<!--leyonet-logo-->', LOGO) };

// Offline (Plan v10 P1): nach dem Build sw.js aus src/sw-template.js erzeugen - Dateiliste = alles in dist ausser
// Admin-Seite und Server-Konfiguration; Version = Pruefsumme der Dateien (neuer Build -> neuer Cache).
// Buerotrakt (office_*.glb): im Web gesperrt, also auch nicht vorladen (User 2026-12-15); die Desktop-App liest ihn direkt aus dist.
const SKIP = /^(\.htaccess|sw\.js|admin\.html|assets\/admin-[^/]+|assets\/office_[^/]+\.glb|decoders\/.*\.md|decoders\/draco\/draco_encoder\.js)$/;
const offline = {
  name: 'offline',
  apply: 'build',
  closeBundle() {
    const out = fileURLToPath(new URL('./dist/', import.meta.url));
    const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
    const files = walk(out).map((f) => relative(out, f).split('\\').join('/')).filter((f) => !SKIP.test(f)).sort();
    const hash = createHash('sha256');
    for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
    const tpl = readFileSync(fileURLToPath(new URL('./src/sw-template.js', import.meta.url)), 'utf8');
    const list = JSON.stringify(files.map((f) => (f === 'index.html' ? './index.html' : `./${f}`)));
    writeFileSync(join(out, 'sw.js'), tpl.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', list));
  },
};

const LEYONET_CORE = fileURLToPath(new URL('../vendor/leyonet/src/core/index.ts', import.meta.url));

// Groesse der Start-GLBs fuer die Restzeit im Ladeschirm (Content-Length fehlt bei komprimierter Auslieferung)
const glbBytes = (f) => statSync(fileURLToPath(new URL(`../assets/out/${f}`, import.meta.url))).size;

// HD-Satz (privates Repo, Symlink assets/hd): nur der Dev-Server kennt den Ort, im Build bleibt er leer
const HD = fileURLToPath(new URL('../assets/hd', import.meta.url));
const hdDir = existsSync(HD) ? realpathSync(HD) : '';

export default defineConfig(({ command }) => ({
  define: { __HD_DIR__: JSON.stringify(command === 'serve' ? hdDir : ''), __GLB_BYTES__: JSON.stringify({ raum: glbBytes('room_v3.glb'), bausatz: glbBytes('kit.glb') }) },
  // relativ: laeuft auf dev-dc.leyonet.ch/, dc.leyonet.ch/ oder in einem Unterordner gleich
  base: './',
  plugins: [logoHtml, offline],
  // GLBs liegen in ../assets/out und werden per `?url` importiert (Hash-Namen im Build).
  assetsInclude: ['**/*.glb'],
  resolve: { alias: { '@leyonet/core': LEYONET_CORE } },
  tsconfig: 'tsconfig.leyonet.json', // nicht die tsconfig.json des Submoduls (extends @tsconfig/svelte)
  server: {
    fs: { allow: ['..', ...(hdDir ? [hdDir] : [])] },
    proxy: { '/api': 'http://127.0.0.1:8787' }, // Server (Plan v4 F): cd server && npm start
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: { input: { index: fileURLToPath(new URL('./index.html', import.meta.url)), admin: fileURLToPath(new URL('./admin.html', import.meta.url)) } },
  },
}));
