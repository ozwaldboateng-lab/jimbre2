// 第2段の窓の確かめ（PLAN_v3 2-3・2-6〜2-9）: 国持ちの保存で領の窓の「国」と献策、家中第一の臣の保存で家中の窓・取次・跡目の評定
// 使い方: node tools/e2e_v3dan2.mjs <save_kuni.json> <save_hitto.json> <画像の出力先>（保存は e2e_ladder_setup.mjs が書く）
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [kuniSave, hittoSave, out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
const vis = async (p, sel) => { for (const x of await p.$$(sel)) if (await x.isVisible().catch(() => false)) return x; return null; };
async function clear(p) {
  const SEL = ['#story [data-s="ask"]', '#story .st-fx', '#story .hr-say[data-s="next"]', '#story [data-s="skip"]', '#hero [data-h="q-pick"]', '#hero [data-h="visit-ans"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero [data-h="pupil-no"]', '#hero [data-h="dlg-close"]'];
  for (let k = 0; k < 12; k++) { let hit = false; for (const sel of SEL) { const x = await vis(p, sel); if (x) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; }
}
const dlgText = (p) => p.$eval('#hero .hr-dlg', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
const spots = async (p) => { await p.evaluate(() => document.querySelector('#hero [data-h="pane"][data-id="spots"]')?.click()); await p.waitForTimeout(200); };
async function open(save) {
  const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, readFileSync(save, 'utf8'));
  await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
  await p.click('[data-act="t-continue"]'); await p.waitForTimeout(700);
  if (await p.$('#btn-jokaku:not([hidden])')) { await p.click('#btn-jokaku').catch(() => {}); await p.waitForTimeout(600); }
  await clear(p);
  await p.evaluate(() => { const H = window.__hero.hero; H.gold = 5000; H.jun = 0; H.kura = { gold: 5000, food: 0 }; H.town = H.fuchu ?? H.town; H.field = undefined; });
  await spots(p);
  return p;
}

// ── 国持ち: 領の窓の「国」・検地・献策
{
  const p = await open(kuniSave);
  const ro = await vis(p, '#hero [data-h="ryo-open"]');
  if (!ro) errors.push('城の政の札がない');
  else {
    await ro.click(); await p.waitForTimeout(300);
    const all = await vis(p, '#hero [data-h="ryo-open"][data-id=""]'); if (all) { await all.click(); await p.waitForTimeout(300); }
    const t = await dlgText(p); console.log('領の窓:', t.match(/国 ― 国衆\d+人/)?.[0] ?? '国の欄なし');
    if (!t.includes('国 ― 国衆')) errors.push('領の窓に国の欄がない');
    const ke = await vis(p, '#hero [data-h="kuni"][data-id="kenchi:"]:not([disabled])');
    if (!ke) errors.push('検地の札が押せない');
    else { await ke.click(); await p.waitForTimeout(300); const r = await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => ''); console.log('検地:', r); if (!r.includes('検地を入れた')) errors.push('検地の結果が出ない'); }
    await p.screenshot({ path: `${out}/v3-kuni.png` });
    await (await vis(p, '#hero [data-h="dlg-close"]'))?.click(); await p.waitForTimeout(200);
  }
  await spots(p);
  const kb = await vis(p, '#hero [data-h="ken-open"]');
  if (!kb) errors.push('献策の札がない');
  else {
    await kb.click(); await p.waitForTimeout(300); console.log('献策の窓:', (await dlgText(p)).slice(0, 120));
    await p.screenshot({ path: `${out}/v3-kensaku.png` });
    const d = await vis(p, '#hero [data-h="ken-do"]');
    if (d) { await d.click(); await p.waitForTimeout(500); const zs = await p.$eval('#story:not([hidden])', (e) => e.textContent).catch(() => ''); console.log('舌戦:', zs.slice(0, 80)); if (!zs.includes('舌戦') && !zs.includes('仕切る')) console.log('（舌戦の場面が出なかった。仕切る月か）'); await clear(p); await p.waitForTimeout(400); const sy = await p.evaluate(() => window.__hero.hero.diary.slice(-3).map((x) => x.text).join(' ／ ')); console.log('献策の結果:', sy.slice(-160)); if (!sy.includes('献策した')) errors.push('献策の結果が日記にない'); }
    else console.log('今月は献策を求められなかった');
  }
  await p.close();
}
// ── 家中第一の臣: 家中の窓・取次・跡目の評定
{
  const p = await open(hittoSave);
  const kc = await vis(p, '#hero [data-h="kachu-open"]');
  if (!kc) errors.push('家中の札がない');
  else { await kc.click(); await p.waitForTimeout(300); const t = await dlgText(p); console.log('家中の窓:', t.slice(0, 140)); if (!t.includes('重臣と派閥')) errors.push('家中の窓に派閥がない'); await p.screenshot({ path: `${out}/v3-kachu.png` }); await (await vis(p, '#hero [data-h="dlg-close"]'))?.click(); await p.waitForTimeout(200); }
  await spots(p);
  const rh = await vis(p, '#hero [data-h="rihan-open"]');
  if (!rh) errors.push('調略の札がない');
  else { await rh.click(); await p.waitForTimeout(300); const t = await dlgText(p); console.log('取次の相手', (await p.$$('#hero [data-h="tr-do"]')).length / 2, '家'); if (!t.includes('取次')) errors.push('調略の窓に取次の欄がない'); await p.screenshot({ path: `${out}/v3-toritsugi.png` }); await (await vis(p, '#hero [data-h="dlg-close"]'))?.click(); await p.waitForTimeout(200); }
  const nl = await p.evaluate(() => window.__sengoku.lordDies()); console.log('主君を亡くす →', nl);
  await clear(p); await spots(p);
  const ab = await vis(p, '#hero [data-h="atome-open"]');
  if (!ab) errors.push('跡目の評定の札がない');
  else {
    await ab.click(); await p.waitForTimeout(300); console.log('跡目の評定:', (await dlgText(p)).slice(0, 160));
    const ways = await p.$$eval('#hero [data-h="atome-do"]', (es) => es.map((e) => `${e.dataset.id}${e.disabled ? '×' : ''}`)); console.log('道', ways.join(' '));
    if (ways.length !== 4) errors.push('跡目の評定の道が四つない');
    await p.screenshot({ path: `${out}/v3-atome.png` });
    await (await vis(p, '#hero [data-h="atome-do"][data-id="hiku"]'))?.click(); await p.waitForTimeout(500);
    const st = await p.evaluate(() => ({ atome: !!window.__hero.hero.atome, favor: window.__hero.hero.favor }));
    console.log('身を引いた', JSON.stringify(st)); if (st.atome || st.favor !== 50) errors.push('身を引けない');
  }
  await p.close();
}
console.log(errors.length ? 'NG\n' + errors.join('\n') : 'OK');
await b.close(); process.exit(errors.length ? 1 : 0);
