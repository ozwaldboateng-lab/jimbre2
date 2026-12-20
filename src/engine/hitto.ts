// 家中第一の臣（段7）: 評定を仕切る・人事に口を出す・派閥・密告（SPEC_v3 13.4・PLAN_v3 2-8）
// - 評定を仕切る: 主君が60歳から・病・出陣中の月は、主人公が主家の評定を開く。献策はそのまま通り（決めるのは自分）、割り振りの顔ぶれに家中の重臣が加わる（taba.ts）。
// - 人事に口を出す: 家中の誰でも、主家の城の城主に推せる（主君の居城と自分の領を除く）。方面軍団長の替えも願い出られる。替えた者は味方に、外された者は敵になる。
// - 派閥: 家中の重臣（城主・方面軍団長）を、自分との親しさで味方（40から）・中立・敵（0未満）に分ける。
// - 密告: 謀反を企てる同輩（他家に寝返りを約した者・主家への恩20未満）を主君に知らせる。当たれば主君との親しさ+8・その者は城と方面を解かれる。外れれば主君との親しさ−6・その者と親しさ−20。
//   主人公が味方の約束・密約を持っていれば、敵の重臣が月に4%で主人公を密告する（主君との親しさ−8・疑い+15）。
import { relUp } from './najimi';
import { mikkokuMult } from './kishitsu';
import { tierOf } from './ladder';
import { pledgeOf } from './rihan';
import { setGov, unsetGov, syncYoriki } from './joshu';
import { addUtagai } from './ryoshin';
import { addLog, rand } from './state';
import type { Castle, Front, GameState, General } from './types';

export const HITTO = {
  OLD: 60, // 主君がこの歳から評定を仕切る
  JO0: 0.35, JO_FAVOR: 150, JO_LEA: 150, SHIKIRU: 0.15, // 城主に推す: 0.35＋(主君との親しさ−50)÷150＋(推す者の統率−今の城主の統率)÷150。評定を仕切る月は+0.15
  HOMEN_CUT: 0.15, // 方面軍団長の替えは見込み−0.15
  MIKATA: 40, TEKI: 0, NEW_REL: 10, OUT_REL: -15, // 派閥の境・替えた者+10・外された者−15
  MIK_ON: 20, MIK_OK_FAVOR: 8, MIK_NG_FAVOR: 6, MIK_NG_REL: -20, // 密告
  BETRAY_P: 0.04, BETRAY_FAVOR: 8, BETRAY_UTA: 15, // 主人公が密告される
};
type HX = { id: string; favor: number; rel: Record<string, number>; career?: { steps: string[] }; fuchu?: number; ryo?: number[]; pact?: string[]; secret?: unknown; jinjiAt?: number; mikAt?: number };
const X = (s: GameState) => s.hero as unknown as HX;
const meOf = (s: GameState) => s.generals[X(s).id];
const lordOf = (s: GameState): General | null => { const c = meOf(s)?.clan; const L = c ? s.clans[c]?.leader : null; return L ? s.generals[L] : null; };
const clamp = (p: number, lo = 0.05, hi = 0.9) => Math.max(lo, Math.min(hi, p));
export const isHitto = (s: GameState) => !!X(s) && tierOf(s) === 7 && meOf(s).clan === s.player;
const ageOf = (s: GameState, g: General) => g.born ? s.year - g.born : 0;
// 評定を仕切る月か（理由を返す）
export function shikiruWhy(s: GameState): string | null {
  if (!isHitto(s)) return null;
  const L = lordOf(s); if (!L) return null;
  if (ageOf(s, L) >= HITTO.OLD) return `主君が老い（${ageOf(s, L)}歳）`;
  if ((L.sick ?? 0) > 0) return '主君が病に伏し';
  if (L.status === 'army') return '主君が出陣中で';
  return null;
}
export const shikiru = (s: GameState) => !!shikiruWhy(s);
// 家中の重臣: 主家の城の城主と方面軍団長（主君・主人公・陪臣を除く）
export function jushinOf(s: GameState): General[] {
  const me = meOf(s), L = lordOf(s), out = new Map<string, General>();
  for (const c of s.castles) if (c.owner === me.clan && c.governor) { const g = s.generals[c.governor]; if (g && g.id !== me.id && g.id !== L?.id && !g.liege && g.clan === me.clan) out.set(g.id, g); }
  for (const f of s.fronts ?? []) if (!f.vacant && f.leader !== me.id) { const g = s.generals[f.leader]; if (g && g.clan === me.clan && g.id !== L?.id) out.set(g.id, g); }
  return [...out.values()];
}
export type Ha = 'mikata' | 'churitsu' | 'teki';
export const HA_NAME: Record<Ha, string> = { mikata: '味方', churitsu: '中立', teki: '敵' };
export const haOf = (s: GameState, g: General): Ha => { const r = X(s).rel[g.id] ?? 0; return r >= HITTO.MIKATA ? 'mikata' : r < HITTO.TEKI ? 'teki' : 'churitsu'; };
export const frontOfLeader = (s: GameState, g: General): Front | undefined => (s.fronts ?? []).find((f) => !f.vacant && f.leader === g.id);

