// 寄親が城下にいない時も、屋敷の一覧の先頭に出て（いま○○城・出陣中）、文を送れる（月に一度・親しさが上がる）
// 使い方: node tools/e2e_yorifumi.mjs <武将の保存JSON> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save, out] = process.argv.slice(2);
const json = readFileSync(save, 'utf8');
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript((j) => { try { localStorage.setItem('sengoku-kake', 'off'); if (!sessionStorage.getItem('seeded')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('seeded', '1'); } } catch { /* */ } }, json);
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
for (const sel of ['#hero [data-h="report-ok"]', '#hero [data-h="say-close"]', '#hero [data-h="q-accept"]']) { const x = await p.$(sel); if (x) { await x.click(); await p.waitForTimeout(100); } }
// 足軽大将にして、寄親をよその城に置く
const y = await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id]; me.rank = 2;
  const g = Object.values(s.generals).find((x) => x.clan === me.clan && x.rank <= 1 && x.id !== s.clans[me.clan].leader && x.status === 'free' && x.id !== s.hero.id); g.loc = s.hero.town === 2 ? 3 : 2;
  s.hero.yorioya = g.id; s.hero.yoriRank = g.rank; s.hero.rel[g.id] = 10; return { id: g.id, name: g.name }; });
await p.click('#hero [data-h="pane"][data-id="yashiki"]').catch(() => {}); await p.waitForTimeout(200);
const first = await p.$eval('#hero [data-h="meet"]', (e) => e.dataset.id + ' ' + e.textContent.replace(/\s+/g, ' ')).catch(() => '');
console.log('一覧の先頭', first); if (!first.startsWith(y.id)) errors.push('寄親が一覧の先頭に出ない');
await p.click(`#hero [data-h="meet"][data-id="${y.id}"]`); await p.waitForTimeout(150);
await p.screenshot({ path: `${out}/yorifumi.png` });
await p.click('#hero [data-h="fumi"]'); await p.waitForTimeout(400);
const rel = await p.evaluate((id) => window.__hero.hero.rel[id], y.id); console.log('文のあと親しさ', rel); if (!(rel > 10)) errors.push('親しさが上がらない');
await p.click('#hero [data-h="pane"][data-id="yashiki"]').catch(() => {}); await p.click(`#hero [data-h="meet"][data-id="${y.id}"]`).catch(() => {}); await p.waitForTimeout(150);
const dis = await p.$eval('#hero [data-h="fumi"]', (e) => e.disabled).catch(() => null); console.log('二度目は', dis); if (dis !== true) errors.push('月に一度になっていない');
console.log('errors', errors);
await b.close();
