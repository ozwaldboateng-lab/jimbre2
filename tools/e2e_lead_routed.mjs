// 遠い攻略の城へ進み、負けて崩れたら自家の城へ引き上げて立て直し、また攻めかかるまで（旬ごとの様子を出す）
// 使い方: node tools/e2e_lead_routed.mjs <攻略の主命を受けた侍大将以上の保存JSON>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire('/home/user/jimbre2/tools/x.mjs');
const { chromium } = require('playwright');
const json = readFileSync(process.argv[2], 'utf8');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); localStorage.setItem('sengoku-herobattle', 'ask'); if (!sessionStorage.getItem('seeded')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('seeded', '1'); } }, json);
await p.goto('file:///home/user/jimbre2/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
const st = () => p.evaluate(() => { const s = window.__hero, a = s.armies[s.hero.leads]; return { routed: a?.routed, morale: a?.morale?.toFixed(2), date: `${s.year}/${s.month} jun${s.hero.jun}`, leads: s.hero.leads, hex: a?.hex, mp: a?.mp, order: s.hero.order, field: s.hero.field, town: s.hero.town, q: JSON.stringify(s.hero.quest) }; });
const say = () => p.$eval('#hero .hr-text', (e) => e.textContent).catch(() => '');
const clear = async () => { for (let k = 0; k < 8; k++) { let hit = false; for (const sel of ['#hero [data-h="q-pick"]', '#hero [data-h="q-accept"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#story [data-s="ask"]', '#story .st-fx', '#story .hr-say button[data-s="next"]', '#modal:not([hidden]) .actions button']) { const x = await p.$(sel); if (x && await x.isVisible().catch(() => false)) { await x.click().catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; } };
await p.click('#hero [data-h="jin-open"]').catch(() => {}); await p.waitForTimeout(150); await p.click('#hero [data-h="lead"]'); await p.waitForTimeout(150); await p.click('#hero [data-h="lead-go"]').catch(() => {}); /* 出陣の窓 */ await p.waitForTimeout(300); await clear();
console.log('lead', JSON.stringify(await st()));
for (let i = 0; i < 34; i++) {
  await clear();
  if (!(await p.$eval('#battle', (e) => e.hidden).catch(() => true))) { console.log('BATTLE', await p.$eval('#bt-sub', (e) => e.textContent).catch(() => '')); const auto = await p.$('#bt-auto'); if (auto) await auto.click(); for (let k = 0; k < 240; k++) { await p.waitForTimeout(500); const done = await p.$('#battle [data-act="bt-close"], #bt-result button, #battle .bt-result button'); if (done) { await done.click().catch(() => {}); await p.waitForTimeout(300); } if (await p.$eval('#battle', (e) => e.hidden).catch(() => true)) break; } await p.waitForTimeout(500); await clear(); console.log('after battle', (await say()).slice(0, 120), JSON.stringify(await st()), 'castle', await p.evaluate(() => { const s = window.__hero, c = s.castles[s.hero.quest?.castle ?? 5]; return c.owner + ' gar' + c.garrison; })); continue; }
  const rt = await p.$('#hero [data-h="retreat"]'); if (rt) { const tx = (await rt.textContent()).slice(0, 16); await rt.click(); await p.waitForTimeout(300); console.log(i, 'RETREAT', tx, '|', (await say()).slice(0, 60), JSON.stringify(await st())); if (!/動けない|退けない/.test(await say())) continue; }
  const adv = await p.$('#hero [data-h="advance"]');
  if (adv) { const tx = (await adv.textContent()).slice(0, 14); await adv.click(); await p.waitForTimeout(300); console.log(i, 'adv', tx, '|', (await say()).slice(0, 50), JSON.stringify(await st())); if (!/動けない|近づけない/.test(await say())) continue; }
  else console.log(i, 'no advance; buttons', (await p.$$eval('#hero .hr-pane .hr-spot b, #hero [data-h]', (es) => es.map((e) => e.dataset.h).filter(Boolean))).slice(0, 30).join(','));
  const r = await p.$('#hero [data-h="rest"]');
  if (!r) { console.log('no rest'); break; }
  await r.click(); for (let k = 0; k < 60; k++) { await p.waitForTimeout(500); if (!(await p.$('#hero .hr-busy'))) break; }
  await clear(); console.log(i, 'rest', (await say()).slice(0, 80), JSON.stringify(await st()));
}
await b.close();
