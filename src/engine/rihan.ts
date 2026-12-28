// 離反工作（DESIGN_rihan.md）: 敵の武将の心を、何か月かかけて主家から離す。熟したら寝返りを持ちかけ、武将や城ごと得る
// 工作の手: 流言（恩を大きく下げる）・贈り物（誼を大きく上げる）・旧縁（縁のある相手に両方）。担い手一人で一人を狙い、月に一度進む
// 誼（よしみ）: 相手の武将ごと・家ごとの傾き（0〜100。毎月少しずつ冷める）。恩30未満・誼50以上で「熟した」
import { addIki, hasNa, IKI } from './ikikata';
import { goodBondOf } from './bushi';
import { presOf } from './court';
import { hexDist } from './map';
import { betray, initOn, onOf } from './on';
import { desert } from './ops';
import * as R from './rules';
import { storyProtected } from './story_guard';
import { addLog, bumpAmity, clanArmies, clanCastles, clanName, hostile, rand, humanClan } from './state';
import { isGov } from './joshu';
import type { GameState, General } from './types';

export type RihanHow = 'ryugen' | 'okuri' | 'kyuen';
export const RIHAN_NAME: Record<RihanHow, string> = { ryugen: '流言', okuri: '贈り物', kyuen: '旧縁' };
export const RIHAN = {
  RANGE: 6, // 自家の城・部隊からのヘックス（R.hx）
  COST: { ryugen: 200, okuri: 800, kyuen: 0 } as Record<RihanHow, number>, // 一度の費え（貫）
  EFF: { ryugen: { on: 8, yo: 5 }, okuri: { on: 4, yo: 15 }, kyuen: { on: 10, yo: 15 } } as Record<RihanHow, { on: number; yo: number }>,
  P0: 0.3, LO: 0.1, HI: 0.8, OUTER: 0.1, BOND: 0.15,
  POWER_W: 0.15, POWER_MAX: 0.2, // 第42段: 国力の差 log(こちら÷相手の主家)×0.15（±0.2まで）。寝返りは勝ちそうな側へ流れる
  CHA_DIV: 200, // 第42段: 相手の主君の魅力 −(魅力−50)÷200。魅力の高い主君の家臣は離れにくい
  PRES_MAX: 0.15, // 威信の差による上乗せは±15%まで（第41段: 将軍家の威信135で、どの城主も寝返らせていた）
  EXPOSE: 0.1, EXPOSE_AMITY: -10, EXPOSE_ON: 5, CAUGHT: 0.1, // 外れた時の露見（相手の家との仲・相手の恩の引き締め・担い手が捕らわれる）
  RIPE_ON: 30, RIPE_YO: 50, // 熟した: 恩30未満・誼50以上
  TEMPT0: 0.5, TEMPT_FAIL_ON: 10, // 寝返りを持ちかける: 0.5＋誼÷200−恩÷100。外れれば恩+10・誼は半分
  DECAY: 1, // 誼は毎月−1
  METSUKE: 200, // 目付: 自家への工作の見込みを (目付の知略−50)÷200 だけ下げ、露見を二倍に
  SHADOW_ON: 30, SHADOW_YO: 30, // 誘いの影: 恩30未満で、他家への誼が30以上
  AI_INT: 65, AI_MIN_P: 0.3,
};
type RX = { rihanW?: { target: string; how: RihanHow; clan: string; since: number }; yoshimi?: Record<string, number>; pledge?: { clan: string; until: number } };
const G = (g: General) => g as General & RX;
export const yoshimiOf = (g: General, clan: string) => G(g).yoshimi?.[clan] ?? 0;
export const workOf = (g: General) => G(g).rihanW ?? null;
export const pledgeOf = (s: GameState, g: General) => { const p = G(g).pledge; return p && p.until >= s.turn ? p : null; };
const leaderOf = (s: GameState, g: General) => !!g.clan && s.clans[g.clan]?.leader === g.id;
const metsukeOf = (s: GameState, clan: string): General | null => { const id = (s as GameState & { metsuke?: Record<string, string> }).metsuke?.[clan]; const g = id ? s.generals[id] : null; return g && g.clan === clan && g.status !== 'dead' && g.status !== 'captive' ? g : null; };
export function setMetsuke(s: GameState, clan: string, gid: string | null) { const S = s as GameState & { metsuke?: Record<string, string> }; S.metsuke ??= {}; if (gid) S.metsuke[clan] = gid; else delete S.metsuke[clan]; }
export const metsuke = metsukeOf;

