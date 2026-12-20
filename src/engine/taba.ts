// 命の束（DESIGN_ladder.md 3章）: 侍大将から、主君の評定で大役（今の主命 H.quest）に加えて小役をまとめて受け、寄子・家臣に振る。
// 小役の首尾は月の終わりに決まり（旬を使わない）、次の評定で報告と次の束の受け取りを一度に済ませる。主君の城下を離れている月は代参
// 命の種類: 単発（その月の終わりに決着）・長丁場（期日まで務めに縛られ、毎月進み具合を積む）
import { relUp } from './najimi';
import { countYaku, favorPool } from './kishitsu';
import { jushinOf, shikiru } from './hitto';
import { hexDist } from './map';
import { retainersOf } from './kashin';
import { tierOf } from './ladder';
import * as R from './rules';
import { addMerit } from './ranks';
import { clanCastles, clanName, garrisonMax, hostile, rand } from './state';
import type { GameState, General } from './types';
import { yorikoOf } from './yorioya';
import { shibuRoll, yobinaOf } from './kachu';
import { pushKumi } from './kumiev';
import { temperOf } from './lines';
import { chance, fitOf as ykFit, stepChance, YAKU_KIND, type YakuKind } from './yakume';
import { opens } from './shikumi';

export type ShoKind = 'fushin' | 'teisatsu' | 'monomi' | 'tsukaiban' | 'choryaku' | 'toyo' | 'chian' | 'chohei';
export interface Sho extends ShoRel { from?: string; id: number; kind: ShoKind; castle: number; need: number; done: number; until: number; long: boolean; who?: string; ok?: boolean; halt?: boolean; note?: string; target?: string; selfAt?: number }
export interface Taba { turn: number; items: Sho[]; rep: Sho[]; seq: number; at?: number; daisan?: number; fixed?: number; last?: Partial<Record<ShoKind, string>> } // last: 種類ごとに前に当たった者（前の月と同じ割り振り）
export interface ShoRel { relAt?: number } // 割り振りでの親しさの上げ下げは、小役ごとに月に一度
type TX = { taba?: Taba; quest?: unknown; id: string; town: number; field?: boolean; army?: number | null; leads?: number; favor: number; gold: number; jun: number; rel: Record<string, number>; story?: string; mode?: string; daikan?: Record<number, string>; fuchu?: number };
const X = (s: GameState) => s.hero as unknown as TX;

export const SHO_NAME: Record<ShoKind, string> = { fushin: '普請', teisatsu: '偵察', monomi: '物見', tsukaiban: '使い番', choryaku: '調略', toyo: '登用', chian: '治安の立て直し', chohei: '兵を集める' };
export const TABA = {
  SHO: { 3: 2, 4: 3, 5: 4, 6: 0, 7: 4 } as Record<number, number>, // 段ごとの小役の数（振れる顔ぶれの数まで）。方面軍団長（段6）は方面を大名の画面で自ら治めるので小役はない（DESIGN_homen.md）
  LONG: { fushin: 2, chian: 2, chohei: 2 } as Partial<Record<ShoKind, number>>, // 長丁場（か月）
  MERIT: 6, REL_OK: 2, REL_NG: 1, // 果たした者の功績・親しさ
  FAVOR_OK: 2, MERIT_OK: 3, FAVOR_NG: 1, GOLD_OK: 40, // 振った自分への褒美（一つ果たすごと）・不首尾（一つごと）
  DAISAN: 0.7, MISS: 1, // 代参の月は覚えの上がり方を七割に。上旬の評定に出なかった月は主君との親しさ−1
};
// 向いた能力（0〜100）・見込み・進みは役目の式（yakume.ts）。小役の種類は役目の種類と同じ名
export const fitOf = (k: ShoKind, g: General) => ykFit(k as YakuKind, g);
export const baseOf = (k: ShoKind) => YAKU_KIND[k as YakuKind].base;

