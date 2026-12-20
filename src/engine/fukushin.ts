// 腹心（武将で遊ぶ・物語の外）: 宿老から、大名と同じ相手（主家の城にいる浪人・主家の捕虜）を自分の家臣に登用でき、
// 家臣を主家の直参に推せる（家臣の枠が空き、縁は残る）。腹心は親しさが「友」（70）以上の直参の呼び名（第4段。預けの枠はなくした）。腹心が主家で出世すれば主人公の覚え・功績にも返り、
// 城主に推して主家の要職を埋めておけば、謀反の時に親しさと主家への恩に応じて城・軍勢ごとついて来る。
// 腹心が要職に多く就くと、主君の疑いが積もる（派閥が大きいと睨まれる）
import { relUp } from './najimi';
import { hasNa, IKI } from './ikikata';
import { recordOn } from './ongaeshi';
import { govCastle, isBanshu, isGov, setGov, syncYoriki } from './joshu';
import type { Act } from './hero';
import { capOf, KASHIN, retainersOf, take } from './kashin';
import { initOn } from './on';
import { recruitChance } from './ops';
import { addMerit, isBugyo } from './ranks';
import { addUtagai } from './ryoshin';
import * as R from './rules';
import { addLog, clanName, rand } from './state';
import type { GameState, General } from './types';
import { KACHU } from './kachu';
import { opens } from './shikumi';

export const FK = {
  RONIN_GOLD: 200, // 登用の支度金（家の蔵の金から）
  RONIN_BASE: 0.35, CAP_FAVOR: 0, // 浪人の見込みの基
  REL_START: 50, // 登用した者の親しさの下限（取り立ての恩。直参に推せば+5で、謀反の時ついて来る見込みが4割ほどから）
  SUI_REL: 5, SUI_FAVOR: 2, SUI_MERIT: 5, // 直参に推した時: その者との親しさ・主君との親しさ・功績
  UP_FAVOR: 2, UP_MERIT: 5, GOV_FAVOR: 1, GOV_MERIT_MONTH: 1, GOV_MERIT_CAP: 3, // 腹心の出世が返る（取り立て1つごと・城主になった時・城主でいる間の毎月）
  POSTS_FREE: 2, POSTS_UTAGAI: 1, // 要職（城主・部隊の将・奉行）に就いた腹心がこれを超えると、超えた数×1の疑いが毎月積もる
  FOLLOW_ALL: 80, FOLLOW_MIN: 50, // 謀反の時: 親しさ80からは必ず、50未満はついて来ない
  JO_BASE: 0.25, JO_FAIL_FAVOR: 2, // 城主に推す
};
type FX = { retainers?: string[]; suishin?: string[]; rel: Record<string, number>; favor: number; gold: number; jun: number; fame?: number; mode?: string; story?: string; quest?: { proxy?: string } | null; fkRank?: Record<string, number>; fkGov?: Record<string, boolean>; fkAsk?: number; pact?: string[]; fuchu?: number };
const X = (s: GameState) => s.hero as unknown as FX;
const meOf = (s: GameState) => s.generals[s.hero!.id];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const domain = (s: GameState) => { const H = s.hero!; return [...(H.fuchu !== undefined ? [H.fuchu] : []), ...(H.ryo ?? [])].map((i) => s.castles[i]); };
const kidIds = (s: GameState) => ((s.hero as unknown as { kids?: { gid?: string }[] }).kids ?? []).map((k) => k.gid).filter(Boolean) as string[];
const lordOf = (s: GameState) => { const me = meOf(s); const id = me.clan ? s.clans[me.clan].leader : null; return id ? s.generals[id] : null; };

// 宿老から（物語の外・主家に仕える）
export function fkBlock(s: GameState): string | null {
  if (!s.hero || !opens(s, 'fukushin')) return '物語の中のこの章では使えない';
  const me = meOf(s);
  if (!me.clan) return '主家に仕えてから';
  if (me.rank > 0) return '宿老から';
  return null;
}
export const fkOn = (s: GameState) => !fkBlock(s);