// ───────── 人事に口を出す ─────────
// 推せる先: 主家の城（主君の居城・自分の領・自分の方面を除く）と、ほかの方面軍団長の座
export function jinjiSeats(s: GameState): { castles: Castle[]; fronts: Front[] } {
  const H = X(s), me = meOf(s), L = lordOf(s), own = new Set([...(H.fuchu !== undefined ? [H.fuchu] : []), ...(H.ryo ?? [])]);
  const mine = (s.fronts ?? []).find((f) => f.leader === me.id); for (const i of mine?.castles ?? []) own.add(i);
  return { castles: s.castles.filter((c) => c.owner === me.clan && !own.has(c.i) && c.i !== L?.loc), fronts: (s.fronts ?? []).filter((f) => !f.vacant && f.leader !== me.id && s.generals[f.leader]?.clan === me.clan) };
}
const candOk = (s: GameState, g: General | undefined): g is General => { const me = meOf(s), L = lordOf(s); return !!g && g.clan === me.clan && g.id !== me.id && g.id !== L?.id && !g.liege && ['free', 'governor', 'bugyo'].includes(g.status) && !(g.sick ?? 0); };
export const jinjiCands = (s: GameState) => Object.values(s.generals).filter((g) => candOk(s, g)).sort((a, b) => b.lea - a.lea);
export function jinjiBlock(s: GameState): string | null { if (!isHitto(s)) return '家中第一の臣の手'; if (X(s).jinjiAt === s.turn) return '人事の願いは月に一度'; return null; }
export function jinjiP(s: GameState, g: General, cur: General | null, front: boolean): number {
  const H = X(s);
  return clamp(HITTO.JO0 + (H.favor - 50) / HITTO.JO_FAVOR + (g.lea - (cur?.lea ?? 40)) / HITTO.JO_LEA - (front ? HITTO.HOMEN_CUT : 0) + (shikiru(s) ? HITTO.SHIKIRU : 0));
}
// seat: 'c:<城の番号>' か 'f:<軍団の番号>'
export function jinji(s: GameState, gid: string, seat: string): { ok: boolean; text: string } {
  const why = jinjiBlock(s); if (why) return { ok: false, text: why };
  const g = s.generals[gid]; if (!candOk(s, g)) return { ok: false, text: 'その者は推せない' };
  const H = X(s), seats = jinjiSeats(s), [k, n] = seat.split(':'), id = +n;
  const c = k === 'c' ? seats.castles.find((x) => x.i === id) : undefined, f = k === 'f' ? seats.fronts.find((x) => x.id === id) : undefined;
  if (!c && !f) return { ok: false, text: 'そこには推せない' };
  const cur = c ? (c.governor ? s.generals[c.governor] : null) : s.generals[f!.leader];
  if (cur?.id === g.id) return { ok: false, text: 'すでにその座にいる' };
  H.jinjiAt = s.turn;
  const p = jinjiP(s, g, cur, !!f), where = c ? `${c.name}の城主` : `方面軍団長（${s.generals[f!.leader]?.name ?? ''}の方面）`;
  if (rand(s) >= p) { H.favor = Math.max(0, H.favor - 2); return { ok: false, text: `${g.name}を${where}に推したが、主君は容れなかった（見込み${Math.round(p * 100)}%・主君との親しさ−2）。` }; }
  const oldGov = (gg: General) => s.castles.find((x) => x.governor === gg.id);
  if (c) { const o = oldGov(g); if (o) unsetGov(s, o); setGov(s, c, g); }
  else { const o = oldGov(g); if (o) unsetGov(s, o); f!.leader = g.id; if (f!.seat !== undefined) setGov(s, s.castles[f!.seat], g); }
  syncYoriki(s);
  H.rel[g.id] = Math.min(100, (H.rel[g.id] ?? 0) + relUp(s, g.id, HITTO.NEW_REL)); if (cur) H.rel[cur.id] = Math.max(-100, (H.rel[cur.id] ?? 0) + HITTO.OUT_REL);
  addLog(s, `${meOf(s).name}の推挙で、${g.name}が${where}となった${cur ? `（${cur.name}は外された）` : ''}。`, 'info', true);
  return { ok: true, text: `${g.name}を${where}に推し、容れられた（見込み${Math.round(p * 100)}%）。${g.name}は恩に着る（親しさ+${HITTO.NEW_REL}）${cur ? `。外された${cur.name}は恨んでいる（親しさ${HITTO.OUT_REL}）` : ''}。` };
}

