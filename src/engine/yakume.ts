// 役目（SPEC_v3 6章・PLAN_v3 第3段）: 主命・小役・寄親の命・自領の役目・領の指図・取次を、一つの「役目」として扱う。
// 一つの役目は「種類・命じる者・担う者・的（城か人）・期日・進み」。決まりは一つだけ:
// - 単発の見込み = 種類の基本 ＋ 担う者の向いた能力÷250 ＋ 技能（主人公が担う時、一段ごと+0.04） ＋ 命じた者との親しさ÷500 ＋ 心服の補い（与力は心服、国衆は国衆の心服。(心服−50)÷500）
//   ＋ 自ら直に当たれば+0.15（その場で首尾）。5%〜95%
// - 長丁場: 毎月「0.7 ＋ 能力÷300」の見込みで一か月分進む。期日までに満たせば果たす
// いまは役目ごとの置き場（H.quest・H.taba・H.orders・取次）はそのままに、見込みと進みをここの式で出し、yakumeOf で一つの列に並べて見せる
import { lv, type SkillKey } from './skill';
import { shinOf } from './shinpuku';
import { yorikoOf } from './yorioya';
import type { GameState, General } from './types';

export type YakuKind = 'fushin' | 'kaihatsu' | 'shogyo' | 'chian' | 'chohei' | 'choryaku' | 'teisatsu' | 'monomi' | 'toyo' | 'tsukaiban' | 'toritsugi' | 'negaeri' | 'kouryaku' | 'shutsujin' | 'zeriai' | 'joban' | 'kenjo' | 'kenkin' | 'tanren';
export type YakuSrc = 'shuke' | 'jibun' | 'jiki'; // 主家の評定（主君か寄親から）・自分の評定（自分から家中へ）・自ら直に
export type YakuRank = 'dai' | 'sho'; // 大役（首尾が出世に効く）・小役
export interface Yakume {
  kind: YakuKind; src: YakuSrc; rank: YakuRank;
  from: string | null; to: string | null; // 命じる者・担う者（武将の id）
  castle?: number; target?: string; // 的: 城か人
  until: number; progress: number; need: number; long: boolean;
  ok?: boolean; where: 'quest' | 'taba' | 'orders' | 'tori'; ref?: number | string; // 置き場と、その中の番号
}
type Fit = (g: General) => number;
const avg = (a: number, b: number) => (a + b) / 2;
// 種類の表: 名・基本の見込み・向いた能力・技能・長丁場のか月（0 は単発）・見込みで決まらない（合戦・納めもの）
export const YAKU_KIND: Record<YakuKind, { name: string; base: number; fit: Fit; skill: SkillKey | null; long: number; fixed?: boolean }> = {
  fushin: { name: '普請', base: 0.4, fit: (g) => g.lea, skill: 'chikujo', long: 2 },
  kaihatsu: { name: '開発', base: 0.6, fit: (g) => g.lea, skill: 'sanjutsu', long: 0 },
  shogyo: { name: '商業', base: 0.6, fit: (g) => g.int, skill: 'sanjutsu', long: 0 },
  chian: { name: '治安', base: 0.45, fit: (g) => avg(g.lea, g.cha), skill: null, long: 2 },
  chohei: { name: '徴兵', base: 0.45, fit: (g) => avg(g.lea, g.cha), skill: null, long: 2 },
  choryaku: { name: '調略', base: 0.15, fit: (g) => avg(g.int, g.cha), skill: 'bensetsu', long: 0 },
  teisatsu: { name: '偵察', base: 0.4, fit: (g) => g.int, skill: 'ninjutsu', long: 0 },
  monomi: { name: '物見', base: 0.45, fit: (g) => g.int, skill: 'ninjutsu', long: 0 },
  toyo: { name: '登用', base: 0.25, fit: (g) => g.cha, skill: 'bensetsu', long: 0 },
  tsukaiban: { name: '使い番', base: 0.55, fit: (g) => avg(g.int, g.cha), skill: 'bensetsu', long: 0 },
  toritsugi: { name: '取次', base: 0.2, fit: (g) => avg(g.int, g.cha), skill: 'bensetsu', long: 0 },
  negaeri: { name: '寝返り', base: 0.08, fit: (g) => avg(g.int, g.cha), skill: 'bensetsu', long: 0 },
  kouryaku: { name: '攻略', base: 0, fit: (g) => g.lea, skill: null, long: 0, fixed: true },
  shutsujin: { name: '出陣', base: 0, fit: (g) => g.bra, skill: 'yari', long: 0, fixed: true },
  zeriai: { name: '小競り合い', base: 0, fit: (g) => g.bra, skill: 'yari', long: 0, fixed: true },
  joban: { name: '城番', base: 0, fit: (g) => g.lea, skill: null, long: 0, fixed: true },
  kenjo: { name: '献上', base: 1, fit: (g) => g.cha, skill: 'sado', long: 0, fixed: true },
  kenkin: { name: '献金', base: 1, fit: (g) => g.cha, skill: null, long: 0, fixed: true },
  tanren: { name: '鍛錬', base: 0.5, fit: (g) => g.bra, skill: null, long: 0 },
};
export const YK = { SKILL: 0.04, JIKI: 0.15, MIN: 0.05, MAX: 0.95, STEP0: 0.7, STEP_W: 300, FIT_W: 250, REL_W: 500, SHIN_W: 500 };
type HX = { id: string; rel: Record<string, number> };
const HH = (s: GameState) => s.hero as unknown as HX | undefined;
// 命じた者と担う者の親しさ（主人公の親しさの帳面から。主人公が命じたか、主人公が担うか）
export function relBetween(s: GameState, from: string | null | undefined, to: string | null | undefined): number {
  const H = HH(s); if (!H || !from || !to) return 0;
  if (from === H.id) return H.rel[to] ?? 0;
  if (to === H.id) return H.rel[from] ?? 0;
  return 0;
}
export const fitOf = (kind: YakuKind, g: General) => YAKU_KIND[kind].fit(g);
// 単発の見込み（6.3）。extra は役目ごとの事情（相手の城主の知略・名声など）。cap で上限を下げられる
export function chance(s: GameState, kind: YakuKind, to: General, from: string | null, opt: { jiki?: boolean; extra?: number; cap?: number } = {}): number {
  const k = YAKU_KIND[kind], H = HH(s);
  const skill = H && to.id === H.id && k.skill ? lv(s, k.skill) * YK.SKILL : 0;
  const ks = (to as General & { kshin?: number }).kshin; // 国衆の心服（kuni.ts）: 低いと国の役目を渋る（PLAN_v3 2-6 の残り）
  const shin = !H || from !== H.id ? 0 : ks !== undefined ? (ks - 50) / YK.SHIN_W : to.yoriki === H.id || yorikoOf(s).includes(to) ? (shinOf(s, to) - 50) / YK.SHIN_W : 0; /* 付けられた者（与力・寄子）は心服が効く（第4段） */
  const p = k.base + k.fit(to) / YK.FIT_W + skill + relBetween(s, from, to.id) / YK.REL_W + shin + (opt.jiki ? YK.JIKI : 0) + (opt.extra ?? 0);
  return Math.max(YK.MIN, Math.min(opt.cap ?? YK.MAX, p));
}
// 長丁場の一か月の進みの見込み（6.3）
export const stepChance = (kind: YakuKind, to: General, jiki = false) => Math.min(YK.MAX, YK.STEP0 + YAKU_KIND[kind].fit(to) / YK.STEP_W + (jiki ? 0.05 : 0));