// 狙える武将: 敵対している家の武将（当主・一門・主人公・物語に守られた者は除く）。自家の城・部隊から6ヘックスほど以内
export function rihanTargets(s: GameState, clan: string): General[] {
  const from = [...clanCastles(s, clan).map((c) => c.hex), ...clanArmies(s, clan).map((a) => a.hex)];
  const at = (g: General) => (g.army !== null && s.armies[g.army] ? s.armies[g.army].hex : s.castles[g.loc]?.hex);
  return Object.values(s.generals).filter((g) => g.clan && g.clan !== clan && hostile(s, clan, g.clan) && !g.kin && !g.ikki && !leaderOf(s, g) && g.id !== s.hero?.id && !storyProtected(s, g.id)
    && ['free', 'governor', 'army', 'camp', 'bugyo', 'tsukai'].includes(g.status) && (() => { const h = at(g); return h !== undefined && from.some((f) => hexDist(f, h) <= R.hx(RIHAN.RANGE)); })());
}
// 一度の工作の見込み
// 国衆の心服（kuni.ts）: 低いほど調略に乗りやすい（(50−心服)÷200）。循環を避けて値だけ読む
// 国力（diplomacy.clanPower と同じ式。循環を避けてここで数える）
const powerOf = (s: GameState, clan: string) => clanArmies(s, clan).reduce((t, a) => t + a.troops * a.morale, 0) + clanCastles(s, clan).reduce((t, c) => t + c.garrison * 0.5, 0);
export const rihanPower = (s: GameState, clan: string, foe: string | null) => (foe ? Math.max(-RIHAN.POWER_MAX, Math.min(RIHAN.POWER_MAX, Math.log(Math.max(1, powerOf(s, clan)) / Math.max(1, powerOf(s, foe))) * RIHAN.POWER_W)) : 0);
export const rihanCha = (s: GameState, foe: string | null) => { const l = foe ? s.clans[foe]?.leader : null; const g = l ? s.generals[l] : null; return g ? -(g.cha - 50) / RIHAN.CHA_DIV : 0; };
const kunishuRihan = (t: General) => { const k = (t as General & { kshin?: number }).kshin; return k === undefined ? 0 : (50 - k) / 200; };
export function rihanChance(s: GameState, w: General, t: General, how: RihanHow, clan: string): number {
  const due = Math.max(0, Math.round(t.merit - (t.paid ?? t.merit)));
  const outer = t.formerClan || t.tozama || t.outer ? RIHAN.OUTER : 0;
  const bond = goodBondOf(w, t) ? RIHAN.BOND : 0;
  const kyuen = how === 'kyuen' && !bond && !(t.formerClan && t.formerClan === w.formerClan) ? -0.2 : 0; // 旧縁は、縁か同じ旧主がないと効きにくい
  const mt = t.clan ? metsukeOf(s, t.clan) : null, guard = mt ? Math.max(0, (mt.int - 50) / RIHAN.METSUKE) : 0;
  const p = RIHAN.P0 + (w.int - t.int) / 100 + (50 - onOf(t)) / 200 + due / 200 + outer + bond + Math.max(-RIHAN.PRES_MAX, Math.min(RIHAN.PRES_MAX, (presOf(s, clan) - presOf(s, t.clan)) / 200)) + rihanPower(s, clan, t.clan) + rihanCha(s, t.clan) + kyuen - guard + kunishuRihan(t) + (s.hero && (w.id === s.hero.id || w.liege === s.hero.id) && hasNa(s, 'cho') ? IKI.RIHAN : 0); // 調略家
  if (t.clan === R.IKKI_CLAN) return R.MONTO.RIHAN; /* 本願寺の坊官・門徒の将は法主を見限らない（第35段） */
  return Math.max(RIHAN.LO, Math.min(RIHAN.HI, p));
}
export const ripe = (t: General, clan: string) => onOf(t) < RIHAN.RIPE_ON && yoshimiOf(t, clan) >= RIHAN.RIPE_YO;
export const temptChance = (t: General, clan: string) => Math.max(0.1, Math.min(0.95, RIHAN.TEMPT0 + yoshimiOf(t, clan) / 200 - onOf(t) / 100));
const bumpOn = (g: General, d: number) => { g.on = Math.max(0, Math.min(100, onOf(g) + d)); };
const bumpYo = (g: General, clan: string, d: number) => { const x = G(g); x.yoshimi ??= {}; x.yoshimi[clan] = Math.max(0, Math.min(100, (x.yoshimi[clan] ?? 0) + d)); };

// 担い手を決める（その月から工作が進む）・やめる
export function assignRihan(s: GameState, w: General, t: General | null, how: RihanHow, clan: string) { const x = G(w); if (!t) { x.rihanW = undefined; return; } x.rihanW = { target: t.id, how, clan, since: s.turn }; }
// 担い手は使者を通じて工作するので、出陣中・城主の役目のままでも進む（病・捕らわれの間は止まる）
export const rihanBlock = (s: GameState, w: General, clan: string): string | null => (w.clan !== clan ? '自家の者でない' : w.status === 'captive' ? '捕らわれている' : w.sick ? '病に伏している' : null);

