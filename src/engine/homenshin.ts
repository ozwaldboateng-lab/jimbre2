// 武将で遊ぶ（物語の外）: 方面軍団長（領主）の与力の親しさ・方面の目標・兵の取り合い。方面ごとの謀反（親しい与力だけがついて来る）は career.ts の rebel と ryoplot.ts の defect で
// 与力の親しさ（主人公との親しさをそのまま）: 方面の軍勢が城を落とした月は与力みな+3。率いていた部隊を失った与力は−5（捨て駒にされた）。親しさ20未満の与力は月に6%で主君に讒言（疑い+5・主君との親しさ−3）。
// 方面の目標: 任じられたら、方面の近く（6マス）の敵の城を三つまで、三年のうちに落とせと命じられる。果たせば主君との親しさ+20・名声+10・功績+100で、落とした城は領に。果たせなければ解任（方面の城と与力を失い、主君との親しさ−15）。
// 兵の取り合い: 方面軍団長の間、月に4%で主君が「ほかの方面が危うい。兵を回せ」と命じる（主君との出来事の窓で、従うか渋るか）
import { relUp } from './najimi';
import { HEXES, PROVINCES, hexDist } from './map';
import { pushKumi } from './kumiev';
import * as R from './rules';
import { addUtagai } from './ryoshin';
import { azuReview } from './azukari';
import { shinMonth, shinOf } from './shinpuku';
import { okuriOf } from './azukari';
import { addLog, castleKoku, clanName, garrisonMax, hostile, rand } from './state';
import type { GameState, General } from './types';

