// 整理 6: 贈るは一つの札（主君には名物の献上も）・茶会の札は屋敷に一つ
// 使い方: node tools/e2e_okuru.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
await p.click('[data-h="pick"][data-id="kinoshita_tokichiro"]'); await p.waitForTimeout(800);
const closeAll = async () => { for (let k = 0; k < 12; k++) { let hit = false; for (const sel of ['#story [data-s="skip"]', '#story [data-s="ask"]', '#story .st-fx', '#story [data-s="next"]', '[data-h="q-pick"]', '[data-h="say-close"]', '[data-h="report-ok"]']) { const x = await p.$(sel); if (x && await x.isVisible().catch(() => false)) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(120); hit = true; } } if (!hit) break; } };
await closeAll();
const lord = await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id], L = s.generals[s.clans[me.clan].leader]; s.hero.meibutsu = ['tsukumo']; s.hero.gold = 5000; L.loc = s.hero.town; s.hero.rel[L.id] = 50; s.hero.met = { ...(s.hero.met ?? {}), [L.id]: s.turn }; return L.id; });
await p.evaluate(() => document.querySelector('#hero [data-h="pane"][data-id="yashiki"]')?.click()); await p.waitForTimeout(200);
await p.evaluate((id) => document.querySelector(`#hero [data-h="meet"][data-id="${id}"]`)?.click(), lord); await p.waitForTimeout(200);
const btns = await p.$$eval('#hero .hr-dlg button', (es) => es.map((e) => e.textContent));
console.log('主君の窓:', btns.join(' / '));
if (!btns.some((t) => t.startsWith('贈る'))) errors.push('贈るの札がない');
const ken = await p.$('#hero [data-h="kenmei"][data-id="tsukumo"]:not([disabled])');
if (!ken) errors.push('献上の札がない'); else { await ken.click(); await p.waitForTimeout(400); await closeAll(); console.log('献上:', (await p.$eval('#hero .hr-text', (e) => e.textContent).catch(() => '')).slice(0, 100), '| 残る名物', await p.evaluate(() => (window.__hero.hero.meibutsu ?? []).length)); }
// 茶会の札は屋敷の一つだけ（一覧で数える）
await p.evaluate(() => { const s = window.__hero; s.hero.meibutsu = ['hatsuhana']; s.hero.ie = s.hero.ie ?? { shu: 100, kura: 0, kachu: 0, mura: 0 }; s.hero.chakai = undefined; document.querySelector('#hero [data-h="dlg-close"]')?.click(); document.querySelector('#hero [data-h="pane"][data-id="spots"]')?.click(); });
await p.waitForTimeout(200); await closeAll();
const n0 = await p.$$eval('#hero [data-h="chakai"]', (es) => es.length);
await p.evaluate(() => document.querySelector('#hero [data-h="pane"][data-id="yashiki"]')?.click()); await p.waitForTimeout(200);
const n = n0 + await p.$$eval('#hero [data-h="chakai"]', (es) => es.length); console.log('城下の一覧', n0, '屋敷の面', n - n0); console.log('茶会の札:', n);
if (n !== 1) errors.push(`茶会の札が${n}つ（一つのはず）`);
await p.screenshot({ path: `${out}/okuru.png` });
console.log('errors', errors);
await b.close();
