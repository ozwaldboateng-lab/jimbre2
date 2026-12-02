// 城を持って始める（宿老）: 始まりの場面（広間の主君の言葉・同輩の挨拶・入城・一年の目当て）が領主の画面で流れること
// 使い方: node tools/e2e_shunin.mjs <画像の出力先>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out] = process.argv.slice(2);
const b = await chromium.launch(); const errors = [];
for (const tag of ['pc', 'sp']) {
  const p = await b.newPage({ viewport: tag === 'pc' ? { width: 1360, height: 820 } : { width: 390, height: 844 } });
  p.on('pageerror', (e) => errors.push(`${tag} ` + e.message));
  await p.goto('file://' + process.cwd() + '/dist/index.html', { timeout: 90000 }); await p.waitForTimeout(400);
  await p.click('[data-act="t-hero"]'); await p.waitForTimeout(300);
  await p.click('#title [data-act="pick-scen"][data-id="1560"]'); await p.waitForTimeout(600);
  await p.click('#hero [data-h="pclan"][data-id="oda"]'); await p.waitForTimeout(200);
  const first = await p.$eval('#hero [data-h="pick"] >> nth=0', (e) => e.textContent.replace(/\s+/g, ' ').slice(0, 40)); console.log(tag, '選んだ:', first);
  await p.click('#hero [data-h="pick"] >> nth=0'); await p.waitForTimeout(800);
  const seen = []; let shot = 0;
  for (let n = 0; n < 40; n++) {
    const sc = await p.$('#story:not([hidden]) .st-scene'); if (!sc) break;
    const t = await p.$eval('#story', (e) => { const h = e.querySelector('.st-head, .st-fx'); const say = e.querySelector('.hr-say, .st-say, .st-text'); return ((h?.textContent ?? '') + ' ｜ ' + (say?.textContent ?? '')).replace(/\s+/g, ' ').slice(0, 130); }).catch(() => '');
    if (t && seen[seen.length - 1] !== t) seen.push(t);
    if (shot < 4 && /広間|同輩|城代|目当て/.test(t)) await p.screenshot({ path: `${out}/shunin-${tag}-${shot++}.png` });
    const nx = await p.$('#story [data-s="ask"]') ?? await p.$('#story .st-fx') ?? await p.$('#story .hr-say button[data-s="next"]') ?? await p.$('#story [data-s="next"]');
    if (!nx) break; await nx.click(); await p.waitForTimeout(120);
  }
  console.log(tag, '場面:\n  ' + seen.join('\n  '));
  const all = seen.join(' ');
  for (const w of ['広間', '目当て']) if (!all.includes(w)) errors.push(`${tag} ${w}の場面が出ない`);
  const moku = await p.evaluate(() => JSON.stringify(window.__sengoku?.state?.hero?.moku ?? null)); console.log(tag, '目当て:', moku); if (moku === 'null') errors.push(`${tag} 目当てがない`);
  await p.close();
}
console.log('errors', errors); await b.close();
