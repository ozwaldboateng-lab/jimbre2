// 領主の画面: 柴田勝家（宿老＝始めから城持ち）で始めると大名の画面に移り、頭の欄が領（領の蔵・覚え）、外交・商いは出ない。
// 自分の領の城では内政ができ（費えは領の蔵）、主家の城ではできない。評定終了で月が進む
// 使い方: node tools/e2e_ryoshu.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
for (const vp of [{ width: 1360, height: 820, tag: 'pc' }, { width: 390, height: 844, tag: 'sp' }]) {
  const p = await b.newPage({ viewport: { width: vp.width, height: vp.height } });
  p.on('pageerror', (e) => errors.push(vp.tag + ' ' + e.message));
  await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
  await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
  await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
  await p.click('[data-h="pick"][data-id="shibata_katsuie"]'); await p.waitForTimeout(800); for (let n = 0; n < 8; n++) { const fx = await p.$('#story:not([hidden]) .st-fx'); if (fx) { await fx.click().catch(() => {}); await p.waitForTimeout(100); continue; } const sk = await p.$('#story:not([hidden]) [data-s="skip"]'); if (sk) { await sk.click().catch(() => {}); await p.waitForTimeout(150); continue; } break; } // 城持ちで始めた時の始まりの場面をとばす
  const heroHidden = await p.evaluate(() => document.querySelector('#hero')?.hidden);
  const stats = await p.$eval('#stats', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => 'none');
  const gaiko = await p.evaluate(() => document.getElementById('btn-gaiko')?.hidden);
  console.log(vp.tag, 'hero hidden', heroHidden, '| gaiko hidden', gaiko, '| stats:', stats);
  await p.screenshot({ path: `${out}/ry-${vp.tag}-1.png` });
  // 自分の領の城（鳴海城）と主家の城（清洲城）で内政
  const castleIdx = await p.evaluate(() => { const v = window.__sengoku ?? null; return null; });
  void castleIdx;
  await p.click('#btn-naisei'); await p.waitForTimeout(300);
  const rows = await p.$$eval('#modal-body [data-act="inv-agri"]', (es) => es.map((e) => e.dataset.id + (e.disabled ? 'x' : '')));
  console.log(vp.tag, 'naisei inv-agri buttons', rows.join(','));
  const tabs = await p.$$eval('#modal-body [data-act="stab"]', (es) => es.map((e) => e.textContent));
  console.log(vp.tag, 'naisei tabs', tabs.join('|'));
  for (const id of rows.map((r) => r.replace('x', ''))) { await p.click(`#modal-body [data-act="inv-agri"][data-id="${id}"]`, { force: true }).catch(() => {}); await p.waitForTimeout(150); console.log(vp.tag, 'inv', id, ':', await p.$eval('#toast', (e) => e.textContent).catch(() => '')); }
  await p.screenshot({ path: `${out}/ry-${vp.tag}-2-naisei.png` });
  console.log(vp.tag, 'naisei row:', (await p.$$eval('#modal-body .naisei-tbl tbody tr', (es) => es.map((e) => e.textContent.replace(/\s+/g, ' ').slice(0, 40)))).join(' / '));
  await p.click('#modal-close').catch(() => {}); await p.waitForTimeout(100);
  await p.click('#btn-jinji'); await p.waitForTimeout(300);
  console.log(vp.tag, 'vassal row:', (await p.$$eval('#modal-body tbody tr', (es) => es.map((e) => e.textContent.replace(/\s+/g, ' ')).filter((x) => x.includes('柴田勝家')).map((x) => x.slice(0, 120)))).join(' / '));
  await p.screenshot({ path: `${out}/ry-${vp.tag}-2b-jinji.png` });
  await p.click('#modal-close').catch(() => {}); await p.waitForTimeout(150);
  console.log(vp.tag, 'stats after:', await p.$eval('#stats', (e) => e.textContent.replace(/\s+/g, ' ')));
  // 評定終了
  await p.click('#btn-end'); await p.waitForTimeout(500);
  await p.waitForFunction(() => !document.getElementById('btn-end')?.hasAttribute('disabled'), null, { timeout: 120000 });
  await p.waitForTimeout(500);
  for (let k = 0; k < 16; k++) { const rh = await p.$('#modal-body [data-act="rh-ken"][data-id="pass"]') ?? await p.$('#modal-body [data-act="rh-decline"]') ?? await p.$('#modal-body [data-act="rh-close"]'); if (rh) { await rh.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(150); continue; } { const fx = await p.$('#story:not([hidden]) .st-fx') ?? await p.$('#story:not([hidden]) [data-s="skip"]'); if (fx) { await fx.click().catch(() => {}); await p.waitForTimeout(150); continue; } } const c = await p.$('#modal:not([hidden]) #modal-close'); if (c && await c.isVisible()) { await c.click().catch(() => {}); await p.waitForTimeout(150); } } // 評定（月のはじめ）に答えてから
  console.log(vp.tag, 'after month:', await p.$eval('#date', (e) => e.textContent), '|', await p.$eval('#stats', (e) => e.textContent.replace(/\s+/g, ' ')));
  await p.screenshot({ path: `${out}/ry-${vp.tag}-3-month.png` });
  // 城下へ出る → 武将の画面 → 領へ戻る
  for (let n = 0; n < 12; n++) { const fx = await p.$('#story:not([hidden]) .st-fx') ?? await p.$('#story:not([hidden]) [data-s="skip"]') ?? await p.$('#story:not([hidden]) [data-s="ask"]'); if (!fx) break; await fx.click().catch(() => {}); await p.waitForTimeout(150); } // 月のはじめの場面（席次・讒言など）をとばす
  for (let k = 0; k < 6; k++) { const c = await p.$('#modal:not([hidden]) #modal-close'); if (c && await c.isVisible()) { await c.click().catch(() => {}); await p.waitForTimeout(150); } else break; }
  await p.click('#btn-jokaku'); await p.waitForTimeout(300);
  console.log(vp.tag, 'jokaku: hero shown', !(await p.evaluate(() => document.querySelector('#hero')?.hidden)), '|', await p.$eval('#hero .hr-town', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''), '| back btn', !!(await p.$('#hero [data-h="ryo-back"]')));
  console.log(vp.tag, 'jokaku: 城の政', !!(await p.$('#hero [data-h="pane"][data-id="shiro"]')), '方面/主家との縁', !!(await p.$('#hero [data-h="pane"][data-id="homen"]')), '（どちらも false が正しい。領の画面にある）');
  await p.screenshot({ path: `${out}/ry-${vp.tag}-4-jokaku.png` });
  // 町の表示でも、上部の帯の「領へ戻る」で大名の画面へ戻れる（城の建物を押さなくても）
  await p.evaluate(() => localStorage.setItem('sengoku-machi', 'machi')); await p.click('#hero [data-h="rest"]').catch(() => {}); await p.waitForTimeout(600);
  for (let n = 0; n < 12; n++) { const x = await p.$('#hero [data-h="report-ok"]') ?? await p.$('#hero [data-h="say-close"]') ?? await p.$('#story:not([hidden]) [data-s="skip"]') ?? await p.$('#story:not([hidden]) .st-fx'); if (!x) break; await x.click().catch(() => {}); await p.waitForTimeout(150); }
  const hb = await p.$('#hero .hr-head [data-h="ryo-back"]'); console.log(vp.tag, '上部の戻る札', hb ? await hb.innerText() : 'なし', '| 町の表示', !!(await p.$('#hero .hr-machi')));
  await p.screenshot({ path: `${out}/ry-${vp.tag}-5-machi.png` });
  if (!hb) errors.push(vp.tag + ' 上部に領へ戻る札がない');
  await p.click('#hero .hr-head [data-h="ryo-back"]'); await p.waitForTimeout(400);
  const hid = await p.evaluate(() => document.querySelector('#hero')?.hidden); if (!hid) errors.push(vp.tag + ' 大名の画面へ戻れない');
  console.log(vp.tag, 'back: hero hidden', hid, '|', await p.$eval('#stats', (e) => e.textContent.replace(/\s+/g, ' ').slice(0, 40)));
  await p.close();
}
console.log('errors', errors); await b.close();
