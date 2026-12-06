import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2];
const vp = process.argv[3] === 'mobile' ? { width: 400, height: 860 } : { width: 1360, height: 820 };
const b = await chromium.launch();
const p = await b.newPage({ viewport: vp });
const errors = [];
p.on('pageerror', (e) => errors.push('pageerror ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push('console ' + m.text()); });
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 });
await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/01-title.png` });
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.click('[data-act="pick-clan"][data-id="oda"]'); // 大名として遊ぶ（タイトル → 時代 → 家）
await p.click('[data-act="start"]');
await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/02-map.png` });
// 最初の軍団を選択
await p.click('[data-act="goto"]');
await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/03-army.png` });
// 移動先を1つ選んでクリック
const pt = await p.evaluate(() => null);
// 3ターン進める（手番の処理と合戦は任せ、評定終了が押せるまで待つ）
const waitEnd = async () => { for (let k = 0; k < 900 && await p.evaluate(() => document.getElementById('btn-end').disabled); k++) { await p.evaluate(() => { document.querySelector('#battle:not([hidden]) #bt-auto')?.click(); document.querySelector('#modal:not([hidden]) [data-act="close"]')?.click(); }); await p.waitForTimeout(200); } };
for (let i = 0; i < 3; i++) {
  await p.keyboard.press('Escape'); await waitEnd();
  await p.evaluate(() => document.getElementById('btn-end').click()); await p.waitForTimeout(400); await waitEnd();
  if (await p.isVisible('#modal:not([hidden])')) { await p.screenshot({ path: `${out}/04-report-${i}.png` }); await p.evaluate(() => document.querySelector('#modal:not([hidden]) [data-act="close"]')?.click()); }
}
for (const [tab, n] of [['gaike', '05-clans'], ['vassals', '06-generals']]) { await p.evaluate(() => document.getElementById('btn-jinji').click()); await p.waitForTimeout(200); await p.evaluate((t) => document.querySelector(`[data-act="stab"][data-id="${t}"]`)?.click(), tab); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/${n}.png` }); await p.evaluate(() => document.getElementById('modal-close')?.click()); }
const date = await p.textContent('#date');
console.log('date', date, 'errors', errors.length ? errors : 'none', pt);
await b.close();
