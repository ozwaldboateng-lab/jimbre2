// 寄親から命を受ける（足軽組頭・足軽大将）: 主君に登城しても評定には出られず寄親へ回される。寄親の窓の「命を仰ぐ」で候補が出て選べる（月に一度）。
// 果たした主命は寄親に「首尾を報告する」（功績・褒美はそのまま、主君の覚えは半分、寄親との親しさ+5）。寄親がよその城にいれば使い・文で
// 使い方: node tools/e2e_yorimei.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
await p.click('[data-h="pick"][data-id="kinoshita_tokichiro"]'); await p.waitForTimeout(800);
const say = () => p.$eval('#hero .hr-say', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
const closeAll = async () => { for (let k = 0; k < 8; k++) { let hit = false; for (const sel of ['#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero [data-h="pupil-no"]', '#story [data-s="next"]', '#story .st-fx', '#hero [data-h="dlg-close"]']) { const x = await p.$(sel); if (x && await x.isVisible().catch(() => false)) { await x.click().catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; } };
const st = () => p.evaluate(() => { const s = window.__hero, y = s.hero.yorioya; return { q: s.hero.quest ? `${s.hero.quest.kind} ${s.hero.quest.done}/${s.hero.quest.need}` : 'なし', rel: y ? s.hero.rel[y] ?? 0 : null, merit: s.generals[s.hero.id].merit, favor: s.hero.favor, gold: s.hero.gold, jun: s.hero.jun }; });
const openYori = async () => { await closeAll(); await p.click('#hero [data-h="pane"][data-id="yashiki"]').catch(() => {}); await p.waitForTimeout(150); const y = await p.evaluate(() => window.__hero.hero.yorioya); await p.click(`#hero [data-h="meet"][data-id="${y}"]`); await p.waitForTimeout(150); };
await closeAll();
// 足軽大将にして、同じ城下の侍大将を寄親に
const y = await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id]; me.rank = 2; s.hero.quest = null; s.hero.gold = 3000;
  const g = Object.values(s.generals).find((x) => x.clan === me.clan && x.rank <= 1 && x.id !== s.clans[me.clan].leader && x.loc === s.hero.town && x.status === 'free');
  s.hero.yorioya = g.id; s.hero.yoriRank = g.rank; s.hero.rel[g.id] = 20; s.hero.jun = 0; return g.name; });
console.log('寄親', y);
// 1. 主君に登城 → 寄親へ回される
await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(100);
const tj = await p.$('#hero [data-h="spot"][data-id="tojo"]');
if (tj) { await tj.click(); await p.waitForTimeout(300); const t = await say(); console.log('登城:', t.slice(0, 120)); if (!t.includes('寄親')) errors.push('登城で寄親へ回されない'); if (await p.$('#hero [data-h="q-pick"]')) errors.push('登城で評定の候補が出る'); }
const band = await p.$eval('#hero .hr-quests, #hero .hr-quest:last-child', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''); console.log('帯:', band.slice(0, 120));
// 2. 寄親の窓で命を仰ぐ → 候補 → 選ぶ
await openYori(); await p.screenshot({ path: `${out}/yorimei-1.png` });
await p.click('#hero [data-h="yori-mei"]'); await p.waitForTimeout(300);
const cands = await p.$$eval('#hero [data-h="q-pick"]', (es) => es.map((e) => e.textContent.replace(/\s+/g, ' ').slice(0, 30))); console.log('候補:', cands.join(' / '));
await p.screenshot({ path: `${out}/yorimei-2.png` });
if (!cands.length) errors.push('寄親から候補が出ない');
else { await p.click('#hero [data-h="q-pick"]'); await p.waitForTimeout(250); console.log('受けた:', (await say()).slice(0, 100), JSON.stringify(await st())); }
// 3. 果たした形にして、寄親に報告
const s0 = await st();
await p.evaluate(() => { const q = window.__hero.hero.quest; if (q) { q.done = q.need; q.ok = true; } });
await openYori();
const rb = await p.$eval('#hero [data-h="yori-mei"]', (e) => e.textContent).catch(() => ''); console.log('札:', rb);
await p.click('#hero [data-h="yori-mei"]'); await p.waitForTimeout(300);
const s1 = await st(); console.log('報告:', (await say()).slice(0, 140), JSON.stringify(s1));
if (s1.q !== 'なし') errors.push('報告しても主命が残る');
if (!(s1.rel > s0.rel)) errors.push('寄親との親しさが上がらない');
// 4. 寄親がよその城にいる時: 次の月、使いを出して命を仰ぐ
await p.evaluate(() => { const s = window.__hero, g = s.generals[s.hero.yorioya]; g.loc = s.hero.town === 2 ? 3 : 2; s.turn++; s.hero.jun = 0; });
await openYori();
const ab = await p.$eval('#hero [data-h="yori-mei"]', (e) => e.textContent).catch(() => ''); console.log('よそ:', ab);
if (!ab.includes('使い')) errors.push('よそにいる寄親に使いを出す札がない');
await p.click('#hero [data-h="yori-mei"]').catch(() => {}); await p.waitForTimeout(300);
const c2 = await p.$$eval('#hero [data-h="q-pick"]', (es) => es.length); console.log('使いの返書:', (await say()).slice(0, 100), '候補', c2);
if (!c2) errors.push('使いで候補が出ない');
await p.screenshot({ path: `${out}/yorimei-3.png` });
console.log('errors', errors);
await b.close();
