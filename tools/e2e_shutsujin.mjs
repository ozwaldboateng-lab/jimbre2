// 出陣の窓と自動の進軍: 「軍勢を率いて出陣」で窓が開き、兵の割合・兵糧・副将・目当てを選んで出る。あとは陣中で過ごすだけで、月の終わりごとに自動で進み、着けば攻めかかる
// 使い方: node tools/e2e_shutsujin.mjs <遠い城の攻略の主命を受けた保存JSON（savefar）> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save, out] = process.argv.slice(2);
const json = readFileSync(save, 'utf8');
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); localStorage.setItem('sengoku-herobattle', 'ask'); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, json);
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
const vis = async (sel) => { for (const x of await p.$$(sel)) if (await x.isVisible().catch(() => false)) return x; return null; };
const clear = async () => { for (let k = 0; k < 10; k++) { let hit = false; const rk = await vis('#hero [data-h="ronko"]'); if (rk) { await rk.click().catch(() => {}); await p.waitForTimeout(100); const d = await p.$('#hero [data-h="rk-done"]'); if (d) await d.click().catch(() => {}); hit = true; } for (const sel of ['#story [data-s="ask"]', '#story .st-fx', '#story .hr-say[data-s="next"]', '#hero [data-h="q-pick"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#modal:not([hidden]) .actions button']) { const x = await vis(sel); if (x) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; } };
const battle = async () => { if (await p.$eval('#battle', (e) => e.hidden).catch(() => true)) return false; const auto = await p.$('#bt-auto'); if (auto) await auto.click(); for (let k = 0; k < 240; k++) { await p.waitForTimeout(400); const done = await p.$('#battle [data-act="bt-close"], #bt-result button, #battle .bt-result button'); if (done) { await done.click().catch(() => {}); await p.waitForTimeout(300); } if (await p.$eval('#battle', (e) => e.hidden).catch(() => true)) break; } return true; };
const st = () => p.evaluate(() => { const s = window.__hero, a = s.armies[s.hero.leads], q = s.hero.quest; return { date: `${s.year}/${s.month}`, hex: a?.hex, troops: a?.troops, routed: a?.routed, march: s.hero.march ? `${s.hero.march.why}:${s.hero.march.castle ?? s.hero.march.army}${s.hero.march.stop ? ' 止' : ''}` : '-', staff: a?.staff?.join(','), q: q ? `${q.kind} ${q.done}/${q.need}` : 'なし', castle: q ? s.castles[q.castle].owner : '' }; });
await clear();
await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(100);
const jb = await vis('#hero [data-h="jin-open"]'); if (jb) { await jb.click(); await p.waitForTimeout(200); console.log('出陣の窓:', (await p.$eval('#hero .hr-dlg', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '')).slice(0, 160)); } else errors.push('出陣の窓の札がない');
const lb = await vis('#hero [data-h="lead"]'); if (!lb) { errors.push('出陣の札がない'); }
else {
  await lb.click(); await p.waitForTimeout(200);
  const head = await p.$eval('#hero .hr-dlg h4', (e) => e.textContent).catch(() => ''); console.log('窓:', head);
  if (!head.includes('出陣')) errors.push('出陣の窓が開かない');
  await p.click('#hero [data-h="lo"][data-id="share:0.8"]').catch(() => {}); await p.waitForTimeout(80);
  // 副将に選べる家臣を一人用意
  await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id]; if (!(s.hero.retainers ?? []).length) { const g = Object.values(s.generals).find((x) => x.status === 'ronin'); if (g) { g.clan = me.clan; g.status = 'kashin'; g.liege = me.id; g.loc = s.hero.town; s.hero.retainers = [g.id]; } } });
  await p.click('#hero [data-h="lo"][data-id="food:3"]').catch(() => {}); await p.waitForTimeout(80);
  const dep = await p.$('#hero [data-h="lo"][data-id^="deputy:"]:not([data-id="deputy:"])'); if (dep) { await dep.click(); await p.waitForTimeout(80); }
  console.log('窓（8割・副将）:', await p.$eval('#hero .hr-dlg h4', (e) => e.textContent).catch(() => ''));
  await p.screenshot({ path: `${out}/shutsujin-win.png` });
  await p.click('#hero [data-h="lead-go"]'); await p.waitForTimeout(300);
  console.log('出陣:', (await p.$eval('#hero .hr-say', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '')).slice(0, 200));
  await clear(); const s0 = await st(); console.log('出陣後', JSON.stringify(s0)); if (dep && !s0.staff) errors.push('副将が付かない'); if (!dep) console.log('（副将に選べる者がいない保存）');
  await p.screenshot({ path: `${out}/shutsujin-army.png` });
  // 陣中で過ごすだけ（進む・攻めるは押さない）
  let fought = 0;
  for (let i = 0; i < 30 && fought < 2; i++) {
    await clear(); if (await battle()) { fought++; await clear(); console.log('合戦', fought, JSON.stringify(await st())); continue; }
    const r = await vis('#hero [data-h="rest"]'); if (!r) { console.log('休む札がない'); break; }
    await r.click(); await p.waitForTimeout(400); for (let k = 0; k < 60; k++) { if (await battle()) { fought++; await clear(); console.log('合戦', fought, JSON.stringify(await st())); break; } if (!(await p.$('#hero .hr-busy'))) break; await p.waitForTimeout(300); }
    if (i % 3 === 2) console.log('月', JSON.stringify(await st()));
  }
  if (!fought) errors.push('自動の進軍で合戦にならない');
}
console.log('errors', errors);
await b.close();
