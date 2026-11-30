// 合戦の前の調略: 信長（知略90・2回）で今川と野戦。配置の時に「調略」で敵の武将の隊を選ぶと、内通（3手目に寝返る）・日和見・不首尾のどれかになり、残り回数が減る
// 使い方: node tools/e2e_cho_tac.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
const errors = [];
p.on('pageerror', (e) => errors.push('pageerror ' + e.message));
await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.click('[data-act="pick-clan"][data-id="oda"]');
await p.click('[data-act="start"]'); await p.waitForTimeout(300);
await p.evaluate(() => { const s = window.__sengoku.state; const a = Object.values(s.armies).find((x) => x.clan === 'oda' && x.main === 'oda_nobunaga'); const e = Object.values(s.armies).find((x) => x.clan === 'imagawa'); a.troops = 8000; e.troops = 7000; e.hex = 304; window.__sengoku.battle(a.id, e.id); });
await p.waitForTimeout(500);
const left0 = await p.evaluate(() => JSON.stringify(window.__sengoku_bt.t.choLeft)); console.log('調略の残り', left0);
const cb = await p.$('[data-bact="cho"]'); if (!cb) errors.push('調略の札がない');
else {
  console.log('札:', await cb.textContent());
  await cb.click(); await p.waitForTimeout(200);
  const rows = await p.$$eval('[data-bact="cho-do"]', (es) => es.map((e) => e.textContent)); console.log('的:', rows.join(' ／ '));
  await p.screenshot({ path: `${out}/cho-list.png` });
  if (!rows.length) errors.push('調略の的が出ない');
  else {
    await p.click('[data-bact="cho-do"]'); await p.waitForTimeout(250);
    const r = await p.evaluate(() => { const t = window.__sengoku_bt.t; return { log: t.log.slice(-1)[0], left: t.choLeft, cho: t.units.filter((u) => u.cho).map((u) => `${u.name}:${u.cho}`) }; });
    console.log('首尾:', r.log, '| 残り', JSON.stringify(r.left), '|', r.cho.join(' '));
    if (!/調略/.test(r.log ?? '')) errors.push('調略の記録がない');
    if (r.left.A !== JSON.parse(left0).A - 1) errors.push('残りが減らない');
  }
}
const db = await p.$('[data-bact="deploy-done"]'); if (db) { await db.click(); await p.waitForTimeout(500); }
// 寝返りの約束を一つ確かめる: 敵の武将の隊を内通にして、任せて決着 → 寝返った武将はこちらに仕える
const g = await p.evaluate(() => { const t = window.__sengoku_bt.t; let u = t.units.find((x) => x.cho === 'turn'); if (!u) { u = t.units.find((x) => x.side === 'D' && x.general && !x.hq && !x.out && x.role !== 'gun'); if (u) { u.cho = 'turn'; u.choSide = 'A'; } } return u ? u.general : null; });
console.log('内通の武将', g);
await p.click('#bt-auto').catch(() => {}); await p.waitForTimeout(500);
for (let k = 0; k < 60 && !(await p.evaluate(() => !!window.__sengoku_bt?.t?.over)); k++) await p.waitForTimeout(500);
console.log('合戦の記録:', await p.evaluate(() => window.__sengoku_bt.t.log.filter((l) => /寝返|調略/.test(l)).join(' ／ ')));
for (let k = 0; k < 6; k++) { const l = await p.$('[data-bact="leave"]'); if (l) { await l.click(); await p.waitForTimeout(400); break; } const c = await p.$('#modal:not([hidden]) .actions button'); if (c) { await c.click(); await p.waitForTimeout(300); } else await p.waitForTimeout(300); }
const after = await p.evaluate((g) => { const s = window.__sengoku.state, x = s.generals[g]; return x ? { clan: x.clan, status: x.status, loc: s.castles[x.loc]?.name, former: x.formerClan, turned: window.__sengoku_bt?.t?.units?.some((u) => u.turned) } : null; }, g);
console.log('合戦の後', JSON.stringify(after));
if (after && after.turned && after.clan !== 'oda') errors.push('寝返った武将が織田家に仕えない');

console.log('errors', errors);
await b.close();
