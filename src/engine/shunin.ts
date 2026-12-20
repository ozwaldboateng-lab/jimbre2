// 城を持って始める（宿老・城主だった侍大将。物語の外）: 始まりの場面（広間の主君の言葉・同輩の挨拶・入城）と、主君から言い渡される一年の目当て
// 場面は kumiev の 'shunin'・'mokuOk'・'mokuNg' を ryokake.ts の evBeats から。セリフは data/shunin_kake.ts
import { relUp } from './najimi';
import type { Beat } from '../data/story_toshiie';
import * as K from '../data/shunin_kake';
import { hasStep } from './career';
import { heroOf } from './hero';
import { pushKumi, type KumiEv } from './kumiev';
import { temperOf } from './lines';
import { hexDist } from './map';
import { addMerit } from './ranks';
import { addFame } from './roninplay';
import * as R from './rules';
import { clanName, garrisonMax, hostile } from './state';
import type { GameState, General } from './types';
import { opens } from './shikumi';

export const SHUNIN = { MONTHS: 12, CHIAN_UP: 15, CHIAN_MIN: 60, CHIAN_MAX: 85, CHIAN_OK: 55, HEI: 0.8, RANGE: 4, PEERS: 3, OK_FAVOR: 8, OK_MERIT: 30, OK_FAME: 3, NG_FAVOR: 6, PEER_REL: { warm: 10, rival: -5, watch: 0 } };
export type MokuKind = 'chian' | 'hei' | 'otosu';
export interface Moku { kind: MokuKind; c: number; need: number; target?: number; until: number; done?: boolean }
type SX = { moku?: Moku; favor: number; rel: Record<string, number>; story?: string };
const X = (s: GameState) => s.hero as unknown as SX;

function hash(str: string) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }
const pick = <T>(arr: readonly T[], key: string): T => arr[hash(key) % arr.length];
const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const lordOf = (s: GameState): General | null => { const me = heroOf(s); const id = me?.clan ? s.clans[me.clan]?.leader : null; return id ? s.generals[id] ?? null : null; };

// 近くの敵の家（預かる城から近い順）
function foeNear(s: GameState, c: number): { clan: string; castle: number } | null {
  const me = heroOf(s)!, home = s.castles[c];
  const fs = s.castles.filter((x) => x.owner && x.owner !== me.clan && hostile(s, me.clan!, x.owner)).sort((a, b) => hexDist(a.hex, home.hex) - hexDist(b.hex, home.hex));
  return fs[0] ? { clan: fs[0].owner!, castle: fs[0].i } : null;
}
export const originOf = (s: GameState, g: General): 'kin' | 'fudai' | 'tozama' => (g.kin ? 'kin' : g.formerClan || g.tozama ? 'tozama' : 'fudai');
// 同輩: 同じ身分の家中の者（当主・自分を除く）。気性と親しさで、好意・張り合う・様子見
export function peersOf(s: GameState): { g: General; how: 'warm' | 'rival' | 'watch' }[] {
  const me = heroOf(s)!, L = lordOf(s), H = X(s);
  return Object.values(s.generals).filter((g) => g.clan === me.clan && g.id !== me.id && g.id !== L?.id && g.rank === me.rank && g.status !== 'dead' && g.status !== 'captive')
    .sort((a, b) => b.merit - a.merit).slice(0, SHUNIN.PEERS)
    .map((g) => {
      const t = temperOf(g), rel = H.rel[g.id] ?? 0;
      const how: 'warm' | 'rival' | 'watch' = rel >= 30 || (!!g.kin && !!me.kin) ? 'warm' : t === 'gentle' || t === 'steady' ? 'warm' : 'watch';
      return { g, how };
    })
    .map((p, i, all) => { // 張り合うのは一人だけ: 気性の荒い・切れる者のうち、功績が自分に近いか上の者
      const r = all.filter((x) => x.how === 'watch' && x.g.merit >= me.merit * 0.7)[0];
      return r && p === r ? { ...p, how: 'rival' as const } : p;
    });
}

