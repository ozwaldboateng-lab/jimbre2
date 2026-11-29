// 領主（大名の画面）から城下へ出る: 陣払いして名簿（camp）に残った主人公でも「城下へ出る」で武将の画面へ出られる（大将なら名簿ごと解き、ほかなら主人公だけ外す）。出陣中（地図の上）は出られない
// 使い方: node tools/e2e_jokaku.mjs <領主の保存JSON（saveryo）> <画像の出力先>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [save, out] = process.argv.slice(2);
const json = readFileSync(save, 'utf8');
const b = await chromium.launch(); const errors = [];
for (const role of ['main', 'staff']) {
  const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
  p.on('pageerror', (e) => errors.push(role + ' ' + e.message));
  await p.addInitScript((j) => { localStorage.setItem('sengoku-kake', 'off'); if (!sessionStorage.getItem('s')) { localStorage.setItem('sengoku-hero-auto', j); sessionStorage.setItem('s', '1'); } }, json);
  await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(400);
  await p.click('[data-act="t-continue"]'); await p.waitForTimeout(800);
  for (let k = 0; k < 4; k++) { const ok = await p.evaluate(() => { const x = document.querySelector('#modal:not([hidden]) [data-act="close"], #modal:not([hidden]) .actions button'); if (x) { x.click(); return true; } return false; }); if (!ok) break; await p.waitForTimeout(150); }
  // 主人公を陣払いした名簿に入れる（大将か一員）
  const info = await p.evaluate((role) => { const s = window.__sengoku.state, me = s.generals[s.hero.id], c = s.castles[s.hero.fuchu];
    const other = Object.values(s.generals).find((g) => g.clan === me.clan && g.status === 'free' && g.id !== me.id);
    const id = s.nextArmyId++; const a = { id, clan: me.clan, main: role === 'main' ? me.id : other.id, deputy: null, staff: role === 'main' ? [] : [me.id], troops: 1000, morale: 1, hex: c.hex, mp: 0, acted: true, departTroops: 1000, routed: false, camp: c.i };
    (s.camps ??= {})[id] = a; me.status = 'camp'; me.army = id; if (role !== 'main') { other.status = 'camp'; other.army = id; me.boss = other.id; }
    return { id, status: me.status }; }, role);
  console.log(role, '名簿に入れた', JSON.stringify(info));
  await p.click('#btn-jokaku'); await p.waitForTimeout(800);
  const hero = await p.evaluate(() => !!document.querySelector('#hero:not([hidden]) .hr-date'));
  const st = await p.evaluate(() => { const s = window.__hero ?? window.__sengoku.state; const me = s.generals[s.hero.id]; return { status: me.status, army: me.army, camp: !!s.camps?.[me.army ?? -1], out: s.hero.out }; });
  const toast = await p.$eval('#toast', (e) => e.textContent).catch(() => '');
  console.log(role, '城下へ出る →', hero ? '武将の画面' : '出られない', JSON.stringify(st), toast.slice(0, 60));
  if (!hero) errors.push(role + ' 城下へ出られない');
  await p.close();
}
console.log('errors', errors);
await b.close();
