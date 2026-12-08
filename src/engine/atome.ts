// 跡目の評定（SPEC_v3 13.4・PLAN_v3 2-9）: 主君が亡くなり、主人公が家中第一の臣（段7）なら、家督の決まった直後に跡目の評定が開かれる。
// 四つの道:
// - 後見: 跡目が幼い（20歳未満）か器が足りない（統率＋魅力100未満）なら、その後見として家を預かる（大名の遊び方へ。家の名は主家のまま）。
// - 継ぐ: 家中の重臣の半ば以上が味方なら、自ら家督を継ぐと名乗り出られる。
// - 割る: 味方の重臣を城ごと連れて家を割る（いまの謀反の流れ。府中に戻って旗を揚げる）。
// - 身を引く: 新しい当主に仕え続ける（覚えは50から）。
// 後見・継ぐが通らなければ、ほかの重臣が跡目を制する（相談4: 家中で続ける）。敵方の重臣がいればその者が新しい主君になり（跡目は一門として残る）、
// いなければ跡目がそのまま継ぐ。主人公は段7のまま、その家中に残る（新しい主君との親しさは30から）。
import { zRoll } from './zessen';
import { jushinOf, haOf } from './hitto';
import { tierOf } from './ladder';
import { addLog, clanName } from './state';
import type { GameState, General } from './types';

