// 下旬の行いの結果が、翌月（上旬）の知らせより先に出るか: 下旬に「休む」→ 結果の窓 → 閉じると月の報告 → 閉じると来客（翌月の知らせ）
// 来客が必ず来るよう、乱数を小さく固定して試す
// 使い方: node tools/e2e_junorder.mjs <侍大将の保存JSON> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save] = process.argv.slice(2);
const json = readFileSync(save, 'utf8');
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, json);
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
const vis = async (sel) => { for (const x of await p.$$(sel)) if (await x.isVisible().catch(() => false)) return x; return null; };
const SEL = ['#story [data-s="ask"]', '#story .st-fx', '#story .hr-say[data-s="next"]', '#hero [data-h="q-pick"]', '#hero [data-h="visit-ans"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero [data-h="pupil-no"]', '#hero [data-h="dlg-close"]'];
for (let k = 0; k < 10; k++) { let hit = false; for (const sel of SEL) { const x = await vis(sel); if (x) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; }
// 家臣を二人（来客の顔ぶれ）・下旬・乱数を小さく（来客が来る）
await p.evaluate(() => {
  const s = window.__hero, me = s.generals[s.hero.id];
  const rs = Object.values(s.generals).filter((g) => g.status === 'ronin').slice(0, 2);
  for (const g of rs) { g.clan = me.clan; g.status = 'kashin'; g.liege = me.id; g.loc = s.hero.town; }
  s.hero.retainers = rs.map((g) => g.id); s.hero.jun = 2; s.hero.visit = undefined; Math.random = () => 0.01;
});
await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(100);
const m0 = await p.evaluate(() => window.__hero.month);
await (await vis('#hero [data-h="rest"]')).click(); await p.waitForTimeout(400);
await p.waitForFunction(() => !document.querySelector('.hr-busy'), null, { timeout: 60000 }).catch(() => {});
const state = async () => ({
  say: (await p.$eval('#hero .hr-say', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '')).slice(0, 70),
  report: !!(await vis('#hero [data-h="report-ok"]')), visitor: !!(await vis('#hero [data-h="visit-ans"]')),
  month: await p.evaluate(() => window.__hero.month),
});
const seq = [['休んだ直後', await state()]];
for (let k = 0; k < 8; k++) {
  const sc = (await vis('#story [data-s="ask"]')) ?? (await vis('#story .st-fx')) ?? (await vis('#story .hr-say[data-s="next"]'));
  if (sc) { await sc.click().catch(() => {}); await p.waitForTimeout(100); continue; }
  const c = await vis('#hero [data-h="say-close"]'); if (c) { await c.click(); await p.waitForTimeout(150); seq.push(['結果を閉じた', await state()]); continue; }
  const r = await vis('#hero [data-h="report-ok"]'); if (r) { await r.click(); await p.waitForTimeout(150); seq.push(['報告を閉じた', await state()]); continue; }
  break;
}
for (const [k, v] of seq) console.log(k, JSON.stringify(v));
const first = seq[0][1];
if (first.visitor) errors.push('下旬の結果より先に来客が出た');
if (!/休/.test(first.say)) errors.push('休んだ結果が最初に出ない: ' + first.say);
if (!seq.some(([, v]) => v.visitor)) console.log('（来客は来なかった）');
console.log('月', m0, '→', first.month);
console.log('errors', errors);
await b.close();
