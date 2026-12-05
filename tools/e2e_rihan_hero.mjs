// 離反工作（武将の画面・城主から上）: 城下の札「離反工作」から窓を開き、近くの敵の武将に流言・贈り物・旧縁を仕掛ける（1旬・手元の金）
// 使い方: node tools/e2e_rihan_hero.mjs <城主から上の保存JSON> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save, out] = process.argv.slice(2);
const json = readFileSync(save, 'utf8');
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, json);
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
await p.click('[data-act="t-continue"]'); await p.waitForTimeout(700);
// 領主の画面なら城下へ出る
if (await p.$('#btn-jokaku:not([hidden])')) { await p.click('#btn-jokaku').catch(() => {}); await p.waitForTimeout(600); }
const vis = async (sel) => { for (const x of await p.$$(sel)) if (await x.isVisible().catch(() => false)) return x; return null; };
const SEL = ['#story [data-s="ask"]', '#story .st-fx', '#story .hr-say[data-s="next"]', '#hero [data-h="q-pick"]', '#hero [data-h="visit-ans"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero [data-h="pupil-no"]', '#hero [data-h="dlg-close"]'];
for (let k = 0; k < 10; k++) { let hit = false; for (const sel of SEL) { const x = await vis(sel); if (x) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; }
await p.evaluate(() => { window.__hero.hero.gold = 5000; window.__hero.hero.jun = 0; document.querySelector('#hero [data-h="pane"][data-id="spots"]')?.click(); });
await p.waitForTimeout(200);
const ob = await p.$('#hero [data-h="rihan-open"]');
console.log('離反工作の札', !!ob, await p.evaluate(() => window.__hero.hero.mode ?? ''));
if (!ob) { errors.push('離反工作の札がない'); }
else {
  await ob.click(); await p.waitForTimeout(300);
  const h4 = await p.$eval('#hero .hr-dlg h4', (e) => e.textContent).catch(() => ''); console.log('窓:', h4);
  const rows = await p.$$eval('#hero .hr-dlg .hr-sho', (es) => es.slice(0, 3).map((e) => e.textContent.replace(/\s+/g, ' ').slice(0, 120))); console.log('的:', rows.join(' ／ '));
  await p.screenshot({ path: `${out}/rihan-hero.png` });
  const d = await p.$('#hero [data-h="rh-do"]:not([disabled])');
  if (!d) errors.push('工作の札がない');
  else { const g0 = await p.evaluate(() => window.__hero.hero.gold); await d.click(); await p.waitForTimeout(400); const say = await p.$eval('#hero .hr-say', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''); console.log('結果:', say.slice(0, 140), '| 手元', g0, '→', await p.evaluate(() => window.__hero.hero.gold)); if (!/流言|贈り物|旧縁/.test(say)) errors.push('工作の結果が出ない'); }
}
console.log('errors', errors);
await b.close();
