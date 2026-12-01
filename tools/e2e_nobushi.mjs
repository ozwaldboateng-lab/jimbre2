// 野盗退治・野武士退治: 仕官した後（主家の城下）でも野盗退治ができ、残り火30以上の城下では野武士退治が出る。盤で勝てば残り火−20・治安+5（仕官した後は功績・覚え）
// 仕官した後は寄子（同じ城下の、役目のない者）も連れて行く
// 使い方: node tools/e2e_nobushi.mjs <侍大将の保存JSON> <浪人の保存JSON> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [served, ronin, out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
for (const [tag, save] of [['仕官', served], ['浪人', ronin]]) {
  const json = readFileSync(save, 'utf8');
  const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
  p.on('pageerror', (e) => errors.push(tag + ' ' + e.message));
  await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, json);
  await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
  await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
  const vis = async (sel) => { for (const x of await p.$$(sel)) if (await x.isVisible().catch(() => false)) return x; return null; };
  const SEL = ['#story [data-s="ask"]', '#story .st-fx', '#story .hr-say[data-s="next"]', '#hero [data-h="q-pick"]', '#hero [data-h="visit-ans"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero [data-h="pupil-no"]', '#hero [data-h="dlg-close"]'];
  for (let k = 0; k < 10; k++) { let hit = false; for (const sel of SEL) { const x = await vis(sel); if (x) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; }
  // 城下の治安を下げ、残り火を60に。仕官なら家臣を二人
  const info = await p.evaluate((tag) => { const s = window.__hero, H = s.hero, me = s.generals[H.id], c = s.castles[H.town];
    c.chian = 40; c.ember = tag === '仕官' ? 35 : 60; H.jun = 0; H.quest = null;
    if (tag === '仕官') { const rs = Object.values(s.generals).filter((g) => g.status === 'ronin').slice(0, 2); for (const g of rs) { g.clan = me.clan; g.status = 'kashin'; g.liege = me.id; g.loc = H.town; } H.retainers = rs.map((g) => g.id); const yk = Object.values(s.generals).filter((g) => g.clan === me.clan && g.rank >= 2 && g.id !== me.id && !g.liege && !['dead', 'captive', 'young'].includes(g.status)).slice(0, 2); for (const g of yk) { g.loc = H.town; g.status = 'free'; g.army = null; g.sick = 0; } H.yoriko = yk.map((g) => g.id); H.taba = undefined; }
    return { town: c.name, owner: c.owner, clan: me.clan }; }, tag);
  console.log(tag, '城下', JSON.stringify(info));
  await p.evaluate(() => document.querySelector('#hero [data-h="pane"][data-id="spots"]')?.click()); await p.waitForTimeout(200);
  const nz = await p.$('#hero [data-h="nozoku"]'), nb = await p.$('#hero [data-h="nobushi"]');
  console.log(tag, '野盗退治の札', !!nz, '| 野武士退治の札', nb ? (await nb.textContent()).slice(0, 90) : 'なし');
  if (!nz) errors.push(tag + ' 野盗退治の札がない');
  if (!nb) { errors.push(tag + ' 野武士退治の札がない'); await p.close(); continue; }
  const before = await p.evaluate(() => { const s = window.__hero, c = s.castles[s.hero.town]; return { ember: c.ember, chian: c.chian, merit: s.generals[s.hero.id].merit, gold: s.hero.gold }; });
  await nb.click(); await p.waitForTimeout(600);
  const head = await p.$eval('#ban .ban-head', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''); console.log(tag, '盤:', head.slice(0, 60));
  if (!/野武士退治/.test(head)) errors.push(tag + ' 野武士の盤が開かない');
  const foes = await p.evaluate(() => window.__ban.b.pieces.filter((q) => q.side === 'foe').map((q) => q.name).join('・')); console.log(tag, '敵:', foes);
  await p.screenshot({ path: `${out}/nobushi-${tag}.png` });
  if (tag === '仕官') { const yk = await p.evaluate(() => { const s = window.__hero; return (s.hero.yoriko ?? []).map((id) => s.generals[id].name); }); const inb = yk.filter((n) => foes !== null && n); const mine = await p.evaluate(() => window.__ban.b.pieces.filter((q) => q.side === 'me').map((q) => q.name)); console.log(tag, '味方:', mine.join('・'), '| 寄子', yk.join('・')); if (!yk.every((n) => mine.includes(n))) errors.push(tag + ' 寄子が盤に出ない'); }
  await p.click('#ban [data-b="auto"]'); await p.waitForTimeout(500);
  console.log(tag, '首尾:', await p.$eval('#ban .ban-over', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''));
  await p.click('#ban [data-b="close"]'); await p.waitForTimeout(600);
  const say = await p.$eval('#hero .hr-say', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''); console.log(tag, '結果:', say.slice(0, 160));
  const after = await p.evaluate(() => { const s = window.__hero, c = s.castles[s.hero.town]; return { ember: c.ember, chian: c.chian, merit: s.generals[s.hero.id].merit, gold: s.hero.gold }; });
  console.log(tag, '前', JSON.stringify(before), '→ 後', JSON.stringify(after));
  if (/討ち払った/.test(say) && after.ember !== before.ember - 20) errors.push(tag + ' 勝っても残り火が20下がらない');
  if (/討ち払えなかった/.test(say) && after.ember !== before.ember + 5) errors.push(tag + ' 負けても残り火が上がらない');
  await p.close();
}
console.log('errors', errors);
await b.close();
