// 槍働きと論功行賞: 主人公の軍勢が戦った月の終わりに槍働きが月の報告に出て、一騎討ちを挑まれたら受けて立つ（場面と首尾）、続けて登城すると論功行賞
// 使い方: node tools/e2e_yari.mjs <保存JSON（hero.battle に今月の合戦を入れ、主君の城下・下旬）> <画像の出力先>（軍勢を率いていた合戦として試す）
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save, out] = process.argv.slice(2);
const base = JSON.parse(readFileSync(save, 'utf8'));
if (base.hero?.battle) base.hero.battle.lead = true; // 軍勢を率いていた合戦（率いていない合戦は槍働きの盤になる。e2e_ban3.mjs）
const b = await chromium.launch(); const errors = [];
let done = false;
for (let k = 0; k < 8 && !done; k++) {
  const st = { ...base, seed: base.seed + k * 7919 };
  const json = JSON.stringify(st);
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript((j) => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } if (!sessionStorage.getItem('seeded')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('seeded', '1'); } }, json);
  await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
  await p.click('[data-act="t-continue"]'); await p.waitForTimeout(200);
  await p.waitForTimeout(100); /* 続きからはタイトルの「続きから」で */ await p.waitForTimeout(300);
  await p.click('#hero [data-h="rest"]'); await p.waitForFunction(() => !document.querySelector('#hero .hr-busy'), null, { timeout: 120000 }); await p.waitForTimeout(300);
  const say = () => p.$eval('#hero .hr-say', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
  for (let n = 0; n < 6 && !(await p.$('#hero [data-h="duel-yes"]')); n++) { const c = (await p.$('#hero [data-h="say-close"]')) ?? (await p.$('#hero [data-h="report-ok"]')); if (!c) break; await c.click(); await p.waitForTimeout(150); } // 休んだ結果・月の報告を閉じると、翌月の知らせ（一騎討ちの挑み）が出る
  const duel = await p.$('#hero [data-h="duel-yes"]');
  console.log(k, 'duel offered', !!duel, '| report visible', !!(await p.$('#hero [data-h="report-ok"]')));
  if (!duel) { await p.close(); continue; }
  done = true;
  console.log('challenge:', (await say()).slice(0, 140));
  await p.screenshot({ path: `${out}/yr-1-duel.png` });
  await duel.click(); await p.waitForTimeout(200);
  const sc = []; for (let n = 0; n < 20 && await p.$('#story:not([hidden]) .st-scene'); n++) { sc.push((await p.$eval('#story .st-scene', (e) => e.textContent.replace(/\s+/g, ' '))).slice(0, 40)); const nx = await p.$('#story .st-fx') ?? await p.$('#story .hr-say button[data-s="next"]'); if (!nx) break; await nx.click(); await p.waitForTimeout(50); }
  // 一騎討ちの盤（道場破りと同じ決まり）: おまかせで決着をつけて閉じる
  for (let n = 0; n < 50 && !(await p.$('#ban:not([hidden]) .ban-grid')); n++) await p.waitForTimeout(100);
  const ikki = await p.$eval('#ban .ban-head', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''); console.log('ikki board:', ikki.slice(0, 60)); if (!/一騎討ち/.test(ikki)) errors.push('一騎討ちの盤が出ない');
  await p.screenshot({ path: `${out}/yr-1b-ikki.png` });
  if (!(await p.$('#ban .ban-over'))) { await p.click('#ban [data-b="auto"]'); await p.waitForTimeout(400); }
  console.log('ikki over:', await p.$eval('#ban .ban-over', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''));
  await p.click('#ban [data-b="close"]'); await p.waitForTimeout(300);
  console.log('scenes:', sc.join(' / '));
  console.log('result:', (await say()).slice(0, 140));
  await p.click('#hero [data-h="say-close"]'); await p.waitForTimeout(150);
  const rep = await p.$eval('#hero .hr-report', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => 'none');
  console.log('report has 槍働き:', /合戦|首級/.test(rep), rep.slice(0, 120));
  await p.click('#hero [data-h="report-ok"]').catch(() => {}); await p.waitForTimeout(150);
  for (let n = 0; n < 30 && await p.$('#story:not([hidden]) .st-scene'); n++) { const nx = await p.$('#story .st-fx') ?? await p.$('#story .hr-say button[data-s="next"]'); if (!nx) break; await nx.click(); await p.waitForTimeout(50); }
  await p.click('#hero [data-h="report-ok"]').catch(() => {}); await p.waitForTimeout(150);
  await p.click('#hero [data-h="spot"][data-id="tojo"]'); await p.waitForTimeout(200);
  console.log('tojo:', (await say()).slice(0, 160));
  await p.screenshot({ path: `${out}/yr-2-reward.png` });
  await p.close();
}
console.log('errors', errors); await b.close();
