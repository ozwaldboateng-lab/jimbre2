// 武将で遊ぶ: 下旬に行うと月が替わり、月の報告（頭に下旬の結果）がすぐ出るか。報告を閉じたあと、次の行いが一度で通るか（前は選んだ行いが報告に置き換わり、選び直しになっていた）
// 使い方: node tools/e2e_junreport.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(300); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200); await p.click('[data-h="pick"][data-id="kinoshita_tokichiro"]'); await p.waitForTimeout(800);
const theater = async () => { for (let n = 0; n < 80 && await p.$('#story:not([hidden]) .st-scene'); n++) { const nx = await p.$('#story [data-s="ask"]') ?? await p.$('#story .st-fx') ?? await p.$('#story .hr-say[data-s="next"]') ?? await p.$('#story .st-scene'); if (!nx) break; await nx.click().catch(() => {}); await p.waitForTimeout(120); } };
const log = []; const state = async (tag) => { const v = await p.evaluate(() => ({ jun: document.querySelector('.hr-date, .hr-jun, .hr-top')?.textContent?.replace(/\s+/g, ' ').slice(0, 60), report: !!document.querySelector('.hr-report'), say: document.querySelector('.hr-say, .hr-msg')?.textContent?.replace(/\s+/g, ' ').slice(0, 80) ?? null, sayClose: !!document.querySelector('[data-h="say-close"]') })); log.push([tag, v]); console.log(tag, JSON.stringify(v)); };
const closeAll = async () => { for (let k = 0; k < 10; k++) { await theater(); const x = await p.$('[data-h="report-ok"]') ?? await p.$('[data-h="say-close"]') ?? await p.$('[data-h="q-accept"]'); if (!x) break; await x.click(); await p.waitForTimeout(200); } };
await closeAll(); await state('start');
for (let i = 0; i < 5; i++) {
  await p.waitForFunction(() => !document.querySelector('.hr-busy'), null, { timeout: 120000 }).catch(() => {});
  const r = await p.$('[data-h="rest"]'); if (!r) { console.log('rest なし'); await p.click('[data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(200); }
  await p.click('[data-h="rest"]').catch((e) => console.log('click失敗', e.message.slice(0, 80))); await p.waitForTimeout(300);
  await p.waitForFunction(() => !document.querySelector('.hr-busy'), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(300);
  await state('休んだ' + (i + 1));
  if (i === 2) { console.log('報告', await p.$eval('.hr-report', (e) => e.textContent.slice(0, 120)).catch(() => 'なし')); await p.screenshot({ path: `${out}/jun-after-month.png` }); await closeAll(); await state('報告を閉じた'); }
}
const get = (k) => log.find(([t]) => t === k)?.[1];
if (!get('休んだ3')?.report) errors.push('月が替わっても月の報告が出ない');
if (!/上旬/.test(get('報告を閉じた')?.jun ?? '') || !/中旬/.test(get('休んだ4')?.jun ?? '')) errors.push('報告を閉じたあとの行いが通らない');
console.log('errors', errors);
await b.close();
