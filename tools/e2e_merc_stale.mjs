// 陣借りの印が仕官のあとも残った保存（町の地図に戻れない）を、描くときに直す
// 使い方: node tools/e2e_merc_stale.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.evaluate(() => localStorage.setItem('sengoku-machi', 'machi'));
await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="takeda"]'); await p.waitForTimeout(200);
const pick = await p.$('[data-h="pick"]'); await pick.click(); await p.waitForTimeout(800);
for (let n = 0; n < 20; n++) { const fx = await p.$('#story:not([hidden]) .st-fx') ?? await p.$('#story:not([hidden]) [data-s="skip"]') ?? await p.$('#story:not([hidden]) [data-s="ask"]') ?? await p.$('#hero [data-h="say-close"]') ?? await p.$('#hero [data-h="report-ok"]'); if (!fx) break; await fx.click().catch(() => {}); await p.waitForTimeout(200); }
const before = await p.evaluate(() => !!document.querySelector('#hero .hr-machi'));
await p.evaluate(() => { const g = window.__hero; g.hero.merc = { army: 999999, clan: 'uesugi', since: g.turn, fought: -1 }; window.__heroRender(); });
await p.waitForTimeout(300);
const after = await p.evaluate(() => ({ machi: !!document.querySelector('#hero .hr-machi'), merc: !!window.__hero.hero.merc }));
console.log('町の地図 前', before, '| 陣借りの印を残して描き直す', after);
if (!after.machi || after.merc) errors.push('陣借りの印が残り、町の地図に戻れない');
await p.screenshot({ path: `${out}/merc_stale.png` });
console.log('errors', errors); await b.close();