// 目当てを決める: 治安が低ければ治安、宿老で近くに敵の城があれば落とす、ほかは兵を集める
function makeMoku(s: GameState, c: number): Moku {
  const me = heroOf(s)!, home = s.castles[c], until = s.turn + SHUNIN.MONTHS;
  const gmax = garrisonMax(home), tgt = s.clans[me.clan!].target;
  // 落とせ: 主君の狙う家（領主が攻めてよい相手）の城が近くにある時だけ
  const near = tgt ? s.castles.filter((x) => x.owner === tgt && hexDist(x.hex, home.hex) <= R.hx(SHUNIN.RANGE)).sort((a, b) => hexDist(a.hex, home.hex) - hexDist(b.hex, home.hex))[0] : undefined;
  if (home.chian < SHUNIN.CHIAN_OK) return { kind: 'chian', c, need: Math.min(SHUNIN.CHIAN_MAX, Math.max(SHUNIN.CHIAN_MIN, Math.round(home.chian) + SHUNIN.CHIAN_UP)), until };
  if (me.rank === 0 && near) return { kind: 'otosu', c, need: 1, target: near.i, until };
  const hei = home.garrison < gmax * SHUNIN.HEI;
  if (hei && (hash(me.id) % 2 === 0 || home.garrison < gmax * 0.5)) return { kind: 'hei', c, need: Math.round(gmax * SHUNIN.HEI / 100) * 100, until };
  return { kind: 'chian', c, need: Math.min(SHUNIN.CHIAN_MAX, Math.round(home.chian) + SHUNIN.CHIAN_UP), until };
}
export function mokuText(s: GameState, m: Moku) {
  return fill(K.GOAL_TEXT[m.kind], { castle: s.castles[m.c].name, need: m.kind === 'hei' ? m.need.toLocaleString('ja-JP') : String(m.need), target: m.target !== undefined ? s.castles[m.target].name : '' });
}
export const mokuOf = (s: GameState) => (s.hero ? X(s).moku : undefined);

// 始める時（ui/hero.ts の begin から）: 城を持って始めたなら、始まりの場面と一年の目当て
export function shuninStart(s: GameState, c: number | undefined): string[] {
  if (!s.hero || !opens(s, 'shunin') || X(s).story || c === undefined || !hasStep(s, 'shiro')) return [];
  const me = heroOf(s)!; if (!me.clan || me.rank > 1) return [];
  const f = foeNear(s, c);
  const m = makeMoku(s, c); X(s).moku = m;
  for (const p of peersOf(s)) { const H = X(s); H.rel[p.g.id] = Math.max(-100, Math.min(100, (H.rel[p.g.id] ?? 0) + relUp(s, p.g.id, SHUNIN.PEER_REL[p.how]))); }
  pushKumi(s, { k: 'shunin', c, clan: f?.clan });
  return [`主君から一年の目当てを言い渡された: ${mokuText(s, m)}（${SHUNIN.MONTHS}か月のうち。果たせば主君との親しさ+${SHUNIN.OK_FAVOR}・功績+${SHUNIN.OK_MERIT}）。`];
}

// 月ごと（武将の画面・領主の画面の月の終わり）: 目当ての首尾
export function shuninMonth(s: GameState): string[] {
  if (!s.hero || !opens(s, 'shunin')) return [];
  const H = X(s), m = H.moku; if (!m || m.done) return [];
  const me = heroOf(s)!, c = s.castles[m.c];
  const ok = m.kind === 'chian' ? c.owner === me.clan && c.chian >= m.need : m.kind === 'hei' ? c.owner === me.clan && c.garrison >= m.need : m.target !== undefined && s.castles[m.target].owner === me.clan;
  if (ok) {
    m.done = true; H.favor = Math.min(100, H.favor + SHUNIN.OK_FAVOR); addMerit(s, me.id, SHUNIN.OK_MERIT); addFame(s, SHUNIN.OK_FAME);
    pushKumi(s, { k: 'mokuOk' });
    return [`一年の目当て（${mokuText(s, m)}）を果たした。主君との親しさ+${SHUNIN.OK_FAVOR}・功績+${SHUNIN.OK_MERIT}・名声+${SHUNIN.OK_FAME}。`];
  }
  if (s.turn >= m.until) {
    m.done = true; H.favor = Math.max(0, H.favor - SHUNIN.NG_FAVOR);
    pushKumi(s, { k: 'mokuNg' });
    return [`一年の目当て（${mokuText(s, m)}）は果たせなかった。主君との親しさ−${SHUNIN.NG_FAVOR}。`];
  }
  return [];
}