// ───────── 登用（自分の家臣に） ─────────
export const toyoRonins = (s: GameState): General[] => { const me = meOf(s); return Object.values(s.generals).filter((g) => g.status === 'ronin' && !g.ikki && s.castles[g.loc]?.owner === me.clan); };
export const toyoCaptives = (s: GameState): General[] => { const me = meOf(s); return Object.values(s.generals).filter((g) => g.status === 'captive' && g.captor === me.clan && !(g.formerClan && s.clans[g.formerClan]?.leader === g.id)); };
export function roninP(s: GameState, g: General) { const me = meOf(s), H = X(s); return clamp(FK.RONIN_BASE + (me.cha - 50) / 100 + (H.fame ?? 0) / 300 + (H.rel[g.id] ?? 0) / 200, 0.1, 0.9); }
// 捕虜: 大名の登用率（当主の魅力）を、主人公の魅力に置き換える
export function captiveP(s: GameState, g: General) { const me = meOf(s), L = lordOf(s); return clamp(recruitChance(s, g, me.clan!) + (me.cha - (L?.cha ?? 50)) / 100, 0, 0.95); }
export function toyoBlock(s: GameState, g: General): string | null {
  const b = fkBlock(s); if (b) return b;
  const H = X(s);
  if (retainersOf(s).length >= capOf(s)) return `家臣の枠がいっぱい（${capOf(s)}人まで。直参に推せば空く）`;
  if (g.triedTurn === s.turn) return '今月はもう声をかけた';
  if (g.status === 'ronin') { if (!toyoRonins(s).includes(g)) return '主家の城にいる浪人だけ'; if (H.gold < FK.RONIN_GOLD) return `支度金${FK.RONIN_GOLD}貫が要る`; return null; }
  if (g.status === 'captive') return toyoCaptives(s).includes(g) ? null : '主家の捕虜だけ（当主だった者は除く）';
  return '浪人か、主家の捕虜だけ';
}
export function toyo(s: GameState, gid: string): Act {
  const g = s.generals[gid], why = g ? toyoBlock(s, g) : 'その人はいない';
  if (why) return { ok: false, text: why };
  const H = X(s), me = meOf(s), cap = g.status === 'captive';
  const p = cap ? captiveP(s, g) : roninP(s, g);
  g.triedTurn = s.turn;
  if (H.mode !== 'ryoshu') H.jun++;
  if (!cap) H.gold -= FK.RONIN_GOLD;
  if (rand(s) >= p) {
    H.rel[g.id] = Math.max(0, (H.rel[g.id] ?? 0) - 5);
    return { ok: true, who: gid, line: cap ? '……敵の家臣になど、ならぬ。' : '……ありがたい話だが、今は誰にも仕える気はない。', text: `${g.name}は${cap ? '登用' : '召し抱え'}に応じなかった（見込み${Math.round(p * 100)}%）。` };
  }
  const at = g.loc, from = g.formerClan;
  if (cap) { g.captor = null; g.formerClan = null; recordOn(s, g.id, 'toyo'); }
  take(s, g); initOn(s, g, true);
  if (H.mode === 'ryoshu') { g.status = 'free'; g.liege = me.id; g.loc = cap ? g.loc : at; }
  H.rel[g.id] = Math.max(H.rel[g.id] ?? 0, FK.REL_START);
  addLog(s, `${g.name}が${me.name}の家臣となった${cap && from ? `（もと${clanName(s, from)}家）` : ''}。`, 'info', true);
  return { ok: true, who: gid, line: cap ? '……命を拾っていただいた恩、忘れませぬ。' : 'よかろう。おぬしの下で、もう一度働こう。', text: `${g.name}を家臣に${cap ? '登用' : '召し抱え'}た（家臣${retainersOf(s).length}／${capOf(s)}人${cap ? '' : `。支度金${FK.RONIN_GOLD}貫`}）。` };
}