export const HOMEN = { SENPO_P: 0.08, SENPO_REL: 5, SENPO_NG: 3, SENPO_MORALE: 0.1, GOAL_N: 3, GOAL_RANGE: 6, GOAL_MONTHS: 36, WIN_REL: 3, LOST_REL: 5, ZAN_REL: 20, ZAN_P: 0.06, ZAN_UTA: 5, ZAN_FAVOR: 3, OK_FAVOR: 20, OK_FAME: 10, OK_MERIT: 100, NG_FAVOR: 15, HEI_P: 0.04, HEI_SHARE: 0.2, HEI_MIN: 500, HEI_OK: 5, HEI_NG: 8, HEI_NG_UTA: 5, HEI_OK_REL: 3, HEI_RIVAL: 1, HEI_RIVAL_MERIT: 20, FOLLOW: 60 };
type Goal = { castles: number[]; until: number; clan: string; kuni?: string }; // kuni: 任された地方（目標の城のある国。第18段）
type HX = { homenGoal?: Goal; yorikiArmy?: Record<string, number>; shinEv?: { kind: string; turn: number; need?: number }; career?: { steps: string[] }; favor: number; fame?: number; rel: Record<string, number>; id: string; mode?: string; fuchu?: number; ryo?: number[] };
const X = (s: GameState) => s.hero as unknown as HX;
const me = (s: GameState) => s.generals[X(s).id];
export const isHomen = (s: GameState) => { const H = X(s); return !!H && H.mode === 'ryoshu' && (H.career?.steps ?? []).includes('homen'); };
const front = (s: GameState) => { const fs = (s.fronts ?? []).filter((f) => f.leader === X(s).id && !f.vacant); return fs.find((f) => f.manual) ?? fs[0]; }; // 大名の画面では領の方面（manual）、武将の画面では任された方面（第18段）
export const yorikiOf = (s: GameState): General[] => Object.values(s.generals).filter((g) => g.yoriki === X(s).id && g.clan === me(s).clan && g.status !== 'dead' && g.status !== 'captive');
export const follows = (s: GameState, g: General) => (X(s).rel[g.id] ?? 0) >= HOMEN.FOLLOW; // 謀反・寝返りでついて来る
export const goalOf = (s: GameState) => X(s)?.homenGoal ?? null;
// 担当の家を決める（第18段）: 方面の城から6里の敵の家のうち、主家の狙う家 → 方面に多く接する家（城の数・石高）。目標の城はその家の城を、いちばん近い城の国から先に三つまで
export const GOAL_PICK = { TARGET: 1000, PER_CASTLE: 10, PER_KOKU: 0.5 };
const provOf = (hex: number) => PROVINCES[HEXES[hex].p]?.name ?? '';
export function pickGoal(s: GameState, fc: { hex: number }[], clan: string): Goal | null {
  if (!fc.length) return null;
  const d = (c: { hex: number }) => Math.min(...fc.map((k) => hexDist(k.hex, c.hex)));
  const foes = s.castles.filter((c) => c.owner && c.owner !== clan && hostile(s, clan, c.owner) && d(c) <= R.hx(HOMEN.GOAL_RANGE)).sort((a, b) => d(a) - d(b));
  if (!foes.length) return null;
  const tgt = s.clans[clan].target, by = new Map<string, number>();
  for (const c of foes) by.set(c.owner!, (by.get(c.owner!) ?? (c.owner === tgt ? GOAL_PICK.TARGET : 0)) + GOAL_PICK.PER_CASTLE + castleKoku(c) * GOAL_PICK.PER_KOKU);
  const who = [...by.entries()].sort((a, b) => b[1] - a[1] || d(foes.find((c) => c.owner === a[0])!) - d(foes.find((c) => c.owner === b[0])!))[0][0];
  const cs = foes.filter((c) => c.owner === who), kuni = provOf(cs[0].hex);
  const pick = [...cs.filter((c) => provOf(c.hex) === kuni), ...cs.filter((c) => provOf(c.hex) !== kuni)].slice(0, HOMEN.GOAL_N);
  return { castles: pick.map((c) => c.i), until: s.turn + HOMEN.GOAL_MONTHS, clan: who, kuni };
}
// 担当の家と、願い出て許された家（期日まで）。担当がまだなければ null（縛りなし）
type YX = { homenYurushi?: Record<string, number>; homenAskAt?: number };
const goalOn = (s: GameState) => { const H = X(s) as HX & { mode?: string }; return isHomen(s) || (!!H && !H.mode && (H.career?.steps ?? []).includes('homen')); };
export function allowedClans(s: GameState): Set<string> | null {
  const g = goalOf(s); if (!g) return null;
  const H = X(s) as HX & YX, out = new Set<string>([g.clan]);
  for (const [k, u] of Object.entries(H.homenYurushi ?? {})) if (u >= s.turn) out.add(k);
  return out;
}
export const allowedClan = (s: GameState, owner: string | null) => { const a = allowedClans(s); return !a || (!!owner && a.has(owner)); };
// 担当外の家を攻める願い出（月に一度）: 見込み = 0.25 + 親しさ/200 + 主家の狙う家なら0.3 + 担当の家が方面から届かなくなっていれば0.3（5〜90%）。許されれば12か月
export const YURUSHI = { BASE: 0.25, TARGET: 0.3, NOGOAL: 0.3, MONTHS: 12 };
export function yurushiChance(s: GameState, other: string): number {
  const H = X(s), clan = me(s).clan!, g = goalOf(s), f = front(s);
  const fc = (f?.castles ?? []).map((i) => s.castles[i]).filter((c) => c.owner === clan);
  const goalNear = !!g && s.castles.some((c) => c.owner === g.clan && fc.some((k) => hexDist(k.hex, c.hex) <= R.hx(HOMEN.GOAL_RANGE)));
  return Math.max(0.05, Math.min(0.9, YURUSHI.BASE + H.favor / 200 + (s.clans[clan].target === other ? YURUSHI.TARGET : 0) + (goalNear ? 0 : YURUSHI.NOGOAL)));
}
export function yurushiBlock(s: GameState, other: string): string | null {
  const H = X(s) as HX & YX;
  if (!goalOn(s)) return '方面を任されていない';
  if (!goalOf(s)) return '担当がまだ言い渡されていない（攻め先の縛りはない）';
  if (allowedClan(s, other)) return 'その家はもう攻めてよい';
  if (!hostile(s, me(s).clan!, other)) return '主家と結んでいる家';
  if (H.homenAskAt === s.turn) return '願い出は月に一度';
  return null;
}
export function askYurushi(s: GameState, other: string): { ok: boolean; text: string } {
  const why = yurushiBlock(s, other); if (why) return { ok: false, text: why };
  const H = X(s) as HX & YX, p = yurushiChance(s, other); H.homenAskAt = s.turn;
  if (rand(s) < p) { (H.homenYurushi ??= {})[other] = s.turn + YURUSHI.MONTHS; return { ok: true, text: `${clanName(s, other)}家を攻めることを、主君は許した（見込み${Math.round(p * 100)}%）。${YURUSHI.MONTHS}か月のあいだ、方面から攻めてよい。` }; }
  return { ok: true, text: `${clanName(s, other)}家を攻める願いは退けられた（見込み${Math.round(p * 100)}%）。「まず任せた家を片づけよ」。来月また願い出られる。` };
}
export const goalDone = (s: GameState) => { const g = goalOf(s); return g ? g.castles.filter((i) => s.castles[i].owner === me(s).clan).length : 0; };

