// 第10段の確かめ: 物語の開ける表（engine/shikumi.ts）。物語の外はみな開き、物語は章ごとの表どおりにだけ開く。仕組みの側の答えが表と合うか
// 使い方: npx esbuild tools/sim_shikumi.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_shikumi.mjs && node <作業用>/sim_shikumi.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as SY from '../src/engine/shikumi';
import * as TH from '../src/engine/tehodoki';
import * as CR from '../src/engine/career';
import * as YO from '../src/engine/yorioya';
import * as TB from '../src/engine/taba';
import * as RP from '../src/engine/roninplay';
import * as M from '../src/engine/maeda';
import * as RYK from '../src/engine/ryo';
const errs: string[] = [];
// 物語の外
const f: any = newGame('oda', 'normal', 2, '1560');
H.startHero(f, 'shibata_katsuie');
const fl = SY.openList(f); console.log('物語の外で開く', fl.length, '件');
if (SY.inStory(f) || SY.chapOf(f) !== null) errs.push('物語の外なのに物語と見る');
if (!SY.opens(f, 'ladder') || !CR.freeHero(f)) errs.push('物語の外で出世の階段が閉じている');
if (SY.opens(f, 'rakuichiAny') || SY.opens(f, 'kuniView')) errs.push('物語だけの鍵が物語の外で開いている');
// 物語: 章ごと
const s: any = newGame('oda', 'normal', 2, '1560');
H.startHero(s, 'maeda_toshiie'); s.hero.story = 'toshiie'; s.hero.storyDone = [];
const steps: [string[], SY.Chap][] = [[[], 'maku2'], [['kaze'], 'maku2'], [['kaze', 'katoku'], 'bu2'], [['kaze', 'katoku', 'ryo'], 'bu3'], [['kaze', 'katoku', 'ryo', 'ryo3'], 'bu4'], [['kaze', 'katoku', 'ryo', 'ryo3', 'ryo4'], 'bu5']];
for (const [done, chap] of steps) {
  s.hero.storyDone = done;
  const c = SY.chapOf(s), ol = SY.openList(s);
  console.log(`${done.at(-1) ?? '始め'} → ${c}: ${ol.join('・')}`);
  if (c !== chap) errs.push(`${done.join(',')} の章が ${c}（${chap} のはず）`);
  if (TH.chapOf(s) !== c) errs.push('手ほどきの章と表の章が違う');
  // 仕組みの側の答えが表と合う
  if (CR.freeHero(s) || SY.opens(s, 'ladder')) errs.push(`${c}: 出世の階段が開いている`);
  if (YO.needsYori(s)) errs.push(`${c}: 寄親が付く`);
  // 第14段: 寄子・命の束は侍大将の章（第二部〜第四部）で開く（段は場面が決めるので、ここでは表だけ見る）
  const world = ['bu2', 'bu3', 'bu4'].includes(c!);
  if (SY.opens(s, 'taba') !== world || SY.opens(s, 'yoriko') !== world) errs.push(`${c}: 命の束・寄子の表が違う`);
  if (RP.isRonin(s)) errs.push(`${c}: 浪人と見る`);
  if (TH.storyRyoOk(s) !== (c === 'bu4')) errs.push(`${c}: 領主の画面の可否が違う`);
  if (SY.opens(s, 'advice') !== (done.includes('kaze'))) errs.push(`${c}: 家中の進言の可否が違う`);
  if (!SY.opens(s, 'rakuichiAny') || !SY.opens(s, 'kuniView')) errs.push(`${c}: 物語の府中の鍵が閉じている`);
  if (RYK.hasKura(s)) errs.push(`${c}: 家の蔵の知行（城主から）が開いている`);
}
// 家中の進言は、物語では「家の外の風」の場面の後から（表の文字の条件）
s.hero.storyDone = []; s.hero.ie ??= { shu: 0 }; s.hero.ie.adv = -1; s.hero.army = null;
const a0 = M.canAdvice(s); s.hero.storyDone = ['kaze']; const a1 = M.canAdvice(s);
console.log('家中の進言 kaze前', a0, '後', a1); if (a0 || !a1) errs.push('家中の進言が場面の前後で変わらない');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
