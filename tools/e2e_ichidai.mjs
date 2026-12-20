// 第25段: 武将で遊んだ時の落日の年代記は、主家の年代記でなく主人公の年代記
// 使い方: node tools/e2e_ichidai.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
await p.click('[data-h="pick"][data-id="shibata_katsuie"]'); await p.waitForTimeout(800);
for (let n = 0; n < 20; n++) { const fx = await p.$('#story:not([hidden]) .st-fx') ?? await p.$('#story:not([hidden]) [data-s="skip"]') ?? await p.$('#story:not([hidden]) [data-s="ask"]'); if (!fx) break; await fx.click().catch(() => {}); await p.waitForTimeout(200); }
await p.evaluate(() => window.__sengoku.ending(false));
await p.waitForTimeout(500);
for (let n = 0; n < 40; n++) { if (await p.$('#ending:not([hidden]) .end-text')) break; const x = await p.$('#story:not([hidden]) [data-s="skip"]') ?? await p.$('#story:not([hidden]) .st-fx'); if (x) await x.click().catch(() => {}); await p.waitForTimeout(250); }
const r = await p.evaluate(() => ({ h: [...document.querySelectorAll('#ending .end-h')].map((e) => e.textContent), chron: [...document.querySelectorAll('#ending .end-chron li')].map((e) => e.textContent) }));
console.log(r);
if (!r.h.includes('柴田勝家の年代記')) errors.push('主人公の年代記でない');
if (!r.chron.some((t) => t.includes('柴田勝家、織田家に仕える'))) errors.push('仕官の節目がない');
if (r.chron.some((t) => t.includes('織田家、起つ'))) errors.push('主家の年代記が混じる');
await p.screenshot({ path: `${out}/ichidai.png` });
console.log('errors', errors); await b.close();