// 担当（方面の目標）の言い渡しと見届け: 大名の画面の方面軍団長（isHomen）に加え、武将の画面の方面軍団長（まだ「方面を治める」を押す前）にも（第18段）
export function homenGoalMonth(s: GameState): string[] {
  if (!goalOn(s)) return [];
  const H = X(s), out: string[] = [], f = front(s), clan = me(s).clan!;
  if (!f) return out;
  if (!H.homenGoal) {
    const g = pickGoal(s, f.castles.map((i) => s.castles[i]).filter((c) => c.owner === clan), clan);
    if (g) {
      H.homenGoal = g; pushKumi(s, { k: 'homenGoal' }); // 言い渡しと与力の顔合わせの場面
      f.policy = 'attack'; f.target = `clan:${g.clan}`; // 方面の方針も主君の言い渡しに合わせる（担当の家の中なら城を選び替えられる）
      out.push(`主君から方面の担当が言い渡された: ${clanName(s, g.clan)}家${g.kuni ? `の${g.kuni}` : ''}を任せる。${HOMEN.GOAL_MONTHS / 12}年のうちに、${g.castles.map((i) => s.castles[i].name).join('・')}を落とせ。果たせば大きな加増、果たせなければ解任。方面の方針は攻略（目標: ${clanName(s, g.clan)}家）とした。ほかの家を攻めるには、主君に願い出て許しを得る。`);
    }
  } else {
    const g = H.homenGoal, done = goalDone(s);
    let gone = !s.castles.some((c) => c.owner === g.clan); // 目標勢力が城をすべて失った（滅んだ）
    if (gone) { const rest = g.castles.map((i) => s.castles[i]).filter((c) => c.owner && c.owner !== clan); if (rest.length) { g.clan = rest[0].owner!; gone = false; if (f.policy === 'attack') f.target = `clan:${g.clan}`; out.push(`目標の城は${clanName(s, g.clan)}家の手に移った。担当は${clanName(s, g.clan)}家に替わる。`); } } // 目標の城がほかの家に残る: その家を目標勢力に
    if (!gone && !hostile(s, clan, g.clan)) { // 主家と結んだ: 目標を取り下げ、来月に次の目標
      out.push(`主家が${clanName(s, g.clan)}家と結んだため、方面の目標は取り下げられた。次の目標は追って言い渡される。`); H.homenGoal = undefined;
    } else if (gone || done >= g.castles.length) {
      H.favor = Math.min(100, H.favor + HOMEN.OK_FAVOR); H.fame = Math.min(100, (H.fame ?? 0) + HOMEN.OK_FAME); me(s).merit += HOMEN.OK_MERIT;
      for (const i of g.castles) if (s.castles[i].owner === clan) { if (!(H.ryo ??= []).includes(i) && i !== H.fuchu) H.ryo.push(i); if (!f.castles.includes(i)) f.castles.push(i); }
      out.push(`方面の目標（${g.castles.map((i) => s.castles[i].name).join('・')}）を果たした！ 主君との親しさ+${HOMEN.OK_FAVOR}・名声+${HOMEN.OK_FAME}・功績+${HOMEN.OK_MERIT}。落とした城は領に加えられた。`);
      addLog(s, `${me(s).name}が方面の目標を果たし、大きく加増された。`, 'info', true);
      pushKumi(s, { k: 'homenOk', ids: g.castles.map(String) }); H.homenGoal = undefined; // 次の目標は来月言い渡される
    } else if (s.turn > g.until) { pushKumi(s, { k: 'homenNg', ids: yorikiOf(s).map((y) => y.id) }); out.push(...dismiss(s)); } // 解任の場面（去る与力の名は、解く前に）
    else if (g.until - s.turn === 12) pushKumi(s, { k: 'homenRemind' }); // 残り一年の催促
  }
  return out;
}
export function homenMonth(s: GameState): string[] {
  if (!isHomen(s)) return [];
  const H = X(s), f = front(s), clan = me(s).clan!;
  if (!f) return [];
  const out = homenGoalMonth(s); // 方面の目標
  if (!isHomen(s)) return out;
  // 落とした城の行き先（fronts.ts で分けたもの）
  const cap = (H as { capTo?: { name: string; to: string }[] }).capTo;
  const rv = revOf(s);
  if (cap?.length) { for (const x of cap) { rv.took++; if (x.to === 'homen') rv.goalTook++; } for (const x of cap) out.push(x.to === 'homen' ? `${x.name}は目標勢力の城ゆえ、方面に加えられた。` : `${x.name}は主家の直轄に召し上げられた（働きは主君との親しさに）。`); (H as { capTo?: unknown }).capTo = undefined; }
  // 与力の親しさ
  const ys = yorikiOf(s);
  const took = s.castles.some((c) => c.owner === clan && c.prevOwner && c.prevOwner !== clan && c.prevTurn !== undefined && s.turn - c.prevTurn <= 1 && f.castles.some((i) => hexDist(s.castles[i].hex, c.hex) <= R.hx(HOMEN.GOAL_RANGE)));
  if (took && ys.length) { pushKumi(s, { k: 'yorikiWin' }); for (const g of ys) H.rel[g.id] = Math.min(100, (H.rel[g.id] ?? 0) + relUp(s, g.id, HOMEN.WIN_REL)); out.push(`方面の軍勢が城を落とした。与力の${ys.map((g) => g.name).join('・')}との親しさ+${HOMEN.WIN_REL}。`); }
  const prev = H.yorikiArmy ?? {}, now: Record<string, number> = {};
  for (const g of ys) {
    if (g.army !== null && s.armies[g.army]) now[g.id] = g.army;
    else if (prev[g.id] !== undefined && !s.armies[prev[g.id]]) { H.rel[g.id] = Math.max(0, (H.rel[g.id] ?? 0) - HOMEN.LOST_REL); rv.lost++; pushKumi(s, { k: 'yorikiLost', id: g.id }); out.push(`与力の${g.name}は率いていた部隊を失い、捨て駒にされたと恨んでいる（親しさ−${HOMEN.LOST_REL}）。`); }
  }
  H.yorikiArmy = now;
  out.push(...shinMonth(s, ys)); // 与力の心服: 渋る・病と称する（shinpuku.ts）
  { const u = homenUtagaiOf(s); if (u.n > 0) addUtagai(s, u.n); } // 疑いの積もり（一つにまとめた）
  const sour = ys.filter((g) => (H.rel[g.id] ?? 0) < HOMEN.ZAN_REL);
  if (sour.length && rand(s) < HOMEN.ZAN_P) { const g = sour[Math.floor(rand(s) * sour.length)]; pushKumi(s, { k: 'gonjo', id: g.id }); addUtagai(s, HOMEN.ZAN_UTA); H.favor = Math.max(0, H.favor - HOMEN.ZAN_FAVOR); out.push(`与力の${g.name}が、主君に方面の差配への不満を言上した（主君との親しさ−${HOMEN.ZAN_FAVOR}・疑い+${HOMEN.ZAN_UTA}）。`); }
  // 先鋒の願い（新しい出来事）: 目標がある間、月に8%で与力の一人が次の城攻めの先鋒を願い出る（ryokake.ts の場面で許すか退けるか）
  if (ys.length && H.homenGoal && rand(s) < HOMEN.SENPO_P) pushKumi(s, { k: 'senpo', id: ys[Math.floor(rand(s) * ys.length)].id });
  out.push(...homenReview(s));
  if (!isHomen(s)) return out;
  // 兵の取り合い
  if (!H.shinEv && rand(s) < HOMEN.HEI_P) {
    const total = f.castles.map((i) => s.castles[i]).filter((c) => c.owner === clan).reduce((t, c) => t + c.garrison, 0);
    const need = Math.max(HOMEN.HEI_MIN, Math.round(total * HOMEN.HEI_SHARE / 100) * 100);
    if (total > need * 2) { H.shinEv = { kind: 'hei', turn: s.turn + 1, need }; out.push(`主君から使者が来た。ほかの方面が危うい、兵${need}を回せという。`); }
  }
  return out;
}
// 解任: 方面の城（自分の領でない城）と与力を失う
function dismiss(s: GameState): string[] {
  const H = X(s), f = front(s);
  if (H.career) H.career.steps = H.career.steps.filter((k) => k !== 'homen');
  for (const g of yorikiOf(s)) g.yoriki = undefined;
  const dom = [...(H.fuchu !== undefined ? [H.fuchu] : []), ...(H.ryo ?? [])];
  if (f) f.castles = f.castles.filter((i) => dom.includes(i));
  H.favor = Math.max(0, H.favor - HOMEN.NG_FAVOR); H.homenGoal = undefined;
  addLog(s, `${me(s).name}が方面の目標を果たせず、方面軍団長を解かれた。`, 'info', true);
  return [`方面の目標を果たせず、方面軍団長を解かれた。与力と方面の城を失い、主君との親しさ−${HOMEN.NG_FAVOR}。`];
}
// 兵を回す（従う）: 方面の城の城兵から、多い城から順に
export function heiObey(s: GameState): string {
  const H = X(s), need = H.shinEv?.need ?? 0, f = front(s), clan = me(s).clan!, L = s.clans[clan].leader;
  H.shinEv = undefined;
  let left = need;
  const cs = (f?.castles ?? []).map((i) => s.castles[i]).filter((c) => c.owner === clan).sort((a, b) => b.garrison - a.garrison);
  for (const c of cs) { if (left <= 0) break; const t = Math.min(left, Math.floor(c.garrison * 0.5)); c.garrison -= t; left -= t; }
  const lc = L ? s.castles[s.generals[L].loc] : null; if (lc && lc.owner === clan) lc.garrison = Math.min(garrisonMax(lc), lc.garrison + (need - left));
  H.favor = Math.min(100, H.favor + HOMEN.HEI_OK); if (L) H.rel[L] = Math.min(100, (H.rel[L] ?? 0) + relUp(s, L, HOMEN.HEI_OK_REL));
  return `主君の命に従い、方面から兵${need - left}を回した（主君との親しさ+${HOMEN.HEI_OK}・主君との親しさ+${HOMEN.HEI_OK_REL}）。方面は手薄になった。`;
}
// 兵を回すのを渋る: 覚え−・疑い+。ほかの方面軍団長がいれば、主君はその者に兵を出させ、正月の評でその者の働きに+1（張り合う相手が得をする）
export function heiRefuse(s: GameState): string {
  const H = X(s) as HX & { hrev?: Rev }; H.shinEv = undefined; H.favor = Math.max(0, H.favor - HOMEN.HEI_NG); addUtagai(s, HOMEN.HEI_NG_UTA);
  const o = othersOf(s).sort((a, b) => b.castles.length - a.castles.length)[0], og = o ? s.generals[o.leader] : null;
  let t = `兵を回すのを渋った（主君との親しさ−${HOMEN.HEI_NG}・疑い+${HOMEN.HEI_NG_UTA}）。`;
  if (o && og) { const v = revOf(s); v.snap[o.id] = (v.snap[o.id] ?? o.castles.length) - HOMEN.HEI_RIVAL; og.merit += HOMEN.HEI_RIVAL_MERIT; t += `代わりに${og.name}が兵を出し、主君との親しさを得た（正月の評で${og.name}の働きに+${HOMEN.HEI_RIVAL}）。`; }
  return t;
}
// 疑いの種（SPEC_v3 13.3・PLAN_v3 2-4）: 毎月これだけ主君の疑いが積もる。方面が直轄より大きい・与力が自分にばかり心服する・預かり金が貯まりすぎる。
// 主君の知略が高いほど積もりやすい（気質の代わり: ×(0.75＋知略÷200)）。預かり金の使いぶりは正月の評でも見られる（azukari.ts）
export const UTA = { BIG: 1, SHIN_AVG: 65, SHIN_N: 3, SHIN: 1, HOARD_MONTHS: 6, HOARD_MIN: 5000, HOARD: 1 };
export function homenUtagaiOf(s: GameState): { n: number; why: string[] } {
  const f = front(s); if (!f || !isHomen(s)) return { n: 0, why: [] };
  const clan = me(s).clan!, why: string[] = []; let n = 0;
  const mineN = f.castles.filter((i) => s.castles[i].owner === clan).length, direct = s.castles.filter((c) => c.owner === clan && !(s.fronts ?? []).some((x) => x.castles.includes(c.i))).length;
  if (mineN > direct) { n += UTA.BIG; why.push(`方面（${mineN}城）が主家の直轄（${direct}城）より大きい`); }
  const ys = yorikiOf(s); if (ys.length >= UTA.SHIN_N) { const avg = ys.reduce((t, g) => t + shinOf(s, g), 0) / ys.length; if (avg >= UTA.SHIN_AVG) { n += UTA.SHIN; why.push(`与力が自分にばかり心服している（平均${Math.round(avg)}）`); } }
  const ok = okuriOf(s), gold = f.gold ?? 0; if (gold > Math.max(UTA.HOARD_MIN, ok * UTA.HOARD_MONTHS)) { n += UTA.HOARD; why.push(`方面の蔵に預かり金が貯まりすぎている（${gold.toLocaleString('ja-JP')}貫）`); }
  const L = s.clans[clan].leader ? s.generals[s.clans[clan].leader!] : null, mult = 0.75 + (L?.int ?? 50) / 200;
  return { n: Math.round(n * mult * 10) / 10, why };
}
export const goalText = (s: GameState) => { const g = goalOf(s); if (!g) return null; return `${g.kuni ? `担当 ${clanName(s, g.clan)}家の${g.kuni}。` : ''}${g.castles.map((i) => `${s.castles[i].name}${s.castles[i].owner === me(s).clan ? '（落とした）' : ''}`).join('・')}を、${Math.max(0, g.until - s.turn)}か月のうちに（${clanName(s, g.clan)}家ほか）`; };
void castleKoku;

