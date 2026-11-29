// 訃報: 家臣・寄子・寄親が討たれる・病で亡くなる・捕らわれると、月の終わりに知らせの場面（訃報・急報）と月の報告の一行が出る。掛け合いを省いていても報告の一行は出る
// 使い方: node tools/e2e_mourn.mjs <侍大将の保存JSON> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save, out] = process.argv.slice(2);
const json = readFileSync(save, 'utf8');
const b = await chromium.launch(); const errors = [];
for (const kake of ['on', 'off']) {
  const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
  p.on('pageerror', (e) => errors.push(kake + ' ' + e.message));
  await p.addInitScript(([j, k]) => { localStorage.setItem('sengoku-kake', k); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, [json, kake]);
  await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
  await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
  const scene = () => p.$('#story:not([hidden]) .st-scene');
  const read = async () => { const ls = []; for (let n = 0; n < 80 && await scene(); n++) { const head = await p.$eval('#story .hr-town b', (e) => e.textContent).catch(() => ''); const t = await p.$eval('#story .hr-say', (e) => e.textContent.replace(/\s+/g, ' ').replace(/次へ ▸.*$/, '').trim()).catch(() => ''); ls.push(`[${head}] ${t.slice(0, 90)}`); if (head.includes('訃報') && kake === 'on') await p.screenshot({ path: `${out}/mourn-${ls.length}.png` }); const nx = await p.$('#story [data-s="ask"]') ?? await p.$('#story .st-fx') ?? await p.$('#story .hr-say[data-s="next"]'); if (!nx) break; await nx.click(); await p.waitForTimeout(60); } return ls; };
  const clear = async () => { const ls = []; for (let k = 0; k < 8; k++) { let hit = false; if (await scene()) { ls.push(...await read()); hit = true; } for (const sel of ['#hero [data-h="q-pick"]', '#hero [data-h="say-close"]', '#hero [data-h="pupil-no"]', '#modal:not([hidden]) .actions button']) { const x = await p.$(sel); if (x && await x.isVisible().catch(() => false)) { await x.click().catch(() => {}); await p.waitForTimeout(80); hit = true; } } const r = await p.$('#hero [data-h="report-ok"]'); if (r && await r.isVisible().catch(() => false)) { ls.push('[報告] ' + (await p.$eval('#hero .hr-report, #hero .hr-dlg', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '')).slice(0, 400)); await r.click(); await p.waitForTimeout(100); hit = true; } if (!hit) break; } return ls; };
  const month = async () => { const m0 = await p.evaluate(() => window.__hero.month); const ls = []; for (let i = 0; i < 6 && (await p.evaluate(() => window.__hero.month)) === m0; i++) { ls.push(...await clear()); await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); let r = null; for (const x of await p.$$('#hero [data-h="rest"]')) if (!r && await x.isVisible().catch(() => false)) r = x; if (r) { await r.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); await p.waitForFunction(() => !document.querySelector('.hr-busy'), null, { timeout: 60000 }).catch(() => {}); } } ls.push(...await clear()); return ls; };
  await clear();
  // 家臣を二人（浪人を召し抱えた形に）・寄子を一人付けて、一か月過ごす（顔ぶれを控えさせる）
  const ids = await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id]; const rs = Object.values(s.generals).filter((g) => g.status === 'ronin').slice(0, 2);
    for (const g of rs) { g.clan = me.clan; g.status = 'kashin'; g.liege = me.id; g.loc = s.hero.town; } s.hero.retainers = rs.map((g) => g.id);
    const yk = Object.values(s.generals).find((g) => g.clan === me.clan && g.rank >= 2 && !['dead', 'captive', 'hero', 'young'].includes(g.status) && g.id !== me.id && !s.hero.retainers.includes(g.id)); s.hero.yoriko = [yk.id];
    return { k: rs[0].id, kn: rs[0].name, k2: rs[1].name, y: yk.id, yn: yk.name }; });
  await month();
  // 家臣の一人を討ち死にに・寄子を捕らわれに
  await p.evaluate(({ k, y }) => { const s = window.__hero; const g = s.generals[k]; g.status = 'dead'; g.deathWhy = '討死'; const c = s.generals[y]; c.status = 'captive'; c.captor = 'saito'; }, ids);
  const ls = await month();
  console.log(kake, ids.kn, '（討死）・', ids.yn, '（捕らわれ）');
  for (const l of ls) if (/訃報|急報/.test(l)) console.log('  ', l.slice(0, 300));
  const all = ls.join('\n');
  if (kake === 'on' && !(all.includes('[訃報]') && all.includes(ids.kn))) errors.push(kake + ' 家臣の訃報の場面が出ない');
  if (kake === 'on' && !(all.includes('[急報]') && all.includes(ids.yn))) errors.push(kake + ' 寄子の急報の場面が出ない');
  if (!all.includes(`【訃報】家臣の${ids.kn}`)) errors.push(kake + ' 報告に訃報の一行がない');
  // 次の月には二度出ない
  const ls2 = (await month()).join('\n');
  if (ls2.includes(ids.kn) && /訃報/.test(ls2)) errors.push(kake + ' 訃報が二度出る');
  await p.close();
}
console.log('errors', errors);
await b.close();
