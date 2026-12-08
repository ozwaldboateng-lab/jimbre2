// 腹心（宿老から）: 大名の画面の人事 › 腹心で、主家の城の浪人を家臣に登用し、直参に推し、城主に推す。城下へ出て、武将の画面の「人材」の窓と、上部の「人事」の窓からの登用の札も開く
// 使い方: node tools/e2e_fukushin.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
for (const vp of [{ width: 1360, height: 820, tag: 'pc' }, { width: 390, height: 844, tag: 'sp' }]) {
  const p = await b.newPage({ viewport: { width: vp.width, height: vp.height } });
  p.on('pageerror', (e) => errors.push(vp.tag + ' ' + e.message));
  await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
  await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
  await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
  await p.click('[data-h="pick"][data-id="shibata_katsuie"]'); await p.waitForTimeout(800);
  for (let n = 0; n < 8; n++) { const fx = await p.$('#story:not([hidden]) .st-fx'); if (fx) { await fx.click().catch(() => {}); await p.waitForTimeout(100); continue; } const sk = await p.$('#story:not([hidden]) [data-s="skip"]'); if (sk) { await sk.click().catch(() => {}); await p.waitForTimeout(150); continue; } break; }
  await p.evaluate(() => { const H = window.__sengoku.state.hero; H.gold = 5000; H.favor = 90; });
  await p.click('#btn-jinji'); await p.waitForTimeout(300);
  const tab = await p.$('#modal-body [data-act="stab"][data-id="fukushin"]'); if (!tab) { errors.push(vp.tag + ' 腹心の札がない'); await p.close(); continue; }
  await tab.click(); await p.waitForTimeout(300);
  console.log(vp.tag, '見出し:', (await p.$eval('#modal-body .lede', (e) => e.textContent).catch(() => '')).slice(0, 80));
  await p.screenshot({ path: `${out}/fk-${vp.tag}-1.png` });
  // 登用（応じるまで、何人かに）
  for (let k = 0; k < 6; k++) {
    const t = await p.$('#modal-body [data-act="fk-toyo"]:not([disabled])'); if (!t) break;
    await t.click(); await p.waitForTimeout(250); const msg = await p.$eval('#toast', (e) => e.textContent).catch(() => ''); console.log(vp.tag, '登用:', msg.slice(0, 70));
    if (/家臣に/.test(msg)) break;
  }
  const sui = await p.$('#modal-body [data-act="fk-sui"]:not([disabled])');
  if (!sui) errors.push(vp.tag + ' 直参に推す札がない');
  else { await sui.click(); await p.waitForTimeout(250); console.log(vp.tag, '推挙:', (await p.$eval('#toast', (e) => e.textContent).catch(() => '')).slice(0, 80)); }
  await p.evaluate(() => { const st = window.__sengoku.state; for (const id of st.hero.suishin ?? []) { st.generals[id].lea = 99; st.hero.rel[id] = 80; } }); await p.click('#modal-body [data-act="stab"][data-id="fukushin"]').catch(() => {}); await p.waitForTimeout(250); // 城はどこも城主がいるので、統率の勝る腹心に（腹心は親しさ友70からの直参。第4段）
  const jo = await p.$('#modal-body [data-act="fk-jo"]:not([disabled])');
  if (!jo) errors.push(vp.tag + ' 城主に推す札がない');
  else { await jo.click(); await p.waitForTimeout(250); console.log(vp.tag, '城主に推す:', (await p.$eval('#toast', (e) => e.textContent).catch(() => '')).slice(0, 80)); }
  await p.screenshot({ path: `${out}/fk-${vp.tag}-2.png` });
  const fk = await p.evaluate(() => window.__sengoku.state.hero.suishin?.length ?? 0); console.log(vp.tag, '推した者', fk); if (!fk) errors.push(vp.tag + ' 腹心がいない');
  // 城下へ出て、武将の画面の人材の窓
  await p.click('#modal-close').catch(() => {}); await p.waitForTimeout(150);
  await p.click('#btn-jokaku').catch(() => {}); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('#hero [data-h="pane"][data-id="spots"]')?.click()); await p.waitForTimeout(200);
  const ob = await p.$('#hero [data-h="fk-open"]');
  if (!ob) errors.push(vp.tag + ' 武将の画面に人材の札がない');
  else { await ob.click(); await p.waitForTimeout(300); console.log(vp.tag, '窓:', await p.$eval('#hero .hr-dlg h4', (e) => e.textContent).catch(() => '')); await p.screenshot({ path: `${out}/fk-${vp.tag}-3-hero.png` }); }
  // 上部の「人事」の窓にも登用の札
  await p.click('#hero [data-h="dlg-close"]').catch(() => {}); await p.waitForTimeout(150);
  await p.click('#hero [data-h="cat"][data-id="jinji"]'); await p.waitForTimeout(300);
  const jb = await p.$('#hero .hr-dlg [data-h="fk-open"]');
  if (!jb) errors.push(vp.tag + ' 人事の窓に登用の札がない');
  else { await p.screenshot({ path: `${out}/fk-${vp.tag}-4-jinji.png` }); await jb.click(); await p.waitForTimeout(300); console.log(vp.tag, '人事から:', await p.$eval('#hero .hr-dlg h4', (e) => e.textContent).catch(() => '')); }
  await p.close();
}
console.log('errors', errors); await b.close();