// ───────── C 主君の評（毎年正月）: 方面軍団長どうしを比べる（DESIGN_homen.md 5） ─────────
export const REVIEW = { BEST_FAVOR: 10, BEST_FAME: 5, MID_FAVOR: 3, SCOLD_FAVOR: 8, SCOLD_CUT: 6, NEGLECT_FAVOR: 5, HITTO_BEST: 2, HITTO_FAVOR: 80, KEIKAI_UTA: 5, KOKU_PT: 5 };
type Rev = { turn: number; took: number; goalTook: number; lost: number; koku0: number; snap: Record<number, number>; best: number; scold: number; last?: { grade: string; line: string; text: string } };
const frontKoku = (s: GameState) => { const f = front(s); return f ? f.castles.map((i) => s.castles[i]).filter((c) => c.owner === me(s).clan).reduce((t, c) => t + castleKoku(c), 0) : 0; };
const othersOf = (s: GameState) => (s.fronts ?? []).filter((f) => !f.vacant && !f.manual && f.leader !== X(s).id && s.generals[f.leader]?.clan === me(s).clan);
function revOf(s: GameState): Rev {
  const H = X(s) as HX & { hrev?: Rev };
  return (H.hrev ??= { turn: s.turn, took: 0, goalTook: 0, lost: 0, koku0: frontKoku(s), snap: Object.fromEntries(othersOf(s).map((f) => [f.id, f.castles.length])), best: 0, scold: 0 });
}
export const reviewScore = (s: GameState) => { const v = revOf(s); return v.took + v.goalTook + Math.floor((frontKoku(s) - v.koku0) / REVIEW.KOKU_PT) - v.lost; };
export function homenReview(s: GameState): string[] {
  if (!isHomen(s) || s.month !== 1) return [];
  const H = X(s) as HX & { hrev?: Rev; title?: string }, v = revOf(s), f = front(s);
  if (v.turn === s.turn || s.turn - v.turn < 6 || !f) return []; // 方面を預かって半年たたないうちは評さない
  const clan = me(s).clan!, mine = reviewScore(s);
  const others = othersOf(s).map((o) => ({ name: s.generals[o.leader].name, sc: o.castles.length - (v.snap[o.id] ?? o.castles.length) }));
  const top = others.every((o) => mine > o.sc) && (mine > 0 || !others.length), bottom = others.length ? others.every((o) => mine < o.sc) : false;
  const out: string[] = [];
  const cmp = others.length ? `（ほかの方面: ${others.map((o) => `${o.name}${o.sc >= 0 ? '+' : ''}${o.sc}城`).join('・')}）` : '';
  let grade: string, line: string, text: string;
  if (top && v.took > 0) {
    grade = '一番'; v.best++; v.scold = 0; H.favor = Math.min(100, H.favor + REVIEW.BEST_FAVOR); H.fame = Math.min(100, (H.fame ?? 0) + REVIEW.BEST_FAME);
    const cand = s.castles.filter((c) => c.owner === clan && !(s.fronts ?? []).some((x) => x.castles.includes(c.i)) && c.i !== s.generals[s.clans[clan].leader ?? '']?.loc && f.castles.some((i) => hexDist(s.castles[i].hex, c.hex) <= R.hx(3)));
    const add = cand.sort((a, b) => castleKoku(b) - castleKoku(a))[0];
    if (add) f.castles.push(add.i);
    line = '此度の働き、家中に並ぶ者なし。よくやった。'; text = `評は一番。主君との親しさ+${REVIEW.BEST_FAVOR}・名声+${REVIEW.BEST_FAME}${add ? `。加増として${add.name}を方面に加えられた` : ''}。`;
  } else if (bottom || v.took === 0) {
    grade = '叱責'; v.scold++; v.best = 0; H.favor = Math.max(0, H.favor - REVIEW.SCOLD_FAVOR);
    line = 'この一年、何をしておった。方面を任せたのは遊ばせるためではないぞ。';
    text = `評は叱責。主君との親しさ−${REVIEW.SCOLD_FAVOR}。`;
    if (v.scold >= 2 && H.homenGoal) { H.homenGoal.until -= REVIEW.SCOLD_CUT; text += `二年続けての叱責ゆえ、目標の期日を${REVIEW.SCOLD_CUT}か月縮められた。`; }
  } else { grade = '並'; v.best = 0; v.scold = 0; H.favor = Math.min(100, H.favor + REVIEW.MID_FAVOR); line = 'まずまずの働きよ。次はいっそう励め。'; text = `評は並。主君との親しさ+${REVIEW.MID_FAVOR}。`; }
  if (v.took >= 2 && v.took - v.goalTook > v.took / 2) { H.favor = Math.max(0, H.favor - REVIEW.NEGLECT_FAVOR); line += '主家のための働きは認めるが、任せた相手はどうした。'; text += `目標勢力をおろそかにしたと見られた（主君との親しさ−${REVIEW.NEGLECT_FAVOR}）。`; }
  // 家中第一の臣へ: 二年続けて一番で、主君との親しさ80以上
  const steps = H.career?.steps ?? [];
  if (grade === '一番' && v.best >= REVIEW.HITTO_BEST && H.favor >= REVIEW.HITTO_FAVOR && !steps.includes('hitto') && H.career) {
    H.career.steps.push('hitto'); H.title = `家中第一の臣（${H.title ?? ''}）`; text += '二年続けての一番により、家中第一の臣に取り立てられた。';
    addLog(s, `${me(s).name}は${clanName(s, clan)}家の家中第一の臣となった。`, 'info', true);
  }
  // 主君の警戒: 方面の城が主家の直轄の城より多い
  const mineN = f.castles.filter((i) => s.castles[i].owner === clan).length;
  const direct = s.castles.filter((c) => c.owner === clan && !(s.fronts ?? []).some((x) => x.castles.includes(c.i))).length;
  if (mineN > direct) text += `方面が主家の直轄（${direct}城）より大きくなり、主君は警戒している（毎月、疑いが積もる）。`;
  text += azuReview(s); // 預かり金の使いぶり
  v.last = { grade, line, text: text + cmp };
  out.push(`正月の評: ${text}${cmp}`);
  pushKumi(s, { k: 'homenReview' });
  // 次の一年を数え直す
  Object.assign(v, { turn: s.turn, took: 0, goalTook: 0, lost: 0, koku0: frontKoku(s), snap: Object.fromEntries(othersOf(s).map((o) => [o.id, o.castles.length])) });
  return out;
}
