// 主君の気質（SPEC_v3 5.1・PLAN_v3 第6段・相談3: 取り立ての物差しも気質で変える）
// 気質は主君の能力の向きで決まる（lines.ts の気性と同じ見方）: 武勇が一番 → 武断、魅力が一番 → 寛容、知略が一番 → 魅力より15以上高ければ猜疑・ほかは吏僚、統率が一番 → 武勇が知略以上なら武断・ほかは吏僚
// 気質で変わるのは三つ:
// - 評定で多い役目: 武断は攻略・出陣・普請・物見、吏僚は献上・献金・使い番・登用・治安、猜疑は偵察・調略・寝返り・物見、寛容は満遍なく（その種類が出やすくなる）
// - 取り立ての物差し: 功績に、前の取り立てからの働きを上乗せして見る。武断は首級（一つ15）と落とした城（一つ40）、吏僚は果たした役目（一つ10）、
//   猜疑は主君との親しさ（50を超えた分×4）、寛容は功績だけ（その代わり、主君との親しさの関門が5低い）。上乗せは次の身分の功績の3割まで
// - 疑い: 猜疑の主君は疑いが1.5倍積もり、密告を信じやすい（1.5倍）。寛容の主君は0.6倍・0.7倍
import { hasNa, IKI, ikiYaku } from './ikikata';
import { deedsOf } from './yari';
import * as R from './rules';
import type { GameState, General } from './types';