export const ATOME = {
  YOUNG: 20, WEAK: 100, // 後見できる跡目: 20歳未満か、統率＋魅力100未満
  KOUKEN0: 0.35, SUP_W: 0.5, FAVOR_W: 200, // 後見の見込み: 0.35＋味方の割合×0.5＋(主君との親しさ−50)÷200
  TSUGU_SUP: 0.5, TSUGU0: 0.2, TSUGU_W: 0.6, // 継ぐ: 味方が半ば以上で名乗り出られ、0.2＋味方の割合×0.6
  HIKU_FAVOR: 50, LOSE_FAVOR: 30,
};
export type AtomeWay = 'kouken' | 'tsugu' | 'waru' | 'hiku';
export const ATOME_NAME: Record<AtomeWay, string> = { kouken: '後見となる', tsugu: '自ら継ぐ', waru: '家を割る', hiku: '身を引く' };
type AX = { atome?: { turn: number; old: string | null; heir: string }; kouken?: string; favor: number; id: string; pact?: string[] };
const X = (s: GameState) => s.hero as unknown as AX;
const meOf = (s: GameState) => s.generals[X(s).id];
export const atomeOf = (s: GameState) => { const a = X(s)?.atome; if (!a) return null; const me = meOf(s); return me.clan && tierOf(s) === 7 && s.clans[me.clan]?.leader === a.heir ? a : null; };
const ageOf = (s: GameState, g: General) => (g.born ? s.year - g.born : 30);
export function atomeSupport(s: GameState): { mikata: General[]; teki: General[]; all: General[]; ratio: number } {
  const all = jushinOf(s).filter((g) => g.id !== atomeOf(s)?.heir), mikata = all.filter((g) => haOf(s, g) === 'mikata'), teki = all.filter((g) => haOf(s, g) === 'teki');
  return { mikata, teki, all, ratio: all.length ? mikata.length / all.length : 0 };
}
// 道ごとの見込みと、選べない理由
export function atomeWays(s: GameState): { way: AtomeWay; p: number; block: string | null }[] {
  const a = atomeOf(s); if (!a) return [];
  const heir = s.generals[a.heir], sup = atomeSupport(s), H = X(s);
  const weak = ageOf(s, heir) < ATOME.YOUNG || heir.lea + heir.cha < ATOME.WEAK;
  const kp = Math.max(0.05, Math.min(0.9, ATOME.KOUKEN0 + sup.ratio * ATOME.SUP_W + (H.favor - 50) / ATOME.FAVOR_W));
  const tp = Math.max(0.05, Math.min(0.9, ATOME.TSUGU0 + sup.ratio * ATOME.TSUGU_W));
  return [
    { way: 'kouken', p: kp, block: weak ? null : `${heir.name}は若くも頼りなくもない（${ageOf(s, heir)}歳・統率${heir.lea}・魅力${heir.cha}）` },
    { way: 'tsugu', p: tp, block: sup.ratio >= ATOME.TSUGU_SUP ? null : `重臣の半ば以上が味方でないと名乗り出られない（味方${sup.mikata.length}／${sup.all.length}人）` },
    { way: 'waru', p: 1, block: null },
    { way: 'hiku', p: 1, block: null },
  ];
}
// 主人公を当主にする（後見・継ぐ）。跡目は一門として残る
function takeHouse(s: GameState, heir: General, kouken: boolean) {
  const me = meOf(s), C = s.clans[me.clan!];
  C.leader = me.id; me.rank = 0; heir.kin = true;
  if (kouken) X(s).kouken = heir.id;
}
// 後見・継ぐ・身を引く（家を割るのは画面で謀反の流れへ: prepWaru のあと career.ts の rebel）
// 跡目の評定を制するほかの重臣: 敵方の重臣のうち功績の一番の者（いなければ、味方でない重臣のうち功績の一番で、跡目より器の大きい者）
export function rivalOf(s: GameState): General | undefined {
  const a = atomeOf(s); if (!a) return undefined;
  const heir = s.generals[a.heir], sup = atomeSupport(s), ok = (g: General) => !['young', 'captive', 'dead', 'ronin'].includes(g.status);
  const byMerit = (x: General, y: General) => y.merit - x.merit;
  return sup.teki.filter(ok).sort(byMerit)[0] ?? sup.all.filter((g) => ok(g) && haOf(s, g) !== 'mikata' && g.lea + g.cha > heir.lea + heir.cha).sort(byMerit)[0];
}
// ほかの重臣が家を奪う（相談4）: その者が当主になり、方面を率いていれば方面は空く。跡目は一門として残る
function seizeHouse(s: GameState, rival: General, heir: General) {
  const C = s.clans[rival.clan!];
  C.leader = rival.id; rival.rank = 0; heir.kin = true;
  delete rival.bugyo; if (rival.status === 'tsukai' || rival.status === 'bugyo') rival.status = 'free';
  for (const f of s.fronts ?? []) if (!f.vacant && f.leader === rival.id) { f.vacant = true; f.policy = 'defend'; f.target = null; }
}
export function decideAtome(s: GameState, way: AtomeWay): { ok: boolean; text: string; lord?: boolean; rival?: string } {
  const ws = atomeWays(s), w = ws.find((x) => x.way === way); if (!w) return { ok: false, text: '跡目の評定は開かれていない' };
  if (w.block) return { ok: false, text: w.block };
  const a = atomeOf(s)!, me = meOf(s), H = X(s), heir = s.generals[a.heir], cn = clanName(s, me.clan!);
  if (way === 'waru') return { ok: false, text: '家を割るのは謀反の流れで' };
  const rival = rivalOf(s); // 評定を閉じる前に決める
  H.atome = undefined;
  if (way === 'hiku') { H.favor = ATOME.HIKU_FAVOR; addLog(s, `跡目の評定で、${me.name}は${heir.name}を主と仰いだ。`, 'info', true); return { ok: true, text: `跡目の評定で身を引き、${heir.name}を新たな主と仰いだ（覚えは${ATOME.HIKU_FAVOR}から）。` }; }
  if (zRoll(s, w.p)) { /* 跡目の評定の舌戦で決まっていればその勝ち負け（zessen.ts） */
    takeHouse(s, heir, way === 'kouken');
    addLog(s, way === 'kouken' ? `跡目の評定で、${me.name}が${heir.name}の後見として${cn}家を預かった。` : `跡目の評定で、${me.name}が${cn}家の家督を継いだ。`, 'info', true);
    return { ok: true, lord: true, text: way === 'kouken' ? `跡目の評定を制し、${heir.name}の後見として${cn}家を預かることになった（見込み${Math.round(w.p * 100)}%）。` : `跡目の評定を制し、自ら${cn}家の家督を継いだ（見込み${Math.round(w.p * 100)}%）。` };
  }
  H.favor = ATOME.LOSE_FAVOR;
  if (rival) { seizeHouse(s, rival, heir); addLog(s, `跡目の評定で、${rival.name}が${heir.name}を退けて${cn}家の主となった。`, 'info', true); }
  else addLog(s, `跡目の評定は${heir.name}に決まった。`, 'info', true);
  return { ok: false, rival: rival?.id, text: `跡目の評定で${ATOME_NAME[way]}と名乗り出たが、${rival ? `${rival.name}らに` : ''}押し切られた（見込み${Math.round(w.p * 100)}%）。${rival ? `${rival.name}が${heir.name}を退けて${cn}家の主となった。${me.name}は家中第一の臣のまま、新しい主君の家中に残る` : `${heir.name}が家を継ぎ、${me.name}は新しい主君に疎まれている`}（覚えは${ATOME.LOSE_FAVOR}から）。` };
}
// 家を割る支度: 味方の重臣を謀反の味方の約束に入れる（城ごとついて来る）
export function prepWaru(s: GameState): General[] {
  const H = X(s), sup = atomeSupport(s);
  H.pact = [...new Set([...(H.pact ?? []), ...sup.mikata.map((g) => g.id)])];
  H.atome = undefined;
  return sup.mikata;
}
