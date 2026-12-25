// 第34段: 宗旨の地図表示（凡例・塗り）と、城の欄の宗旨の札。全国を引いた絵と、加賀・九州の近くの絵
// 使い方: node tools/e2e_shushi34.mjs <画像の出力先> [mobile]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2], mobile = process.argv[3] === 'mobile', sfx = mobile ? '-m' : '';
const b = await chromium.launch();
const p = await b.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 820 } });
const errors = [];
p.on('pageerror', (e) => errors.push('pageerror ' + e.message));
await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(500);
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.click('[data-act="pick-clan"][data-id="oda"]');
await p.click('[data-act="start"]'); await p.waitForTimeout(300);
for (let k = 0; k < 6 && await p.$('#modal:not([hidden])'); k++) await p.click('#modal-close').catch(() => {});
await p.click('#mapmode [data-mode="shushi"]'); await p.waitForTimeout(200);
const legend = await p.evaluate(() => document.getElementById('legend').textContent.replace(/\s+/g, ' ').trim());
await p.screenshot({ path: `${out}/340-shushi${sfx}.png` });
const pillOf = async (id) => { await p.keyboard.press('Escape'); await p.evaluate((id) => { const s = window.__sengoku.state; const c = s.castles.find((x) => x.id === id); window.__sengoku.view.centerOn(c.hex); window.__sengoku.view.onHexClick(c.hex); }, id); await p.waitForTimeout(150);
  const vc = await p.$('#panel [data-act="view-castle"]'); if (vc) { await vc.click(); await p.waitForTimeout(150); } /* 城に軍勢がいれば、城の欄へ */
  return p.evaluate(() => [...document.querySelectorAll('#panel .pill')].map((x) => x.textContent).filter((x) => /宗旨/.test(x)).join(' ')); };
const res = { kanazawa: await pillOf('kanazawa') };
await p.screenshot({ path: `${out}/341-shushi-kaga${sfx}.png` });
res.ishiyama = await pillOf('ishiyama'); res.kiyosu = await pillOf('kiyosu'); res.uchi = await pillOf('uchi');
await p.screenshot({ path: `${out}/342-shushi-kyushu${sfx}.png` });
console.log('legend', legend); console.log(JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(errors));
await b.close();