// ───────── 場面 ─────────
export function shuninBeats(s: GameState, e: KumiEv): Beat[] {
  const me = heroOf(s)!, L = lordOf(s), k = `${e.k}|${s.turn}|${me.id}`, H = X(s), m = H.moku;
  const lordV = (extra: Record<string, string> = {}) => ({ me: me.name, lord: L?.name ?? '主君', ...extra });
  if (e.k === 'shunin' && e.c !== undefined) {
    const c = s.castles[e.c], foe = e.clan ? `${clanName(s, e.clan)}家` : '近隣の家', v = lordV({ castle: c.name, foe, rank: R.RANK_NAME[me.rank] });
    const out: Beat[] = [{ kind: 'door', head: me.rank === 0 ? '宿老' : '城主', text: me.rank === 0 ? '宿老として' : '城を預かる身として', sub: `${s.year}年` }];
    // 一 広間
    out.push({ head: '広間', bg: 'zashiki_day', text: fill(me.rank === 0 ? K.HIROMA_NARR : K.HIROMA_NARR_SAMURAI, v) });
    if (L) {
      const t = temperOf(L);
      out.push({ head: '広間', who: L.id, text: fill(pick((me.rank === 0 ? K.LORD_SHUKURO : K.LORD_SAMURAI)[t], k), v) });
      out.push({ head: '広間', who: L.id, text: pick(K.LORD_ORIGIN[originOf(s, me)], k + 'o') });
    }
    out.push({ head: '広間', who: me.id, text: pick(K.SHUKURO_ME, k + 'm') });
    // 二 同輩
    const ps = peersOf(s);
    if (ps.length) {
      out.push({ head: '同輩', bg: 'zashiki_day', text: fill(K.PEER_NARR, v) });
      ps.forEach((p, i) => out.push({ head: '同輩', who: p.g.id, text: fill(pick((p.how === 'warm' ? K.PEER_WARM : p.how === 'rival' ? K.PEER_RIVAL : K.PEER_WATCH)[temperOf(p.g)], k + i), v) }));
    }
    // 三 入城（留守居が城の様子を言う）
    const st = fill(K.JODAI_STATE, { chian: String(Math.round(c.chian)), hei: c.garrison.toLocaleString('ja-JP') });
    const bad = c.chian < 50 ? K.JODAI_BAD_CHIAN : (c.ember ?? 0) >= 30 ? K.JODAI_BAD_EMBER : c.garrison < garrisonMax(c) * 0.5 ? fill(K.JODAI_BAD_HEI, v) : K.JODAI_GOOD;
    out.push({ head: c.name, bg: 'ishigaki', text: fill(K.NYUJO_NARR, v) });
    out.push({ head: c.name, who: 'g_kashin', name: '留守居', text: `${K.JODAI_GREET}${st}${bad}` });
    // 四 一年の目当て（入城の後で思い出す形にせず、広間の去り際として最後に）
    if (m && L) {
      const gv = lordV({ goal: mokuText(s, m) });
      out.push({ head: '一年の目当て', bg: 'zashiki_day', text: fill(K.GOAL_NARR, gv) });
      out.push({ head: '一年の目当て', who: L.id, text: fill(pick(K.GOAL_LORD[temperOf(L)], k + 'g'), gv) });
    }
    return out;
  }
  if ((e.k === 'mokuOk' || e.k === 'mokuNg') && m) {
    const gv = lordV({ goal: mokuText(s, m) }), ok = e.k === 'mokuOk';
    return [
      { head: '一年の目当て', bg: 'zashiki_day', text: fill(ok ? K.OK_NARR : K.NG_NARR, gv) },
      ...(L ? [{ head: '一年の目当て', who: L.id, text: pick((ok ? K.OK_LORD : K.NG_LORD)[temperOf(L)], k) }] : []),
    ];
  }
  return [];
}