// 物語の外の侍大将から（大名の画面の領主の間は、今のところ主家の評定のまま）
// 大名の画面（領主）の間は、主家の評定で受ける（ryohyojo.ts の hyojoEvent が tabaHyojo を呼ぶ）
export const tabaOn = (s: GameState) => { const H = X(s); if (!H || !opens(s, 'taba')) return false; const t = tierOf(s); return t >= 3 && t <= 7; };
export const tabaOf = (s: GameState) => X(s)?.taba;
// 振れる顔ぶれ: 寄子と家臣（病・捕らわれ・亡くなった者を除く）
export function crewOf(s: GameState): General[] {
  const H = X(s), yaku = (H as unknown as { orders?: Record<string, unknown> }).orders ?? {}; // 自領の役目を申し付けた家臣は除く
  const yoriki = tierOf(s) >= 6 ? Object.values(s.generals).filter((g) => g.yoriki === H.id && g.clan === s.generals[H.id].clan && ['free', 'governor'].includes(g.status)) : []; // 方面軍団長から: 与力
  const jushin = shikiru(s) ? jushinOf(s).filter((g) => ['free', 'governor'].includes(g.status)) : []; // 家中第一の臣が評定を仕切る月: 家中の重臣にも振れる（hitto.ts）
  return [...yorikoOf(s), ...retainersOf(s), ...yoriki, ...jushin].filter((g, i, a) => a.indexOf(g) === i && !yaku[g.id] && !(g.sick ?? 0) && g.status !== 'dead' && g.status !== 'captive');
}
export const busyOf = (s: GameState, gid: string) => (tabaOf(s)?.items ?? []).find((x) => x.who === gid && x.long && x.ok === undefined && !x.halt);
const halted = (g: General | undefined) => !!g && (g.status === 'army' || g.status === 'camp'); // 寄子が陣触れで出陣した

