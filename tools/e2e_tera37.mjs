// 第37段: 大寺の画面。外交 › 寺社 の一覧と寄進、延暦寺の城の欄の「大寺」の札、根来寺に寄進して城の欄に根来衆を雇う札
// 使い方: node tools/e2e_tera37.mjs <画像の出力先>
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
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.click('[data-act="pick-clan"][data-id="miyoshi"]');
await p.click('[data-act="start"]'); await p.waitForTimeout(300);
const closeAll = async () => { for (let k = 0; k < 6 && await p.$('#modal:not([hidden])'); k++) await p.click('#modal-close').catch(() => {}); };
await closeAll();
const res = {};
await p.evaluate(() => { window.__sengoku.state.clans.miyoshi.gold = 50000; });
// 外交 › 寺社
await p.keyboard.press('4'); await p.click('[data-act="stab"][data-id="tera"]');
await p.waitForTimeout(200);
res.rows = await p.evaluate(() => [...document.querySelectorAll('#modal tbody tr')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
await p.screenshot({ path: `${out}/370-tera.png` });
for (let i = 0; i < 1; i++) { await p.click('#modal [data-act="kishin"][data-id="negoro"]'); await p.waitForTimeout(150); }
res.afterKishin = await p.evaluate(() => [...document.querySelectorAll('#modal tbody tr')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()).find((t) => /根来寺/.test(t)));
await closeAll();
// 延暦寺の城の欄
await p.evaluate(() => { const s = window.__sengoku.state; const c = s.castles.find((x) => x.id === 'hieizan'); window.__sengoku.view.centerOn(c.hex); window.__sengoku.view.onHexClick(c.hex); }); await p.waitForTimeout(200);
res.hieizan = await p.evaluate(() => [...document.querySelectorAll('#panel .pill')].map((x) => x.textContent).filter((t) => /大寺|宗旨/.test(t)));
await p.screenshot({ path: `${out}/371-hieizan.png` });
// 自分の城の欄に根来衆（岸和田城）
await p.keyboard.press('Escape');
await p.evaluate(() => { const s = window.__sengoku.state; const c = s.castles.find((x) => x.id === 'kishiwada'); window.__sengoku.view.centerOn(c.hex); window.__sengoku.view.onHexClick(c.hex); }); await p.waitForTimeout(200);
const vc = await p.$('#panel [data-act="view-castle"]'); if (vc) { await vc.click(); await p.waitForTimeout(150); }
res.bands = await p.evaluate(() => [...document.querySelectorAll('#panel [data-act="yohei"]')].map((x) => x.textContent + (x.disabled ? '（押せない）' : '')));
console.log(JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(errors));
const ok = res.rows.length === 3 && /65/.test(res.afterKishin ?? '') && res.hieizan.some((t) => /大寺 延暦寺/.test(t)) && res.bands.some((t) => /根来衆/.test(t));
console.log(ok && !errors.length ? 'OK' : 'NG');
await b.close();
