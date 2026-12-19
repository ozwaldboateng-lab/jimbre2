// 侍大将の攻略の主命を、受けてから報告まで通す: 軍勢を率いて出陣 → 攻略の城へ進んで攻める（合戦は任せる）→ 城が落ちる → 「軍勢を解いて報告へ」
// → 旅で主君の城へ → 登城して報告（褒美・功績）。果たしたあとに「○○へ進む」が出ない（よその城へ攻めかからない）ことも確かめる
// 使い方: node tools/e2e_kouryaku.mjs <攻略の主命を受けた侍大将の保存JSON> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save, out] = process.argv.slice(2);
const json = readFileSync(save, 'utf8');
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, json);
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
const st = () => p.evaluate(() => { const s = window.__hero, q = s.hero.quest; return { date: `${s.year}/${s.month}`, q: q ? `${q.kind} ${q.done}/${q.need}${q.ok ? ' ok' : ''}` : 'なし', leads: s.hero.leads !== undefined, town: s.castles[s.hero.town].name, merit: s.generals[s.hero.id].merit, gold: s.hero.gold, castle: q ? `${s.castles[q.castle].name}:${s.castles[q.castle].owner}` : '' }; });
const say = () => p.$eval('#hero .hr-text', (e) => e.textContent).catch(() => '');
const ronko = async () => { const r = await p.$('#hero [data-h="ronko"]'); if (!r || !(await r.isVisible().catch(() => false))) return false; if (!(await r.click({ timeout: 1500 }).then(() => true).catch(() => false))) return false; await p.waitForTimeout(150); for (let k = 0; k < 8; k++) { const x = await p.$('#hero [data-h="rk-plus"]:not([disabled])'); if (!x) break; await x.click(); await p.waitForTimeout(40); } const d = await p.$('#hero [data-h="rk-done"]'); if (d) { await d.click(); await p.waitForTimeout(200); } return true; }; // 論功行賞（手柄を配る）を済ませる
const clear = async () => { for (let k = 0; k < 10; k++) { if (await ronko()) continue; let hit = false; for (const sel of ['#hero [data-h="q-pick"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#story [data-s="ask"]', '#story .st-fx', '#story .hr-say button[data-s="next"]', '#story [data-s="ban-auto"]', '#story [data-s="next"]', '#story [data-s="skip"]', '#modal:not([hidden]) .actions button']) { const x = await p.$(sel); if (x && await x.isVisible().catch(() => false)) { await x.click().catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; } };
const battle = async () => { if (await p.$eval('#battle', (e) => e.hidden).catch(() => true)) return false; const auto = await p.$('#bt-auto'); if (auto) await auto.click(); for (let k = 0; k < 240; k++) { await p.waitForTimeout(400); const done = await p.$('#battle [data-act="bt-close"], #bt-result button, #battle .bt-result button'); if (done) { await done.click().catch(() => {}); await p.waitForTimeout(300); } if (await p.$eval('#battle', (e) => e.hidden).catch(() => true)) break; } await p.waitForTimeout(400); return true; };
const rest = async () => { const r = await p.$('#hero [data-h="rest"]'); if (!r) return false; await r.click(); for (let k = 0; k < 60; k++) { await p.waitForTimeout(400); if (await battle()) break; if (!(await p.$('#hero .hr-busy'))) break; } await battle(); await clear(); return true; };
await clear();
await p.click('#hero [data-h="jin-open"]').catch(() => {}); await p.waitForTimeout(150); await p.click('#hero [data-h="lead"]'); await p.waitForTimeout(150); { const dh = await p.$eval('#hero .hr-dlg', (e) => e.textContent.replace(/\s+/g, ' ').slice(0, 160)).catch(() => ''); console.log('出陣の窓', dh); if (!/主君の加勢|出払って/.test(dh)) errors.push('出陣の窓に主君の加勢の知らせがない'); } await p.click('#hero [data-h="lead-go"]').catch(() => {}); /* 出陣の窓 */ await p.waitForTimeout(300); await clear();
console.log('出陣', JSON.stringify(await st()));
// 率いる軍勢で足軽を雇う（第17段の続き）
{ await clear(); const ab = await p.$('#hero [data-h="lead-ashi"]'); const at = ab ? await ab.evaluate((e) => ({ dis: e.disabled, t: e.textContent })) : null; console.log('足軽の札', JSON.stringify(at));
  if (!ab) errors.push('率いる軍勢に「足軽を雇う」がない');
  else if (!at.dis) { const t0 = await p.evaluate(() => window.__hero.armies[window.__hero.hero.leads]?.troops); await ab.click(); await p.waitForTimeout(300); const t1 = await p.evaluate(() => window.__hero.armies[window.__hero.hero.leads]?.troops); console.log('足軽を雇った', t0, '→', t1, (await say()).slice(0, 60)); if (!(t1 > t0)) errors.push('足軽を雇っても兵が増えない'); await clear(); }
  if (!(await p.$('#hero [data-h="lead-wari"]'))) errors.push('率いる軍勢に「城兵を割いて加える」がない'); }
let done = false, battles = 0;
for (let i = 0; i < 40 && !done; i++) {
  await clear(); if (await battle()) { battles++; await clear(); }
  done = (await st()).q.startsWith('kouryaku 1/1');
  if (done) break;
  const adv = await p.$('#hero [data-h="advance"]');
  if (adv) { await adv.click(); await p.waitForTimeout(250); if (!/動けない|近づけない|崩れ/.test(await say())) continue; }
  const rt = await p.$('#hero [data-h="retreat"]'); if (rt) { await rt.click(); await p.waitForTimeout(250); }
  await rest();
}
const s1 = await st(); console.log('攻略', done ? '果たした' : '果たせず', `合戦${battles}`, JSON.stringify(s1));
if (!done) errors.push('攻略の主命を果たせない');
await p.screenshot({ path: `${out}/kouryaku-done.png` });
if (done) {
  if (await p.$('#hero [data-h="advance"]')) errors.push('果たしたあとも「進む」が出る');
  const db = await p.$('#hero [data-h="disband"]'); if (!db) errors.push('軍勢を解く札がない');
  else { await db.click(); await p.waitForTimeout(300); console.log('解く:', (await say()).slice(0, 90)); await clear(); }
  // 旅で主君の城へ
  const lordTown = await p.evaluate(() => { const s = window.__hero, L = s.generals[s.clans[s.generals[s.hero.id].clan].leader]; return s.castles[L.loc].hex; });
  for (let i = 0; i < 20 && !(await p.$('#hero [data-h="spot"][data-id="tojo"]')); i++) {
    await clear();
    const go = await p.$('#hero [data-h="goon"]');
    if (go) { await go.click(); await p.waitForTimeout(300); continue; }
    await p.click('#hero [data-h="pane"][data-id="tabi"]').catch(() => {}); await p.waitForTimeout(150);
    const g = await p.$(`#hero [data-h="goto"][data-id="${lordTown}"]`); if (g) { await g.click(); await p.waitForTimeout(300); continue; }
    await rest();
  }
  console.log('主君の城下', JSON.stringify(await st()));
  const tj = await p.$('#hero [data-h="spot"][data-id="tojo"]');
  if (!tj) errors.push('主君の城へ着けない');
  else {
    const m0 = (await st()).merit; await tj.click(); await p.waitForTimeout(400);
    const r = await p.$('#hero [data-h="report"], #hero [data-h="q-report"]'); if (r) { await r.click(); await p.waitForTimeout(400); }
    const t = await say(); await clear(); const s2 = await st();
    console.log('登城:', t.slice(0, 120), '| 功績', m0, '→', s2.merit, '| 主命', s2.q);
    if (s2.q !== 'なし' && s2.q.startsWith('kouryaku')) errors.push('報告しても主命が残る');
  }
}
await p.screenshot({ path: `${out}/kouryaku-report.png` });
console.log('errors', errors);
await b.close();