// ───────── 小役を作る ─────────
function genSho(s: GameState, n: number, seq: number, avoid: Set<string>): Sho[] {
  const H = X(s), me = s.generals[H.id], clan = me.clan!, until = s.turn + 1;
  const mine = clanCastles(s, clan), L = s.clans[clan].leader ? s.generals[s.clans[clan].leader!] : null;
  const foes = s.castles.filter((c) => c.owner && hostile(s, clan, c.owner) && mine.some((m) => hexDist(m.hex, c.hex) <= R.hx(6))).sort((a, b) => Math.min(...mine.map((m) => hexDist(m.hex, a.hex))) - Math.min(...mine.map((m) => hexDist(m.hex, b.hex))));
  const own = new Set<number>([...(H.fuchu !== undefined ? [H.fuchu] : []), ...((H as unknown as { ryo?: number[] }).ryo ?? [])]);
  const others = mine.filter((c) => c.i !== L?.loc), weak = others.filter((c) => !own.has(c.i)).sort((a, b) => a.chian - b.chian);
  const pool: Omit<Sho, 'id'>[] = [];
  const add = (kind: ShoKind, castle: number, extra: Partial<Sho> = {}) => { const long = !!TABA.LONG[kind]; pool.push({ from: L?.id, kind, castle, need: TABA.LONG[kind] ?? 1, done: 0, until: long ? s.turn + (TABA.LONG[kind] ?? 1) + 1 : until, long, ...extra }); };
  if (weak[0]) add('fushin', weak[Math.floor(rand(s) * Math.min(3, weak.length))].i);
  if (foes[0]) add('teisatsu', foes[0].i);
  const border = others.filter((c) => foes.some((f) => hexDist(f.hex, c.hex) <= R.hx(5)));
  if (border[0]) add('monomi', border[0].i);
  if (others.length) add('tsukaiban', others[Math.floor(rand(s) * others.length)].i);
  if (foes[1] ?? foes[0]) add('choryaku', (foes[1] ?? foes[0]).i);
  const here = s.castles[H.town];
  const ronin = Object.values(s.generals).filter((g) => g.status === 'ronin' && !s.hero?.followers?.includes(g.id) && hexDist(s.castles[g.loc].hex, here.hex) <= R.hx(10)).sort((a, b) => (b.bra + b.int + b.lea) - (a.bra + a.int + a.lea))[0];
  if (ronin) add('toyo', ronin.loc, { target: ronin.id });
  // 城主から: 自分の領の政
  // 自分の領のこと（治安・兵・自分の城の普請）は小役にしない。領の窓の指図で行う（DESIGN_direct.md 3.4）
  pool.push(...favorPool(s, pool, 'SHO').slice(pool.length)); // 主君の気質で、好む小役が出やすい（kishitsu.ts）
  const out: Sho[] = [];
  while (pool.length && out.length < n) {
    const i = Math.floor(rand(s) * pool.length), q = pool[i];
    pool.splice(i, 1);
    if (avoid.has(q.kind) && pool.some((x) => !avoid.has(x.kind))) { pool.push(q); if (pool.every((x) => avoid.has(x.kind))) avoid.clear(); continue; }
    for (let j = pool.length - 1; j >= 0; j--) if (pool[j].kind === q.kind) pool.splice(j, 1); // 同じ種類は一つまで
    out.push({ ...q, id: seq + out.length });
  }
  return out;
}
// 振れる者に、向いた順に割り振る（志願と指名は割り当ての評定で）。振れなかった小役は自分で当たる（who = 自分）
export function autoAssign(s: GameState) {
  const H = X(s), T = H.taba; if (!T) return;
  const used = new Set(T.items.filter((x) => x.who && x.who !== H.id && x.ok === undefined && (x.long || x.until > s.turn)).map((x) => x.who!));
  for (const it of T.items) {
    if (it.ok !== undefined || it.who) continue;
    const free = crewOf(s).filter((x) => !used.has(x.id) && !halted(x));
    const prev = T.last?.[it.kind], vol = volunteers(s, it).find((g) => !used.has(g.id)), HP = H as unknown as { ykPromise?: string }, prom = HP.ykPromise ? free.find((x) => x.id === HP.ykPromise) : undefined;
    if (prom) HP.ykPromise = undefined; // 来客で約した寄子に、まず振る
    const g = prom ?? free.find((x) => x.id === prev) ?? vol ?? free.sort((a, b) => fitOf(it.kind, b) - fitOf(it.kind, a))[0]; // 前の月と同じ者 → 志願 → 向いた者
    it.who = g?.id ?? H.id; if (g) used.add(g.id);
  }
}
// ───────── 割り当ての評定 ─────────
function hash(str: string) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }
// 志願: 向いた能力・親しさ・手柄の飢え（推挙が近い寄子）・気性のゆらぎ（月と小役ごとに決まる）。務め中の者は名乗らない
export function volunteers(s: GameState, it: Sho): General[] {
  const H = X(s), yk = yorikoOf(s);
  return crewOf(s).filter((g) => !halted(g) && !(busyOf(s, g.id) && busyOf(s, g.id) !== it)).map((g) => {
    const hunger = yk.includes(g) ? 0.15 : 0, whim = (hash(`${g.id}|${it.id}|${s.turn}`) % 100) / 250;
    return { g, v: fitOf(it.kind, g) / 100 + (H.rel[g.id] ?? 0) / 250 + hunger + whim };
  }).filter((x) => x.v >= 0.95).sort((a, b) => b.v - a.v).map((x) => x.g);
}
// 志願の声（割り当ての窓に添える）
const VOL_LINE: Record<string, string[]> = { bold: ['その役目、それがしに。', '腕が鳴りますな。'], wise: ['それがしなら、手立てがございます。', '考えがございます。お任せを。'], gentle: ['お役に立てるなら、喜んで。', 'それがしで良ければ。'], steady: ['確かに果たしてみせまする。', '抜かりなく務めます。'] };
export const volLine = (g: General, it: Sho) => { const t = temperOf(g), xs = VOL_LINE[t] ?? VOL_LINE.steady; return xs[hash(`${g.id}|${it.id}`) % xs.length]; };
// 指名する（gid が自分なら自分で当たる）。志願を採れば親しさ+3、気の進まない者（向かない・親しくない）に押しつければ−2、退けた志願者は−1（小役ごとに月に一度）。務めの途中の交代は進み具合が一か月分遅れる
export function assignSho(s: GameState, id: number, gid: string): { ok: boolean; text: string } {
  const H = X(s), T = H.taba, it = T?.items.find((x) => x.id === id);
  if (!T || !it || it.ok !== undefined) return { ok: false, text: 'その小役はない' };
  if (it.who === gid) return { ok: true, text: '' };
  const g = gid === H.id ? null : s.generals[gid];
  if (gid !== H.id && (!g || !crewOf(s).includes(g))) return { ok: false, text: 'その者には振れない' };
  if (g && halted(g)) return { ok: false, text: `${g.name}は陣触れで出陣している` };
  const other = g ? T.items.find((x) => x !== it && x.who === g.id && x.ok === undefined) : undefined;
  if (other && other.long && other.done > 0) return { ok: false, text: `${g!.name}は${SHO_NAME[other.kind]}の務め中（${other.done}／${other.need}か月）` };
  if (other) other.who = undefined; // 単発や手つかずの長丁場なら、そちらを空ける
  const vols = volunteers(s, it), notes: string[] = [];
  if (it.relAt !== s.turn && g) {
    it.relAt = s.turn;
    if (vols.includes(g)) { H.rel[g.id] = Math.min(100, (H.rel[g.id] ?? 0) + relUp(s, g.id, 3)); notes.push(`志願した${g.name}を採った（親しさ+3）`); }
    else if (fitOf(it.kind, g) < 50 || (H.rel[g.id] ?? 0) < 20) { H.rel[g.id] = Math.max(0, (H.rel[g.id] ?? 0) - 2); notes.push(`${g.name}は気が進まぬ様子（親しさ−2）`); }
    for (const v of vols) if (v !== g) { H.rel[v.id] = Math.max(0, (H.rel[v.id] ?? 0) - 1); notes.push(`志願を退けられた${v.name}は面白くない（親しさ−1）`); }
  }
  if (it.long && it.done > 0 && it.who && it.who !== gid) { it.done = Math.max(0, it.done - 1); notes.push('引き継ぎで一か月分遅れる'); }
  it.who = gid; it.halt = false; if (g) (T.last ??= {})[it.kind] = g.id;
  return { ok: true, text: `${shoText(s, it)}${g ? `を${g.name}に振った` : 'は自分で当たる'}。${notes.join('・')}${notes.length ? '。' : ''}` };
}
// 志願のとおりに任せる: 志願のある小役は志願者に、残りは向いた者に（手つかずの小役だけ）
export function autoVol(s: GameState): string {
  const H = X(s), T = H.taba; if (!T) return '';
  const outs: string[] = [];
  for (const it of T.items) { if (it.ok !== undefined || (it.long && it.done > 0)) continue; const v = volunteers(s, it).find((g) => !T.items.some((x) => x !== it && x.who === g.id && x.ok === undefined)); if (v && it.who !== v.id) { const r = assignSho(s, it.id, v.id); if (r.ok) outs.push(r.text); } }
  autoAssign(s);
  return outs.join('　') || '割り振りはそのまま。';
}
// 束を受ける（主君の評定・代参）: 続いている長丁場はそのまま、残りの枠に新しい小役
function issue(s: GameState): Sho[] {
  const H = X(s), t = tierOf(s), cap = Math.min(TABA.SHO[t] ?? 0, crewOf(s).length);
  const T = (H.taba ??= { turn: s.turn, items: [], rep: [], seq: 1 });
  T.items = T.items.filter((x) => x.ok === undefined);
  const avoid = new Set(T.items.map((x) => x.kind as string));
  const fresh = genSho(s, Math.max(0, cap - T.items.length), T.seq, avoid);
  T.seq += fresh.length; T.items.push(...fresh); T.turn = s.turn; T.fixed = undefined; // 新しい束: 割り振りはまだ決めていない
  autoAssign(s);
  return fresh;
}
const whoName = (s: GameState, it: Sho) => it.who === X(s).id ? '自分' : (s.generals[it.who ?? '']?.name ?? '');
export const shoText = (s: GameState, it: Sho) => `${SHO_NAME[it.kind]}（${s.castles[it.castle].name}${it.kind === 'toyo' && it.target ? `・${s.generals[it.target]?.name ?? ''}` : ''}${it.long ? `・${it.done}／${it.need}か月` : ''}）`;

