// 奉行は城持ちから（整理 9-3）: 武将の画面の割り当ての評定の窓に「奉行」の段。家臣・与力を奉行に置き、担当を替え、外す。奉行は城主・部隊と兼ねる
// 使い方: node tools/e2e_bugyo.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
for (const vp of [{ width: 1360, height: 820, tag: 'pc' }, { width: 390, height: 844, tag: 'sp' }]) {
  const p = await b.newPage({ viewport: { width: vp.width, height: vp.height } });
  p.on('pageerror', (e) => errors.push(vp.tag + ' ' + e.message));
  await p.addInitScript(() => { try { localStorage.setItem('sengoku-kake', 'off'); } catch { /* */ } });
  await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
  await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
  await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
  await p.click('[data-h="pick"][data-id="shibata_katsuie"]'); await p.waitForTimeout(800);
  for (let n = 0; n < 8; n++) { const fx = await p.$('#story:not([hidden]) .st-fx'); if (fx) { await fx.click().catch(() => {}); await p.waitForTimeout(100); continue; } const sk = await p.$('#story:not([hidden]) [data-s="skip"]'); if (sk) { await sk.click().catch(() => {}); await p.waitForTimeout(150); continue; } break; }
  // 城持ちに: 府中と二つ目の城、家臣を二人（浪人から）
  const setup = await p.evaluate(() => {
    const s = window.__hero, H = s.hero, me = s.generals[H.id], L = s.clans[me.clan].leader;
    const own = s.castles.filter((c) => c.owner === me.clan && c.i !== s.generals[L].loc);
    H.fuchu = own[0].i; H.ryo = [own[1].i]; H.career = H.career ?? { steps: [] }; for (const k of ['ie', 'shiro', 'kuni']) if (!H.career.steps.includes(k)) H.career.steps.push(k);
    const rs = Object.values(s.generals).filter((g) => g.status === 'ronin').sort((a, b) => b.int - a.int).slice(0, 2);
    for (const g of rs) { g.clan = me.clan; g.status = 'kashin'; g.liege = me.id; g.loc = H.fuchu; } H.retainers = [...(H.retainers ?? []), ...rs.map((g) => g.id)];
    return { fuchu: s.castles[H.fuchu].name, ryo: s.castles[H.ryo[0]].name, rs: rs.map((g) => g.name) };
  });
  console.log(vp.tag, '城持ちに:', JSON.stringify(setup));
  await p.evaluate(() => { const bt = document.createElement('button'); bt.dataset.h = 'taba-open'; bt.id = 'x-taba'; document.querySelector('#hero').appendChild(bt); });
  await p.evaluate(() => document.getElementById('x-taba').click()); await p.waitForTimeout(300);
  const sec = await p.$$eval('#hero .hr-dlg h4', (es) => es.map((e) => e.textContent)); console.log(vp.tag, '段:', sec.join(' / '));
  if (!sec.some((x) => x.startsWith('奉行'))) { errors.push(vp.tag + ' 奉行の段がない'); await p.close(); continue; }
  const tap = (sel) => p.evaluate((q) => { const e = document.querySelector(q); if (!e) return false; e.click(); return true; }, sel);
  if (!(await tap('#hero [data-h="bugyo-on"]:not([disabled])'))) { errors.push(vp.tag + ' 奉行に置く札がない'); await p.close(); continue; }
  await p.waitForTimeout(250);
  const st1 = await p.evaluate(() => { const s = window.__hero; return Object.values(s.generals).filter((g) => g.bugyo === '@' + s.hero.id).map((g) => `${g.name}:${g.status}:${g.role ?? 'agri'}`); });
  console.log(vp.tag, '奉行:', st1.join(',')); if (st1.length !== 1) errors.push(vp.tag + ' 奉行に置けていない');
  const hd = await p.$eval('#hero .hr-dlg', (e) => [...e.querySelectorAll('h4')].map((h) => h.textContent).find((x) => x.startsWith('奉行'))); console.log(vp.tag, '見出し:', hd);
  await p.screenshot({ path: `${out}/bugyo-${vp.tag}.png`, fullPage: vp.tag === 'sp' });
  if (!(await tap('#hero [data-h="bugyo-role"]'))) errors.push(vp.tag + ' 担当を替える札がない'); await p.waitForTimeout(200);
  const st2 = await p.evaluate(() => { const s = window.__hero; return Object.values(s.generals).filter((g) => g.bugyo === '@' + s.hero.id).map((g) => g.role); }); console.log(vp.tag, '担当:', st2.join(','));
  if (st2[0] !== 'com') errors.push(vp.tag + ' 担当が替わらない');
  if (!(await tap('#hero [data-h="bugyo-off"]'))) errors.push(vp.tag + ' 外す札がない'); await p.waitForTimeout(200);
  const st3 = await p.evaluate(() => { const s = window.__hero; return Object.values(s.generals).filter((g) => g.bugyo === '@' + s.hero.id).length; }); console.log(vp.tag, '外した後:', st3); if (st3) errors.push(vp.tag + ' 外れない');
  // 領主として大名の画面: 人事の奉行の札は自分の領の奉行
  await p.click('#btn-jinji').catch(() => {}); await p.waitForTimeout(300);
  const tab = await p.$('#modal-body [data-act="stab"][data-id="yaku"]');
  if (!tab) errors.push(vp.tag + ' 人事に奉行の札がない');
  else { await tab.click(); await p.waitForTimeout(300); const h = await p.$eval('#modal-body .hint', (e) => e.textContent).catch(() => ''); console.log(vp.tag, '人事の奉行:', h.slice(0, 90)); if (!h.includes('自分の領の奉行')) errors.push(vp.tag + ' 自分の領の奉行と出ない');
    const on2 = await p.$('#modal-body [data-act="bugyo-on"]:not([disabled])'); if (!on2) errors.push(vp.tag + ' 大名の画面で奉行に置けない'); else { await on2.click(); await p.waitForTimeout(250); const n = await p.evaluate(() => { const s = window.__hero; return Object.values(s.generals).filter((g) => g.bugyo === '@' + s.hero.id).length; }); console.log(vp.tag, '大名の画面で置いた奉行:', n); if (n !== 1) errors.push(vp.tag + ' 大名の画面の奉行が領に付かない'); }
    await p.screenshot({ path: `${out}/bugyo-${vp.tag}-jinji.png` }); }
  await p.close();
}
await b.close();
console.log('errors', errors);
