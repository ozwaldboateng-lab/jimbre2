// 第40段: 織田で遊ぶ。諸大名の一覧に「従属の勧め」の札が出る。隣の家を従えると、関係の欄・城の欄に「当家に従う」が出て、天下統一の判定にも入る
// 使い方: node tools/e2e_juzoku40.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
const errors = [];
p.on('pageerror', (e) => errors.push('pageerror ' + e.message));
await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(500);
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.click('[data-act="pick-clan"][data-id="oda"]');
await p.click('[data-act="start"]'); await p.waitForTimeout(300);
for (let k = 0; k < 6 && await p.$('#modal:not([hidden])'); k++) await p.click('#modal-close').catch(() => {});
const res = {};
await p.evaluate(() => { const s = window.__sengoku.state; s.clans.oda.gold = 99999; });
const dipTab = async () => { await p.keyboard.press('Escape'); await p.keyboard.press('4'); await p.waitForTimeout(200); const t = await p.$('[data-act="stab"][data-id="gaike"]'); if (t) { await t.click(); await p.waitForTimeout(150); } };
await dipTab();
res.buttons = await p.evaluate(() => [...document.querySelectorAll('[data-act="dip"][data-kind="juzoku"]')].map((x) => `${x.dataset.id}:${x.textContent}${x.disabled ? '（押せない:' + x.title + '）' : ''}`));
const pick = await p.evaluate(() => [...document.querySelectorAll('[data-act="dip"][data-kind="juzoku"]')].find((x) => !x.disabled)?.dataset.id ?? null);
res.pick = pick;
await p.screenshot({ path: `${out}/400-juzoku-dip.png` });
// 従えた形にする（見込みは運なので、結果だけ作る）
await p.evaluate((v) => { const s = window.__sengoku.state; s.clans[v].lord = 'oda'; s.clans[v].lordSince = s.turn; }, pick);
await dipTab();
res.rel = await p.evaluate((v) => [...document.querySelectorAll('tr')].filter((r) => r.querySelector(`[data-id="${v}"]`)).map((r) => [...r.querySelectorAll('.pill')].map((x) => x.textContent).join(' ')).join('|'), pick);
res.again = await p.evaluate((v) => [...document.querySelectorAll(`[data-act="dip"][data-kind="juzoku"][data-id="${v}"]`)].map((x) => x.title), pick);
await p.screenshot({ path: `${out}/401-juzoku-rel.png` });
await p.keyboard.press('Escape');
await p.evaluate((v) => { const s = window.__sengoku.state; const c = s.castles.find((x) => x.owner === v); window.__sengoku.view.centerOn(c.hex); window.__sengoku.view.onHexClick(c.hex); }, pick).catch((e) => errors.push('inspect ' + e.message));
await p.waitForTimeout(200);
{ const vc = await p.$('#panel [data-act="view-castle"]'); if (vc) { await vc.click(); await p.waitForTimeout(150); } }
res.owner = await p.evaluate(() => document.querySelector('#panel .ph .sub')?.textContent ?? '');
console.log(JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(errors));
const ok = !!pick && res.buttons.length > 0 && /当家に従う/.test(res.rel) && /すでに当家に従っている/.test(res.again.join('')) && /当家に従う/.test(res.owner);
console.log(ok && !errors.length ? 'OK' : 'NG');
await b.close();
