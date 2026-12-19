// 第17段の確かめ（大名で遊ぶ）: 内政の「予算と動員」から総動員を触れる・自分の城の画面で傭兵を雇う・部隊に城兵を割いて加える・評定終了で月が進む
// 使い方: node tools/e2e_doin.mjs <画像の出力先> [mobile]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2];
const vp = process.argv[3] === 'mobile' ? { width: 400, height: 860 } : { width: 1360, height: 820 };
const b = await chromium.launch(); const p = await b.newPage({ viewport: vp }); const errors = [];
p.on('pageerror', (e) => errors.push('pageerror ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push('console ' + m.text()); });
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(800);
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.click('[data-act="pick-clan"][data-id="oda"]');
await p.click('[data-act="start"]'); await p.waitForTimeout(500);
const tag = vp.width < 500 ? 'sp' : 'pc';
// 総動員
await p.click('#btn-naisei'); await p.waitForTimeout(200); await p.click('#modal button:has-text("予算と動員")'); await p.waitForTimeout(200);
const sou0 = await p.$eval('#modal [data-act="soudoin"]', (e) => ({ dis: e.disabled, dd: e.closest('dd').textContent.replace(/\s+/g, ' ') })).catch(() => null);
console.log('総動員の前', JSON.stringify(sou0));
if (!sou0 || sou0.dis) errors.push('総動員を触れられない');
const cap0 = await p.$eval('#modal', (e) => (e.textContent.match(/動員上限([\d,]+)人/) ?? [])[1]);
await p.click('#modal [data-act="soudoin"]'); await p.waitForTimeout(250);
const sou1 = await p.$eval('#modal [data-act="soudoin"]', (e) => ({ dis: e.disabled, dd: e.closest('dd').textContent.replace(/\s+/g, ' ') }));
const capLine = await p.$eval('#modal', (e) => (e.textContent.match(/動員上限[^兵]*?人まで/) ?? [''])[0]);
console.log('総動員の後', JSON.stringify(sou1), capLine, '上限', cap0);
if (!sou1.dis || !/最中/.test(sou1.dd)) errors.push('総動員の最中にならない');
if (!/総動員で120%/.test(capLine)) errors.push('補充の上限が総動員の120%にならない');
await p.screenshot({ path: `${out}/doin-sou-${tag}.png` });
// 自分の城で傭兵
await p.click('#modal button:has-text("領内")'); await p.waitForTimeout(200);
await p.click('#modal [data-act="goto-castle"]'); await p.waitForTimeout(300);
const ys = await p.$$eval('#panel [data-act="yohei"], [data-act="yohei"]', (xs) => xs.map((x) => ({ t: x.textContent, dis: x.disabled, why: x.title })));
console.log('傭兵', JSON.stringify(ys));
if (ys.length < 2) errors.push('城の画面に傭兵の札がない');
const can = await p.$('[data-act="yohei"]:not([disabled])');
if (can) { await can.click(); await p.waitForTimeout(300); const ys2 = await p.$eval('[data-act="yohei"]', (x) => x.closest('.actions').nextElementSibling?.textContent ?? ''); console.log('雇った後', ys2.slice(-12)); if (!/いま1組/.test(ys2)) errors.push('傭兵を雇っても組が増えない'); }
else console.log('（金が足りない等で雇えない）');
await p.screenshot({ path: `${out}/doin-yohei-${tag}.png` });
// 部隊: 城兵を割く
await p.keyboard.press('Escape');
await p.click('[data-act="goto"]').catch(() => {}); await p.waitForTimeout(300);
const w = await p.$eval('[data-act="wari"]', (x) => ({ t: x.textContent, dis: x.disabled, why: x.title })).catch(() => null);
console.log('城兵を割く', JSON.stringify(w));
if (!w) errors.push('部隊に「城兵を割いて加える」がない');
else if (!w.dis) { await p.click('[data-act="wari"]'); await p.waitForTimeout(300); const w2 = await p.$eval('[data-act="wari"]', (x) => ({ dis: x.disabled, why: x.title })).catch(() => null); console.log('割いた後', JSON.stringify(w2)); if (!w2?.dis) errors.push('割いたあと、同じ城からまた割ける'); }
await p.screenshot({ path: `${out}/doin-wari-${tag}.png` });
// 月を進める
const waitEnd = async () => { for (let k = 0; k < 900 && await p.evaluate(() => document.getElementById('btn-end').disabled); k++) { await p.evaluate(() => { document.querySelector('#battle:not([hidden]) #bt-auto')?.click(); }); await p.waitForTimeout(200); } };
for (let i = 0; i < 2; i++) { await p.keyboard.press('Escape'); await waitEnd(); await p.evaluate(() => document.getElementById('btn-end').click()); await p.waitForTimeout(400); await waitEnd(); if (await p.isVisible('#modal:not([hidden])')) await p.evaluate(() => document.querySelector('#modal:not([hidden]) [data-act="close"]')?.click()); }
console.log('errors', errors);
await b.close(); if (errors.length) process.exit(1);
