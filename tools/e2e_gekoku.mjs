// 下剋上（第13段）: 方面軍団長が重臣の支持を集めると「重臣たちの訴え」が出て、受ければ押込の舌戦。成れば当主として大名の画面へ、しくじれば疑われる
// 使い方: node tools/e2e_gekoku.mjs <画像の出力先>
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
const setup = await p.evaluate(() => {
  const s = window.__sengoku.state, H = s.hero;
  (H.career ??= { steps: [] }); for (const k of ['ie', 'shiro', 'kuni']) if (!H.career.steps.includes(k)) H.career.steps.push(k);
  s.generals[H.id].rank = 0; window.__sengoku.homen();
  for (const [i, x] of s.castles.filter((x) => x.owner === 'imagawa').slice(0, 2).entries()) { x.owner = 'oda'; x.governor = ['niwa_nagahide', 'ikeda_tsuneoki'][i]; }
  return H.mode;
});
console.log('方面', setup);
if (!(await heroOn())) { await p.click('#btn-jokaku'); await p.waitForTimeout(600); }
const idle = () => p.waitForFunction(() => !document.querySelector('#hero .hr-busy'), null, { timeout: 120000 }).catch(() => {});
const ok = async () => { for (let k = 0; k < 6; k++) { await skip(); let hit = false; for (const sel of ['#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero .hr-dclose']) { const x = await p.$(sel); if (x && await x.isVisible()) { await x.click().catch(() => {}); await p.waitForTimeout(150); hit = true; } } if (!hit) break; } };
await idle(); await ok();
// 機運の一行（方面の欄）
await p.click('#hero [data-h="pane"][data-id="homen"]').catch(() => {}); await p.waitForTimeout(200);
const line0 = await p.$eval('#hero .hr-pane', (e) => (e.textContent.match(/下剋上[^。]*/) ?? [''])[0]).catch(() => ''); console.log('機運', line0);
if (!line0.includes('下剋上の機運')) errors.push('方面の欄に下剋上の機運が出ない');
// 支持を集めた形にして、月を送る（重臣たちが訴え出る）
await p.evaluate(() => { const s = window.__hero; for (const g of Object.values(s.generals)) if (g.clan === 'oda' && g.id !== s.hero.id) s.hero.rel[g.id] = 80; s.hero.fame = 90; s.generals[s.hero.id].merit = 900; s.hero.favor = 50; });
await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(150);
for (let k = 0; k < 8 && !(await p.evaluate(() => !!window.__hero?.hero?.gekoku)); k++) { const r = await p.$('#hero [data-h="rest"]'); if (!r) { await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(150); continue; } await r.click(); await idle(); await p.waitForTimeout(300); if (await p.$('#hero [data-h="geko-do"]')) break; await ok(); }
let dlgTxt = await p.$eval('#hero .hr-dlg', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
if (!dlgTxt.includes('重臣たちの訴え')) { const b2 = await p.$('#hero [data-h="geko-open"]'); if (b2) { await b2.click(); await p.waitForTimeout(200); dlgTxt = await p.$eval('#hero .hr-dlg', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''); } }
console.log('訴えの窓', dlgTxt.slice(0, 220));
if (!dlgTxt.includes('重臣たちの訴え')) errors.push('重臣たちの訴えの窓が出ない');
await p.screenshot({ path: `${out}/geko-1.png` });
// 受ける → 押込の舌戦
const go = await p.$('#hero [data-h="geko-do"]');
if (go) { await go.click(); await p.waitForTimeout(400); for (let k = 0; k < 60; k++) { await skip(); await p.waitForTimeout(300); if (!(await p.$('#story:not([hidden])'))) break; } }
await p.waitForTimeout(800); await skip();
const res = await p.evaluate(() => { const hs = window.__hero, ds = window.__sengoku?.state, s = hs?.hero ? hs : ds; const id = 'shibata_katsuie'; const me = (ds ?? s).generals[id]; return { hero: !document.getElementById('hero')?.hidden, leader: (ds ?? s).clans[me.clan]?.leader === id, utagai: s?.hero?.utagai ?? 0, gekoku: !!s?.hero?.gekoku, old: (ds ?? s).generals.oda_nobunaga?.inkyo ?? null, text: document.querySelector('#hero .hr-text')?.textContent ?? '' }; });
console.log('押込のあと', JSON.stringify(res).slice(0, 300));
if (res.gekoku) errors.push('押込のあとも訴えが残る');
if (res.leader && res.hero) errors.push('当主になったのに武将の画面のまま');
if (!res.leader && res.utagai < 35) errors.push('しくじったのに疑いが積もらない');
await p.screenshot({ path: `${out}/geko-2.png` });
console.log('errors', errors); await b.close(); process.exit(errors.length ? 1 : 0);
