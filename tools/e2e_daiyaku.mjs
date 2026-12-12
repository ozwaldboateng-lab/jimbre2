// 大名の評定の役目（第12段）: 人事の「役目」の札で家臣に役目を申し付け、評定終了で首尾が出る。前の月と同じで申し付け直せる
// 使い方: node tools/e2e_daiyaku.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2];
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push('pageerror ' + e.message));
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(800);
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.click('[data-act="pick-clan"][data-id="oda"]');
await p.click('[data-act="start"]'); await p.waitForTimeout(500);
const waitEnd = async () => { for (let k = 0; k < 900 && await p.evaluate(() => document.getElementById('btn-end').disabled); k++) { await p.evaluate(() => { document.querySelector('#battle:not([hidden]) #bt-auto')?.click(); document.querySelector('#modal:not([hidden]) [data-act="close"]')?.click(); }); await p.waitForTimeout(200); } };
const openTab = async () => { await p.evaluate(() => document.getElementById('btn-jinji').click()); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('[data-act="stab"][data-id="yakume"]')?.click()); await p.waitForTimeout(200); };
await p.keyboard.press('Escape'); await waitEnd();
await openTab();
const tabOk = await p.$('[data-act="stab"][data-id="yakume"]'); if (!tabOk) errors.push('人事に「役目」の札がない');
const rows = await p.$$eval('.dy-roles', (xs) => xs.length); console.log('家臣の行', rows);
if (rows < 3) errors.push('役目を申し付けられる家臣が並ばない');
// 三人に開発・普請・鍛錬
for (const [i, r] of [[0, 'kaihatsu'], [1, 'fushin'], [2, 'tanren']]) {
  const bs = await p.$$(`.dy-roles`); const btn = await bs[i]?.$(`[data-act="dy-set"][data-id$=":${r}"]`); if (btn) { await btn.click(); await p.waitForTimeout(200); }
}
const on = await p.$$eval('.dy-roles .mini.on', (xs) => xs.map((x) => x.textContent)); console.log('申し付けた', on.join(' / '));
if (on.filter((x) => x !== 'なし').length < 3) errors.push('申し付けが札に映らない');
const n = await p.evaluate(() => Object.keys(window.__sengoku.state.dyaku ?? {}).length); if (n !== 3) errors.push(`申し付けが状態に入らない（${n}）`);
await p.screenshot({ path: `${out}/dy-1.png` });
await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelector('#modal:not([hidden]) [data-act="close"]')?.click());
await p.evaluate(() => document.getElementById('btn-end').click()); await p.waitForTimeout(400); await waitEnd();
await p.evaluate(() => document.querySelector('#modal:not([hidden]) [data-act="close"]')?.click());
const st = await p.evaluate(() => ({ log: window.__sengoku.state.dyakuLog, left: Object.keys(window.__sengoku.state.dyaku ?? {}).length }));
console.log('首尾', JSON.stringify(st.log?.lines ?? []));
if (!st.log || st.log.lines.length !== 3) errors.push('首尾が三つ出ない');
if (st.left) errors.push('役目が月の終わりに解けない');
await openTab();
const prev = await p.$eval('#modal', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
if (!prev.includes('先月の首尾') || !st.log?.lines?.every((x) => prev.includes(x.slice(0, 8)))) errors.push('先月の首尾が札に出ない');
await p.click('[data-act="dy-repeat"]'); await p.waitForTimeout(200);
const n2 = await p.evaluate(() => Object.keys(window.__sengoku.state.dyaku ?? {}).length); console.log('前の月と同じ', n2);
if (n2 < 1) errors.push('前の月と同じで申し付け直せない');
await p.screenshot({ path: `${out}/dy-2.png` });
console.log('errors', errors); await b.close(); process.exit(errors.length ? 1 : 0);
