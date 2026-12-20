// 方面軍団長（PLAN_v3 2-5・第12段）: 大名の画面で方面軍団長になっても、月の終わりに大名の画面のまま（宿老の時の指図が続く）。
// 「城下へ出る」で武将の画面へ移れば、方面の欄で方針・攻略目標・部隊への下知、人の札で与力に恩賞・城主に据える。月を送っても武将の画面のまま。「方面を治める」で大名の画面へ戻る
// 使い方: node tools/e2e_homen4.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
await p.click('[data-h="pick"][data-id="shibata_katsuie"]'); await p.waitForTimeout(800);
const skip = async () => { for (let n = 0; n < 30; n++) { const fx = await p.$('#story:not([hidden]) .st-fx') ?? await p.$('#story:not([hidden]) [data-s="skip"]') ?? await p.$('#story:not([hidden]) [data-s="ask"]') ?? await p.$('#story:not([hidden]) [data-s="next"]'); if (fx) { await fx.click().catch(() => {}); await p.waitForTimeout(150); continue; } const rh = await p.$('#modal-body [data-act="rh-ken"][data-id="pass"]') ?? await p.$('#modal-body [data-act="rh-decline"]') ?? await p.$('#modal-body [data-act="rh-close"]'); if (rh) { await rh.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(150); continue; } const c = await p.$('#modal:not([hidden]) #modal-close'); if (c && await c.isVisible()) { await c.click().catch(() => {}); await p.waitForTimeout(150); continue; } if (await p.$('#story:not([hidden])')) { await p.waitForTimeout(300); continue; } break; } };
await skip();
const heroOn = () => p.evaluate(() => !document.getElementById('hero')?.hidden);
console.log('始まりの画面', (await heroOn()) ? '武将' : '大名');
// 方面軍団長にする
const hm = await p.evaluate(() => {
  const s = window.__sengoku.state, H = s.hero;
  (H.career ??= { steps: [] }); for (const k of ['ie', 'shiro', 'kuni']) if (!H.career.steps.includes(k)) H.career.steps.push(k);
  s.generals[H.id].rank = 0; const cs = window.__sengoku.homen(); const foe = s.castles.find((c) => c.owner === 'imagawa'); H.homenGoal = { castles: [foe.i], until: s.turn + 36, clan: foe.owner };
  return { cs, mode: H.mode };
});
console.log('方面', JSON.stringify(hm));
// 大名の画面にいれば、月の終わりも大名の画面のまま（商いの札が出る）。そのあと城下へ出る
if (!(await heroOn())) {
  await p.click('#btn-end'); await p.waitForTimeout(500);
  for (let k = 0; k < 240; k++) { await skip(); await p.waitForTimeout(500); if (await heroOn()) break; if (await p.evaluate(() => { const b = document.getElementById('btn-end'); return !!b && !b.disabled && !document.querySelector('#story:not([hidden])') && window.__sengoku?.state?.month !== undefined; }) && k > 4) break; }
  const st0 = await p.evaluate(() => ({ hero: !document.getElementById('hero')?.hidden, mode: window.__sengoku?.state?.hero?.mode ?? null, akinai: !document.getElementById('btn-akinai')?.hidden }));
  console.log('月の終わり', JSON.stringify(st0));
  if (st0.hero || st0.mode !== 'ryoshu') errors.push('方面軍団長になると大名の画面から追い出される');
  if (!st0.akinai) errors.push('方面軍団長の商いの札がない');
  await p.click('#btn-jokaku'); await p.waitForTimeout(600);
}
const md = await p.evaluate(() => ({ hero: !document.getElementById('hero')?.hidden, mode: window.__sengoku?.state?.hero?.mode ?? null }));
console.log('城下へ出た', JSON.stringify(md));
if (!md.hero) errors.push('武将の画面に移らない');
const hs = () => p.evaluate(() => JSON.parse(localStorage.getItem('sengoku-hero-auto') || 'null'));
const say = () => p.$eval('#hero .hr-text', (e) => e.textContent).catch(() => '');
const idle = () => p.waitForFunction(() => !document.querySelector('#hero .hr-busy'), null, { timeout: 120000 }).catch(() => {});
const ok = async () => { for (let k = 0; k < 6; k++) { await skip(); let hit = false; for (const sel of ['#hero [data-h="q-pick"]', '#hero [data-h="q-accept"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero .hr-dclose']) { const x = await p.$(sel); if (x && await x.isVisible()) { await x.click().catch(() => {}); await p.waitForTimeout(100); hit = true; } } if (!hit) break; } };
await idle(); await ok();
let st = await hs(); console.log('保存の画面', st?.hero?.mode ?? '武将');
if (st?.hero?.mode === 'ryoshu') errors.push('方面軍団長が大名の画面の印のまま');
const spots = await p.$$eval('#hero [data-h="ryo-back"]', (xs) => xs.map((x) => x.textContent)); console.log('大名の画面への札', spots.join(' / ') || 'なし');
if (!spots.some((x) => x.includes('方面を治める'))) errors.push('「方面を治める」の札がない');
// 方面の欄
const hb = await p.$('#hero [data-h="pane"][data-id="homen"]'); if (!hb) errors.push('方面の欄の札がない');
else {
  await hb.click(); await p.waitForTimeout(200);
  const pane = await p.$eval('#hero .hr-pane', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''); console.log('欄', pane.slice(0, 160));
  if (pane.includes('陣立て')) errors.push('陣立ての段が残っている（第26段で評定へ）');
  const hyo = await p.$('#hero .hr-pane [data-h="hy-open"]'); if (!hyo) errors.push('方面の欄に評定の札がない');
  if (hyo) await hyo.click(); await p.waitForTimeout(250); /* 第26段: 方面の評定 */
  if (!(await p.$('#hero .hy-dlg'))) errors.push('評定の窓が開かない');
  await p.click('#hero [data-h="hj-pol"][data-id="attack"]'); await p.waitForTimeout(200);
  const pol = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sengoku-hero-auto')); const f = s.fronts.find((x) => x.leader === s.hero.id && !x.vacant); return [f.policy, f.target]; }); console.log('方針', pol.join(' '));
  if (pol[0] !== 'attack' || !pol[1]) errors.push('方針・目標が決まらない');
  { const off = await p.$$('#hero [data-h="hj-tgt"][disabled]'), ask = await p.$$('#hero [data-h="hj-ask"]'); console.log('担当外の目標', off.length, '願い出の札', ask.length); if (off.length && !ask.length) errors.push('担当外があるのに願い出の札がない'); } /* 第18段 */
  { const ks = await p.$$eval('#hero [data-h="tr-do"]', (xs) => xs.map((x) => x.textContent + (x.disabled ? '×' : ''))); console.log('降伏を勧める', ks.join(' / ')); if (!ks.length) errors.push('方面の欄に降伏の勧めがない'); } /* 第19段 */
  const tg = await p.$$('#hero [data-h="hj-tgt"]:not([disabled])'); if (tg.length > 1) { await tg[1].click(); await p.waitForTimeout(150); console.log('目標を替える', (await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => '')).slice(0, 60)); }
  { const rows = await p.$$eval('#hero .hy-row', (xs) => xs.map((x) => x.textContent.replace(/\s+/g, ' ').slice(0, 90))); console.log('申し出', rows.join(' / ')); if (!rows.length) errors.push('評定に与力が並ばない'); }
  { const okb = await p.$('#hero [data-h="hy-ok"]'); if (okb) { await okb.click(); await p.waitForTimeout(150); console.log('認める', (await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => '')).slice(0, 80)); } }
  { const cb = await p.$('#hero [data-h="hy-cmd"]'); if (cb) { await cb.click(); await p.waitForTimeout(150); const d = await p.$('#hero [data-h="hy-do"]:not([disabled])'); if (d) { await d.click(); await p.waitForTimeout(150); console.log('命じる', (await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => '')).slice(0, 80)); } else errors.push('命じられる役目がない'); } }
  { const n = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('sengoku-hero-auto')).hero.hOrders ?? {}).length); console.log('役目', n); if (!n) errors.push('評定で役目が決まらない'); }
  await p.screenshot({ path: `${out}/hm4-jindate.png`, fullPage: true });
  await p.click('#hero [data-h="dlg-close"]').catch(() => {}); await p.waitForTimeout(150);
}
// 月を送る（武将の画面のまま。方面の軍勢が立つ）
for (let m = 0; m < 2; m++) { const r = await p.$('#hero [data-h="rest"]'); if (!r) { await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(150); } for (let k = 0; k < 4; k++) { const x = await p.$('#hero [data-h="rest"]'); if (!x) break; await x.click().catch(() => {}); await p.waitForTimeout(250); await idle(); await ok(); } }
st = await hs(); const arms = Object.values(st.armies).filter((a) => st.fronts.some((f) => f.leader === st.hero.id && a.front === f.id));
console.log('月を送ったあと', st.year, st.month, '画面', (await heroOn()) ? '武将' : '大名', '方面の軍勢', arms.map((a) => st.generals[a.main]?.name + ':' + a.troops).join(','));
if (!(await heroOn())) errors.push('月を送ると大名の画面に移る');
{ const md = await p.evaluate(() => { const m = document.getElementById('modal'); return m && !m.hidden && getComputedStyle(m).display !== 'none' ? (m.textContent ?? '').slice(0, 160) : ''; }); if (md) { console.log('開いていた窓', md); await p.click('#modal [data-act="close"], #modal .close, #modal button:last-of-type').catch(() => {}); await p.waitForTimeout(200); } }
// 下知
await p.click('#hero [data-h="pane"][data-id="homen"]').catch(() => {}); await p.waitForTimeout(200);
await p.click('#hero [data-h="hy-open"]').catch(() => {}); await p.waitForTimeout(200); /* 第26段: 下知は評定の出陣で */
const sel = null;
{ const nC = (await p.$$('#hero [data-h="hy-cmd"]')).length; let done = ''; for (let i = 0; i < nC; i++) { const c = (await p.$$('#hero [data-h="hy-cmd"]'))[i]; if (!c) break; await c.click(); await p.waitForTimeout(120); const sh = await p.$('#hero [data-h="hy-do"][data-id$=":shutsujin"]:not([disabled])'); if (sh) { await sh.click(); await p.waitForTimeout(150); done = await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => ''); break; } } console.log('出陣を命じる', done.slice(0, 80) || '（命じられる軍勢がない）'); }
await p.click('#hero [data-h="dlg-close"]').catch(() => {}); await p.waitForTimeout(150);
await p.click('#hero [data-h="pane"][data-id="homen"]').catch(() => {}); await p.waitForTimeout(200);
if (sel) { await sel.click(); await p.waitForTimeout(150); const g = await p.$('#hero [data-h="hj-geko"]:not([data-id="-1"]):not([disabled])'); if (g) { await g.click(); await p.waitForTimeout(150); const m = await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => ''); console.log('下知', m.slice(0, 80)); if (!m.includes('下知した')) errors.push('下知できない'); const gk = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('sengoku-hero-auto')).armies).some((a) => a.geko !== undefined)); if (!gk) errors.push('下知が保存に残らない'); } }
else console.log('下知: 方面の軍勢がまだない');
await p.screenshot({ path: `${out}/hm4-geko.png`, fullPage: true });
// 人の札: 与力に恩賞・城主に据える
const yb = await p.$('#hero .hr-pane [data-h="meet"]');
if (!yb) errors.push('与力の札がない');
else {
  await yb.click(); await p.waitForTimeout(250);
  const acts = await p.$$eval('#hero .hr-dlg [data-h^="hj-"]', (xs) => xs.map((x) => x.textContent + (x.disabled ? '×' : ''))); console.log('人の札', acts.join(' / '));
  if (!acts.some((x) => x.startsWith('恩賞'))) errors.push('恩賞の札がない');
  const on = await p.$('#hero .hr-dlg [data-h="hj-on"]:not([disabled])'); if (on) { await on.click(); await p.waitForTimeout(200); const hj = await p.evaluate(() => JSON.parse(localStorage.getItem('sengoku-hero-auto')).hero.hjOn ?? {}); console.log('恩賞', JSON.stringify(hj), (await p.$eval('#hero .hr-dlg .hr-bldres', (e) => e.textContent).catch(() => '')).slice(0, 70)); if (!Object.keys(hj).length) errors.push('恩賞が効かない'); }
  const gv = await p.$('#hero .hr-dlg [data-h="hj-gov"]:not([disabled])'); if (gv) { await gv.click(); await p.waitForTimeout(200); console.log('城主', (await p.$eval('#hero .hr-dlg .hr-bldres', (e) => e.textContent).catch(() => '')).slice(0, 70)); }
  await p.screenshot({ path: `${out}/hm4-person.png` });
}
// 「方面を治める」で大名の画面へ
await p.click('#hero .hr-dclose').catch(() => {}); await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(200);
const rb = await p.$('#hero [data-h="ryo-back"]'); if (rb) { await rb.click(); await p.waitForTimeout(800); }
const back = await p.evaluate(() => ({ hero: !document.getElementById('hero')?.hidden, mode: window.__sengoku?.state?.hero?.mode ?? null })); console.log('方面を治める', JSON.stringify(back));
if (back.hero || back.mode !== 'ryoshu') errors.push('「方面を治める」で大名の画面へ移らない');
else { /* 第19段: 大名の画面の主家の欄にも降伏の勧め */
  await p.click('#btn-shuke'); await p.waitForTimeout(300);
  const ks = await p.$$eval('[data-act="ryo-kosan"]', (xs) => xs.map((x) => x.textContent + (x.disabled ? '×' : ''))); console.log('主家の欄の降伏の勧め', ks.join(' / '));
  if (!ks.length) errors.push('主家の欄に降伏の勧めがない');
  const okb = await p.$('[data-act="ryo-kosan"]:not([disabled])');
  if (okb) { await okb.click(); await p.waitForTimeout(400); const after = await p.$$eval('[data-act="ryo-kosan"]', (xs) => xs.filter((x) => !x.disabled).length); console.log('勧めたあと押せる札', after); if (after) errors.push('月に一度の縛りが効かない'); }
  await p.screenshot({ path: `${out}/hm4-kosan.png` });
}
console.log('errors', errors); await b.close(); process.exit(errors.length ? 1 : 0);
