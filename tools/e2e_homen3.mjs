// 方面軍団長の内政を武将の画面の領の窓で（PLAN_v3 2-5）: 方面の城がすべて並び、手数の縛りがなく（「手数 —」）、費えは方面の蔵から。
// 費えの要る指図は同じ城に何度でもでき、見回りなど費えの要らない指図は城ごとに月一度
// 使い方: node tools/e2e_homen3.mjs <画像の出力先>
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
await p.click('[data-h="pick"][data-id="shibata_katsuie"]'); await p.waitForTimeout(800);
const skip = async () => { for (let n = 0; n < 30; n++) { const fx = await p.$('#story:not([hidden]) .st-fx') ?? await p.$('#story:not([hidden]) [data-s="skip"]') ?? await p.$('#story:not([hidden]) [data-s="ask"]') ?? await p.$('#story:not([hidden]) [data-s="next"]'); if (fx) { await fx.click().catch(() => {}); await p.waitForTimeout(150); continue; } const rh = await p.$('#modal-body [data-act="rh-ken"][data-id="pass"]') ?? await p.$('#modal-body [data-act="rh-decline"]') ?? await p.$('#modal-body [data-act="rh-close"]'); if (rh) { await rh.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(150); continue; } const c = await p.$('#modal:not([hidden]) #modal-close'); if (c && await c.isVisible()) { await c.click().catch(() => {}); await p.waitForTimeout(150); continue; } if (await p.$('#story:not([hidden])')) { await p.waitForTimeout(300); continue; } break; } };
await skip();
const heroOn = () => p.evaluate(() => !document.getElementById('hero')?.hidden);
console.log('始まりの画面', (await heroOn()) ? '武将' : '大名');
// 方面軍団長にする
const hm = await p.evaluate(() => {
  const s = window.__sengoku.state, H = s.hero;
  (H.career ??= { steps: [] }); for (const k of ['ie', 'shiro', 'kuni']) if (!H.career.steps.includes(k)) H.career.steps.push(k);
  s.generals[H.id].rank = 0; const cs = window.__sengoku.homen(); const foe = s.castles.find((c) => c.owner === 'imagawa'); H.homenGoal = { castles: [foe.i], until: s.turn + 36, clan: foe.owner };
  return { cs, mode: H.mode };
});
console.log('方面', JSON.stringify(hm));
// 大名の画面にいれば、月の終わりに城下へ戻る
if (!(await heroOn())) {
  await p.click('#btn-end'); await p.waitForTimeout(500);
  for (let k = 0; k < 240 && !(await heroOn()); k++) { await skip(); await p.waitForTimeout(500); }
}
const md = await p.evaluate(() => ({ hero: !document.getElementById('hero')?.hidden, mode: window.__sengoku?.state?.hero?.mode ?? null }));
console.log('月の終わり', JSON.stringify(md));
if (!md.hero) errors.push('武将の画面に戻らない');
const hs = () => p.evaluate(() => JSON.parse(localStorage.getItem('sengoku-hero-auto') || 'null'));
const idle = () => p.waitForFunction(() => !document.querySelector('#hero .hr-busy'), null, { timeout: 120000 }).catch(() => {});
const ok = async () => { for (let k = 0; k < 6; k++) { await skip(); let hit = false; for (const sel of ['#hero [data-h="q-pick"]', '#hero [data-h="q-accept"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero .hr-dclose']) { const x = await p.$(sel); if (x && await x.isVisible()) { await x.click().catch(() => {}); await p.waitForTimeout(100); hit = true; } } if (!hit) break; } };
await idle(); await ok();
// 領の窓（内政）: 方面の城がすべて並び、手数は「—」。費えは方面の蔵から
await p.click('#hero [data-h="cat"][data-id="naisei"]'); await p.waitForTimeout(300);
const txt = await p.$eval('#hero .hr-dlg', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
console.log('領の窓', txt.slice(0, 140));
const te = txt.match(/手数 [^・]+/g) ?? []; console.log('手数の表示', te.slice(0, 3).join(' '));
if (te.length < 3 || te.some((x) => !x.includes('—'))) errors.push('方面の城が並ばないか、手数が「—」にならない');
if (!txt.includes('方面の蔵')) errors.push('方面の蔵が出ない');
await p.screenshot({ path: `${out}/hm3-ryo.png` });
// 費えの要る指図（開発）は同じ城に四度でもできる。見回りは城ごとに月一度
const ci = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sengoku-hero-auto')); return s.fronts.find((f) => f.leader === s.hero.id && !f.vacant).castles[0]; });
await p.evaluate(() => { const st = window.__sengoku.state; void st; });
const res = [];
for (let k = 0; k < 4; k++) { const x = await p.$(`#hero .hr-dlg [data-h="sashi"][data-id="${ci}:inv-agri"]:not([disabled])`); if (!x) break; await x.click(); await p.waitForTimeout(200); res.push(await p.$eval('#hero .hr-dlg .hr-bldres', (e) => e.textContent).catch(() => '')); }
console.log('開発', res.map((t) => t.slice(0, 30)).join(' ／ '));
if (res.length < 4 || res.some((t) => t.includes('手数'))) errors.push('四度指図できない（' + res.length + '）');
const mm = await p.$(`#hero .hr-dlg [data-h="sashi"][data-id="${ci}:mimawari"]:not([disabled])`); if (mm) { await mm.click(); await p.waitForTimeout(200); }
const dis = await p.$eval(`#hero .hr-dlg [data-h="sashi"][data-id="${ci}:mimawari"]`, (e) => e.disabled).catch(() => null); console.log('見回りの二度目', dis ? '閉じる' : '開いたまま');
if (dis === false) errors.push('見回りが月に二度できる');
console.log('errors', errors); await b.close(); process.exit(errors.length ? 1 : 0);
