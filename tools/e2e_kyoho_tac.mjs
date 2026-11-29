// 合戦の虚報（総大将・軍師の大計略）: 知略60からの総大将（信長・知略90）で、合戦の札「虚報」を押すと敵の部隊に掛かり、乱れた部隊は「混乱（虚報）・反撃できない」。同じ手に二度は使えない
// 使い方: node tools/e2e_kyoho_tac.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
const errors = [];
p.on('pageerror', (e) => errors.push('pageerror ' + e.message));
await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.click('[data-act="pick-clan"][data-id="oda"]');
await p.click('[data-act="start"]'); await p.waitForTimeout(300);
await p.evaluate(() => { const s = window.__sengoku.state; const a = Object.values(s.armies).find((x) => x.clan === 'oda' && x.main === 'oda_nobunaga'); const e = Object.values(s.armies).find((x) => x.clan === 'imagawa'); a.troops = 8000; e.troops = 7000; e.hex = 304; window.__sengoku.battle(a.id, e.id); });
await p.waitForTimeout(500);
await p.click('[data-bact="deploy-done"]'); await p.waitForTimeout(800);
const kyo = await p.evaluate(() => JSON.stringify(window.__sengoku_bt.t.kyo)); console.log('虚報の使い手', kyo);
let done = false;
for (let k = 0; k < 20 && !done; k++) {
  if (await p.evaluate(() => document.getElementById('bt-phase').classList.contains('mine'))) {
    const kb = await p.$('[data-bact="kyoho"]');
    if (!kb) { errors.push('虚報の札がない'); break; }
    console.log('札:', await kb.textContent(), (await kb.isDisabled()) ? '(押せない)' : '');
    if (!(await kb.isDisabled())) {
      await kb.click(); await p.waitForTimeout(300);
      const r = await p.evaluate(() => { const t = window.__sengoku_bt.t; return { log: t.log.slice(-1)[0], conf: t.units.filter((u) => u.side !== t.playerSide && u.confused > 0).map((u) => u.name) }; });
      console.log('虚報:', r.log, '| 乱れた', r.conf.join('・'));
      if (!/流した/.test(r.log)) errors.push('虚報の記録がない');
      const kb2 = await p.$('[data-bact="kyoho"]'); if (kb2 && !(await kb2.isDisabled())) errors.push('同じ手に二度使える');
      console.log('使った後の札:', kb2 ? await kb2.textContent() : '');
      await p.screenshot({ path: `${out}/kyoho-tac.png` });
      done = true; break;
    }
    await p.click('[data-bact="end"]').catch(() => {});
  }
  await p.waitForTimeout(500);
}
if (!done) errors.push('虚報を使えなかった');
console.log('errors', errors);
await b.close();