// 一度の工作（毎月の処理・武将の画面の行い）。pay: 費えを払う（払えなければ進まない）。返すのは知らせの文
export function doRihan(s: GameState, w: General, t: General, how: RihanHow, clan: string, pay: (gold: number) => boolean): { ok: boolean; text: string; mine: boolean } {
  const mine = clan === s.player || t.clan === s.player || w.id === s.hero?.id;
  if (!t.clan || !hostile(s, clan, t.clan) || t.status === 'dead') { G(w).rihanW = undefined; return { ok: false, text: `${t.name}への工作はもう要らない`, mine }; }
  if (!pay(RIHAN.COST[how])) return { ok: false, text: `${RIHAN_NAME[how]}の費え${RIHAN.COST[how]}貫が足りない`, mine };
  const p = rihanChance(s, w, t, how, clan);
  if (rand(s) < p) {
    const e = RIHAN.EFF[how]; bumpOn(t, -e.on); bumpYo(t, clan, e.yo); if (s.hero && (w.id === s.hero.id || w.liege === s.hero.id)) addIki(s, 'cho');
    return { ok: true, text: `${w.name}の${RIHAN_NAME[how]}が効いた。${t.name}（${clanName(s, t.clan)}家）の主家への恩−${e.on}・こちらへの誼+${e.yo}（恩${Math.round(onOf(t))}・誼${yoshimiOf(t, clan)}${ripe(t, clan) ? '。寝返りを持ちかけられる' : ''}）。`, mine };
  }
  const mt = metsukeOf(s, t.clan), ex = rand(s) < RIHAN.EXPOSE * (mt ? 2 : 1);
  if (!ex) return { ok: true, text: `${w.name}の${RIHAN_NAME[how]}は、${t.name}には効かなかった（見込み${Math.round(p * 100)}%）。`, mine };
  bumpAmity(s, clan, t.clan, RIHAN.EXPOSE_AMITY); bumpOn(t, RIHAN.EXPOSE_ON);
  let caught = '';
  if (rand(s) < RIHAN.CAUGHT && w.id !== s.hero?.id) { G(w).rihanW = undefined; w.status = 'captive'; w.captor = t.clan; w.army = null; caught = `${w.name}は捕らえられた。`; }
  addLog(s, `${clanName(s, clan)}家の工作が${clanName(s, t.clan)}家に露見した${mt ? `（目付の${mt.name}が見破った）` : ''}。`, 'info', mine);
  return { ok: true, text: `${w.name}の${RIHAN_NAME[how]}は露見した。${clanName(s, t.clan)}家は引き締めにかかり、${t.name}の恩+${RIHAN.EXPOSE_ON}。${caught}`, mine };
}

// 寝返りを持ちかける（熟した相手）。相手の立場で形が変わる
export function tempt(s: GameState, t: General, clan: string): { ok: boolean; text: string } {
  if (!ripe(t, clan) || !t.clan) return { ok: false, text: 'まだ熟していない（恩30未満・誼50以上で持ちかけられる）' };
  const from = t.clan, p = temptChance(t, clan);
  if (rand(s) >= p) { bumpOn(t, RIHAN.TEMPT_FAIL_ON); bumpYo(t, clan, -Math.round(yoshimiOf(t, clan) / 2)); return { ok: true, text: `${t.name}は思い直した（見込み${Math.round(p * 100)}%）。主家への恩+${RIHAN.TEMPT_FAIL_ON}・誼は半分に。` }; }
  const C = s.castles.find((c) => c.governor === t.id && c.owner === from);
  let text: string;
  if (C) { betray(s, C, t, clan); text = `${t.name}は${C.name}ごと寝返った！`; }
  else if (t.army !== null && s.armies[t.army]) { G(t).pledge = { clan, until: s.turn + 2 }; text = `${t.name}は内通を約した。次の合戦の始めに、率いる隊ごと寝返る。`; }
  else if (s.castles[t.loc]?.owner === from && t.status !== 'free') { const c = s.castles[t.loc]; c.naio = s.turn + 1; c.naioBy = clan; text = `${t.name}は${c.name}で内応を約した。来月までに攻めれば、城門が開く。`; }
  else {
    const home = clanCastles(s, clan).sort((a, b) => hexDist(a.hex, s.castles[t.loc]?.hex ?? a.hex) - hexDist(b.hex, s.castles[t.loc]?.hex ?? b.hex))[0];
    desert(s, t, `${t.name}は${clanName(s, from)}家を去った`);
    t.clan = clan; t.status = 'free'; t.formerClan = from; if (home) t.loc = home.i; initOn(s, t, true); G(t).yoshimi = {};
    text = `${t.name}は${clanName(s, from)}家を去り、${clanName(s, clan)}家に仕えた。`;
  }
  G(t).yoshimi = { ...(G(t).yoshimi ?? {}), [clan]: 0 };
  addLog(s, `${text}（${clanName(s, clan)}家の離反工作）`, 'info', clan === s.player || from === s.player);
  return { ok: true, text };
}

