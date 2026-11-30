// 来客: 月の終わりに城下にいれば、寄子・家臣・ほかの武将が訪ねてきて（月に一人まで）、用件に答える窓が出る。答えれば親しさなどが動く
// 使い方: node tools/e2e_raikyaku.mjs <侍大将の保存JSON> <画像の出力先>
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
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
const vis = async (sel) => { for (const x of await p.$$(sel)) if (await x.isVisible().catch(() => false)) return x; return null; };
const say = () => p.$eval('#hero .hr-say', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
// 家臣を二人（来客の顔ぶれ）
await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id]; const rs = Object.values(s.generals).filter((g) => g.status === 'ronin').slice(0, 2); for (const g of rs) { g.clan = me.clan; g.status = 'kashin'; g.liege = me.id; g.loc = s.hero.town; } s.hero.retainers = rs.map((g) => g.id); s.hero.gold = 5000; s.hero.quest = null; me.merit = Math.min(me.merit, 50); }); // 試しの間に城を預かって領主の画面へ移らないよう、主命を外し功績を抑える
let found = null;
for (let i = 0; i < 24 && !found; i++) {
  const va = await vis('#hero [data-h="visit-ans"]'); if (va) { found = await say(); break; }
  let hit = false; for (const sel of ['#story [data-s="ask"]', '#story .st-fx', '#story .hr-say[data-s="next"]', '#hero [data-h="q-pick"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero [data-h="pupil-no"]', '#hero [data-h="dlg-close"]', '#modal:not([hidden]) .actions button']) { const x = await vis(sel); if (x) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(80); hit = true; } }
  if (hit) continue;
  await p.click('#hero [data-h="pane"][data-id="spots"]', { timeout: 2000 }).catch(() => {});
  const r = await vis('#hero [data-h="rest"]'); if (r) { await r.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(400); await p.waitForFunction(() => !document.querySelector('.hr-busy'), null, { timeout: 60000 }).catch(() => {}); }
}
if (!found) { // 見込み（三割）で来なかった: 家臣を来客に置いて描き直す（答えるまで窓が出し直されることも確かめる）
  console.log('（自然には来なかったので、家臣を来客に置く）');
  for (let k = 0; k < 20; k++) { let hit = false; for (const sel of ['#story [data-s="ask"]', '#story .st-fx', '#story .hr-say[data-s="next"]', '#hero [data-h="q-pick"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero [data-h="pupil-no"]', '#hero [data-h="dlg-close"]', '#modal:not([hidden]) .actions button']) { const x = await vis(sel); if (x) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; } // 上に残った場面・報告を片づける
  await p.evaluate(() => { const s = window.__hero; s.hero.visit = { kind: 'ks-hobi', gid: s.hero.retainers[0], turn: s.turn }; });
  await p.evaluate(() => document.querySelector('#hero [data-h="pane"][data-id="spots"]')?.click()); await p.waitForTimeout(300); // 描き直す（狭い画面では札が隠れて押せないことがあるので、直に押す）
  if (await vis('#hero [data-h="visit-ans"]')) found = await say();
}
console.log('来客:', found?.slice(0, 200) ?? '(来なかった)');
if (!found) errors.push('来客が来ない');
else {
  await p.screenshot({ path: `${out}/raikyaku.png` });
  const btns = await p.$$eval('#hero [data-h="visit-ans"]', (es) => es.map((e) => e.textContent)); console.log('答え:', btns.join(' / '));
  for (let k = 0; k < 20; k++) { const x = (await vis('#story [data-s="ask"]')) ?? (await vis('#story .st-fx')) ?? (await vis('#story .hr-say[data-s="next"]')); if (!x) break; await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(80); } // 重なった場面を先に送る
  await p.waitForTimeout(300);
  await (await vis('#hero [data-h="visit-ans"]')).click({ timeout: 5000 }); await p.waitForTimeout(300);
  const t = await say(); console.log('答えた:', t.slice(0, 160));
  if (await vis('#hero [data-h="visit-ans"]')) errors.push('答えても窓が残る');
}
console.log('errors', errors);
await b.close();