// ───────── 報告（評定・代参）: 前の束の首尾をまとめて ─────────
function report(s: GameState, fac: number): string {
  const H = X(s), T = H.taba; if (!T || !T.rep.length) return '';
  const me = s.generals[H.id];
  const ok = T.rep.filter((x) => x.ok), ng = T.rep.filter((x) => x.ok === false), halt = T.rep.filter((x) => x.halt && x.ok === undefined);
  const fav = Math.round(ok.length * TABA.FAVOR_OK * fac) - ng.length * TABA.FAVOR_NG;
  H.favor = Math.max(0, Math.min(100, H.favor + fav)); addMerit(s, me.id, ok.length * TABA.MERIT_OK); H.gold += ok.length * TABA.GOLD_OK;
  T.rep = [];
  return `小役の首尾を申し上げた（果たした${ok.length}・しくじり${ng.length}${halt.length ? `・中断${halt.length}` : ''}）。主君との親しさ${fav >= 0 ? '+' : ''}${fav}${ok.length ? `・功績+${ok.length * TABA.MERIT_OK}・金+${ok.length * TABA.GOLD_OK}貫` : ''}。`;
}
// 主君の評定に出た時（上旬・主君の城下）: 前の束の報告と、この月の束の受け取りを一度に。返すのは知らせの文（なければ空）
export function tabaHyojo(s: GameState): string {
  if (!tabaOn(s)) return '';
  const H = X(s);
  if (H.taba?.at === s.turn || H.taba?.daisan === s.turn) return '';
  const rep = report(s, 1);
  const fresh = issue(s); H.taba!.at = s.turn;
  const list = H.taba!.items.map((x) => `${shoText(s, x)}→${whoName(s, x)}`).join('・');
  return `${rep}${fresh.length || H.taba!.items.length ? `小役を受けた: ${list}。割り振りは評定の窓で替えられる。` : ''}`;
}

