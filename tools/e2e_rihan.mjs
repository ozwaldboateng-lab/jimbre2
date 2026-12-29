// 離反工作: 大名の画面（軍事 › 調略）で敵の武将に工作を命じ、月を越すと進む。熟した相手には寝返りを持ちかけられる（城主なら城ごと）。目付を置ける
// 使い方: node tools/e2e_rihan.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2];
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push('pageerror ' + e.message));
await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.click('[data-act="pick-clan"][data-id="oda"]');
await p.click('[data-act="start"]'); await p.waitForTimeout(400);
for (let k = 0; k < 5; k++) { const c = await p.$('#modal:not([hidden]) .actions button'); if (!c) break; await c.click().catch(() => {}); await p.waitForTimeout(150); }
await p.evaluate(() => window.__sengoku.state.clans.oda.gold = 20000);
// 軍事 › 調略
await p.evaluate(() => window.__sengoku.openMenu ? window.__sengoku.openMenu('gunji', 'rihan') : null);
if (!(await p.$('#modal-body [data-act="stab"][data-id="rihan"]'))) { await p.click('#btn-gunji').catch(() => {}); await p.waitForTimeout(300); }
await p.click('#modal-body [data-act="stab"][data-id="rihan"]'); await p.waitForTimeout(300);
const head = await p.$eval('#modal-body h3', (e) => e.textContent).catch(() => ''); console.log('見出し:', head);
if (!/離反工作/.test(head)) errors.push('調略の札が開かない');
const rows = await p.$$eval('#modal-body table tbody tr', (es) => es.slice(0, 4).map((e) => e.textContent.replace(/\s+/g, ' ').slice(0, 110))); console.log('的:', rows.join(' ／ '));
await p.screenshot({ path: `${out}/rihan-tab.png` });
const set = await p.$('#modal-body [data-act="rh-set"]');
if (!set) errors.push('工作を命じる札がない');
else {
  const tid = (await set.getAttribute('data-id')).split(':')[0];
  await set.click(); await p.waitForTimeout(300);
  console.log('命じた:', await p.$eval('#toast', (e) => e.textContent).catch(() => ''));
  const w = await p.evaluate((tid) => { const s = window.__sengoku.state; const g = Object.values(s.generals).find((x) => x.rihanW?.target === tid); return g ? `${g.name}→${s.generals[tid].name}（${g.rihanW.how}）` : null; }, tid);
  console.log('担い手:', w); if (!w) errors.push('担い手が決まらない');
  // 目付
  const mo = await p.$$eval('#sel-metsuke option', (es) => es.map((e) => e.value).filter(Boolean)); if (mo[0]) { await p.selectOption('#sel-metsuke', mo[0]); await p.waitForTimeout(200); console.log('目付:', await p.evaluate(() => JSON.stringify(window.__sengoku.state.metsuke))); }
  // 熟した相手を作って持ちかける（城主なら城ごと寝返る）
  const rip = await p.evaluate((tid) => { const s = window.__sengoku.state, t = s.generals[tid]; t.on = 10; t.yoshimi = { oda: 90 }; return { name: t.name, status: t.status, castle: s.castles.find((c) => c.governor === t.id)?.name ?? null }; }, tid);
  await p.click('#modal-body [data-act="stab"][data-id="rihan"]'); await p.waitForTimeout(300);
  const tb = await p.$(`#modal-body [data-act="rh-tempt"][data-id="${tid}"]`); console.log('持ちかける札:', tb ? await tb.textContent() : 'なし', JSON.stringify(rip));
  if (!tb) errors.push('熟した相手に持ちかける札がない');
  else { await tb.click(); await p.waitForTimeout(300); const t = await p.$eval('#toast', (e) => e.textContent).catch(() => ''); console.log('持ちかけた:', t); const after = await p.evaluate((tid) => { const s = window.__sengoku.state, t = s.generals[tid]; return { clan: t.clan, status: t.status, pledge: t.pledge ?? null }; }, tid); console.log('その後:', JSON.stringify(after)); }
}
await p.click('#modal-close').catch(() => {}); await p.waitForTimeout(150);
// 月を越して、担い手の工作が進む（記録に出る）
await p.evaluate(() => { const s = window.__sengoku.state; const t = Object.values(s.generals).find((g) => g.clan && g.clan !== 'oda' && g.status === 'governor' && !g.kin); const w = Object.values(s.generals).filter((g) => g.clan === 'oda' && g.status === 'free').sort((a, b) => b.int - a.int)[0]; if (t && w) w.rihanW = { target: t.id, how: 'ryugen', clan: 'oda', since: s.turn - 1 }; });
await p.click('#btn-end'); await p.waitForTimeout(800);
// 月の処理の途中で他家の使者（同盟・従属の申し入れなど）が来れば断って進める（AIの申し入れは運しだいで来る）
for (const t0 = Date.now(); Date.now() - t0 < 180000;) {
  const no = await p.$('#modal:not([hidden]) [data-act="ask-no"]'); if (no) { await no.click().catch(() => {}); await p.waitForTimeout(300); continue; }
  if (await p.evaluate(() => window.__sengoku.state.turn > 1 && !document.getElementById('btn-end')?.hasAttribute('disabled'))) break;
  await p.waitForTimeout(500);
}
const logs = await p.evaluate(() => window.__sengoku.state.log.filter((l) => /流言|贈り物|旧縁/.test(l.text)).slice(-3).map((l) => l.text));
console.log('月の工作:', logs.join(' ／ ').slice(0, 300)); if (!logs.length) errors.push('月を越しても工作が進まない');
console.log('errors', errors);
await b.close();
