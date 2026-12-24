// Plan v16: Team im Browser - drei Spiele (A, B, C) gegen den lokalen Server: Team oeffnen und beitreten, Mitspieler als
// Gliederpuppe, Chat mit Enter, Markierung «Hier!», Team gegen Team (Herausfordern, Rangliste im HUD).
// Nur lokal (braucht Dev-Server mit /api-Proxy und den Server): cd server && npm start; DC_URL=http://localhost:5199 node scripts/team-test.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
const HERE = new URL('.', import.meta.url).pathname;
const URL0 = process.env.DC_URL ?? 'http://localhost:5199';
const exe = fs.globSync(os.homedir() + '/.cache/ms-playwright/chromium-*/*/chrome')[0];
const br = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const OUT = process.env.TEAM_OUT ?? HERE + '../../blender/render/team/'; // Bilder (nicht im Git)
fs.mkdirSync(OUT, { recursive: true });
const errs = [];
async function page(n) {
  const p = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  p.on('pageerror', (e) => errs.push(n + ' PAGE ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(n + ' ' + m.text().slice(0, 200)); });
  await p.goto(`${URL0}/?level=L1&hd=0`);
  await p.waitForFunction(() => window.__dc?.room?.bereit && !document.querySelector('#loading'), null, { timeout: 600000 });
  await p.evaluate(() => __dc.startSession('L1', true));
  await p.waitForFunction(() => window.__dc?.player, null, { timeout: 600000 });
  return p;
}
let fehler = 0; const ok = (n, c, i = '') => { if (!c) fehler++; console.log(`${c ? 'OK  ' : 'FEHL'} ${n} ${i}`); };
const A = await page('A');
const B = await page('B');
const code = await A.evaluate(async () => { const e = await __dc.openTeam(); return e ?? __dc.team.me.code; });
ok('A oeffnet Team', /^[A-Z2-9]{6}$/.test(code), code);
const ej = await B.evaluate(async (c) => __dc.joinTeam(c), code);
ok('B tritt bei', !ej, ej ?? '');
// B ein Stueck vor A stellen, A schaut hin
await B.evaluate(() => { const p = __dc.player.position; p.z -= 2.5; });
await A.waitForFunction(() => __dc.avatars.byId.size === 1 && __dc.avatars.template, null, { timeout: 20000 }).catch(() => {});
ok('A sieht B als Puppe', await A.evaluate(() => [...__dc.avatars.byId.values()][0]?.group.userData.puppet === true));
// Chat ueber das Fenster: Enter, tippen, Enter
await B.keyboard.press('Enter');
await B.waitForSelector('.chat-in', { timeout: 5000 });
await B.keyboard.type('Hallo A, ich nehme NB2');
await B.keyboard.press('Enter');
ok('Chat-Fenster schliesst nach Enter', await B.evaluate(() => !__dc.ui.open));
await A.waitForFunction(() => __dc.team.chat.some((c) => c.text.includes('NB2')), null, { timeout: 8000 }).catch(() => {});
ok('A bekommt die Nachricht', await A.evaluate(() => __dc.team.chat.at(-1)?.text), await A.evaluate(() => JSON.stringify(__dc.team.chat.at(-1))));
ok('A sieht sie unten links', await A.evaluate(() => document.querySelector('#chatfeed')?.textContent.includes('NB2')));
// Hier! von A
await A.evaluate(() => { __dc.setView(__dc.yaw, -0.5); });
await A.keyboard.press('Enter');
await A.waitForSelector('.chat-tab', { timeout: 5000 });
await A.click('text=📍 Hier!');
await B.waitForFunction(() => __dc.team.chat.some((c) => c.ping), null, { timeout: 8000 }).catch(() => {});
const ping = await B.evaluate(() => __dc.team.chat.find((c) => c.ping)?.ping);
ok('B bekommt die Markierung', !!ping, JSON.stringify(ping));
ok('Markierung steht im Raum', await B.evaluate(() => (__dc.avatars.pings ?? []).length === 1));
await B.waitForTimeout(800);
await B.screenshot({ path: OUT + 'markierung.png' });
await A.waitForTimeout(500);
await A.screenshot({ path: OUT + 'chat_a.png' });
// Wettkampf: C oeffnet eigenes Team auf L1, A fordert heraus
const C = await page('C');
const codeC = await C.evaluate(async () => { const e = await __dc.openTeam(); return e ?? __dc.team.me.code; });
const ev = await A.evaluate(async (c) => __dc.team.versus(c), codeC);
ok('A fordert C heraus', !ev, ev ?? '');
await C.waitForFunction(() => __dc.team.race?.teams?.length === 2, null, { timeout: 8000 }).catch(() => {});
ok('C sieht den Wettkampf', await C.evaluate(() => __dc.team.race?.teams?.length === 2));
ok('HUD zeigt die Rangliste', await C.evaluate(() => document.querySelector('.hud-race')?.textContent ?? ''), await C.evaluate(() => document.querySelector('.hud-race')?.textContent ?? ''));
await C.screenshot({ path: OUT + 'wettkampf.png' });
const echt = errs.filter((e) => !/502|favicon/.test(e));
console.log(echt.length ? echt.join('\n') : 'keine Fehler in der Konsole');
await br.close();
process.exit(fehler || echt.length ? 1 : 0);
