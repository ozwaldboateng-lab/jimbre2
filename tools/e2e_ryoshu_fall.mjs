// 第24段: 領主（大名の画面）で主家が滅んだら、主家の幕引き（落日）でなく、主人公の身の上として武将の画面に移る
// 使い方: node tools/e2e_ryoshu_fall.mjs <画像の出力先>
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
console.log('ryoshu: hero hidden', await p.evaluate(() => document.querySelector('#hero')?.hidden));
// 織田家の城をすべて今川家のものにする（月末に滅ぶ）
await p.evaluate(() => { const s = window.__sengoku.state; for (const c of s.castles) if (c.owner === 'oda') c.owner = 'imagawa'; s.clans.oda.alive = false; s.clans.oda.ruinedBy = 'imagawa'; });
await p.click('#btn-end'); await p.waitForTimeout(500);
await p.waitForFunction(() => !document.getElementById('btn-end')?.hasAttribute('disabled') || !document.querySelector('#hero')?.hidden || !document.querySelector('#ending')?.hidden, null, { timeout: 120000 });
await p.waitForTimeout(800);
const r = await p.evaluate(() => ({ report: (document.querySelector('#hero .hr-report, #hero [data-h="report-ok"]')?.closest('div')?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 200), hero: !document.querySelector('#hero')?.hidden, ending: !!document.querySelector('#ending') && !document.querySelector('#ending').hidden, text: (document.querySelector('#hero')?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 300) }));
console.log(r);
if (!r.hero) errors.push('武将の画面に移らない'); if (r.ending) errors.push('大名の幕引きが出た');
await p.screenshot({ path: `${out}/ryfall.png` });
console.log('errors', errors); await b.close();
