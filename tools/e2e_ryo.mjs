// 領の窓（城主から）: 上部の「内政」から、どこにいても自分の領の城に指図できる（旬は使わない）。城ごとに月の手数（自分が城主3・与力が城主2・ほか1、奉行で+1）。費えは領の蔵から。手元と蔵の出し入れ
// 使い方: node tools/e2e_ryo.mjs <城主の保存JSON（物語の外で蔵のある段。利家の物語の保存は蔵がないので不可）> <画像の出力先>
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
  await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
  await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
  for (const sel of ['#hero [data-h="say-close"]', '#hero [data-h="report-ok"]']) { const x = await p.$(sel); if (x && await x.isVisible()) await x.click(); }
  // 主君の城下にいる形にして（自分の城から離れて）、蔵に金を
  const info = await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id], L = s.generals[s.clans[me.clan].leader]; s.hero.town = L.loc; s.hero.hex = s.castles[L.loc].hex; s.hero.field = false; s.hero.kura = { gold: 3000, food: 0 }; return { town: s.castles[L.loc].name, fuchu: s.hero.fuchu, fname: s.castles[s.hero.fuchu].name, chian: s.castles[s.hero.fuchu].chian }; });
  console.log(vp.tag, 'いま', info.town, '自分の城', info.fname, '治安', Math.round(info.chian));
  await p.click('#hero [data-h="cat"][data-id="naisei"]'); await p.waitForTimeout(200);
  const head = await p.$eval('#hero .hr-dlg h4', (e) => e.textContent).catch(() => ''); console.log(vp.tag, '窓:', head);
  if (!head.includes('領の窓')) { errors.push(vp.tag + ' 領の窓が開かない'); await p.close(); continue; }
  const rows = await p.$$eval('#hero .hr-dlg .hr-sho', (es) => es.map((e) => e.querySelector('b').textContent + ' ' + e.querySelector('span').textContent)); console.log(vp.tag, '城:', rows.join(' ／ ').slice(0, 300));
  await p.screenshot({ path: `${out}/ryo-${vp.tag}.png`, fullPage: vp.tag === 'sp' });
  // 自分が城主の城は手数3: 見回り・締める・火種を消す で尽きる
  const teOf = () => p.$$eval('#hero .hr-dlg .hr-sho', (es, f) => { const e = es.find((x) => x.querySelector('b').textContent.startsWith(f)); return e?.querySelector('span').textContent.match(/手数 \d／\d/)?.[0] ?? ''; }, info.fname);
  const te0 = await teOf(); console.log(vp.tag, '自分の城', te0); if (te0 !== '手数 3／3') errors.push(vp.tag + ' 自分が城主の城の手数が3でない');
  await p.click(`#hero [data-h="sashi"][data-id="${info.fuchu}:mimawari"]`); await p.waitForTimeout(150);
  const r1 = await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => ''); console.log(vp.tag, '見回り:', r1.slice(0, 120));
  if (!r1.includes('指図した')) errors.push(vp.tag + ' 指図できない');
  const ch = await p.evaluate((i) => window.__hero.castles[i].chian, info.fuchu); if (!(ch > info.chian)) errors.push(vp.tag + ' 治安が上がらない');
  for (const k of ['shimeru', 'hidane']) { const b2 = await p.$(`#hero [data-h="sashi"][data-id="${info.fuchu}:${k}"]:not([disabled])`); if (b2) { await b2.click(); await p.waitForTimeout(120); } }
  const dis = await p.$eval(`#hero [data-h="sashi"][data-id="${info.fuchu}:chohei"]`, (e) => e.disabled + ' ' + e.title).catch(() => ''); console.log(vp.tag, '四つ目:', dis, await teOf());
  if (!dis.startsWith('true')) errors.push(vp.tag + ' 手数が尽きない');
  // 自分の奉行を置けば、どの城も+1
  await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id]; const g = Object.values(s.generals).find((x) => x.clan === me.clan && x.id !== me.id && x.status === 'free'); g.bugyo = '@' + me.id; s.hero.sashi = undefined; });
  await p.click('#hero [data-h="cat"][data-id="naisei"]').catch(() => {}); await p.waitForTimeout(150);
  const te = await teOf(); console.log(vp.tag, '奉行を置いて', te); if (te !== '手数 4／4') errors.push(vp.tag + ' 奉行で手数が増えない');
  // 家の蔵は一つ（第5段）: 出し入れの札はなく、窓の見出しは家の蔵
  const kb = await p.$('#hero [data-h="kura-in"], #hero [data-h="kura-out"]'); if (kb) errors.push(vp.tag + ' 手元と蔵の出し入れの札が残っている');
  const kh = await p.$eval('#hero .hr-dlg h4.hr-sub', (e) => e.textContent).catch(() => ''); console.log(vp.tag, '見出し', kh);
  if (!kh.includes('家の蔵')) errors.push(vp.tag + ' 領の窓に家の蔵が出ない');
  await p.close();
}
console.log('errors', errors);
await b.close();
