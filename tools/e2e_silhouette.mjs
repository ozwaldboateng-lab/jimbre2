// 自動生成の武将（浪人など）の影絵の顔: 大名で始め、家中に rnn_ の武将を三人足して人事の窓に並べ、影絵と背景の色が出るかを見る
// 使い方: node tools/e2e_silhouette.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
await p.click('[data-act="t-new"]'); await p.click('[data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(300);
await p.click('[data-act="pick-clan"][data-id="oda"]'); await p.waitForTimeout(150); await p.click('[data-act="start"]'); await p.waitForTimeout(800); await p.click('#modal-close').catch(() => {});
await p.evaluate(() => {
  const s = window.__sengoku.state, src = s.generals.shibata_katsuie;
  ['rnn_1_0', 'rnn_2_1', 'ikki_3_5'].forEach((id, i) => { s.generals[id] = { ...structuredClone(src), id, name: ['山田左近', '岡部五郎', '村井源六'][i], merit: 9999 - i }; });
});
await p.click('#btn-jinji'); await p.waitForTimeout(400);
const imgs = await p.$$eval('#modal-body img', (xs) => xs.filter((x) => /background/.test(x.getAttribute('style') ?? '')).map((x) => x.getAttribute('style')));
console.log('影絵', imgs.length, imgs.slice(0, 3));
if (imgs.length < 3) errors.push('影絵が出ない');
await p.screenshot({ path: `${out}/sil-1.png` });
console.log('errors', errors); await b.close(); process.exit(errors.length ? 1 : 0);
