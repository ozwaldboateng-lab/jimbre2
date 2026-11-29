// 領の窓（城主から）: 上部の「内政」から、どこにいても自分の領の城に指図できる（旬は使わない）。城ごとに月の手数（いる3・城代2・いない1）。費えは領の蔵から。手元と蔵の出し入れ
// 使い方: node tools/e2e_ryo.mjs <城主の保存JSON> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save, out] = process.argv.slice(2);
const json = readFileSync(save, 'utf8');
const b = await chromium.launch(); const errors = [];
for (const vp of [{ width: 1360, height: 820, tag: 'pc' }, { width: 390, height: 844, tag: 'sp' }]) {
  const p = await b.newPage({ viewport: { width: vp.width, height: vp.height } });
  p.on('pageerror', (e) => errors.push(vp.tag + ' ' + e.message));
  await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, json);
  await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
  await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
  for (const sel of ['#hero [data-h="say-close"]', '#hero [data-h="report-ok"]']) { const x = await p.$(sel); if (x && await x.isVisible()) await x.click(); }
  // 主君の城下にいる形にして（自分の城から離れて）、蔵に金を
  const info = await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id], L = s.generals[s.clans[me.clan].leader]; s.hero.town = L.loc; s.hero.hex = s.castles[L.loc].hex; s.hero.field = false; s.hero.kura = { gold: 3000, food: 0 }; s.hero.daikan = {}; return { town: s.castles[L.loc].name, fuchu: s.hero.fuchu, fname: s.castles[s.hero.fuchu].name, chian: s.castles[s.hero.fuchu].chian }; });
  console.log(vp.tag, 'いま', info.town, '自分の城', info.fname, '治安', Math.round(info.chian));
  await p.click('#hero [data-h="cat"][data-id="naisei"]'); await p.waitForTimeout(200);
  const head = await p.$eval('#hero .hr-dlg h4', (e) => e.textContent).catch(() => ''); console.log(vp.tag, '窓:', head);
  if (!head.includes('領の窓')) { errors.push(vp.tag + ' 領の窓が開かない'); await p.close(); continue; }
  const rows = await p.$$eval('#hero .hr-dlg .hr-sho', (es) => es.map((e) => e.querySelector('b').textContent + ' ' + e.querySelector('span').textContent)); console.log(vp.tag, '城:', rows.join(' ／ ').slice(0, 300));
  await p.screenshot({ path: `${out}/ryo-${vp.tag}.png`, fullPage: vp.tag === 'sp' });
  // 自分の城に見回り（手数1）→ 二度目は手数が尽きる
  await p.click(`#hero [data-h="sashi"][data-id="${info.fuchu}:mimawari"]`); await p.waitForTimeout(150);
  const r1 = await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => ''); console.log(vp.tag, '見回り:', r1.slice(0, 120));
  const dis = await p.$eval(`#hero [data-h="sashi"][data-id="${info.fuchu}:shimeru"]`, (e) => e.disabled + ' ' + e.title).catch(() => ''); console.log(vp.tag, '二つ目:', dis);
  if (!r1.includes('指図した')) errors.push(vp.tag + ' 指図できない'); if (!dis.startsWith('true')) errors.push(vp.tag + ' 手数が尽きない');
  const ch = await p.evaluate((i) => window.__hero.castles[i].chian, info.fuchu); if (!(ch > info.chian)) errors.push(vp.tag + ' 治安が上がらない');
  // 城代を置けば手数2
  await p.evaluate((i) => { const s = window.__hero; const g = s.hero.retainers?.[0]; if (g) s.hero.daikan = { [i]: g }; s.hero.sashi = undefined; }, info.fuchu);
  await p.click('#hero [data-h="cat"][data-id="naisei"]').catch(() => {}); await p.waitForTimeout(150);
  const te = await p.$eval('#hero .hr-dlg .hr-sho span', (e) => e.textContent.match(/手数 \d／\d/)?.[0]).catch(() => ''); console.log(vp.tag, '城代を置いて', te);
  // 蔵の出し入れ
  const g0 = await p.evaluate(() => window.__hero.hero.kura.gold);
  await p.click('#hero [data-h="kura-in"]'); await p.waitForTimeout(100);
  const g1 = await p.evaluate(() => window.__hero.hero.kura.gold); console.log(vp.tag, '蔵', g0, '→', g1); if (g1 !== g0 + 500) errors.push(vp.tag + ' 蔵に入らない');
  await p.close();
}
console.log('errors', errors);
await b.close();
