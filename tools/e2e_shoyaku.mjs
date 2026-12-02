// 人事の「小役」: 領主（大名の画面）で、主君から受けた小役を寄子・家臣に割り当てる（選んで「決定」。同じ者を二つに選ぶと決定できない）
// 使い方: node tools/e2e_shoyaku.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
for (const vp of [{ width: 1360, height: 820, tag: 'pc' }, { width: 390, height: 844, tag: 'sp' }]) {
  const p = await b.newPage({ viewport: { width: vp.width, height: vp.height } });
  p.on('pageerror', (e) => errors.push(vp.tag + ' ' + e.message));
  await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
  await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
  await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(400); await p.click('[data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
  await p.click('[data-h="pick"][data-id="shibata_katsuie"]'); await p.waitForTimeout(800); for (let n = 0; n < 8; n++) { const fx = await p.$('#story:not([hidden]) .st-fx'); if (fx) { await fx.click().catch(() => {}); await p.waitForTimeout(100); continue; } const sk = await p.$('#story:not([hidden]) [data-s="skip"]'); if (sk) { await sk.click().catch(() => {}); await p.waitForTimeout(150); continue; } break; } // 城持ちで始めた時の始まりの場面をとばす
  // 小役のないうちは、人事に「小役」の札が出るが中身は案内だけ
  const ids = await p.evaluate(() => { const s = window.__sengoku.state, H = s.hero, me = s.generals[H.id];
    const rs = Object.values(s.generals).filter((g) => g.status === 'ronin').slice(0, 2); for (const g of rs) { g.clan = me.clan; g.status = 'free'; g.liege = me.id; g.loc = H.fuchu; } H.retainers = rs.map((g) => g.id);
    H.taba = { turn: s.turn, rep: [], seq: 3, items: [{ id: 1, kind: 'teisatsu', castle: H.fuchu, need: 1, done: 0, until: s.turn + 1, long: false, who: H.id }, { id: 2, kind: 'monomi', castle: H.fuchu, need: 1, done: 0, until: s.turn + 1, long: false, who: H.id }] };
    return { me: H.id, rs: rs.map((g) => g.id), names: rs.map((g) => g.name) }; });
  await p.click('#btn-jinji'); await p.waitForTimeout(300);
  const tabs = await p.$$eval('#modal-body [data-act="stab"]', (es) => es.map((e) => e.textContent)); console.log(vp.tag, '人事の札', tabs.join('|'));
  if (!tabs.includes('小役')) { errors.push(vp.tag + ' 人事に小役の札がない'); await p.close(); continue; }
  await p.click('#modal-body [data-act="stab"][data-id="shoyaku"]'); await p.waitForTimeout(200);
  console.log(vp.tag, '見出し', await p.$eval('#modal-body h3', (e) => e.textContent));
  await p.selectOption('#modal-body select[data-sho="1"]', ids.rs[0]); await p.waitForTimeout(150);
  await p.selectOption('#modal-body select[data-sho="2"]', ids.rs[0]); await p.waitForTimeout(150);
  const dis = await p.$eval('#modal-body [data-act="sho-fix"]', (e) => e.disabled); console.log(vp.tag, '同じ者を二つ: 決定', dis ? '押せない' : '押せる'); if (!dis) errors.push(vp.tag + ' 同じ者を二つに選んでも決定できる');
  await p.selectOption('#modal-body select[data-sho="2"]', ids.rs[1]); await p.waitForTimeout(150);
  await p.screenshot({ path: `${out}/shoyaku-${vp.tag}.png`, fullPage: vp.tag === 'sp' });
  await p.click('#modal-body [data-act="sho-fix"]'); await p.waitForTimeout(200);
  const who = await p.evaluate(() => window.__sengoku.state.hero.taba.items.map((x) => x.who));
  console.log(vp.tag, '決定後', await p.$eval('#modal-body h3', (e) => e.textContent), JSON.stringify(who));
  if (who[0] !== ids.rs[0] || who[1] !== ids.rs[1]) errors.push(vp.tag + ' 決定しても担当が替わらない');
  if (!(await p.$eval('#modal-body h3', (e) => e.textContent)).includes('決定済み')) errors.push(vp.tag + ' 決定済みと出ない');
  await p.close();
}
console.log('errors', errors);
await b.close();