// 毎月: 担い手の工作が進む・誼が冷める（自動の大名の工作は ai.ts の aiRihan で担い手を決める）
export function rihanMonth(s: GameState, payOf: (clan: string, w: General) => (gold: number) => boolean): string[] {
  const out: string[] = [];
  for (const g of Object.values(s.generals)) {
    const x = G(g);
    if (x.yoshimi) for (const k of Object.keys(x.yoshimi)) { x.yoshimi[k] = Math.max(0, x.yoshimi[k] - RIHAN.DECAY); if (!x.yoshimi[k]) delete x.yoshimi[k]; }
    const w = x.rihanW; if (!w || w.since === s.turn) continue; // 決めた月はまだ進まない（来月から）
    const t = s.generals[w.target];
    if (!t || g.clan !== w.clan || ['dead', 'captive', 'ronin'].includes(g.status)) { x.rihanW = undefined; continue; }
    if (rihanBlock(s, g, w.clan)) continue; // 出陣・役目・病の月は進まない（担い手のまま）
    const r = doRihan(s, g, t, w.how, w.clan, payOf(w.clan, g));
    if (r.mine && w.clan === s.player) out.push(r.text);
  }
  return out;
}
// 誘いの影: 恩が低く、他家への誼が高い自家の武将（遊び手への知らせ）
export function shadows(s: GameState, clan: string): { g: General; to: string; yo: number }[] {
  const out: { g: General; to: string; yo: number }[] = [];
  for (const g of Object.values(s.generals)) {
    if (g.clan !== clan || g.status === 'dead' || g.id === s.hero?.id || leaderOf(s, g) || onOf(g) >= RIHAN.SHADOW_ON) continue;
    const y = G(g).yoshimi ?? {}, best = Object.entries(y).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= RIHAN.SHADOW_YO) out.push({ g, to: best[0], yo: best[1] });
  }
  return out;
}
// 自動の大名の手の選び方: 恩が高いうちは流言で下げ、下がったら贈り物（縁があれば旧縁）で誼を積む
const aiHow = (w: General, t: General): RihanHow => (onOf(t) >= RIHAN.RIPE_ON + 5 ? 'ryugen' : goodBondOf(w, t) ? 'kyuen' : 'okuri');
// 自動の大名: 知略の高い待機の武将を担い手にして、見込み×値打ちの高い相手を狙う。熟した相手には持ちかける
export function aiRihan(s: GameState, clan: string) {
  const C = s.clans[clan]; if (!C?.alive || humanClan(s, clan)) return;
  for (const t of rihanTargets(s, clan)) if (ripe(t, clan) && rand(s) < 0.5) tempt(s, t, clan);
  // 工作中の担い手: 恩が十分に下がったら、贈り物（縁があれば旧縁）で誼を積む段に移る
  for (const g of Object.values(s.generals)) { const w = G(g).rihanW; if (!w || w.clan !== clan) continue; const t = s.generals[w.target]; if (t) w.how = aiHow(g, t); }
  const busy = new Set(Object.values(s.generals).filter((g) => G(g).rihanW).map((g) => G(g).rihanW!.target));
  const ws = Object.values(s.generals).filter((g) => g.clan === clan && !['dead', 'captive', 'young', 'ronin'].includes(g.status) && g.int >= RIHAN.AI_INT && !g.sick && !G(g).rihanW && g.id !== C.leader);
  if (!ws.length || C.gold < 2000) return;
  const w = ws.sort((a, b) => b.int - a.int)[0];
  let best: { t: General; how: RihanHow; v: number } | null = null;
  for (const t of rihanTargets(s, clan)) {
    if (busy.has(t.id)) continue;
    const how = aiHow(w, t), p = rihanChance(s, w, t, how, clan); if (p < RIHAN.AI_MIN_P) continue;
    const v = p * (isGov(s, t) ? 3 : 1) * (1 + (50 - onOf(t)) / 50) * (1 + yoshimiOf(t, clan) / 50);
    if (!best || v > best.v) best = { t, how, v };
  }
  if (best) assignRihan(s, w, best.t, best.how, clan);
}
