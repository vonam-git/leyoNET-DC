import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// leyoNET-Simulationskern (Git-Submodul vendor/leyonet, AGPL-3.0-or-later): reines TypeScript ohne DOM
// Original-Logo von leyoNET fuer den Ladeschirm direkt ins HTML (sichtbar, bevor das Spiel-Skript geladen ist)
const LOGO = readFileSync(fileURLToPath(new URL('../vendor/leyonet/branding/leyoNET.svg', import.meta.url)), 'utf8')
  .replace(/\s(width|height)="\d+"/g, '').replace(/\saria-labelledby="[^"]*"/, ' aria-label="leyoNET"').replace(/<title[^>]*>[\s\S]*?<\/title>/, '');
const logoHtml = { name: 'leyonet-logo', transformIndexHtml: (html) => html.replace('<!--leyonet-logo-->', LOGO) };

const LEYONET_CORE = fileURLToPath(new URL('../vendor/leyonet/src/core/index.ts', import.meta.url));

export default defineConfig({
  // relativ: laeuft auf dev-dc.leyonet.ch/, dc.leyonet.ch/ oder in einem Unterordner gleich
  base: './',
  plugins: [logoHtml],
  // GLBs liegen in ../assets/out und werden per `?url` importiert (Hash-Namen im Build).
  assetsInclude: ['**/*.glb'],
  resolve: { alias: { '@leyonet/core': LEYONET_CORE } },
  tsconfig: 'tsconfig.leyonet.json', // nicht die tsconfig.json des Submoduls (extends @tsconfig/svelte)
  server: {
    fs: { allow: ['..'] },
    proxy: { '/api': 'http://127.0.0.1:8787' }, // Server (Plan v4 F): cd server && npm start
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: { input: { index: fileURLToPath(new URL('./index.html', import.meta.url)), admin: fileURLToPath(new URL('./admin.html', import.meta.url)) } },
  },
});