export type Kishitsu = 'budan' | 'ryori' | 'saigi' | 'kanyo';
export const KISHI_NAME: Record<Kishitsu, string> = { budan: '武断', ryori: '吏僚', saigi: '猜疑', kanyo: '寛容' };
export const KISHI_NOTE: Record<Kishitsu, string> = {
  budan: '攻略・普請の役目が多く、取り立ては首級と落とした城を重く見る',
  ryori: '献上・使い番・登用の役目が多く、取り立ては役目の首尾を重く見る',
  saigi: '偵察・調略の役目が多く、取り立ては主君との親しさを重く見る。疑いが積もりやすく、密告を信じやすい',
  kanyo: '役目は満遍なく、取り立ては功績を見る（主君との親しさの関門が低い）。疑いが積もりにくい',
};
export const KISHI = {
  KUBI: 15, SHIRO: 40, YAKU: 10, FAVOR_W: 4, FAVOR_FROM: 50, CAP: 0.3, KANYO_FAVOR: 5,
  UTA: { budan: 1, ryori: 1, saigi: 1.5, kanyo: 0.6 } as Record<Kishitsu, number>,
  MIKKOKU: { budan: 1, ryori: 1, saigi: 1.5, kanyo: 0.7 } as Record<Kishitsu, number>,
  QUEST: { budan: ['kouryaku', 'shutsujin', 'fushin', 'zeriai'], ryori: ['kenjo', 'kenkin', 'tsukaiban', 'toyo'], saigi: ['teisatsu', 'choryaku', 'negaeri', 'monomi'], kanyo: [] } as Record<Kishitsu, string[]>,
  SHO: { budan: ['fushin', 'monomi'], ryori: ['tsukaiban', 'toyo', 'chian'], saigi: ['teisatsu', 'choryaku'], kanyo: [] } as Record<Kishitsu, string[]>,
};
export function kishitsuOf(g: General): Kishitsu {
  const m = Math.max(g.bra, g.int, g.lea, g.cha);
  if (g.bra === m) return 'budan';
  if (g.cha === m) return 'kanyo';
  if (g.int === m) return g.int - g.cha >= 15 ? 'saigi' : 'ryori';
  return g.bra >= g.int ? 'budan' : 'ryori';
}
const lordOf = (s: GameState): General | null => { const H = s.hero; if (!H) return null; const me = s.generals[H.id]; const id = me?.clan ? s.clans[me.clan]?.leader : null; return id && id !== H.id ? s.generals[id] ?? null : null; };
export const lordKishitsu = (s: GameState): Kishitsu | null => { const L = lordOf(s); return L ? kishitsuOf(L) : null; };
// 評定の候補を気質で偏らせる: 好む種類を候補にもう一つずつ足す（引かれやすくなる）
export function favorPool<T extends { kind: string }>(s: GameState, pool: T[], table: 'QUEST' | 'SHO'): T[] {
  const k = lordKishitsu(s); if (!k) return pool;
  const like = KISHI[table][k]; if (!like.length) return pool;
  return [...pool, ...pool.filter((q) => like.includes(q.kind))];
}
// 前の取り立てからの働き（deeds の差）
type KX = { favor: number; kishiBase?: { kubi: number; castles: number; yaku: number } };
const X = (s: GameState) => s.hero as unknown as KX;
const yakuOf = (s: GameState) => (deedsOf(s) as unknown as { yaku?: number }).yaku ?? 0;
export function countYaku(s: GameState, kind?: string) { if (!s.hero) return; ikiYaku(s, kind); /* 生き方の名の数え（ikikata.ts） */ const d = deedsOf(s) as unknown as { yaku?: number }; d.yaku = (d.yaku ?? 0) + 1; }
export function markPromoted(s: GameState) { const d = deedsOf(s); X(s).kishiBase = { kubi: d.kubi, castles: d.castles, yaku: yakuOf(s) }; }
// 物差しの上乗せ（功績に足して見る）と、その中身
export function yardstick(s: GameState): { k: Kishitsu | null; bonus: number; why: string } {
  const k = lordKishitsu(s), H = X(s); if (!k || !s.hero) return { k, bonus: 0, why: '' };
  const me = s.generals[s.hero.id], next = R.MERIT_AT[Math.max(0, me.rank - 1)] ?? 0, d = deedsOf(s), b = H.kishiBase ?? { kubi: 0, castles: 0, yaku: 0 };
  let raw = 0, why = '';
  if (k === 'budan') { const ku = Math.max(0, d.kubi - b.kubi), sh = Math.max(0, d.castles - b.castles); raw = ku * KISHI.KUBI + sh * KISHI.SHIRO; why = `首級${ku}・落とした城${sh}`; }
  else if (k === 'ryori') { const y = Math.max(0, yakuOf(s) - b.yaku); raw = y * KISHI.YAKU; why = `果たした役目${y}`; }
  else if (k === 'saigi') { raw = Math.max(0, H.favor - KISHI.FAVOR_FROM) * KISHI.FAVOR_W; why = `主君との親しさ${H.favor}`; }
  const bonus = Math.round(Math.min(raw, next * KISHI.CAP));
  return { k, bonus, why };
}
export const meritSeen = (s: GameState) => { const me = s.generals[s.hero!.id]; return me.merit + yardstick(s).bonus; };
export const favorGate = (s: GameState, base: number) => base - (lordKishitsu(s) === 'kanyo' ? KISHI.KANYO_FAVOR : 0);
export const utaMult = (s: GameState) => { const k = lordKishitsu(s); return k ? KISHI.UTA[k] : 1; };
export const mikkokuMult = (s: GameState) => { const k = lordKishitsu(s); return (k ? KISHI.MIKKOKU[k] : 1) * (hasNa(s, 'cho') ? IKI.MIKKOKU : 1); }; // 調略家は密告を見抜く
// 画面の一行
export function kishitsuLine(s: GameState): string {
  const L = lordOf(s), k = lordKishitsu(s); if (!L || !k) return '';
  const y = yardstick(s);
  return `${L.name}は${KISHI_NAME[k]}の気質（${KISHI_NOTE[k]}）。${y.bonus ? `いまの働き（${y.why}）が功績に${y.bonus}上乗せして見られている。` : ''}`;
}
// ── 取り立ての受け断り（PLAN_v3 第6段）: 取り立てられた翌月のうちなら辞退できる。身分は戻り、
//    主君との親しさ+5・名声+3（慎みの評判）。功績はそのままだが、一年は取り立ての話が来ない
export const JITAI = { MONTHS: 1, FAVOR: 5, FAME: 3, BLOCK: 12 };
type PX = { promo?: { turn: number; rank: number }; promoNo?: number; favor: number; fame?: number };
const P = (s: GameState) => s.hero as unknown as PX;
export function notePromotion(s: GameState, rank: number) { if (s.hero) P(s).promo = { turn: s.turn, rank }; }
export const promoBlocked = (s: GameState) => !!s.hero && (P(s).promoNo ?? -1) > s.turn;
export function jitaiOffer(s: GameState): { rank: number } | null {
  const H = P(s); if (!H?.promo) return null; const me = s.generals[s.hero!.id];
  if (s.turn - H.promo.turn > JITAI.MONTHS || me.rank !== H.promo.rank || me.rank >= R.RANK_NAME.length - 1) return null;
  return { rank: H.promo.rank };
}
export function jitai(s: GameState): { ok: boolean; text: string } {
  const o = jitaiOffer(s); if (!o) return { ok: false, text: '辞退できる取り立てはない。' };
  const H = P(s), me = s.generals[s.hero!.id], was = R.RANK_NAME[me.rank];
  me.rank++; H.promo = undefined; H.promoNo = s.turn + JITAI.BLOCK; H.favor = Math.min(100, H.favor + JITAI.FAVOR); H.fame = (H.fame ?? 0) + JITAI.FAME;
  return { ok: true, text: `${was}への取り立てを辞退し、${R.RANK_NAME[me.rank]}に留まった。慎み深いと評判になった（主君との親しさ+${JITAI.FAVOR}・名声+${JITAI.FAME}）。一年は取り立ての話は来ない。` };
}
