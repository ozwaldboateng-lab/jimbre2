// 自領の役目（整理 2）: 評定を開く手間はなく、割り振りの窓の「自領の役目」の段で、家臣に役目を申し付ける（押すたびに替わる。どこからでも。役目の城は、自分の城にいなければ府中）
// 使い方: node tools/e2e_myhyojo.mjs <画像の出力先>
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
  const setup = await p.evaluate(() => {
    const s = window.__hero, H = s.hero, me = s.generals[H.id], L = s.clans[me.clan].leader;
    const own = s.castles.filter((c) => c.owner === me.clan && c.i !== s.generals[L].loc);
    H.fuchu = own[0].i; H.ryo = [own[1].i]; H.career = H.career ?? { steps: [] }; for (const k of ['ie', 'shiro', 'kuni']) if (!H.career.steps.includes(k)) H.career.steps.push(k);
    const rs = Object.values(s.generals).filter((g) => g.status === 'ronin').slice(0, 2);
    for (const g of rs) { g.clan = me.clan; g.status = 'kashin'; g.liege = me.id; g.loc = H.fuchu; } H.retainers = [...(H.retainers ?? []), ...rs.map((g) => g.id)];
    H.town = s.generals[L].loc; H.myHyojo = undefined;
    return { fuchu: own[0].name, fi: own[0].i };
  });
  await p.evaluate(() => { const bt = document.createElement('button'); bt.dataset.h = 'taba-open'; bt.id = 'x-taba'; document.querySelector('#hero').appendChild(bt); });
  await p.evaluate(() => document.getElementById('x-taba').click()); await p.waitForTimeout(300);
  const sec = await p.$$eval('#hero .hr-dlg h4', (es) => es.map((e) => e.textContent)); console.log(vp.tag, '段:', sec.join(' / '));
  if (!sec[0]?.startsWith('割り振り')) errors.push(vp.tag + ' 窓の名が割り振りでない');
  if (!sec.some((x) => x.startsWith('自領の役目'))) errors.push(vp.tag + ' 自領の役目の段がない');
  if (await p.$('#hero [data-h="myhyo"]')) errors.push(vp.tag + ' 評定を開く札が残っている');
  const tap = () => p.evaluate(() => { const e = document.querySelector('#hero .hr-dlg [data-h="yaku"]'); if (!e) return false; e.click(); return true; });
  if (!(await tap())) errors.push(vp.tag + ' 役目の札がない');
  await p.waitForTimeout(150); await tap(); await p.waitForTimeout(150);
  const os = await p.evaluate(() => Object.values(window.__hero.hero.orders ?? {}).map((o) => `${o.role}@${o.castle}`)); console.log(vp.tag, '役目:', os.join(','));
  if (os.length !== 1 || os[0] !== `shogyo@${setup.fi}`) errors.push(vp.tag + ' 役目が府中に申し付けられない');
  await p.screenshot({ path: `${out}/my-${vp.tag}.png`, fullPage: vp.tag === 'sp' });
  await p.close();
}
await b.close();
console.log('errors', errors);
