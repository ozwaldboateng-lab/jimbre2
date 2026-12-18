// 第15段の確かめ: 物語の盤（序幕の萱津・稲生、第二部の姉川）を任せて（オートで）何度も戦い、首尾の割合と効き目を見る
// 使い方: npx esbuild tools/sim_story15.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_story15.mjs && node <作業用>/sim_story15.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as S from '../src/engine/story';
import * as M from '../src/engine/maeda';
import * as SB from '../src/engine/storyBan';
import { NODES } from '../src/data/story_toshiie2';
import { PROLOGUE } from '../src/data/story_toshiie';
import { storyKit } from '../src/engine/tehodoki';
const errs: string[] = [];
const N = 200;
// 序幕に盤の場面が二つ（萱津・稲生の順）
const pro = PROLOGUE.filter((b) => b.ban).map((b) => b.ban);
console.log('序幕の盤', pro.join('・')); if (pro.join() !== 'kayazu,ino') errs.push('序幕の盤の場面が違う');
for (const k of ['kayazu', 'ino'] as S.ProBan[]) {
  let head = 0, win = 0, bra = 0, fav = 0;
  for (let i = 0; i < N; i++) {
    const s = S.newStory({ bra: 80 }); s.seed = 1000 + i * 7;
    const b0 = S.prologueBan(s, k);
    if (k === 'ino') { const h = b0.pieces.find((p) => p.hero)!; if (h.hp >= h.maxhp) errs.push('稲生の犬千代が手負いでない'); }
    const ls = S.prologueBanEnd(s, k, b0);
    if (b0.over === 'win') win++;
    if (s.diary.some((d) => /首を一つ取った|宮井勘兵衛を討った/.test(d.text))) head++;
    bra += s.bra - 80; fav += (s.rel.oda_nobunaga ?? 40) - 40;
    if (!ls.length) errs.push(`${k}: 首尾の場面がない`);
    if (ls.some((x) => /[0-9＋+−]/.test(x.text))) errs.push(`${k}: 首尾の場面に数値が出た`);
  }
  console.log(`${S.PRO_BAN_TITLE[k]}: 勝ち${Math.round(win / N * 100)}% 首${Math.round(head / N * 100)}% 武勇+${(bra / N).toFixed(2)} 信長の覚え+${(fav / N).toFixed(2)}`);
  if (head === 0 || head === N) errs.push(`${k}: 首の取れ方が偏りすぎ（${head}/${N}）`);
}
// 盤を開かない（任せる・頭なし）時も首尾が決まる: prologueBanEnd に null
{ const s = S.newStory({ bra: 80 }); const ls = S.prologueBanEnd(s, 'kayazu', null); if (!ls.length || !s.diary.some((d) => d.text.includes('萱津'))) errs.push('盤なしで萱津の首尾が決まらない'); }
// 姉川: 問い ag1 の答えのあと、ag2 の前に盤の場面
{
  const g: any = newGame('oda', 'normal', 5, '1569'); H.startHero(g, 'maeda_toshiie'); g.hero.story = 'toshiie'; g.hero.storyDone = ['katoku']; storyKit(g);
  if (NODES.ag1.ban !== 'anegawa') errs.push('ag1 に盤がない');
  const r = M.storyChoose(g, 'ag1', NODES.ag1.choices[0].id);
  const iBan = r.beats.findIndex((b) => b.ban === 'anegawa'), iAsk = r.beats.findIndex((b) => b.ask === 'ag2');
  console.log('姉川の場面の並び', r.beats.map((b) => b.ban ? '[盤]' : b.ask ? `[問い:${b.ask}]` : '・').join(''));
  if (iBan < 0 || iAsk < 0 || iBan > iAsk) errs.push('姉川の盤が問いの前にない');
  let win = 0, sho = 0, pts = 0;
  for (let i = 0; i < N; i++) {
    const sv = (g.hero.sv ??= {}); sv.anegawa = 0;
    const b = SB.storyBan(g, 'anegawa')!;
    if (i === 0) console.log('姉川の盤の味方', b.pieces.filter((p) => p.side === 'me').map((p) => p.name).join('・'));
    const ls = SB.storyBanEnd(g, 'anegawa', b); M.takeNotes();
    if (b.over === 'win') win++; if (/頭が、田の中/.test(ls[0]?.text ?? '')) sho++; pts += sv.anegawa;
    if (sv.anegawa > SB.STORY_BAN.PT_MAX) errs.push('姉川の点が上限を超えた');
  }
  console.log(`姉川: 勝ち${Math.round(win / N * 100)}% 侍大将を討つ${Math.round(sho / N * 100)}% 点の平均+${(pts / N).toFixed(2)}`);
  const sv = g.hero.sv; sv.anegawa = 1; SB.storyBanEnd(g, 'anegawa', null); if (sv.anegawa !== 1) errs.push('盤なしで姉川の点が動いた');
}
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