// ───────── 直参に推す（家臣 → 主家の直臣。腹心として縁は残る） ─────────
// 腹心: 主家の直参（自分の家臣でない者・主君を除く）で、自分との親しさが友（70）以上の者。由来は問わない
const directOf = (s: GameState): General[] => { const me = meOf(s), L = me.clan ? s.clans[me.clan].leader : null, rs = X(s).retainers ?? []; return me.clan ? Object.values(s.generals).filter((g) => g.clan === me.clan && g.id !== me.id && g.id !== L && !g.liege && !g.kin && !rs.includes(g.id) && !isBanshu(g) && !['dead', 'young'].includes(g.status)) : []; };
export const fukushinOf = (s: GameState): General[] => directOf(s).filter((g) => (X(s).rel[g.id] ?? 0) >= KACHU.FRIEND);
// 直参に推した者（目利きの功が返る）
export const suishinOf = (s: GameState): General[] => { const me = meOf(s); return (X(s).suishin ?? []).map((id) => s.generals[id]).filter((g) => g && g.status !== 'dead' && g.clan === me.clan); };
export function suiBlock(s: GameState, g: General): string | null {
  const b = fkBlock(s); if (b) return b;
  if (!(X(s).retainers ?? []).includes(g.id)) return '自分の家臣だけ';
  if (kidIds(s).includes(g.id)) return '一門（自分の子）は推せない';
  if (g.status === 'army' || g.status === 'camp') return '部隊を率いている間は推せない';
  if (X(s).quest?.proxy === g.id) return '遣わし中';
  return null;
}
export function suikyo(s: GameState, gid: string): Act {
  const g = s.generals[gid], why = g ? suiBlock(s, g) : 'その人はいない';
  if (why) return { ok: false, text: why };
  const H = X(s), me = meOf(s), L = lordOf(s);
  H.retainers = (H.retainers ?? []).filter((x) => x !== gid);
  const jo = H.fuchu !== undefined; // 城持ちなら、推した者は自分の与力に付き、自分の城（城番の城）の城主に置ける
  g.liege = undefined; g.status = 'free'; g.loc = jo ? H.fuchu! : L ? L.loc : g.loc; g.rank = Math.max(1, Math.min(g.rank, 3)); initOn(s, g, true);
  (H.suishin ??= []).includes(gid) || H.suishin.push(gid); recordOn(s, gid, 'suikyo'); // 推した者は恩を負う（ongaeshi.ts）
  const seat = jo ? domain(s).find((c) => c.i !== H.fuchu && (!c.governor || isBanshu(s.generals[c.governor]))) : undefined;
  if (seat) setGov(s, seat, g);
  syncYoriki(s);
  (H.fkRank ??= {})[gid] = g.rank;
  H.rel[gid] = Math.min(100, (H.rel[gid] ?? 0) + relUp(s, gid, FK.SUI_REL));
  H.favor = Math.min(100, H.favor + FK.SUI_FAVOR); addMerit(s, me.id, FK.SUI_MERIT);
  addLog(s, `${me.name}の推挙で、${g.name}が${clanName(s, me.clan!)}家の直参に取り立てられた。`, 'info', true);
  return { ok: true, who: gid, line: '殿のお引き立て、生涯忘れませぬ。……どこにおりましても、それがしは殿の者にござる。', text: `${g.name}を主家の直参に推した（家臣の枠が一つ空いた。縁は残り、親しさが友（${KACHU.FRIEND}）なら腹心${jo ? `。自分の与力に付いた${seat ? `（${seat.name}の城主に）` : ''}` : ''}。主君との親しさ+${FK.SUI_FAVOR}・功績+${FK.SUI_MERIT}・${g.name}との親しさ+${FK.SUI_REL}）。` };
}

// ───────── 城主に推す ─────────
export function joTargets(s: GameState, g: General) {
  const me = meOf(s), L = lordOf(s), mine = new Set(domain(s).map((c) => c.i));
  return s.castles.filter((c) => c.owner === me.clan && c.i !== L?.loc && !mine.has(c.i) && (!c.governor || isBanshu(s.generals[c.governor]) || (!fukushinOf(s).some((x) => x.id === c.governor) && s.generals[c.governor].lea < g.lea && s.generals[c.governor].id !== me.id)));
}
export const joP = (s: GameState, g: General, ci: number) => { const c = s.castles[ci], gov = c.governor ? s.generals[c.governor] : null; return clamp(FK.JO_BASE + (X(s).favor - 50) / 100 + (g.lea - (gov?.lea ?? 40)) / 100, 0.05, 0.8); };
export function joBlock(s: GameState, g: General): string | null {
  const b = fkBlock(s); if (b) return b;
  if (!fukushinOf(s).includes(g)) return `腹心（親しさ${KACHU.FRIEND}からの直参）だけ`;
  if (isGov(s, g)) return 'もう城主';
  if (g.status !== 'free') return '役目に就いている（部隊・奉行）';
  if (X(s).fkAsk === s.turn) return '主君に願い出るのは月に一度';
  if (!joTargets(s, g).length) return '推せる城がない（城番の城か、統率の劣る城主の城）';
  return null;
}
export function joSuikyo(s: GameState, gid: string, ci: number): Act {
  const g = s.generals[gid], why = g ? joBlock(s, g) : 'その人はいない';
  if (why) return { ok: false, text: why };
  const c = s.castles[ci]; if (!joTargets(s, g).includes(c)) return { ok: false, text: 'その城には推せない' };
  const H = X(s), p = joP(s, g, ci), L = lordOf(s);
  H.fkAsk = s.turn; if (H.mode !== 'ryoshu') H.jun++;
  if (rand(s) >= p) { H.favor = Math.max(0, H.favor - FK.JO_FAIL_FAVOR); return { ok: true, who: L?.id, line: 'その者を城主に、か。……まだ早かろう。', text: `${g.name}を${c.name}の城主に推したが、退けられた（見込み${Math.round(p * 100)}%。主君との親しさ−${FK.JO_FAIL_FAVOR}）。` }; }
  const old = c.governor ? s.generals[c.governor] : null;
  setGov(s, c, g); recordOn(s, g.id, 'jo');
  addLog(s, `${g.name}が${c.name}の城主に任じられた。`, 'info', true);
  return { ok: true, who: L?.id, line: 'よかろう。そなたの目利きを信じよう。', text: `${g.name}が${c.name}の城主に任じられた${old ? `（${old.name}は城を出た）` : ''}（見込み${Math.round(p * 100)}%）。` };
}

