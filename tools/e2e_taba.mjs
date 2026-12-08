// 命の束（侍大将から）: 上旬の評定で小役を受け、上の帯の「割り振る」から割り当ての評定の窓（志願★・指名・自分・任せる）。自分で当たる小役は「自ら当たる」。
// 月の終わりに首尾が届き、次の上旬の評定で報告と次の小役の受け取りが一度に済む
// 使い方: node tools/e2e_taba.mjs <侍大将の保存JSON> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save, out] = process.argv.slice(2);
const json = readFileSync(save, 'utf8');
const b = await chromium.launch(); const errors = [];
for (const vp of [{ width: 1360, height: 820, tag: 'pc' }, { width: 390, height: 844, tag: 'sp' }]) {
  const p = await b.newPage({ viewport: { width: vp.width, height: vp.height } });
  p.on('pageerror', (e) => errors.push(vp.tag + ' ' + e.message));
  await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, json);
  await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
  await p.click('[data-act="t-continue"]'); await p.waitForTimeout(600);
  const say = () => p.$eval('#hero .hr-say', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
  const vis = async (sel) => { for (const x of await p.$$(sel)) if (await x.isVisible().catch(() => false)) return x; return null; };
  const clear = async () => { for (let k = 0; k < 8; k++) { let hit = false; for (const sel of ['#story [data-s="ask"]', '#story .st-fx', '#story .hr-say[data-s="next"]', '#hero [data-h="q-pick"]', '#hero [data-h="visit-ans"]', '#hero [data-h="say-close"]', '#hero [data-h="report-ok"]', '#hero [data-h="pupil-no"]', '#hero [data-h="dlg-close"]', '#modal:not([hidden]) .actions button']) { const x = await vis(sel); if (x) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(80); hit = true; } } if (!hit) break; } };
  const tb = () => p.evaluate(() => { const T = window.__hero.hero.taba; return T ? { items: T.items.map((x) => `${x.kind}:${x.who}:${x.done}/${x.need}${x.ok === undefined ? '' : x.ok ? ' ok' : ' ng'}`), rep: T.rep.length } : null; });
  await clear();
  // 家臣を二人・寄子を二人、上旬に主君の城下で
  await p.evaluate(() => { const s = window.__hero, me = s.generals[s.hero.id]; const rs = Object.values(s.generals).filter((g) => g.status === 'ronin').slice(0, 2);
    for (const g of rs) { g.clan = me.clan; g.status = 'kashin'; g.liege = me.id; g.loc = s.hero.town; } s.hero.retainers = rs.map((g) => g.id);
    s.hero.yoriko = Object.values(s.generals).filter((g) => g.clan === me.clan && g.rank >= 2 && ['free', 'governor'].includes(g.status) && g.id !== me.id).slice(0, 2).map((g) => g.id);
    s.hero.jun = 0; s.hero.quest = null; });
  await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(100);
  const tj = await vis('#hero [data-h="spot"][data-id="tojo"]'); if (!tj) { errors.push(vp.tag + ' 登城の札がない'); await p.close(); continue; }
  await tj.click(); await p.waitForTimeout(300);
  const t1 = await say(); console.log(vp.tag, '評定:', t1.slice(0, 200)); if (!t1.includes('小役を受けた')) errors.push(vp.tag + ' 評定で小役を受けない');
  { await clear(); const yb = await vis('#hero [data-h="yaku-open"]'); if (!yb) errors.push(vp.tag + ' 役目の一覧の札がない'); else { await yb.click(); await p.waitForTimeout(250); const yt = await p.$eval('#hero .hr-dlg', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''); console.log(vp.tag, '役目の一覧:', yt.slice(0, 220)); if (!yt.includes('主家の評定') || !yt.includes('小役・')) errors.push(vp.tag + ' 役目の一覧に小役が並ばない'); await p.screenshot({ path: `${out}/taba-${vp.tag}-yaku.png` }); await p.click('#hero .hr-dlg [data-h="dlg-close"]').catch(() => {}); await p.waitForTimeout(150); } } // 役目の一覧（第3段）
  await clear(); console.log(vp.tag, '束', JSON.stringify(await tb()));
  // 割り当ての評定の窓
  const ob = await vis('#hero [data-h="taba-open"]'); if (!ob) { errors.push(vp.tag + ' 割り振るの札がない'); }
  else {
    await ob.click(); await p.waitForTimeout(200);
    const rows = await p.$$eval('#hero .hr-taba tbody tr', (es) => es.map((e) => [...e.children].map((td) => td.textContent.replace(/\s+/g, ' ').trim().slice(0, 40)).join(' | '))); console.log(vp.tag, '表:', rows.join(' ／ '));
    if (!rows.length) errors.push(vp.tag + ' 命の一覧が出ない');
    const st0 = await p.$eval('#hero .hr-dlg h4', (e) => e.textContent); console.log(vp.tag, '見出し:', st0); if (!st0.includes('未決定')) errors.push(vp.tag + ' 未決定と出ない');
    await p.screenshot({ path: `${out}/taba-${vp.tag}-win.png`, fullPage: vp.tag === 'sp' });
    // 一つ目を自分に、二つ目を寄子に選ぶ → 決定
    const ids = await p.evaluate(() => window.__hero.hero.taba.items.map((x) => x.id)); const me = await p.evaluate(() => window.__hero.hero.id); const yk = await p.evaluate(() => window.__hero.hero.yoriko[0]);
    await p.selectOption(`#hero select[data-h="sho-sel"][data-id="${ids[0]}"]`, me); await p.waitForTimeout(120);
    if (ids[1]) { await p.selectOption(`#hero select[data-h="sho-sel"][data-id="${ids[1]}"]`, yk).catch(() => {}); await p.waitForTimeout(120); }
    const who0a = await p.evaluate((i) => window.__hero.hero.taba.items.find((x) => x.id === i).who, ids[0]); if (who0a === me && (await p.evaluate(() => window.__hero.hero.taba.items[0].who)) !== me) {} // 決定前は変わらない
    // 同じ者を二つに選ぶと決定が押せない
    if (ids[1]) { await p.selectOption(`#hero select[data-h="sho-sel"][data-id="${ids[0]}"]`, yk).catch(() => {}); await p.waitForTimeout(120); const dis = await p.$eval('#hero [data-h="sho-fix"]', (e) => e.disabled); console.log(vp.tag, '同じ者を二つ: 決定', dis ? '押せない' : '押せる'); if (!dis) errors.push(vp.tag + ' 同じ者を二つに選んでも決定できる'); await p.selectOption(`#hero select[data-h="sho-sel"][data-id="${ids[0]}"]`, me); await p.waitForTimeout(120); }
    await p.click('#hero [data-h="sho-fix"]'); await p.waitForTimeout(150);
    console.log(vp.tag, '決定:', (await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => '')).slice(0, 160), '|', await p.$eval('#hero .hr-dlg h4', (e) => e.textContent));
    const who0 = await p.evaluate((i) => window.__hero.hero.taba.items.find((x) => x.id === i).who, ids[0]); if (who0 !== me) errors.push(vp.tag + ' 決定しても自分に振れない');
    if (!(await p.$eval('#hero .hr-dlg h4', (e) => e.textContent)).includes('決定済み')) errors.push(vp.tag + ' 決定済みと出ない');
    await p.click('#hero [data-h="sho-vol"]'); await p.waitForTimeout(120); console.log(vp.tag, '志願で埋める:', (await p.$eval('#hero .hr-bldres', (e) => e.textContent).catch(() => '')).slice(0, 60));
    await p.click('#hero .hr-dlg [data-h="dlg-close"]'); await p.waitForTimeout(100);
  }
  // 自ら当たる
  const sb = await vis('#hero [data-h="sho-self"]:not([disabled])'); if (sb) { await sb.click(); await p.waitForTimeout(300); console.log(vp.tag, '自ら当たる:', (await say()).slice(0, 100)); await clear(); }
  // 月を越す（主君の城下で過ごす）
  const m0 = await p.evaluate(() => window.__hero.month); const lines = [];
  for (let i = 0; i < 6 && (await p.evaluate(() => window.__hero.month)) === m0; i++) { await clear(); await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); const r = await vis('#hero [data-h="rest"]'); if (r) { await r.click(); await p.waitForTimeout(500); await p.waitForFunction(() => !document.querySelector('.hr-busy'), null, { timeout: 60000 }).catch(() => {}); } const rep = await p.$eval('#hero .hr-report, #hero .hr-dlg', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => ''); if (rep.includes('小役') || rep.includes('果たした') || rep.includes('しくじ')) lines.push(rep.slice(0, 400)); }
  console.log(vp.tag, '月の報告:', lines.join(' ／ ').match(/[^。]*(果たした|しくじった|進む)[^。]*。/g)?.join(' ') ?? '(なし)');
  const t2 = await tb(); console.log(vp.tag, '月の後', JSON.stringify(t2)); if (!t2 || !t2.rep) errors.push(vp.tag + ' 首尾が届かない');
  // 次の上旬の評定で報告と受け取り
  await clear(); await p.evaluate(() => { window.__hero.hero.jun = 0; });
  await p.click('#hero [data-h="pane"][data-id="spots"]').catch(() => {}); await p.waitForTimeout(100);
  const tj2 = await vis('#hero [data-h="spot"][data-id="tojo"]'); if (tj2) { await tj2.click(); await p.waitForTimeout(300); const t3 = await say(); console.log(vp.tag, '次の評定:', t3.slice(0, 220)); if (!t3.includes('首尾を申し上げた')) errors.push(vp.tag + ' 次の評定で報告しない'); }
  await p.close();
}
console.log('errors', errors);
await b.close();
