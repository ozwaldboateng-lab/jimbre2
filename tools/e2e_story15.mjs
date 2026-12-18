// 第15段の確かめ（序幕の盤）: 物語を序幕から始め、萱津（初陣）で「槍を取る」→ 盤をオートで戦い閉じる → 首尾の場面、
// 稲生で「任せて進む」→ 盤を開かずに首尾の場面、と送って、序幕の終わり（帰参の前）まで行く。盤の場面は「次へ」では飛ばない。日記に初陣・稲生の行が残る
// 使い方: node tools/e2e_story15.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2] ?? '.';
const b = await chromium.launch();
const errors = [];
for (const vp of [{ width: 1360, height: 820, tag: 'pc' }, { width: 390, height: 844, tag: 'sp' }]) {
  const p = await b.newPage({ viewport: { width: vp.width, height: vp.height } });
  p.on('pageerror', (e) => errors.push(vp.tag + ' pageerror ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(vp.tag + ' console ' + m.text()); });
  await p.addInitScript(() => { try { localStorage.removeItem('sengoku-story-toshiie'); } catch { /* */ } });
  await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
  await p.click('[data-act="t-story"]'); await p.waitForTimeout(300);
  await p.click('#story [data-s="new"]'); await p.waitForTimeout(300);
  const seen = [];
  let opened = 0, auto = 0, nextTried = false;
  for (let it = 0; it < 600; it++) {
    if (await p.$('#ban:not([hidden])')) { // 盤: オートで戦って閉じる
      const t = await p.$eval('#ban', (e) => e.textContent.replace(/\s+/g, ' ').slice(0, 40)); console.log(vp.tag, '盤', t);
      if (vp.tag === 'pc') await p.screenshot({ path: `${out}/s15-${vp.tag}-ban${opened}.png` });
      await p.click('#ban [data-b="auto"]'); await p.waitForTimeout(400);
      await p.click('#ban [data-b="close"]'); await p.waitForTimeout(400); continue;
    }
    const bn = await p.$('#story [data-s="ban"]');
    if (bn) {
      const id = await bn.getAttribute('data-id'), txt = await p.$eval('#story .hr-say', (e) => e.textContent.replace(/\s+/g, ' '));
      seen.push(id); console.log(vp.tag, '盤の場面', id, '|', txt.slice(0, 60));
      if (vp.tag === 'pc') await p.screenshot({ path: `${out}/s15-${vp.tag}-${id}.png` });
      if (!nextTried) { nextTried = true; await p.click('#story .st-scene', { position: { x: 20, y: 200 } }).catch(() => {}); await p.waitForTimeout(100); if (!(await p.$('#story [data-s="ban"]'))) errors.push(vp.tag + ' 盤の場面が押すだけで飛んだ'); }
      if (id === 'kayazu') { opened++; await bn.click(); } else { auto++; await p.click('#story [data-s="ban-auto"]'); }
      await p.waitForTimeout(400);
      if (id !== 'kayazu' && await p.$('#ban:not([hidden])')) errors.push(vp.tag + ' 任せたのに盤が開いた');
      const after = await p.$eval('#story .hr-say', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
      if (!await p.$('#ban:not([hidden])')) console.log(vp.tag, '首尾', after.slice(0, 60));
      continue;
    }
    if (await p.$('#story [data-s="choose"]') || await p.$('#story .hr-machi') || await p.$('#story [data-s="act"]')) break; // 帰参（第一幕）に着いた
    const fx = await p.$('#story .st-fx'); if (fx) { await fx.click(); await p.waitForTimeout(40); continue; }
    const nx = await p.$('#story .hr-say button[data-s="next"]'); if (nx) { await nx.click(); await p.waitForTimeout(25); continue; }
    console.log(vp.tag, 'stuck'); await p.screenshot({ path: `${out}/s15-${vp.tag}-stuck.png` }); break;
  }
  const diary = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('sengoku-story-toshiie') ?? 'null')?.diary?.map((d) => d.text) ?? []; } catch { return []; } });
  console.log(vp.tag, '盤の場面', seen.join('・'), '日記', diary.filter((x) => /萱津|稲生/.test(x)).join(' ／ '));
  if (seen.join() !== 'kayazu,ino') errors.push(vp.tag + ' 盤の場面が萱津・稲生の二つでない: ' + seen.join());
  if (!opened || !auto) errors.push(vp.tag + ' 盤を開く・任せるの両方を通っていない');
  if (!diary.some((x) => x.includes('萱津')) || !diary.some((x) => x.includes('稲生'))) errors.push(vp.tag + ' 日記に萱津・稲生の行がない');
  await p.close();
}
console.log('errors', errors);
await b.close();
process.exit(errors.length ? 1 : 0);
