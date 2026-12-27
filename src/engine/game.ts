// ターン進行
import { monthJuzoku } from './juzoku';
import { azukariMonth } from './azukari';
import { kuniMonth } from './kuni';
import { rihanMonth, shadows } from './rihan';
import { monthlyCoalitions } from './coalition';
import { monthlyBakufu } from './bakufu';
import { monthlyBushi } from './bushi';
import { runClanAI } from './ai';
import { aiDiplomacy, expireTreaties } from './diplomacy';
import { monthEnd } from './economy';
import { continueSieges, resolveOrders } from './orders';
import { monthlyRanks } from './ranks';
import { monthlyLife } from './life';
import { monthlyRonin } from './ronin';
import { monthlyNanban } from './nanban';
import { monthlyOn } from './on';
import { fiefAccounts, frontById, frontMerit, frontOfCastle, runFronts } from './fronts';
import { monthlyEmber, settleShioki } from './shioki';
import { delegateOf } from './delegate';
import { cleanShugodai } from './kan';
import { monthlyWorks } from './invest';
import { monthlyAnecdotes } from './anecdote';
import { runDelegation } from './delegate';
import { ikkiOrders } from './ikki';
import { monthCamps } from './jinbure';
import { fillGovernors } from './joshu';
import { checkVictory } from './ops';
import { roninSpawnMonth } from './hitode';
import { addLog, clanName, rand } from './state';
import { dyakuMonth } from './daiyaku';
import { ichidaiTick } from './ichidai';
import type { GameState } from './types';

export async function endTurn(s: GameState) {
  if (s.over) return;
  ichidaiTick(s); // 主人公の一代記: 評定の間の変わり目（第25段）
  s.reports = [];
  s.scenes = [];
  s.events = [];
  // プレイヤーの出陣命令をここでまとめて開戦（一揆勢は自ら動く）
  // 決めずにいた仕置: 方面の城は軍団長が、軍事を委任していれば当主の気性で、ほかは撫育
  settleShioki(s, (c) => {
    const f = frontOfCastle(s, c) ?? frontById(s, Object.values(s.armies).find((a) => a.hex === c.hex && a.clan === s.player)?.front);
    if (f && !f.vacant) return s.generals[f.leader];
    return delegateOf(s).military && s.clans[s.player].leader ? s.generals[s.clans[s.player].leader!] : undefined;
  });
  await runFronts(s); // 方面軍団（と軍事の委任）の出陣・移動
  ikkiOrders(s, s.player);
  await resolveOrders(s, s.player);
  frontMerit(s);
  checkVictory(s);
  if (s.over) return;
  runDelegation(s); // 委任した内政
  dyakuMonth(s); // 大名の評定で家臣に申し付けた役目（第12段）
  const order = Object.keys(s.clans).filter((c) => c !== s.player && s.clans[c].alive);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const c of order) { if (s.over) break; await aiDiplomacy(s, c); }
  if (s.hero && s.clans[s.player]?.alive) await aiDiplomacy(s, s.player); // 武将で遊ぶ: 当家（大名はAI）も外交する
  monthJuzoku(s); // 従属の移ろい（第40段）
  await monthlyCoalitions(s); // 檄と連合（包囲網）
  for (const c of order) { if (s.over) break; await runClanAI(s, c); }
  fillGovernors(s); // 城主のいない城は作らない（空いた城に任じ、誰もいなければ城番）
  monthEnd(s);
  monthlyWorks(s); // 新田開発・城の普請の進み
  fiefAccounts(s); // 領の蔵: 年貢・商いの8割と、領の兵の兵糧・給金・陪臣の恩賞
  azukariMonth(s); // 方面の預かり金: 主家からの送り
  kuniMonth(s); // 国衆の心服の移ろいと一揆の火種
  monthlyEmber(s);
  monthlyRanks(s);
  monthlyOn(s);
  for (const t of rihanMonth(s, (clan) => (gold) => { const C = s.clans[clan]; if (!C || C.gold < gold) return false; C.gold -= gold; return true; })) addLog(s, t, 'info', true); // 離反工作（担い手の工作が進む・誼が冷める）
  for (const x of shadows(s, s.player)) { const k = x.g as typeof x.g & { shadowAt?: number }; if (k.shadowAt === undefined || s.turn - k.shadowAt >= 6) { k.shadowAt = s.turn; addLog(s, `${x.g.name}に、${clanName(s, x.to)}家の誘いの影がある（恩${Math.round(x.g.on ?? 0)}）。恩賞で報いるか、目付を置いて備えたい。`, 'info', true); } } // 誘いの影
  monthlyBushi(s);
  monthlyBakufu(s);
  cleanShugodai(s); // 守護でなくなった国の守護代を外す
  monthlyLife(s);
  monthlyRonin(s);
  roninSpawnMonth(s); // 浪人が減りすぎていれば、名もない浪人が現れる
  monthlyNanban(s);
  expireTreaties(s);
  monthlyAnecdotes(s); // 逸話
  ichidaiTick(s); // 主人公の一代記: この月の変わり目（第25段）
  s.month++;
  if (s.month > 12) { s.month = 1; s.year++; }
  s.turn++;
  monthCamps(s); // 陣触の軍団が現れ、急ぎの陣触の残りが追いつく
  continueSieges(s); // 月をまたぐ城攻め
  fillGovernors(s); // 月の終わりの出来事（寝返り・死・城攻め）のあとにも
  checkVictory(s);
}

export async function runAIOnlyTurn(s: GameState) {
  // シミュレーション用: プレイヤー勢力もAIで動かす
  await runClanAI(s, s.player);
  await endTurn(s);
}