// ───────── いまの役目を一つの列に ─────────
type QX = { quest?: { kind: string; castle: number; need: number; done: number; until: number; ok?: boolean; target?: string; proxy?: string; from?: string } | null;
  taba?: { items: { id: number; kind: string; castle: number; need: number; done: number; until: number; long: boolean; who?: string; ok?: boolean; target?: string; from?: string }[] };
  orders?: Record<string, { role: string; castle: number }>; toriAt?: number; yorioya?: string; sashi?: { turn: number; log?: [number, string][] }; toriLog?: { turn: number; clan: string; kind: string; ok: boolean }[] };
const TABA_KIND: Record<string, YakuKind> = { fushin: 'fushin', teisatsu: 'teisatsu', monomi: 'monomi', tsukaiban: 'tsukaiban', choryaku: 'choryaku', toyo: 'toyo', chian: 'chian', chohei: 'chohei' };
const ORDER_KIND: Record<string, YakuKind> = { kaihatsu: 'kaihatsu', shogyo: 'shogyo', fushin: 'fushin', chohei: 'chohei', choryaku: 'choryaku', tanren: 'tanren' };
const SASHI_KIND: Record<string, YakuKind> = { 'inv-agri': 'kaihatsu', 'inv-com': 'shogyo', shinden: 'kaihatsu', fort: 'fushin', mimawari: 'chian', shimeru: 'chian', hidane: 'chian', hodokosu: 'chian', chohei: 'chohei' };
const lordId = (s: GameState) => { const me = s.generals[HH(s)!.id]; return me?.clan ? s.clans[me.clan]?.leader ?? null : null; };
export function yakumeOf(s: GameState): Yakume[] {
  const H = HH(s) as (HX & QX) | undefined; if (!H) return [];
  const out: Yakume[] = [], L = lordId(s);
  const q = H.quest;
  if (q && q.kind in YAKU_KIND) out.push({ kind: q.kind as YakuKind, src: 'shuke', rank: 'dai', from: q.from ?? L, to: q.proxy ?? H.id, castle: q.castle, target: q.target, until: q.until, progress: q.done, need: q.need, long: q.need > 1, ok: q.ok, where: 'quest' });
  for (const it of H.taba?.items ?? []) if (TABA_KIND[it.kind]) out.push({ kind: TABA_KIND[it.kind], src: 'shuke', rank: 'sho', from: it.from ?? L, to: it.who ?? null, castle: it.castle, target: it.target, until: it.until, progress: it.done, need: it.need, long: it.long, ok: it.ok, where: 'taba', ref: it.id });
  for (const [gid, o] of Object.entries(H.orders ?? {})) if (ORDER_KIND[o.role]) out.push({ kind: ORDER_KIND[o.role], src: 'jibun', rank: 'sho', from: H.id, to: gid, castle: o.castle, until: s.turn + 1, progress: 0, need: 1, long: false, where: 'orders', ref: gid });
  if (H.sashi?.turn === s.turn) for (const [ci, k] of H.sashi.log ?? []) if (SASHI_KIND[k]) out.push({ kind: SASHI_KIND[k], src: 'jiki', rank: 'sho', from: H.id, to: H.id, castle: ci, until: s.turn, progress: 1, need: 1, long: false, ok: true, where: 'orders', ref: k });
  for (const x of H.toriLog ?? []) if (x.turn === s.turn) out.push({ kind: 'toritsugi', src: 'jiki', rank: 'sho', from: H.id, to: H.id, until: s.turn, progress: x.ok ? 1 : 0, need: 1, long: false, ok: x.ok, where: 'tori', ref: x.clan });
  return out;
}
export const SRC_NAME: Record<YakuSrc, string> = { shuke: '主家の評定', jibun: '自分の評定', jiki: '自ら直に' };
export function yakumeText(s: GameState, y: Yakume): string {
  const k = YAKU_KIND[y.kind], c = y.castle !== undefined ? s.castles[y.castle] : undefined, H = HH(s)!;
  const who = (id: string | null) => (!id ? '（未定）' : id === H.id ? '自分' : s.generals[id]?.name ?? '？');
  const tg = y.target ? `・${s.generals[y.target]?.name ?? ''}` : '';
  return `${y.rank === 'dai' ? '大役' : '小役'}・${k.name}（${c?.name ?? ''}${tg}${y.long ? `・${y.progress}／${y.need}` : ''}）${who(y.from)}→${who(y.to)}${y.ok === true ? '・果たした' : y.ok === false ? '・しくじり' : ''}`;
}
// 古いセーブ: 命じる者のない主命・小役に、いまの主君を入れる（寄親から受けた主命も、古いものは主君からとして扱う）
export function migrateYakume(s: GameState) {
  const H = HH(s) as (HX & QX) | undefined; if (!H) return;
  const L = s.generals[H.id]?.clan ? lordId(s) : null; if (!L) return;
  if (H.quest && !H.quest.from) H.quest.from = L;
  for (const it of H.taba?.items ?? []) if (!it.from) it.from = L;
}
