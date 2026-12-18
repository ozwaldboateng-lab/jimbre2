// 物語（前田利家 ― 残り火）の試験用の保存を作る: 帰参（1560年）から、指定の出来事の手前まで、場面を当てながら月を送る（頭なし）
// 使い方: npx esbuild tools/mk_story_save.ts --bundle --platform=node --format=esm --outfile=<作業用>/mk_story_save.mjs && node <作業用>/mk_story_save.mjs <出力JSON> [止める出来事の id（既定 katoku）] [答えの番号 0〜2]
// 例: katoku（1568年末。e2e_story2・e2e_teh）・nanao（1577年8月。e2e_story3）・ato（賤ヶ岳のあと。e2e_story4・e2e_teh_ryo）・michiru（根を張るのあと。e2e_story5）
// 場面の問いはいつも同じ番号で答え（賤ヶ岳は「陣を退く」）、部の切れ目では画面と同じく世の中をシナリオに合わせ直す。出来事のない月は「月日を送る」で二か月前まで跳ぶ。
// 治める城（府中・七尾・加賀）は毎月少し治める（画面の試験で府中を持たせるのと同じ形にするため）
import { writeFileSync } from 'node:fs';
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as M from '../src/engine/maeda';
import * as SB from '../src/engine/storyBan';
import { NODES } from '../src/data/story_toshiie2';
import type { Beat } from '../src/data/story_toshiie';
import { carryHero, nextStory, storyDue, storyJump } from '../src/engine/story2';
import { domainOf } from '../src/engine/story4';
import { calendarStep, frozen } from '../src/engine/story5';
import { storyKit } from '../src/engine/tehodoki';
import { runClanAI } from '../src/engine/ai';
import { endTurn } from '../src/engine/game';
const [out, stop = 'katoku', pickArg] = process.argv.slice(2);
const PICK = +(pickArg ?? 0);
let g: any = newGame('oda', 'normal', undefined, '1560');
H.startHero(g, 'maeda_toshiie');
g.hero.story = 'toshiie'; g.hero.storyStart = g.year * 12 + g.month; g.hero.favor = 40; g.hero.gold = 100;
if (g.clans.matsudaira?.alive) g.treaties.push({ a: 'oda', b: 'matsudaira', kind: 'alliance', start: g.turn, until: g.turn + 120 }); // 清洲同盟（ui/story.ts の toHero と同じ）
storyKit(g);
const ym = () => g.year * 12 + g.month;
// 場面の問いに答える（続く問いも）。賤ヶ岳は本筋（陣を退く）
function walk(beats: Beat[], depth = 0) {
  for (const b of beats) if (b.ban) SB.storyBanEnd(g, b.ban, SB.storyBan(g, b.ban)); /* 第15段: 盤は任せて進む */ else if (b.ask && depth < 12) {
    const n = NODES[b.ask]; if (!n) continue;
    const ch = n.choices.find((c) => c.next === '@shizu_hiku') ?? n.choices[Math.min(PICK, n.choices.length - 1)];
    const r = M.storyChoose(g, b.ask, ch.id); walk(r.beats, depth + 1);
  }
}
function govern() { for (const i of domainOf(g)) { const c = g.castles[i]; if (!c || c.owner !== g.generals[g.hero.id].clan) continue; c.chian = Math.min(100, c.chian + 3); c.ember = Math.max(0, (c.ember ?? 0) - 5); } }
for (let m = 0; m < 900; m++) {
  { const n = nextStory(g); if (!n || (n.id === stop && (!n.at || n.at(g) <= ym() + 1))) break; } // 出来事の前の月まで
  const ev = storyDue(g);
  if (ev) {
    walk(ev.beats);
    const ls = [...M.takeNotes(), ...(ev.apply?.(g) ?? [])];
    console.log(`${g.year}年${g.month}月 場面 ${ev.id} ${ls.join(' ').slice(0, 120)}`);
    if (ev.reset) { const old = g; g = newGame('oda', 'normal', undefined, ev.reset); H.startHero(g, old.hero.id); carryHero(old, g); console.log(`  世の中を ${ev.reset} に合わせ直した`); }
    if (g.hero.over) { console.log('物語の終わり', String(g.hero.over).slice(0, 80)); break; }
    continue;
  }
  { const n = nextStory(g); if (n?.at && n.at(g) > ym() + 2) { const back = 2; const j = storyJump(g); g.turn -= back; const m0 = ym() - 1 - back; g.year = Math.floor(m0 / 12); g.month = m0 % 12 + 1; console.log(j.join(' ')); } }
  govern();
  H.heroMonth(g);
  if (frozen(g)) calendarStep(g);
  else { await runClanAI(g, g.player); await endTurn(g); g.over = null; g.scenes = []; g.events = []; }
  const end = H.heroEnd(g); if (end) { console.log('途切れた', end); process.exit(1); }
  g.hero.jun = 0; storyKit(g);
}
M.takeNotes();
console.log(`${g.year}年${g.month}月 次は ${nextStory(g)?.id} 身分 ${g.generals.maeda_toshiie.rank} 家 ${g.generals.maeda_toshiie.clan} 節目 ${(g.hero.career?.steps ?? []).join('・')} 金 ${g.hero.gold}`);
writeFileSync(out, JSON.stringify(g));
