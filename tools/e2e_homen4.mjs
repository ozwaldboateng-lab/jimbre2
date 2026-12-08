// 方面軍団長が大名の画面で大名と同じことができるか（DESIGN_homen.md）: 支度の蔵・窓の見出し・人事の城主と恩賞・与力の名簿の軍団・商い（兵糧と鉄砲）・委任
// 使い方: node tools/e2e_homen4.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
await p.click('[data-h="pick"][data-id="shibata_katsuie"]'); await p.waitForTimeout(800);
for (let n = 0; n < 8; n++) { const fx = await p.$('#story:not([hidden]) .st-fx'); if (fx) { await fx.click().catch(() => {}); await p.waitForTimeout(100); continue; } const sk = await p.$('#story:not([hidden]) [data-s="skip"]'); if (sk) { await sk.click().catch(() => {}); await p.waitForTimeout(150); continue; } break; }
const hm = await p.evaluate(() => {
  const s = window.__sengoku.state, H = s.hero;
  (H.career ??= { steps: [] }); for (const k of ['ie', 'shiro', 'kuni']) if (!H.career.steps.includes(k)) H.career.steps.push(k);
  s.generals[H.id].rank = 0; const cs = window.__sengoku.homen(); const foe = s.castles.find((c) => c.owner === 'imagawa'); H.homenGoal = { castles: [foe.i], until: s.turn + 36, clan: foe.owner };
  const f = s.fronts.find((x) => x.manual && x.leader === H.id);
  const camps = Object.values(s.camps ?? {}).filter((a) => s.generals[a.main]?.yoriki === H.id).map((a) => s.generals[a.main].name + ':' + (a.front === f.id ? '方面' : '外'));
  return { cs, gold: f.gold, food: f.food, camps };
});
console.log('方面', JSON.stringify(hm));
if (!(hm.gold > 500) || !(hm.food > 0)) errors.push('支度が入らない');
if (hm.camps.some((x) => x.endsWith('外'))) errors.push('与力の名簿が方面に入らない');
const open = async (m, tab) => { await p.click('#modal-close').catch(() => {}); await p.waitForTimeout(100); await p.click(`#btn-${m}`); await p.waitForTimeout(300); if (tab) { await p.click(`#modal-body [data-act="stab"][data-id="${tab}"]`).catch(() => {}); await p.waitForTimeout(250); } };
const toast = () => p.$eval('#toast', (e) => e.textContent).catch(() => '');
const fr = () => p.evaluate(() => { const s = window.__sengoku.state, f = s.fronts.find((x) => x.manual); return [f.gold, f.food, s.clans.oda.gold]; });
// 見出し
await open('naisei', 'shiro');
const lede = await p.$eval('#modal .lede', (e) => e.textContent); console.log('見出し', lede.slice(0, 90));
if (!lede.includes('領の蔵')) errors.push('見出しが主家の数字');
const ntabs = await p.$$eval('#modal-body [data-act="stab"]', (xs) => xs.map((x) => x.dataset.id)); console.log('内政の札', ntabs.join(' '));
if (!ntabs.includes('deleg')) errors.push('委任の札がない');
// 陣立て: 与力の名簿が「任せている」にならない
await open('gunji', 'jindate');
const jt = await p.$eval('#modal-body', (e) => e.textContent); if (/領・委任の部隊（陣触/.test(jt)) errors.push('与力の名簿が動かせない');
await p.screenshot({ path: `${out}/hm4-jindate.png` });
// 人事: 城主
await open('jinji', 'governors');
const gsel = await p.$$('#modal-body select[data-gov]'); console.log('城主の行', gsel.length);
if (!gsel.length) errors.push('城主の札がない');
else { const opt = await gsel[0].$$eval('option', (xs) => xs.map((x) => x.value).filter(Boolean)); if (opt.length) { await gsel[0].selectOption(opt[0]); await p.waitForTimeout(300); console.log('城主', await toast()); } else console.log('城主に任じられる者がいない'); }
await p.screenshot({ path: `${out}/hm4-governors.png` });
// 人事: 恩賞
await open('jinji', 'rewards'); await p.click('#modal-body [data-act="rw-all"][data-id="1"]').catch(() => {}); await p.waitForTimeout(250);
const rw = await p.$$eval('#modal-body tbody tr', (xs) => xs.length); console.log('恩賞の行', rw);
if (!rw) errors.push('恩賞の顔ぶれがない');
const g0 = (await fr())[0];
const kj = await p.$('#modal-body [data-act="rw-gold"]:not([disabled])');
if (kj) { await kj.click(); await p.waitForTimeout(250); console.log('金を与える', await toast()); const g1 = (await fr())[0]; if (!(g1 < g0)) errors.push('恩賞の金が領の蔵から出ない'); }
await p.screenshot({ path: `${out}/hm4-rewards.png` });
// 商い
await open('akinai');
if (!(await p.$('#modal:not([hidden]) [data-act="rice-buy"]'))) errors.push('商いが開かない: ' + await toast());
else {
  const f0 = await fr(); await p.click('#modal-body [data-act="rice-sell"]:not([disabled])').catch(() => {}); await p.waitForTimeout(250); const f1 = await fr();
  console.log('兵糧を売る', JSON.stringify(f0), '→', JSON.stringify(f1));
  if (!(f1[0] > f0[0] && f1[1] < f0[1] && f1[2] === f0[2])) errors.push('売り買いが領の蔵で行われない');
  await p.screenshot({ path: `${out}/hm4-ichiba.png` });
}
// 委任
await open('naisei', 'deleg'); await p.click('#modal-body [data-act="fauto"][data-id="mil"]'); await p.waitForTimeout(250); console.log('委任', await toast());
const au = await p.evaluate(() => { const f = window.__sengoku.state.fronts.find((x) => x.manual); return [JSON.stringify(f.auto), f.policy, f.target]; }); console.log('委任の中身', au.join(' '));
if (!au[0].includes('"mil":true')) errors.push('委任できない');
await p.screenshot({ path: `${out}/hm4-deleg.png` });
// 外交は閉じたまま
await p.click('#modal-close').catch(() => {}); const gh = await p.$eval('#btn-gaiko', (e) => e.hidden); console.log('外交の札を隠す', gh); if (!gh) errors.push('外交の札が出ている');
// 委任した軍事で月を送る（AIが方面の部隊を動かす）
const answer = async () => { for (let k = 0; k < 20; k++) { const rh = await p.$('#modal-body [data-act="rh-ken"][data-id="pass"]') ?? await p.$('#modal-body [data-act="rh-decline"]') ?? await p.$('#modal-body [data-act="rh-close"]'); if (rh) { await rh.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(150); continue; } const fx = await p.$('#story:not([hidden]) .st-fx') ?? await p.$('#story:not([hidden]) [data-s="skip"]') ?? await p.$('#story:not([hidden]) [data-s="ask"]'); if (fx) { await fx.click().catch(() => {}); await p.waitForTimeout(150); continue; } const c = await p.$('#modal:not([hidden]) #modal-close'); if (c && await c.isVisible()) { await c.click().catch(() => {}); await p.waitForTimeout(150); continue; } const nx = await p.$('#story:not([hidden]) [data-s="next"]'); if (nx) { await nx.click().catch(() => {}); await p.waitForTimeout(150); continue; } if (await p.$('#story:not([hidden])')) { await p.waitForTimeout(300); continue; } break; } }; // 場面が出かけ（ボタンが出る前）なら待つ
for (let m = 0; m < 2; m++) { await answer(); await p.click('#btn-end'); await p.waitForTimeout(500); await p.waitForFunction(() => !document.getElementById('btn-end')?.hasAttribute('disabled'), null, { timeout: 120000 }); await p.waitForTimeout(400); await answer(); }
const after = await p.evaluate(() => { const s = window.__sengoku.state, f = s.fronts.find((x) => x.manual); return { turn: s.turn, field: Object.values(s.armies).filter((a) => a.front === f?.id).map((a) => s.generals[a.main]?.name + ':' + a.troops), camps: Object.values(s.camps ?? {}).filter((a) => a.front === f?.id).length }; });
console.log('委任のあと', JSON.stringify(after));
console.log('errors', errors); await b.close(); process.exit(errors.length ? 1 : 0);
