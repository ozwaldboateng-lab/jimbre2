// 城代をやめ城主に（整理 9-5）: 割り当ての評定の窓の「城主（自分の城）」で、府中のほかの城の城主を自分の与力から替える。
// 領の窓の手数は、自分が城主の城3・与力が城主の城2・ほか1、自分の奉行がいれば+1
// 使い方: node tools/e2e_jogov.mjs <画像の出力先>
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
  // 城持ちに: 府中（自分が城主）と二つ目の城（与力が城主）、与力をもう一人
  const setup = await p.evaluate(() => {
    const s = window.__hero, H = s.hero, me = s.generals[H.id], L = s.clans[me.clan].leader;
    const mine = s.castles.find((c) => c.governor === me.id);
    const own = [...(mine ? [mine] : []), ...s.castles.filter((c) => c !== mine && c.owner === me.clan && c.i !== s.generals[L].loc && c.governor && c.governor !== me.id)];
    H.fuchu = own[0].i; H.ryo = [own[1].i]; H.career = H.career ?? { steps: [] }; for (const k of ['ie', 'shiro', 'kuni']) if (!H.career.steps.includes(k)) H.career.steps.push(k);
    own[0].governor = me.id;
    const g2 = s.generals[own[1].governor]; g2.yoriki = me.id;
    const y2 = Object.values(s.generals).find((g) => g.clan === me.clan && g.status === 'free' && g.id !== me.id && g.id !== L && !s.castles.some((c) => c.governor === g.id));
    y2.yoriki = me.id;
    s.hero.town = s.generals[L].loc; s.hero.field = false; s.hero.kura = { gold: 3000, food: 0 };
    return { fuchu: own[0].name, ryo: own[1].name, ri: own[1].i, gov: g2.name, y2: y2.name, y2id: y2.id };
  });
  console.log(vp.tag, '城持ちに:', JSON.stringify(setup));
  await p.evaluate(() => { const bt = document.createElement('button'); bt.dataset.h = 'taba-open'; bt.id = 'x-taba'; document.querySelector('#hero').appendChild(bt); });
  await p.evaluate(() => document.getElementById('x-taba').click()); await p.waitForTimeout(300);
  const sec = await p.$$eval('#hero .hr-dlg h4', (es) => es.map((e) => e.textContent)); console.log(vp.tag, '段:', sec.join(' / '));
  if (!sec.some((x) => x.startsWith('城主'))) errors.push(vp.tag + ' 城主の段がない');
  if (sec.some((x) => x.includes('城代'))) errors.push(vp.tag + ' 城代の段が残っている');
  const lab0 = await p.$eval(`#hero [data-h="jogov"][data-id="${setup.ri}"] b`, (e) => e.textContent).catch(() => ''); console.log(vp.tag, '前:', lab0);
  await p.evaluate((i) => document.querySelector(`#hero [data-h="jogov"][data-id="${i}"]`)?.click(), setup.ri); await p.waitForTimeout(250);
  const now = await p.evaluate((i) => { const s = window.__hero; return s.generals[s.castles[i].governor]?.name; }, setup.ri); console.log(vp.tag, '替えた後の城主:', now);
  if (now !== setup.y2) errors.push(vp.tag + ' 城主が与力に替わらない');
  await p.screenshot({ path: `${out}/jogov-${vp.tag}.png`, fullPage: vp.tag === 'sp' });
  // 領の窓の手数
  const naisei = async () => { await p.evaluate(() => document.querySelector('#hero [data-h="dlg-close"]')?.click()); await p.waitForTimeout(150); await p.evaluate(() => document.querySelector('#hero [data-h="cat"][data-id="naisei"]')?.click()); await p.waitForTimeout(250); };
  await naisei();
  const te = () => p.$$eval('#hero .hr-dlg .hr-sho', (es) => es.map((e) => e.querySelector('b').textContent.replace(/（.*/, '') + ' ' + (e.querySelector('span').textContent.match(/城主 [^・]*・手数 \d／\d/)?.[0] ?? '')));
  const t1 = await te(); console.log(vp.tag, '手数:', t1.join(' ／ '));
  if (!t1.some((x) => x.startsWith(setup.fuchu) && x.endsWith('手数 3／3'))) errors.push(vp.tag + ' 自分が城主の城が3でない');
  if (!t1.some((x) => x.startsWith(setup.ryo) && x.endsWith('手数 2／2'))) errors.push(vp.tag + ' 与力が城主の城が2でない');
  await p.evaluate((id) => { const s = window.__hero; s.generals[id].bugyo = '@' + s.hero.id; }, setup.y2id);
  await naisei();
  const t2 = await te(); console.log(vp.tag, '奉行を置いて:', t2.join(' ／ '));
  if (!t2.some((x) => x.startsWith(setup.fuchu) && x.endsWith('手数 4／4'))) errors.push(vp.tag + ' 奉行で手数が増えない');
  await p.screenshot({ path: `${out}/jogov-${vp.tag}-ryo.png`, fullPage: vp.tag === 'sp' });
  await p.close();
}
await b.close();
console.log('errors', errors);