// ───────── 密告 ─────────
export const plotting = (s: GameState, g: General) => !!pledgeOf(s, g) || (g.on ?? 60) < HITTO.MIK_ON;
export function mikBlock(s: GameState): string | null { if (!isHitto(s)) return '家中第一の臣の手'; if (X(s).mikAt === s.turn) return '密告は月に一度'; return null; }
export function mikkoku(s: GameState, gid: string): { ok: boolean; text: string } {
  const why = mikBlock(s); if (why) return { ok: false, text: why };
  const g = s.generals[gid]; if (!g || !jushinOf(s).includes(g)) return { ok: false, text: '家中の重臣だけ' };
  const H = X(s); H.mikAt = s.turn;
  if (!plotting(s, g)) { H.favor = Math.max(0, H.favor - HITTO.MIK_NG_FAVOR); H.rel[g.id] = Math.max(-100, (H.rel[g.id] ?? 0) + HITTO.MIK_NG_REL); return { ok: false, text: `${g.name}に謀反の企てありと主君に告げたが、証は出なかった。讒言と見られた（主君との親しさ−${HITTO.MIK_NG_FAVOR}・${g.name}との親しさ${HITTO.MIK_NG_REL}）。` }; }
  H.favor = Math.min(100, H.favor + HITTO.MIK_OK_FAVOR);
  const c = s.castles.find((x) => x.governor === g.id); if (c) unsetGov(s, c);
  const f = frontOfLeader(s, g); if (f) { f.vacant = true; }
  (g as General & { pledge?: unknown }).pledge = undefined; g.on = 50; H.rel[g.id] = Math.max(-100, (H.rel[g.id] ?? 0) - 30);
  syncYoriki(s);
  addLog(s, `${g.name}の謀反の企てが露見し、${c ? `${c.name}の城主` : ''}${c && f ? 'と' : ''}${f ? '方面軍団長' : ''}を解かれた。`, 'info', true);
  return { ok: true, text: `${g.name}の企てを主君に告げた。証が出て、${g.name}は${c ? `${c.name}の城主` : ''}${c && f ? 'と' : ''}${f ? '方面軍団長' : ''}${c || f ? 'を' : ''}解かれた（主君との親しさ+${HITTO.MIK_OK_FAVOR}）。` };
}
// 毎月: 主人公が密告される
export function hittoMonth(s: GameState): string[] {
  if (!isHitto(s)) return [];
  const H = X(s), out: string[] = [];
  if (((H.pact ?? []).length || H.secret) && rand(s) < HITTO.BETRAY_P * mikkokuMult(s)) { /* 猜疑の主君は密告を信じやすい */
    const t = jushinOf(s).filter((g) => haOf(s, g) === 'teki')[0];
    if (t) { H.favor = Math.max(0, H.favor - HITTO.BETRAY_FAVOR); addUtagai(s, HITTO.BETRAY_UTA); out.push(`${t.name}が、主君に「第一の臣に二心あり」と密告した（主君との親しさ−${HITTO.BETRAY_FAVOR}・疑い+${HITTO.BETRAY_UTA}）。`); }
  }
  const w = shikiruWhy(s); if (w && s.month === 1) out.push(`${w}、今年の評定は第一の臣が仕切る。`);
  return out;
}
