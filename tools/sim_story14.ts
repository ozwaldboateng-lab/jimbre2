// 第14段の確かめ: 前田利家 ― 残り火 を今の仕組みに合わせる。章ごとに開ける仕組みと、場面に合わせた段（家督→府中→能登→託される）、
// 物語の人物が寄子に付かないこと、各章で月を送っても落ちないこと（命の束・寄子・来客・献策・腹心・席次が物語の中で動く）
// 使い方: npx esbuild tools/sim_story14.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_story14.mjs && node <作業用>/sim_story14.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as SY from '../src/engine/shikumi';
import * as TB from '../src/engine/taba';
import * as YO from '../src/engine/yorioya';
import * as FK from '../src/engine/fukushin';
import * as RHY from '../src/engine/ryohyojo';
import * as KN from '../src/engine/kuni';
import * as RP from '../src/engine/roninplay';
import * as GK from '../src/engine/gekoku';
import * as CR from '../src/engine/career';
import { storyCast } from '../src/engine/story_guard';
import { tierOf } from '../src/engine/ladder';
import { runClanAI } from '../src/engine/ai';
import { endTurn } from '../src/engine/game';
const errs: string[] = [];
const P2 = ['niwa', 'horo', 'aniza', 'sannin', 'katoku', 'kaze'];
const P2b = [...P2, 'fuchu'];
const P3 = [...P2b, 'ryo', 'nanao'];
const P3b = [...P3, 'noto'];
const P4 = [...P3b, 'ryo3'];
const P5 = [...P4, 'ryo4'];
const P5b = [...P5, 'takusareru'];
// 章ごとの期待: [storyDone, 章, 段, 開くもの, 閉じるもの]
const CASES: [string, string[], SY.Chap, number, SY.Shikumi[], SY.Shikumi[]][] = [
  ['赤母衣衆', ['niwa', 'horo'], 'maku2', 2, ['negai', 'keiko', 'master', 'honjin'], ['taba', 'yoriko', 'kensaku', 'fukushin', 'raikyaku']],
  ['家督', P2, 'bu2', 3, ['taba', 'yoriko', 'raikyaku', 'ikikata', 'negai'], ['kensaku', 'fukushin', 'seki']],
  ['府中', P2b, 'bu2', 4, ['taba', 'yoriko'], ['kensaku']],
  ['七尾落つ', P3, 'bu3', 4, ['taba', 'yoriko', 'kensaku', 'fukushin', 'seki'], ['ryoshu']],
  ['能登', P3b, 'bu3', 5, ['taba', 'yoriko', 'kensaku', 'fukushin'], ['ryoshu']],
  ['加賀', P4, 'bu4', 5, ['taba', 'yoriko', 'ryoshu', 'kensaku'], []],
  ['大老', P5b, 'bu5', 7, ['kensaku', 'raikyaku', 'seki'], ['taba', 'yoriko', 'negai']],
];
const NEVER: SY.Shikumi[] = ['ladder', 'ronin', 'lifesum', 'retire', 'gekoku', 'family', 'plot', 'rihan', 'tobatsu', 'kura', 'shunin'];
function mk(done: string[], seed = 3) {
  const s: any = newGame('oda', 'normal', seed, '1560');
  H.startHero(s, 'maeda_toshiie'); s.hero.story = 'toshiie'; s.hero.storyDone = [...done]; s.hero.storyStart = s.year * 12 + s.month;
  const me = s.generals.maeda_toshiie;
  me.rank = done.includes('noto') ? 0 : done.includes('katoku') ? 1 : 2;
  if (done.includes('fuchu')) { const c = s.castles.find((x: any) => x.owner === 'oda' && x.governor !== 'oda_nobunaga' && x.i !== s.generals.oda_nobunaga.loc); s.hero.fuchu = c.i; c.governor = me.id; }
  if (done.includes('katoku')) { s.hero.ie = { shu: 250, kura: 300, kachu: 60, tsukare: 0 }; }
  SY.syncStorySteps(s);
  return s;
}
for (const [name, done, chap, tier, on, off] of CASES) {
  const s = mk(done);
  const c = SY.chapOf(s), t = tierOf(s);
  console.log(`${name}: 章${c} 段${t} 節目${(s.hero.career?.steps ?? []).join('・') || 'なし'} 開く ${SY.openList(s).join('・')}`);
  if (c !== chap) errs.push(`${name}: 章が${c}（${chap}のはず）`);
  if (t !== tier) errs.push(`${name}: 段が${t}（${tier}のはず）`);
  for (const k of on) if (!SY.opens(s, k)) errs.push(`${name}: ${k} が閉じている`);
  for (const k of [...off, ...NEVER]) if (SY.opens(s, k)) errs.push(`${name}: ${k} が開いている`);
  // 仕組みの側の答え
  if (TB.tabaOn(s) !== (on.includes('taba') && t >= 3)) errs.push(`${name}: 命の束の可否 ${TB.tabaOn(s)}`);
  if (YO.needsYoriko(s) !== on.includes('yoriko')) errs.push(`${name}: 寄子の可否 ${YO.needsYoriko(s)}`);
  if (YO.needsYori(s)) errs.push(`${name}: 寄親が付く`);
  if (FK.fkOn(s) !== (SY.opens(s, 'fukushin') && s.generals.maeda_toshiie.rank === 0)) errs.push(`${name}: 腹心の可否 ${FK.fkOn(s)}`);
  const kb = RHY.heroKensakuBlock(s); if (!!kb === (done.includes('noto'))) errs.push(`${name}: 献策の可否（${kb}）`);
  if (KN.hasKuni(s) !== done.includes('noto')) errs.push(`${name}: 国持ちの仕置きの可否 ${KN.hasKuni(s)}`);
  if (RP.isRonin(s) || CR.freeHero(s) || CR.goalText(s)) errs.push(`${name}: 物語の外の扱い`);
  if (GK.gekokuState(s)) errs.push(`${name}: 下剋上が出る`);
}
// 段は場面の印から: 印を足すと節目が付き、二度は付かない
{
  const s = mk(['niwa']); SY.syncStorySteps(s); if ((s.hero.career?.steps ?? []).length) errs.push('家督の前に節目が付いた');
  s.hero.storyDone.push(...P2.slice(2), 'fuchu'); SY.syncStorySteps(s); SY.syncStorySteps(s);
  const st = s.hero.career.steps; console.log('府中のあとの節目', st.join('・'), 'since', s.hero.career.since);
  if (st.join() !== 'ie,shiro' || s.hero.career.since === undefined) errs.push('府中のあとの節目が違う');
}
// 物語の人物は寄子に付かない・月を送っても落ちない
const seen = new Set<string>();
for (const [name, done] of CASES.map((x) => [x[0], x[1]] as const)) {
  const s = mk(done, 7);
  const frozen = done.includes('ryo4');
  try {
    for (let m = 0; m < 8; m++) {
      if (TB.tabaOn(s) && s.generals.maeda_toshiie.loc === s.generals.oda_nobunaga.loc) TB.tabaHyojo(s);
      const ls = H.heroMonth(s);
      if (!frozen) { await runClanAI(s, s.player); await endTurn(s); s.over = null; s.scenes = []; s.events = []; }
      else { s.month = s.month % 12 + 1; if (s.month === 1) s.year++; s.turn++; }
      H.heroEnd(s); s.hero.jun = 0;
      for (const l of ls) if (/小役|寄子|来客|席次|腹心/.test(l)) seen.add(`${name}: ${l.slice(0, 40)}`);
    }
  } catch (e) { errs.push(`${name}: 月を送って落ちた ${(e as Error).stack?.split('\n').slice(0, 3).join(' ')}`); }
  const yk = YO.yorikoOf(s);
  console.log(`${name}: 寄子 ${yk.map((g) => g.name).join('・') || 'なし'}・小役 ${(TB.tabaOf(s)?.items ?? []).length}・段 ${tierOf(s)}`);
  for (const g of yk) if (storyCast(s, g.id)) errs.push(`${name}: 物語の人物 ${g.name} が寄子に付いた`);
  if (YO.needsYoriko(s) && !yk.length) errs.push(`${name}: 寄子が付かない`);
}
console.log([...seen].slice(0, 12).join('\n'));
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