// ───────── 月の終わり: 首尾を決める・代参 ─────────
export function tabaMonth(s: GameState): string[] {
  if (!tabaOn(s)) return [];
  const H = X(s), out: string[] = [], T = H.taba, me = s.generals[H.id]; const fresh: Sho[] = []; // 今月決まった首尾（場面にする）
  if (T) {
    for (const it of T.items) {
      if (it.ok !== undefined) continue;
      const g = it.who && it.who !== H.id ? s.generals[it.who] : undefined;
      if (g && (g.status === 'dead' || g.status === 'captive')) { it.who = undefined; it.halt = true; out.push(`小役の${shoText(s, it)}は、${g.name}を失って止まった。`); continue; }
      if (g && halted(g)) { it.halt = true; out.push(`寄子の${g.name}が陣触れで出陣し、${shoText(s, it)}は中断した。次の評定で替える。`); if (!it.long) { T.rep.push(it); it.ok = undefined; } continue; }
      it.halt = false;
      const shibu = g ? shibuRoll(s, g) : null; // 付けられた者（寄子・与力・国衆）は心服が低いと渋る（第4段）
      if (g && shibu !== null) { out.push(`${yobinaOf(s, g)}の${g.name}が${shoText(s, it)}を渋った（心服${shibu}）。${it.long ? '今月は進まない' : 'この小役はしくじりになる'}。恩賞・茶会で心服を上げる。`); if (!it.long) it.done = -1; }
      else if (g) {
        if (it.long) { if (rand(s) < stepChance(it.kind as YakuKind, g)) { it.done++; out.push(...longEffect(s, it, g)); } }
        else it.done = rand(s) < chance(s, it.kind as YakuKind, g, H.id) ? it.need : -1; // 振った自分が命じる者（親しさ・与力の心服が効く）
      } else if (!it.long && it.selfAt === undefined) it.done = -1; // 自分で当たる単発: 月のうちに当たらなければ不首尾
      const fin = it.done >= it.need ? true : it.done < 0 || s.turn + 1 >= it.until ? false : undefined;
      if (fin === undefined) { if (it.long) out.push(`${whoName(s, it)}の${shoText(s, it)}が進む。`); continue; }
      it.ok = fin; if (fin) countYaku(s, it.kind); // 吏僚の主君は果たした役目を取り立ての物差しに
      const eff = fin && it.selfAt === undefined ? shoEffect(s, it) : '';
      if (g) { if (fin) { addMerit(s, g.id, TABA.MERIT); H.rel[g.id] = Math.min(100, (H.rel[g.id] ?? 0) + relUp(s, g.id, TABA.REL_OK)); } else H.rel[g.id] = Math.max(0, (H.rel[g.id] ?? 0) - TABA.REL_NG); }
      out.push(`${it.who === H.id ? '自分で当たった' : `${yobinaOf(s, g)}の${g?.name ?? ''}の`}${SHO_NAME[it.kind]}（${s.castles[it.castle].name}）は${fin ? '果たした' : 'しくじった'}。${eff}`);
      T.rep.push(it); fresh.push(it);
    }
    { const ids = fresh.filter((x) => x.ok !== undefined && x.who && x.who !== H.id && !x.halt).slice(-3).map((x) => `${x.ok ? 'ok' : 'ng'}:${x.who}:${x.kind}:${x.long ? 1 : 0}`); if (ids.length) pushKumi(s, { k: 'sho', ids }); } // 首尾を場面に（三件まで）
    T.items = T.items.filter((x) => x.ok === undefined && !(x.halt && !x.long));
    for (const it of T.items) it.selfAt = undefined;
    if (T.at !== s.turn && T.daisan !== s.turn && T.turn !== s.turn) { H.favor = Math.max(0, H.favor - TABA.MISS); out.push(`今月は主君の評定に出なかった（主君との親しさ−${TABA.MISS}）。`); }
  }
  // 代参: 主君の城下にいない（陣中・旅・よその城下）なら、家臣か寄子が代わりに出て、報告と次の月の束の受け取りを使いで済ませる
  const L = me.clan ? s.generals[s.clans[me.clan].leader ?? ''] : null;
  const away = (H.mode !== 'ryoshu' || (H as unknown as { out?: boolean }).out) && (!L || H.field || (H.army !== null && H.army !== undefined) || H.leads !== undefined || H.town !== L.loc);
  if (away && crewOf(s).length) {
    const rep = report(s, TABA.DAISAN);
    const fresh = issue(s); H.taba!.daisan = s.turn + 1; H.taba!.turn = s.turn + 1;
    out.push(`主君の城下にいないので、代参を立てた。${rep}${fresh.length ? `次の月の小役: ${fresh.map((x) => `${shoText(s, x)}→${whoName(s, x)}`).join('・')}。` : ''}`);
  }
  return out;
}

