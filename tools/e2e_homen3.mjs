// 方面軍団長（任された方面に限った大名・DESIGN_homen.md）: 大名の画面の内政に手数の縛りがなく（「手数 —」）、費えの要る指図は同じ城に何度でもでき（見回りなど費えの要らない指図は城ごとに月一度）、評定の窓に大役（方面の目標）が出る
// 使い方: node tools/e2e_homen3.mjs <画像の出力先>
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
  // 方面軍団長にする（城を一つ足し、目標を言い渡す）
  const info = await p.evaluate(() => { const s = window.__sengoku.state, H = s.hero, f = s.fronts.find((x) => x.manual && x.leader === H.id);
    (H.career ??= { steps: [] }); for (const k of ['ie', 'shiro', 'kuni', 'homen']) if (!H.career.steps.includes(k)) H.career.steps.push(k);
    s.generals[H.id].rank = 0; const foe = s.castles.find((c) => c.owner && c.owner !== 'oda');
    H.homenGoal = { castles: [foe.i], until: s.turn + 36, clan: foe.owner };
    return { castles: f.castles.map((i) => s.castles[i].name), foe: foe.name }; });
  console.log(vp.tag, '方面', JSON.stringify(info));
  await p.click('#btn-naisei'); await p.waitForTimeout(300);
  const txt = await p.$eval('#modal-body', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
  const te = txt.match(/手数 [^\s]+/g) ?? []; console.log(vp.tag, '手数の表示', te.slice(0, 3).join(' '));
  if (!te.length || te.some((x) => !x.includes('—'))) errors.push(vp.tag + ' 手数が「—」にならない');
  await p.screenshot({ path: `${out}/hm3-${vp.tag}-naisei.png` });
  // 費えの要る指図（開墾）は同じ城に四度でもできる（城主なら三度で尽きる）。見回りは城ごとに月一度
  await p.evaluate(() => { const s = window.__sengoku.state, f = s.fronts.find((x) => x.manual && x.leader === s.hero.id); f.gold = 100000; for (const i of f.castles) s.castles[i].dev = 0.3; });
  await p.click('#modal-close').catch(() => {}); await p.waitForTimeout(100); await p.click('#btn-naisei'); await p.waitForTimeout(300);
  const toasts = [];
  for (let k = 0; k < 4; k++) { const x = await p.$('#modal-body [data-act="inv-agri"]'); if (!x) break; await x.click({ force: true }); await p.waitForTimeout(200); toasts.push(await p.$eval('#toast', (e) => e.textContent).catch(() => '')); }
  console.log(vp.tag, '開墾', toasts.map((t) => t.slice(0, 40)).join(' ／ '));
  if (toasts.length < 4 || toasts.some((t) => t.includes('手数は尽きた'))) errors.push(vp.tag + ' 四度指図できない');
  const mm = [];
  for (let k = 0; k < 2; k++) { const x = await p.$('#modal-body [data-act="osame"][data-k="mimawari"]'); if (!x) break; await x.click({ force: true }); await p.waitForTimeout(200); mm.push(await p.$eval('#toast', (e) => e.textContent).catch(() => '')); }
  console.log(vp.tag, '見回り', mm.map((t) => t.slice(0, 40)).join(' ／ '));
  const dis = await p.$eval('#modal-body [data-act="osame"][data-k="mimawari"]', (e) => e.disabled + ' ' + (e.title || '')).catch(() => ''); console.log(vp.tag, '見回りの札', dis);
  if (!mm[1]?.includes('すでに') && !dis.startsWith('true')) errors.push(vp.tag + ' 見回りが月に二度できる');
  await p.close();
}
console.log('errors', errors);
await b.close();