// ───────── 毎月: 腹心の出世が返る・要職の多さで疑い ─────────
const isPost = (s: GameState, g: General) => isGov(s, g) || isBugyo(g) || (g.status === 'army' && g.army !== null && s.armies[g.army]?.main === g.id);
export const postsOf = (s: GameState) => fukushinOf(s).filter((g) => isPost(s, g));
export function fukushinMonth(s: GameState): string[] {
  if (!s.hero || !opens(s, 'fukushin')) return [];
  const H = X(s), me = meOf(s), out: string[] = [];
  if (!me.clan) return out;
  const rk = (H.fkRank ??= {}), gv = (H.fkGov ??= {});
  let govMerit = 0;
  for (const g of suishinOf(s)) {
    if (rk[g.id] !== undefined && g.rank < rk[g.id]) { H.favor = Math.min(100, H.favor + FK.UP_FAVOR); addMerit(s, me.id, FK.UP_MERIT); out.push(`推挙した${g.name}が${R.RANK_NAME[g.rank]}に取り立てられた。目利きの功で主君との親しさ+${FK.UP_FAVOR}・功績+${FK.UP_MERIT}。`); }
    rk[g.id] = g.rank;
    if (isGov(s, g)) { if (!gv[g.id]) { gv[g.id] = true; H.favor = Math.min(100, H.favor + FK.GOV_FAVOR); out.push(`推挙した${g.name}が${govCastle(s, g.id)?.name ?? '城'}の城主になった（主君との親しさ+${FK.GOV_FAVOR}）。`); } govMerit++; }
    else gv[g.id] = false;
  }
  if (govMerit) addMerit(s, me.id, Math.min(FK.GOV_MERIT_CAP, govMerit) * FK.GOV_MERIT_MONTH);
  const n = postsOf(s).length;
  if (n > FK.POSTS_FREE) addUtagai(s, (n - FK.POSTS_FREE) * FK.POSTS_UTAGAI); // 領主の間だけ積もる（ryoshin.ts）
  // 主家を離れた・亡くなった推挙の記録は外す
  H.suishin = (H.suishin ?? []).filter((id) => { const g = s.generals[id]; return g && g.status !== 'dead'; });
  return out;
}

// ───────── 謀反の時: 腹心は親しさと主家への恩でついて来る ─────────
export function followP(s: GameState, g: General) {
  const rel = X(s).rel[g.id] ?? 0;
  if (rel >= FK.FOLLOW_ALL) return 1;
  if (rel < FK.FOLLOW_MIN) return 0;
  return clamp((rel - 40) / 40 + (50 - (g.on ?? 50)) / 100 + (hasNa(s, 'jin') ? IKI.FOLLOW : 0), 0, 1); // 仁者はついて来やすい
}
// career.ts の rebel から、城と軍勢を決める前に: ついて来る直参を味方の約束（plot.ts の pact）に加える。由来（寄子・与力・推した者・ただの同輩）は問わず、親しさと主家への恩で決まる（SPEC_v3 5.2）
export function fukushinRebel(s: GameState): { go: General[]; stay: General[] } {
  const H = X(s), go: General[] = [], stay: General[] = [];
  for (const g of directOf(s).filter((x) => (H.rel[x.id] ?? 0) >= FK.FOLLOW_MIN)) {
    if (g.status === 'captive' || g.status === 'young') continue;
    if (rand(s) < followP(s, g)) { go.push(g); (H.pact ??= []).includes(g.id) || H.pact.push(g.id); }
    else stay.push(g);
  }
  return { go, stay };
}
export { KASHIN };