// 長丁場の一か月分の働きが城に効く: 治安の立て直しは治安+（4〜7）、兵を集めるは城兵+（200〜350）、普請は治安+1（城の手直し）
function longEffect(s: GameState, it: Sho, g: General): string[] {
  const c = s.castles[it.castle], f = fitOf(it.kind, g);
  if (it.kind === 'chian') { const d = Math.round(4 + f / 33); c.chian = Math.min(100, c.chian + d); c.ember = Math.max(0, (c.ember ?? 0) - 2); return [`${c.name}の治安+${d}（${Math.round(c.chian)}）。`]; }
  if (it.kind === 'chohei') { const d = Math.round((200 + f * 1.5) / 10) * 10; c.garrison = Math.min(garrisonMax(c), c.garrison + d); return [`${c.name}の城兵+${d}。`]; }
  if (it.kind === 'fushin') { c.chian = Math.min(100, c.chian + 1); return []; }
  return [];
}
// 果たした単発の小役が世の中に効く: 調略は敵の城に内応の約束（来月まで、攻めれば門が開く）・登用は浪人が主家に仕える
function shoEffect(s: GameState, it: Sho): string {
  const me = s.generals[X(s).id], c = s.castles[it.castle];
  if (it.kind === 'choryaku' && c.owner && hostile(s, me.clan!, c.owner)) { c.naio = s.turn + 1; c.naioBy = me.clan!; return `${c.name}に内応の約束を取りつけた（来月まで、攻めれば門が開く）。`; }
  if (it.kind === 'toyo' && it.target) { const g = s.generals[it.target]; if (g?.status === 'ronin') { g.clan = me.clan; g.status = 'free'; g.liege = undefined; const home = s.castles.filter((x) => x.owner === me.clan).sort((a, b) => hexDist(a.hex, c.hex) - hexDist(b.hex, c.hex))[0]; if (home) g.loc = home.i; return `浪人の${g.name}が主家に仕えた。`; } }
  return '';
}
// ───────── 自分で当たる小役（1旬） ─────────
export function selfWork(s: GameState, id: number): { ok: boolean; text: string } {
  const H = X(s), it = H.taba?.items.find((x) => x.id === id);
  if (!it || it.who !== H.id || it.ok !== undefined) return { ok: false, text: 'その小役はない' };
  if (it.selfAt === s.turn) return { ok: false, text: '今月の分は、もう当たった' };
  const me = s.generals[H.id];
  it.selfAt = s.turn; H.jun++;
  if (it.long) { let eff = ''; if (rand(s) < stepChance(it.kind as YakuKind, me, true)) { it.done++; eff = longEffect(s, it, me).join(''); } return { ok: true, text: `${shoText(s, it)}に自ら当たった。${eff}${it.done >= it.need ? '月の終わりに首尾を申し上げる。' : '来月も続ける。'}` }; }
  const okk = rand(s) < chance(s, it.kind as YakuKind, me, it.from ?? null, { jiki: true }); // 自ら直に: 技能と、命じた主君との親しさも効く
  it.done = okk ? it.need : -1;
  return { ok: true, text: `${SHO_NAME[it.kind]}（${s.castles[it.castle].name}）に自ら当たり、${okk ? `首尾よく果たした。${shoEffect(s, it)}` : 'しくじった。'}報告は次の評定で。` };
}
export const clanOf = (s: GameState) => clanName(s, s.generals[X(s).id].clan!);

// 割り当ての評定の決定: 選んだ割り振りをまとめて決める（draft: 小役の番号→担当。自分なら主人公の id）。同じ者を二つに振れない
export function decideTaba(s: GameState, draft: Record<number, string>): { ok: boolean; text: string } {
  const H = X(s), T = H.taba; if (!T) return { ok: false, text: '小役はない' };
  const act = T.items.filter((x) => x.ok === undefined);
  const others = act.map((x) => draft[x.id] ?? x.who).filter((g) => g && g !== H.id) as string[];
  if (new Set(others).size !== others.length) return { ok: false, text: '同じ者に二つの小役は振れない' };
  const notes: string[] = [];
  for (const it of act) { const g = draft[it.id]; if (!g || g === it.who) continue; const r = assignSho(s, it.id, g); if (!r.ok) return r; if (r.text) notes.push(r.text); }
  for (const it of act) if (!it.who) it.who = draft[it.id] ?? H.id;
  T.fixed = s.turn;
  return { ok: true, text: `割り振りを決めた。${notes.join('')}` };
}
// 志願のとおりに埋めた案（決めはしない）: 志願者がいればその者、いなければ今の担当
export function volDraft(s: GameState): Record<number, string> {
  const T = X(s).taba, out: Record<number, string> = {}, used = new Set<string>();
  for (const it of (T?.items ?? []).filter((x) => x.ok === undefined)) { const v = it.long && it.done > 0 ? undefined : volunteers(s, it).find((g) => !used.has(g.id)); const g = v?.id ?? it.who ?? X(s).id; out[it.id] = g; if (g !== X(s).id) used.add(g); }
  return out;
}
